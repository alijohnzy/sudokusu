// A Match as a whole: the Invite, joining, the start, and what goes away afterwards. turns.ts has the
// playing itself.
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v, type Infer } from 'convex/values';
import { MOST_PLAYERS, RULES, type Match } from '../lib/rules/match.ts';
import {
	areSettings,
	freeColour,
	isQuick,
	makeCode,
	MOST_AT_ONCE
} from '../lib/rules/matchSettings.ts';
import { drawSymbols, splitSymbols, type SymbolSet } from '../lib/rules/symbols.ts';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import {
	internalMutation,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { countMatch, forgetRankings } from './headToHead';
import { limits } from './limits';
import { vSettings } from './matchShapes';
import { countTraffic, isRunning, readSwitch, vNoNew, whyNoNew } from './matchSwitch';
import { tellAgain, tellClosing, tellJoined } from './notifications';
import { signedInPlayer } from './signedIn';
import {
	begin,
	endLateTurns,
	findGame,
	findMatch,
	findPlace,
	leaveGame,
	seatOf,
	stop,
	stopAsking,
	stopTimer,
	turnAfter
} from './turns';
import { playerLevelOf } from './xp';

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;

/** How long an Invite waits for its start */
const INVITE = 7 * DAY;
/** A waiting page says "I am here" every 10 seconds. Two of them can get lost. */
const GONE = 25 * SECOND;
/** On the Matches page. Those that are not running any more can be from 30 days. */
const MOST_LISTED = 50;
/** Ending a Match for 8 players changes many rows, and Convex has a limit for one step. */
const BATCH = 10;

/** Why a player cannot be in one more Match */
const vNotMe = v.union(
	/** Hidden, or without a Nickname so far */
	v.literal('NO_NICKNAME'),
	/** In 10 Matches at once */
	v.literal('TOO_MANY'),
	/** In one day */
	v.literal('TOO_OFTEN')
);
/** Why nobody can join any more */
const vNotOpen = v.union(
	/** Also when there never was one with this code */
	v.literal('CLOSED'),
	v.literal('STARTED'),
	v.literal('FULL'),
	/** The Creator has removed this player */
	v.literal('REMOVED'),
	v.literal('PAUSED')
);

const vPlayer = v.object({
	/** Null for a hidden player, and for a deleted one */
	nickname: v.union(v.string(), v.null()),
	/** Their Player Level. Null without a Nickname. */
	playerLevel: v.union(v.number(), v.null()),
	isDeleted: v.boolean(),
	colour: v.number(),
	/** Only means something before the start of a quick Match */
	isHere: v.boolean()
});

/** Until the owner opens Matches, their addresses do not exist. */
export const exist = query({
	args: {},
	returns: v.boolean(),
	handler: async (ctx) => (await readSwitch(ctx)).state !== 'closed'
});

/** The page of a Match: its Invite, and who plays. Null when no Match has this code. */
export const show = query({
	args: { code: v.string() },
	returns: v.union(
		/** Once it has started, others learn nothing else about it. */
		v.object({
			state: v.union(v.literal('closed'), v.literal('started'), v.literal('removed'))
		}),
		v.object({
			state: v.union(v.literal('invite'), v.literal('running'), v.literal('over')),
			isPaused: v.boolean(),
			/** Whether players see the Head-to-Head */
			hasExtras: v.boolean(),
			settings: vSettings,
			/** The Creator is the first one. */
			players: v.array(vPlayer),
			/** The number of the player who asks, or null for a guest */
			me: v.union(v.number(), v.null()),
			/** When the Invite closes, or a finished Match goes away */
			until: v.union(v.number(), v.null()),
			/** After the end, once somebody has pressed "Play again" */
			next: v.union(
				v.object({
					code: v.string(),
					/** The Nickname of whoever wants to play again. Null for a hidden player. */
					by: v.union(v.string(), v.null()),
					isIn: v.boolean(),
					/** Whether the player can still join */
					isOpen: v.boolean(),
					/** Not for those who left on purpose, or said no */
					isAsked: v.boolean()
				}),
				v.null()
			)
		}),
		v.null()
	),
	handler: async (ctx, { code }) => {
		const match = await findMatch(ctx, code);
		if (!match) return null;
		const { state, settings, until } = match;
		if (state === 'closed') return { state };
		const player = await getAuthUserId<'players'>(ctx);
		const me = seatOf(match, player);
		if (me < 0) {
			if (state !== 'invite') return { state: 'started' as const };
			if (player && (await findPlace(ctx, match._id, player))) return { state: 'removed' as const };
		}
		const { state: now, hasExtras } = await readSwitch(ctx);
		return {
			state,
			isPaused: !isRunning(now),
			hasExtras,
			settings,
			players: await showPlayers(ctx, match),
			me: me < 0 ? null : me,
			until,
			next: player && state === 'over' ? await showNext(ctx, match, player) : null
		};
	}
});

export const vListed = v.object({
	code: v.string(),
	settings: vSettings,
	players: v.array(vPlayer),
	me: v.number()
});

/**
 * The Matches page of the player who asks. Null while Matches are closed. It never says anything that
 * would give away a Recap, such as a Score.
 */
export const mine = query({
	args: {},
	returns: v.union(
		v.object({
			isPaused: v.boolean(),
			/** Whether players see finished Matches, and who they played with */
			hasExtras: v.boolean(),
			matches: v.array(
				v.union(
					vListed.extend({ state: v.literal('invite'), until: v.number() }),
					vListed.extend({
						state: v.literal('running'),
						/** Whose Turn it is, and when it ends */
						current: v.number(),
						until: v.number(),
						/** Since the player last looked */
						newTurns: v.number(),
						/** The next Missed Turn puts them out */
						hasMissed: v.boolean(),
						isOut: v.boolean()
					}),
					/** They have not seen the end. */
					vListed.extend({ state: v.literal('over') }),
					/** They have, and now somebody wants to play again. Null for a hidden player. */
					vListed.extend({ state: v.literal('again'), by: v.union(v.string(), v.null()) })
				)
			)
		}),
		v.null()
	),
	handler: async (ctx) => {
		const { state, hasExtras } = await readSwitch(ctx);
		if (state === 'closed') return null;
		const player = await getAuthUserId<'players'>(ctx);
		const places =
			player &&
			(await ctx.db
				.query('matchPlaces')
				.withIndex('by_player_isListed', (q) => q.eq('player', player).eq('isListed', true))
				.order('desc')
				.take(MOST_LISTED));
		const rows = await Promise.all((places || []).map((place) => showListed(ctx, place)));
		const matches = rows.filter((row) => row !== null);
		return { isPaused: !isRunning(state), hasExtras, matches };
	}
});

/**
 * How many Matches wait for the player. It only reads those, because every page of the game listens, and
 * "I am here" changes the other places all the time.
 */
export const waiting = query({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		const player = await getAuthUserId<'players'>(ctx);
		if (!player || !isRunning((await readSwitch(ctx)).state)) return 0;
		const places = await ctx.db
			.query('matchPlaces')
			.withIndex('by_player_hasTurn', (q) => q.eq('player', player).eq('hasTurn', true))
			.take(MOST_AT_ONCE);
		return places.length;
	}
});

