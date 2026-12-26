// Playing a Match: moves, the time per Turn, and what players see of it. See matches.ts for everything
// before the start and after the end.
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v, type Infer } from 'convex/values';
import { makeBoard } from '../lib/rules/board.ts';
import { after, play as playMove, startMatch, type Step } from '../lib/rules/match.ts';
import { COUNTDOWN, isQuick } from '../lib/rules/matchSettings.ts';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import {
	internalMutation,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { countMatch, saveRanking } from './headToHead';
import { vGame, vMove, vStep } from './matchShapes';
import { isRunning, readSwitch } from './matchSwitch';
import { noteLook, tellEnd, tellTurn } from './notifications';
import { checkQuests } from './quests';
import { signedInPlayer } from './signedIn';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

/** How long everything about a Match stays after its end */
const KEPT = 30 * DAY;
/**
 * A timer runs within milliseconds, or 3 seconds when very many end together. When it is this late,
 * the backend was away, and that must not cost a player their Turn.
 */
const LATE = 20 * SECOND;
/** The regular check comes every 5 minutes, so that a lost timer is noticed this late at most. */
const LATE_CHECK = 6 * MINUTE;
/** How many Turns the check or the end of a pause handles in one step */
const BATCH = 10;

const vProblem = v.union(
	v.literal('PAUSED'),
	/** This Turn is over, or the whole Match */
	v.literal('TOO_LATE'),
	v.literal('NOT_POSSIBLE')
);

type Playing = Doc<'matchGames'>;

/** What changes with every Turn. Null before the start, and for everyone who is not in the Match. */
export const board = query({
	args: { code: v.string() },
	returns: v.union(
		v.object({
			game: vGame,
			/** How many Steps there were, and the newest one */
			steps: v.number(),
			last: v.union(vStep, v.null()),
			/** When the running Turn began and ends, by the clock of the server */
			began: v.number(),
			until: v.union(v.number(), v.null())
		}),
		v.null()
	),
	handler: async (ctx, { code }) => {
		const playing = await findMyGame(ctx, code);
		if (!playing) return null;
		const { game, steps, began, until } = playing;
		const last = await ctx.db
			.query('matchSteps')
			.withIndex('by_match_number', (q) => q.eq('match', playing.match))
			.order('desc')
			.first();
		return { game, steps, last: last?.step ?? null, began, until };
	}
});

const vHistory = v.object({
	/** The order of the first Round */
	order: v.array(v.number()),
	steps: v.array(vStep)
});

/** Everything that happened. Ask once, because it is long. */
export const list = query({
	args: { code: v.string() },
	returns: v.union(vHistory, v.null()),
	handler: async (ctx, { code }) => {
		const playing = await findMyGame(ctx, code);
		return playing && historyOf(ctx, playing);
	}
});

/** What only this player knows. The page asks once when it opens, on every device. */
export const visit = mutation({
	args: { code: v.string() },
	returns: v.union(
		v.object({
			/** The clock of the server, because the one of a device can be wrong */
			now: v.number(),
			/** How many Steps they have watched */
			seen: v.number(),
			/** Everything that happened, when there is something that they have not watched */
			history: v.union(vHistory, v.null()),
			/** Their Secret Pencil Marks for every cell, or null without any */
			marks: v.union(v.array(v.array(v.number())), v.null()),
			/** Whether they get no notifications about this Match */
			isMuted: v.boolean()
		}),
		v.null()
	),
	handler: async (ctx, { code }) => {
		const mine = await findMine(ctx, code);
		if (!mine) return null;
		const { match, player } = mine;
		const place = (await findPlace(ctx, match._id, player))!;
		const { seen, isMuted = false } = place;
		await noteLook(ctx, place);
		const marks = await findMarks(ctx, match._id, player);
		const playing = match.state === 'closed' ? null : await findGame(ctx, match._id);
		const history = playing && playing.steps > seen ? await historyOf(ctx, playing) : null;
		return { now: Date.now(), seen, history, marks: marks?.marks ?? null, isMuted };
	}
});

/** Whoever sends a move says for which Turn it is, so that two moves never both count. */
export const play = mutation({
	args: { code: v.string(), turn: v.number(), move: vMove },
	returns: v.union(vProblem, v.null()),
	handler: async (ctx, { code, turn, move }): Promise<Infer<typeof vProblem> | null> => {
		const { match, seat, player } = await mustBeIn(ctx, code);
		if (!isRunning((await readSwitch(ctx)).state)) return 'PAUSED';
		const playing = await findGame(ctx, match._id);
		if (match.state !== 'running' || playing?.game.turn !== turn) return 'TOO_LATE';
		const { solution } = (await findSolution(ctx, match._id))!;
		const step = playMove(playing.game, seat, move, solution);
		if (!step) return 'NOT_POSSIBLE';
		await take(ctx, match, playing, step);
		// Whoever plays has seen everything before it, so the page does not have to say so
		// (the end counts only once it was on the screen)
		const place = (await findPlace(ctx, match._id, player))!;
		if (!step.next.winners)
			await ctx.db.patch('matchPlaces', place._id, { seen: playing.steps + 1 });
		return null;
	}
});

/**
 * Replaces those in some cells. The rest can be from another device of the player. The page collects
 * changes for a few seconds.
 */
export const saveMarks = mutation({
	args: {
		code: v.string(),
		changed: v.array(v.object({ cell: v.number(), numbers: v.array(v.number()) }))
	},
	returns: v.null(),
	handler: async (ctx, { code, changed }) => {
		const { match, player } = await mustBeIn(ctx, code);
		const { size, hasOpenMarks } = match.settings;
		const marks: number[][] = Array.from({ length: size * size }, () => []);
		const isNumber = (mark: number) => Number.isInteger(mark) && mark > 0 && mark <= size;
		const isPossible = changed.every(
			({ cell, numbers }) =>
				cell in marks && numbers.length <= size && numbers.every((number) => isNumber(number))
		);
		if (!isPossible || hasOpenMarks) throw new ConvexError('BROKEN');
		// They have no use after the end
		if (match.state !== 'running') return null;
		const known = await findMarks(ctx, match._id, player);
		Object.assign(marks, known?.marks);
		for (const { cell, numbers } of changed) marks[cell] = numbers;
		if (known) await ctx.db.patch('matchMarks', known._id, { marks });
		else await ctx.db.insert('matchMarks', { match: match._id, player, marks });
		return null;
	}
});

/** How many Steps the player has watched, also on another device. The Match counts at its end. */
export const watched = mutation({
	args: { code: v.string(), steps: v.number() },
	returns: v.null(),
	handler: async (ctx, { code, steps }) => {
		const { match, player } = await mustBeIn(ctx, code);
		if (!Number.isInteger(steps)) throw new ConvexError('BROKEN');
		const place = (await findPlace(ctx, match._id, player))!;
		const playing = await findGame(ctx, match._id);
		const seen = Math.max(place.seen, Math.min(steps, playing?.steps ?? 0));
		const isAtEnd = match.state === 'over' && seen === playing?.steps;
		const next = isAtEnd && match.next ? await ctx.db.get('matches', match.next) : null;
		if (isAtEnd && !place.hasSeenEnd && (await countMatch(ctx, match._id, player)))
			await checkQuests(ctx, player, { matches: 1 });
		await ctx.db.patch('matchPlaces', place._id, {
			seen,
			hasSeenEnd: place.hasSeenEnd || isAtEnd,
			// Unless somebody wants to play again already
			isListed: place.isListed && (!isAtEnd || next?.state === 'invite')
		});
		return null;
	}
});

/** Makes the board, and starts the first Turn. */
export async function begin(ctx: MutationCtx, match: Doc<'matches'>): Promise<void> {
	const { size, lives, hasOpenMarks } = match.settings;
	const { givens, solution } = makeBoard(size);
	const game = startMatch({ size, lives, hasOpenMarks }, givens, match.players.length);
	const earliest = isQuick(match.settings) ? Date.now() + COUNTDOWN * SECOND : 0;
	const clock = await startClock(ctx, match, earliest);
	await ctx.db.insert('matchSolutions', { match: match._id, solution });
	await ctx.db.insert('matchGames', {
		match: match._id,
		game,
		order: game.toPlay,
		steps: 0,
		...clock
	});
	await setPlace(ctx, match, game.toPlay[0], { hasTurn: true });
	await tellTurn(ctx, match, game.toPlay[0], clock.until);
}

/** Nobody has a place any more after deleting their account. */
async function setPlace(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	seat: number,
	change: Partial<Pick<Doc<'matchPlaces'>, 'isPlaying' | 'hasTurn' | 'isListed'>>
): Promise<void> {
	const { player } = match.players[seat];
	const place = player && (await findPlace(ctx, match._id, player));
	if (place) await ctx.db.patch('matchPlaces', place._id, change);
}

/** The time of a Turn, which can begin later than now */
async function startClock(
	ctx: MutationCtx,
	{ _id: match, settings }: Doc<'matches'>,
	earliest = 0
) {
	const began = Math.max(Date.now(), earliest);
	const until = began + settings.seconds * SECOND;
	const timer = await ctx.scheduler.runAt(until, internal.turns.timeUp, { match, until });
	return { began, until, timer };
}

/** Saves what a move did, and goes on to the next Turn or to the end. */
async function take(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	playing: Playing,
	step: Step
): Promise<void> {
	const game = after(playing.game, step);
	await ctx.db.insert('matchSteps', { match: match._id, number: playing.steps, step });
	const isNextTurn = !game.winners && game.turn !== playing.game.turn;
	if (isNextTurn) await stopTimer(ctx, playing.timer);
	// A move during the countdown takes no time from the next player
	const clock = isNextTurn ? await startClock(ctx, match, playing.began) : null;
	// Only once, because the whole board counts for the traffic of the month, see matchSwitch.ts
	await ctx.db.patch('matchGames', playing._id, {
		game,
		steps: playing.steps + 1,
		...clock
	});
	const { out } = step.standing;
	if (out)
		await setPlace(ctx, match, step.player, {
			isPlaying: false,
			// Whoever leaves on purpose does not want to hear about it again
			...(out.why === 'left' && { isListed: false })
		});

	if (game.winners) {
		await saveRanking(ctx, match, game);
		await stop(ctx, match, 'over');
		await tellEnd(ctx, match);
		return;
	}
	const [before, now] = [playing.game.toPlay[0], game.toPlay[0]];
	if (before !== now) {
		await setPlace(ctx, match, before, { hasTurn: false });
		await setPlace(ctx, match, now, { hasTurn: true });
	}
	if (clock) await tellTurn(ctx, match, now, clock.until);
}

/** Ends an Invite or a Match. What only a running one needs goes away. */
export async function stop(
	ctx: MutationCtx,
	closing: Doc<'matches'>,
	state: 'over' | 'closed'
): Promise<void> {
	const { _id: match } = closing;
	await ctx.db.patch('matches', match, { state, until: Date.now() + KEPT });
	if (closing.state === 'invite') await stopAsking(ctx, closing);
	const playing = await findGame(ctx, match);
	if (playing) {
		await stopTimer(ctx, playing.timer);
		await ctx.db.patch('matchGames', playing._id, { until: null });
	}
	const solution = await findSolution(ctx, match);
	if (solution) await ctx.db.delete('matchSolutions', solution._id);
	const marks = await ctx.db
		.query('matchMarks')
		.withIndex('by_match_player', (q) => q.eq('match', match))
		.collect();
	for (const { _id } of marks) await ctx.db.delete('matchMarks', _id);
	const places = await ctx.db
		.query('matchPlaces')
		.withIndex('by_match_player', (q) => q.eq('match', match))
		.collect();
	for (const { _id, isListed, timer } of places) {
		if (timer) await stopTimer(ctx, timer);
		const place = { isPlaying: false, hasTurn: false, isListed: isListed && state === 'over' };
		await ctx.db.patch('matchPlaces', _id, place);
	}
}

/**
 * Once an Invite is gone, nobody can answer whether they want to play again. An end that somebody has not
 * seen stays on their Matches page.
 */
export async function stopAsking(ctx: MutationCtx, { previous }: Doc<'matches'>): Promise<void> {
	if (!previous) return;
	const places = await ctx.db
		.query('matchPlaces')
		.withIndex('by_match_player', (q) => q.eq('match', previous))
		.collect();
	for (const { _id, isListed, hasSeenEnd } of places)
		if (isListed && hasSeenEnd) await ctx.db.patch('matchPlaces', _id, { isListed: false });
}

/** Works at any time, also while Matches are paused. Whoever is out already stays out. */
export async function leaveGame(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	seat: number
): Promise<void> {
	const playing = (await findGame(ctx, match._id))!;
	// Leaving needs no solution
	const step = playMove(playing.game, seat, { type: 'leave' }, []);
	if (step) await take(ctx, match, playing, step);
}

/**
 * The timer of a Turn. Its name and arguments must stay, because a Turn can take days. One from before
 * going back to a backup can still be there, but it has another end.
 */
export const timeUp = internalMutation({
	args: { match: v.id('matches'), until: v.number() },
	returns: v.null(),
	handler: async (ctx, args) => {
		const match = await ctx.db.get('matches', args.match);
		const playing = await findGame(ctx, args.match);
		if (match?.state === 'running' && playing?.until === args.until)
			await endTurn(ctx, match, playing, LATE);
		return null;
	}
});

/**
 * Turns whose timer is gone, which happens after going back to a backup, or when it failed. Returns
 * whether there are more.
 */
export async function endLateTurns(ctx: MutationCtx): Promise<boolean> {
	if (!isRunning((await readSwitch(ctx)).state)) return false;
	const late = await ctx.db
		.query('matchGames')
		.withIndex('by_until', (q) => q.gt('until', 0).lt('until', Date.now()))
		.take(BATCH);
	let ended = 0;
	for (const playing of late) {
		// It runs at any moment, and knows better than this check whether the backend was away
		if (await isWaiting(ctx, playing.timer)) continue;
		const match = (await ctx.db.get('matches', playing.match))!;
		await endTurn(ctx, match, playing, LATE_CHECK);
		ended++;
	}
	return ended > 0 && late.length === BATCH;
}

async function endTurn(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	playing: Playing,
	late: number
): Promise<void> {
	const { state, resumed } = await readSwitch(ctx);
	// It starts again after the pause, which can take a moment with many Matches
	if (!isRunning(state)) return;
	if (playing.began < resumed || Date.now() - playing.until! > late)
		return startAgain(ctx, match, playing);
	const step = playMove(playing.game, playing.game.toPlay[0], { type: 'time up' }, []);
	await take(ctx, match, playing, step!);
}

/** The same Turn, with its full time */
async function startAgain(
	ctx: MutationCtx,
	match: Doc<'matches'>,
	playing: Playing
): Promise<void> {
	await stopTimer(ctx, playing.timer);
	const clock = await startClock(ctx, match);
	await ctx.db.patch('matchGames', playing._id, clock);
	await tellTurn(ctx, match, playing.game.toPlay[0], clock.until, false);
}

/** After a pause, every running Turn starts again. */
export const resume = internalMutation({
	args: { cursor: v.union(v.string(), v.null()) },
	returns: v.null(),
	handler: async (ctx, { cursor }) => {
		const { state, resumed } = await readSwitch(ctx);
		if (!isRunning(state)) return null;
		const running = await ctx.db
			.query('matches')
			.withIndex('by_state_until', (q) => q.eq('state', 'running'))
			.paginate({ cursor, numItems: BATCH });
		for (const match of running.page) {
			const playing = (await findGame(ctx, match._id))!;
			if (playing.began < resumed) await startAgain(ctx, match, playing);
		}
		if (!running.isDone)
			await ctx.scheduler.runAfter(0, internal.turns.resume, { cursor: running.continueCursor });
		return null;
	}
});

/** Timers do not come along when a backup is restored. */
export async function stopTimer(ctx: MutationCtx, timer: Id<'_scheduled_functions'>) {
	if (await isWaiting(ctx, timer)) await ctx.scheduler.cancel(timer);
}

const isWaiting = async (ctx: QueryCtx, timer: Id<'_scheduled_functions'>) =>
	(await ctx.db.system.get('_scheduled_functions', timer))?.state.kind === 'pending';

/** Any Match with this code. While Matches are closed, it is as if there were none. */
export async function findMatch(ctx: QueryCtx, code: string): Promise<Doc<'matches'> | null> {
	if ((await readSwitch(ctx)).state === 'closed') return null;
	return ctx.db
		.query('matches')
		.withIndex('by_code', (q) => q.eq('code', code))
		.unique();
}

/** The number of a player in a Match, or -1 */
export const seatOf = ({ players }: Doc<'matches'>, player: Id<'players'> | null) =>
	player ? players.findIndex((other) => other.player === player) : -1;

/** Null for everyone who is not in the Match */
async function findMine(ctx: QueryCtx, code: string) {
	const player = await getAuthUserId<'players'>(ctx);
	const match = player && (await findMatch(ctx, code));
	const seat = match ? seatOf(match, player) : -1;
	return match && seat >= 0 ? { match, seat, player } : null;
}

/** The board of a Match that the player is or was in. Nobody goes on with one that was closed. */
async function findMyGame(ctx: QueryCtx, code: string): Promise<Playing | null> {
	const mine = await findMine(ctx, code);
	return mine && mine.match.state !== 'closed' ? findGame(ctx, mine.match._id) : null;
}

async function mustBeIn(ctx: QueryCtx, code: string) {
	await signedInPlayer(ctx);
	const mine = await findMine(ctx, code);
	if (!mine) throw new ConvexError('NOT_IN_MATCH');
	return mine;
}

export const findPlace = (ctx: QueryCtx, match: Id<'matches'>, player: Id<'players'>) =>
	ctx.db
		.query('matchPlaces')
		.withIndex('by_match_player', (q) => q.eq('match', match).eq('player', player))
		.unique();

const findMarks = (ctx: QueryCtx, match: Id<'matches'>, player: Id<'players'>) =>
	ctx.db
		.query('matchMarks')
		.withIndex('by_match_player', (q) => q.eq('match', match).eq('player', player))
		.unique();

async function historyOf(ctx: QueryCtx, { match, order }: Playing) {
	const steps = await ctx.db
		.query('matchSteps')
		.withIndex('by_match_number', (q) => q.eq('match', match))
		.collect();
	return { order, steps: steps.map(({ step }) => step) };
}

/** The Turn that came after this many Steps */
export async function turnAfter(
	ctx: QueryCtx,
	match: Id<'matches'>,
	steps: number
): Promise<number> {
	if (!steps) return 1;
	const last = await ctx.db
		.query('matchSteps')
		.withIndex('by_match_number', (q) => q.eq('match', match).eq('number', steps - 1))
		.unique();
	return last!.step.next.turn;
}

export const findGame = (ctx: QueryCtx, match: Id<'matches'>) =>
	ctx.db
		.query('matchGames')
		.withIndex('by_match', (q) => q.eq('match', match))
		.unique();

const findSolution = (ctx: QueryCtx, match: Id<'matches'>) =>
	ctx.db
		.query('matchSolutions')
		.withIndex('by_match', (q) => q.eq('match', match))
		.unique();