export const create = mutation({
	args: { settings: vSettings, colour: v.optional(v.number()) },
	returns: v.union(v.object({ code: v.string() }), v.object({ problem: v.union(vNotMe, vNoNew) })),
	handler: async (ctx, { settings, colour }) => {
		const player = await signedInPlayer(ctx);
		if (!areSettings(settings)) throw new ConvexError('BROKEN');
		const problem = await whyNotCreate(ctx, player);
		return problem ? { problem } : { code: (await makeMatch(ctx, player, settings, colour)).code };
	}
});

/** Joining twice changes nothing. Returns why it is not possible, or null once the player is in. */
export const join = mutation({
	args: {
		code: v.string(),
		/** The one that the player had last. When it is taken, they get another one. */
		colour: v.optional(v.number())
	},
	returns: v.union(vNotMe, vNotOpen, v.null()),
	handler: async (ctx, { code, colour }) => {
		const player = await signedInPlayer(ctx);
		return joinMatch(ctx, await findMatch(ctx, code), player, colour);
	}
});

/**
 * After the end. The first one makes a new Match with the same settings, and everyone else joins that
 * one. Returns its code.
 */
export const playAgain = mutation({
	args: { code: v.string(), colour: v.optional(v.number()) },
	returns: v.union(
		v.object({ code: v.string() }),
		v.object({ problem: v.union(vNotMe, vNoNew, vNotOpen) })
	),
	handler: async (ctx, { code, colour }) => {
		const { match, player } = await mustHavePlayed(ctx, code);
		const known = match.next && (await ctx.db.get('matches', match.next));
		if (known) {
			const problem = await joinMatch(ctx, known, player, colour);
			if (problem) return { problem };
			await answerAsk(ctx, match, player, true);
			return { code: known.code };
		}
		const problem = await whyNotCreate(ctx, player);
		if (problem) return { problem };
		const next = await makeMatch(ctx, player, match.settings, colour);
		await ctx.db.patch('matches', match._id, { next: next._id });
		await ctx.db.patch('matches', next._id, { previous: match._id });
		await askToPlayAgain(ctx, match, player);
		return { code: next.code };
	}
});

/** "No thanks" to playing again. They can still change their mind. */
export const sayNo = mutation({
	args: { code: v.string() },
	returns: v.null(),
	handler: async (ctx, { code }) => {
		const { match, player } = await mustHavePlayed(ctx, code);
		await answerAsk(ctx, match, player, false);
		return null;
	}
});

/** Before the start, the player can join again. Afterwards they are out for good. */
export const leave = mutation({
	args: { code: v.string() },
	returns: v.null(),
	handler: async (ctx, { code }) => {
		const player = await signedInPlayer(ctx);
		const match = await findMatch(ctx, code);
		if (match) await leaveMatch(ctx, match, player);
		return null;
	}
});

/**
 * Only for the Creator, and only before the start. The one with this colour could have become somebody
 * else in this moment, so it takes their Nickname too. Null for a hidden player.
 */
export const remove = mutation({
	args: { code: v.string(), colour: v.number(), nickname: v.union(v.string(), v.null()) },
	returns: v.null(),
	handler: async (ctx, { code, colour, nickname }) => {
		const match = await mustBeCreator(ctx, code);
		const other = match.players.slice(1).find((other) => other.colour === colour)?.player;
		if (match.state !== 'invite' || !other) return null;
		if ((await findNickname(ctx, other)) !== nickname) return null;
		const place = (await findPlace(ctx, match._id, other))!;
		await takePlayerOut(ctx, match, place);
		// This row is how the Match knows them when they come back
		await ctx.db.insert('matchPlaces', { ...NEW_PLACE, match: match._id, player: other });
		return null;
	}
});

/** Whoever takes a colour first has it. Returns whether the player has it now. */
export const pickColour = mutation({
	args: { code: v.string(), colour: v.number() },
	returns: v.boolean(),
	handler: async (ctx, { code, colour }) => {
		const player = await signedInPlayer(ctx);
		const match = await findMatch(ctx, code);
		const seat = match ? seatOf(match, player) : -1;
		if (match?.state !== 'invite' || seat < 0) return false;
		const { players } = match;
		const taken = players.flatMap((other, i) => (i === seat ? [] : other.colour));
		if (freeColour(taken, colour) !== colour) return false;
		await ctx.db.patch('matches', match._id, {
			players: players.with(seat, { ...players[seat], colour })
		});
		return true;
	}
});

/**
 * "I am here", from the waiting page of a quick Match about every 10 seconds. The others only hear
 * about it when somebody comes or goes. Returns the time on the server, for the countdown.
 */
export const here = mutation({
	args: { code: v.string() },
	returns: v.number(),
	handler: async (ctx, { code }) => {
		const player = await signedInPlayer(ctx);
		const match = await findMatch(ctx, code);
		const isWaiting = match?.state === 'invite' && isQuick(match.settings);
		if (isWaiting && seatOf(match, player) >= 0) await sayHere(ctx, match, player);
		return Date.now();
	}
});

/** When a waiting page has been silent for too long */
export const gone = internalMutation({
	args: { match: v.id('matches'), player: v.id('players') },
	returns: v.null(),
	handler: async (ctx, args) => {
		const match = await ctx.db.get('matches', args.match);
		if (match?.state === 'invite') await setHere(ctx, match, args.player, false);
		return null;
	}
});

/** Only the Creator starts a Match. Returns why it did not start, or null once it runs. */
export const start = mutation({
	args: {
		code: v.string(),
		/** With how many players the Creator wants to start. In a quick Match, those who are here. */
		players: v.number()
	},
	returns: v.union(
		vNoNew,
		v.literal('CLOSED'),
		v.literal('TOO_FEW'),
		/** Somebody has come or gone in this moment, so the Creator has to look again */
		v.literal('CHANGED'),
		v.null()
	),
	handler: async (ctx, { code, players }) => {
		const match = await mustBeCreator(ctx, code);
		if (match.state === 'closed') return 'CLOSED';
		if (match.state !== 'invite') return null;
		const problem = await whyNoNew(ctx);
		if (problem) return problem;

		// The Creator has just pressed the button
		const isIn = (i: number) => i === 0 || !isQuick(match.settings) || match.players[i].isHere;
		const playing = match.players.filter((_, i) => isIn(i));
		if (playing.length < 2) return 'TOO_FEW';
		if (playing.length !== players) return 'CHANGED';
		for (const { player } of match.players) {
			const place = (await findPlace(ctx, match._id, player!))!;
			if (place.timer) await stopTimer(ctx, place.timer);
			if (!playing.some((other) => other.player === player))
				await ctx.db.delete('matchPlaces', place._id);
		}
		await countTraffic(ctx, match.settings, players);
		await ctx.db.patch('matches', match._id, { state: 'running', until: null, players: playing });
		await begin(ctx, (await ctx.db.get('matches', match._id))!);
		await stopAsking(ctx, match);
		return null;
	}
});

/** Every 5 minutes: ends what is over, and removes what nobody needs any more. */
export const keepUp = internalMutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const hasMoreTurns = await endLateTurns(ctx);
		const endedIn = (state: Doc<'matches'>['state']) =>
			ctx.db
				.query('matches')
				.withIndex('by_state_until', (q) => q.eq('state', state).lt('until', Date.now()))
				.take(BATCH);
		const invites = await endedIn('invite');
		const over = await endedIn('over');
		const closed = await endedIn('closed');
		for (const match of invites) await stop(ctx, match, 'closed');
		for (const match of [...over, ...closed]) await forgetMatch(ctx, match._id);
		if (hasMoreTurns || [invites, over, closed].some(({ length }) => length === BATCH))
			await ctx.scheduler.runAfter(0, internal.matches.keepUp, {});
		return null;
	}
});

/** Only the final ranking stays. */
async function forgetMatch(ctx: MutationCtx, match: Id<'matches'>): Promise<void> {
	const { db } = ctx;
	const places = await db
		.query('matchPlaces')
		.withIndex('by_match_player', (q) => q.eq('match', match))
		.collect();
	// Those who never looked have waited long enough
	for (const { player, hasSeenEnd } of places)
		if (!hasSeenEnd) await countMatch(ctx, match, player);
	const steps = await db
		.query('matchSteps')
		.withIndex('by_match_number', (q) => q.eq('match', match))
		.collect();
	const games = await db
		.query('matchGames')
		.withIndex('by_match', (q) => q.eq('match', match))
		.collect();
	for (const { _id } of [...places, ...steps, ...games]) await db.delete(_id);
	await db.delete('matches', match);
}

/** For somebody who deletes their account: everything that still runs, at once */
export async function leaveAll(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	const places = await playingPlaces(ctx, player);
	for (const place of places)
		await leaveMatch(ctx, (await ctx.db.get('matches', place.match))!, player);
}

/** For a deleted account. Returns how many rows it was, and more than `most` need another call. */
export async function forgetInMatches(
	ctx: MutationCtx,
	player: Id<'players'>,
	most: number
): Promise<number> {
	const places = await ctx.db
		.query('matchPlaces')
		.withIndex('by_player_isPlaying', (q) => q.eq('player', player))
		.take(most);
	for (const place of places) {
		const match = (await ctx.db.get('matches', place.match))!;
		const players = match.players.map((other) =>
			other.player === player ? { ...other, player: null } : other
		);
		await ctx.db.patch('matches', match._id, { players });
		await ctx.db.delete('matchPlaces', place._id);
		const marks = await ctx.db
			.query('matchMarks')
			.withIndex('by_match_player', (q) => q.eq('match', match._id).eq('player', player))
			.unique();
		if (marks) await ctx.db.delete('matchMarks', marks._id);
	}
	return places.length + (await forgetRankings(ctx, player, most));
}

async function leaveMatch(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	player: Id<'players'>
): Promise<void> {
	const seat = seatOf(match, player);
	if (seat < 0) return;
	if (match.state === 'running') return leaveGame(ctx, match, seat);
	if (match.state !== 'invite') return;
	// Nobody else can start it
	if (seat === 0) return stop(ctx, match, 'closed');
	await takePlayerOut(ctx, match, (await findPlace(ctx, match._id, player))!);
}

/** The next Match, as somebody who played in this one sees it */
async function showNext(ctx: QueryCtx, match: Doc<'matches'>, player: Id<'players'>) {
	const next = await findNext(ctx, match, player);
	if (!next) return null;
	const { game } = (await findGame(ctx, match._id))!;
	const { saysNo } = (await findPlace(ctx, match._id, player))!;
	return { ...next, isAsked: !hasLeft(game, seatOf(match, player)) && !saysNo };
}

async function findNext(ctx: QueryCtx, match: Doc<'matches'>, player: Id<'players'>) {
	const next = match.next && (await ctx.db.get('matches', match.next));
	if (!next) return null;
	const { code, state, settings, players } = next;
	const isIn = seatOf(next, player) >= 0;
	const isFull = players.length >= MOST_PLAYERS[settings.size];
	const wasRemoved = !isIn && !!(await findPlace(ctx, next._id, player));
	const creator = players.at(0)?.player;
	return {
		code,
		by: creator ? await findNickname(ctx, creator) : null,
		isIn,
		isOpen: state === 'invite' && !isIn && !isFull && !wasRemoved
	};
}

const hasLeft = ({ players }: Match, seat: number) => players[seat].out?.why === 'left';

/** Puts a Match back on the pages of the others, but not of those who left on purpose. */
async function askToPlayAgain(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	by: Id<'players'>
): Promise<void> {
	const { game } = (await findGame(ctx, match._id))!;
	for (const [seat, { player }] of match.players.entries()) {
		if (!player || player === by || hasLeft(game, seat)) continue;
		const place = (await findPlace(ctx, match._id, player))!;
		await ctx.db.patch('matchPlaces', place._id, { isListed: true });
		await tellAgain(ctx, match, player);
	}
}

async function answerAsk(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	player: Id<'players'>,
	isYes: boolean
): Promise<void> {
	const place = (await findPlace(ctx, match._id, player))!;
	// An end that they have not seen stays on their page
	const isListed = place.isListed && !place.hasSeenEnd;
	await ctx.db.patch('matchPlaces', place._id, { isListed, saysNo: !isYes });
}

export const showPlayers = (ctx: QueryCtx, { players }: Doc<'matches'>) =>
	Promise.all(
		players.map(async ({ player, colour, isHere }) => {
			const known = player && (await ctx.db.get('players', player));
			const nickname = known?.nickname ?? null;
			return { nickname, playerLevel: playerLevelOf(known), isDeleted: !known, colour, isHere };
		})
	);

/** A Match as it stands on the Matches page, or null when there is nothing to do any more */
async function showListed(ctx: QueryCtx, place: Doc<'matchPlaces'>) {
	const { player, seen, hasSeenEnd } = place;
	const match = (await ctx.db.get('matches', place.match))!;
	const { code, settings, state } = match;
	const next = hasSeenEnd ? await findNext(ctx, match, player) : null;
	if (state === 'closed' || (hasSeenEnd && !next?.isOpen)) return null;

	const me = seatOf(match, player);
	const shown = { code, settings, players: await showPlayers(ctx, match), me };
	if (next) return { ...shown, state: 'again' as const, by: next.by };
	if (state === 'over') return { ...shown, state };
	if (state === 'invite') return { ...shown, state, until: match.until! };
	const { game, steps, until } = (await findGame(ctx, match._id))!;
	const { missedLast, out } = game.players[me];
	const first = steps > seen ? await turnAfter(ctx, match._id, seen) : game.turn;
	return {
		...shown,
		state,
		current: game.toPlay[0],
		until: until!,
		// The running Turn counts once the first number of an Extra Move is in, or somebody has left
		newTurns: steps > seen ? Math.max(1, game.turn - first + Number(game.second !== null)) : 0,
		hasMissed: missedLast,
		isOut: !!out
	};
}

async function makeMatch(
	ctx: MutationCtx,
	player: Id<'players'>,
	settings: Doc<'matches'>['settings'],
	colour?: number
): Promise<Doc<'matches'>> {
	let code = makeCode();
	while (await isTaken(ctx, code)) code = makeCode();
	// Other letters every time, also when they play again
	const symbols = drawSymbols(settings.symbols as SymbolSet | null, settings.size);
	const match = await ctx.db.insert('matches', {
		code,
		settings: { ...settings, letters: undefined, ...(symbols && splitSymbols(symbols)) },
		rules: RULES,
		state: 'invite',
		until: Date.now() + INVITE,
		players: []
	});
	await addPlayer(ctx, match, player, colour);
	const made = (await ctx.db.get('matches', match))!;
	await tellClosing(ctx, made);
	return made;
}

/** Joining twice changes nothing. */
async function joinMatch(
	ctx: MutationCtx,
	match: Doc<'matches'> | null,
	player: Id<'players'>,
	colour?: number
): Promise<Infer<typeof vNotMe> | Infer<typeof vNotOpen> | null> {
	if (!match || match.state === 'closed') return 'CLOSED';
	if (seatOf(match, player) >= 0) return null;
	if (match.state !== 'invite') return 'STARTED';
	if (await findPlace(ctx, match._id, player)) return 'REMOVED';
	if (!isRunning((await readSwitch(ctx)).state)) return 'PAUSED';
	if (match.players.length >= MOST_PLAYERS[match.settings.size]) return 'FULL';
	const problem = await whyNotMe(ctx, player, 'joinMatch');
	if (problem) return problem;
	await addPlayer(ctx, match._id, player, colour);
	await tellJoined(ctx, match, player);
	return null;
}

const whyNotCreate = async (ctx: MutationCtx, player: Id<'players'>) =>
	(await whyNoNew(ctx)) ?? (await whyNotMe(ctx, player, 'createMatch'));

async function whyNotMe(
	ctx: MutationCtx,
	player: Id<'players'>,
	what: 'createMatch' | 'joinMatch'
): Promise<Infer<typeof vNotMe> | null> {
	if (!(await findNickname(ctx, player))) return 'NO_NICKNAME';
	if ((await playingPlaces(ctx, player)).length >= MOST_AT_ONCE) return 'TOO_MANY';
	const { ok } = await limits.limit(ctx, what, { key: player });
	return ok ? null : 'TOO_OFTEN';
}

const findNickname = async (ctx: QueryCtx, player: Id<'players'>) =>
	(await ctx.db.get('players', player))?.nickname ?? null;

const playingPlaces = (ctx: QueryCtx, player: Id<'players'>) =>
	ctx.db
		.query('matchPlaces')
		.withIndex('by_player_isPlaying', (q) => q.eq('player', player).eq('isPlaying', true))
		.take(MOST_AT_ONCE);

const NEW_PLACE = {
	isPlaying: false,
	hasTurn: false,
	isListed: false,
	seen: 0,
	hasSeenEnd: false
};

async function addPlayer(
	ctx: MutationCtx,
	id: Id<'matches'>,
	player: Id<'players'>,
	wanted?: number
): Promise<void> {
	const { players } = (await ctx.db.get('matches', id))!;
	const colour = freeColour(
		players.map(({ colour }) => colour),
		wanted
	);
	await ctx.db.patch('matches', id, {
		players: [...players, { player, colour, isHere: false }]
	});
	const place = { ...NEW_PLACE, match: id, player, isPlaying: true, isListed: true };
	await ctx.db.insert('matchPlaces', place);
	const match = (await ctx.db.get('matches', id))!;
	if (isQuick(match.settings)) await sayHere(ctx, match, player);
}

/** Before the start, when nothing in the Match knows the number of a player */
async function takePlayerOut(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	place: Doc<'matchPlaces'>
): Promise<void> {
	await ctx.db.patch('matches', match._id, {
		players: match.players.filter(({ player }) => player !== place.player)
	});
	if (place.timer) await stopTimer(ctx, place.timer);
	await ctx.db.delete('matchPlaces', place._id);
}

async function sayHere(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	player: Id<'players'>
): Promise<void> {
	const place = (await findPlace(ctx, match._id, player))!;
	if (place.timer) await stopTimer(ctx, place.timer);
	const args = { match: match._id, player };
	const timer = await ctx.scheduler.runAfter(GONE, internal.matches.gone, args);
	await ctx.db.patch('matchPlaces', place._id, { timer });
	await setHere(ctx, match, player, true);
}

async function setHere(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	player: Id<'players'>,
	isHere: boolean
): Promise<void> {
	const seat = seatOf(match, player);
	const { players } = match;
	if (seat < 0 || players[seat].isHere === isHere) return;
	await ctx.db.patch('matches', match._id, {
		players: players.with(seat, { ...players[seat], isHere })
	});
}

const isTaken = async (ctx: QueryCtx, code: string) =>
	(await ctx.db
		.query('matches')
		.withIndex('by_code', (q) => q.eq('code', code))
		.first()) !== null;

async function mustHavePlayed(ctx: QueryCtx, code: string) {
	const player = await signedInPlayer(ctx);
	const match = await findMatch(ctx, code);
	if (match?.state !== 'over' || seatOf(match, player) < 0) throw new ConvexError('NOT_IN_MATCH');
	return { match, player };
}

async function mustBeCreator(ctx: QueryCtx, code: string): Promise<Doc<'matches'>> {
	const player = await signedInPlayer(ctx);
	const match = await findMatch(ctx, code);
	if (!match || seatOf(match, player) !== 0) throw new ConvexError('NOT_THE_CREATOR');
	return match;
}
