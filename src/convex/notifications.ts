// Messages for players who have the game closed: that it is their Turn, or that there is something to see.
// A message comes only when it is still true, and never while the player is looking at the Match. So
// everything goes through `check`, a few seconds after it happened.
import { v, type Infer } from 'convex/values';
import { isQuick, matchPath, MOST_AT_ONCE } from '../lib/rules/matchSettings.ts';
import { listOf, nameOf } from '../lib/rules/names.ts';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import {
	internalAction,
	internalMutation,
	mutation,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { countAnswer, devicesOf } from './devices';
import { isRunning, readSwitch } from './matchSwitch';
import { signedInPlayer } from './signedIn';
import { findGame, findMatch, findPlace, seatOf } from './turns';
import { push, type Message } from './webPush';

const SECOND = 1000;
const HOUR = 60 * 60 * SECOND;
const DAY = 24 * HOUR;

/** Within this time, an open page says that the player has seen it */
const WAIT = 5 * SECOND;
/** The last move can come in a Recap, and the end only after it */
const WAIT_FOR_END = 15 * SECOND;
/** How long before the end of a Turn the reminder comes */
const REMINDER = 3 * HOUR;
/** How long before an Invite closes its Creator hears about it */
const CLOSING = DAY;
/** After this many without opening the game, only reminders still come */
const MOST_UNANSWERED = 3;
/** Waiting times before trying again, when a company has a problem */
const AGAIN = [30 * SECOND, 5 * 60 * SECOND];

const vNotice = v.object({
	match: v.id('matches'),
	player: v.id('players'),
	about: v.union(
		/** It is their Turn. */
		v.literal('turn'),
		/** Their Turn ends soon. */
		v.literal('reminder'),
		/** The Match is over. */
		v.literal('over'),
		/** Somebody wants to play again. */
		v.literal('again'),
		/** For the Creator: somebody has joined. */
		v.literal('joined'),
		/** For the Creator: the Invite closes soon, and others are waiting. */
		v.literal('closing')
	),
	/** When it happened. Whoever has looked at the Match since then knows it. */
	since: v.number(),
	/** The end of that Turn, because the next one needs its own message */
	until: v.optional(v.number()),
	/** Who has joined */
	by: v.optional(v.id('players'))
});
type Notice = Infer<typeof vNotice>;

const vMessage = v.object({
	web_push: v.literal(8030),
	app_badge: v.string(),
	notification: v.object({
		title: v.string(),
		body: v.string(),
		navigate: v.string(),
		tag: v.string()
	})
});

/** Nothing happens for players without notifications. */
async function tell(ctx: MutationCtx, notice: Omit<Notice, 'since'>, wait = WAIT): Promise<void> {
	if (!(await devicesOf(ctx, notice.player)).length) return;
	const args = { notice: { ...notice, since: Date.now() } };
	await ctx.scheduler.runAfter(wait, internal.notifications.check, args);
}

/** Also for players without notifications, because they can turn them on until then */
async function tellAt(ctx: MutationCtx, since: number, notice: Omit<Notice, 'since'>) {
	const args = { notice: { ...notice, since } };
	await ctx.scheduler.runAt(since + WAIT, internal.notifications.check, args);
}

/** A Turn has begun. `until` is its end. */
export async function tellTurn(
	ctx: MutationCtx,
	{ _id: match, players, settings }: Doc<'matches'>,
	seat: number,
	until: number,
	isNew = true
): Promise<void> {
	const { player } = players[seat];
	if (!player) return;
	if (isNew) await tell(ctx, { match, player, about: 'turn', until });
	if (!isQuick(settings))
		await tellAt(ctx, until - REMINDER, { match, player, about: 'reminder', until });
}

/** Everyone but those who left on purpose */
export async function tellEnd(ctx: MutationCtx, match: Doc<'matches'>): Promise<void> {
	const { players } = (await findGame(ctx, match._id))!.game;
	for (const [seat, { player }] of match.players.entries())
		if (player && players[seat].out?.why !== 'left')
			await tell(ctx, { match: match._id, player, about: 'over' }, WAIT_FOR_END);
}

/** The players of `match`, which is over. In a quick one, everybody is still there. */
export async function tellAgain(
	ctx: MutationCtx,
	{ _id: match, settings }: Doc<'matches'>,
	player: Id<'players'>
): Promise<void> {
	if (!isQuick(settings)) await tell(ctx, { match, player, about: 'again' });
}

/** For the Creator, before the start of a slow Match */
export async function tellJoined(
	ctx: MutationCtx,
	{ _id: match, players, settings }: Doc<'matches'>,
	by: Id<'players'>
): Promise<void> {
	const player = players[0].player!;
	if (!isQuick(settings)) await tell(ctx, { match, player, about: 'joined', by });
}

export async function tellClosing(
	ctx: MutationCtx,
	{ _id: match, players, settings, until }: Doc<'matches'>
): Promise<void> {
	if (isQuick(settings)) return;
	await tellAt(ctx, until! - CLOSING, { match, player: players[0].player!, about: 'closing' });
}

/** The page of a Match is on the screen. Returns whether the player gets notifications on any device. */
export const looked = mutation({
	args: { code: v.string() },
	returns: v.boolean(),
	handler: async (ctx, { code }) => {
		const player = await signedInPlayer(ctx);
		const match = await findMatch(ctx, code);
		const place = match && (await findPlace(ctx, match._id, player));
		return !!place && noteLook(ctx, place);
	}
});

/** Saves nothing for players without notifications, and returns whether they get any. */
export async function noteLook(ctx: MutationCtx, place: Doc<'matchPlaces'>): Promise<boolean> {
	const isNotified = await countAnswer(ctx, place.player);
	if (isNotified) await ctx.db.patch('matchPlaces', place._id, { lookedAt: Date.now() });
	return isNotified;
}

/** Counts on all devices of the player */
export const mute = mutation({
	args: { code: v.string(), isMuted: v.boolean() },
	returns: v.null(),
	handler: async (ctx, { code, isMuted }) => {
		const player = await signedInPlayer(ctx);
		const match = await findMatch(ctx, code);
		const place = match && (await findPlace(ctx, match._id, player));
		if (place) await ctx.db.patch('matchPlaces', place._id, { isMuted });
		return null;
	}
});

/** Looks once more whether the player still has to know it, and then sends it. */
export const check = internalMutation({
	args: {
		notice: vNotice,
		/** Those where it did not work before */
		again: v.optional(v.object({ devices: v.array(v.id('devices')), tries: v.number() }))
	},
	returns: v.null(),
	handler: async (ctx, { notice, again }) => {
		const { player, about, since } = notice;
		const all = await devicesOf(ctx, player);
		const devices = again ? all.filter(({ _id }) => again.devices.includes(_id)) : all;
		if (!devices.length || !isRunning((await readSwitch(ctx)).state)) return null;
		const place = await findPlace(ctx, notice.match, player);
		if (!place || place.isMuted || (place.lookedAt ?? 0) >= since) return null;
		const match = await ctx.db.get('matches', notice.match);
		const news = match && (await describe(ctx, match, place, notice));
		if (!news) return null;

		const turns = await countTurns(ctx, player);
		const messages = [];
		for (const { _id: device, site, unanswered } of devices) {
			const count = unanswered + (again ? 0 : 1);
			const isReminder = about === 'reminder';
			if (!isReminder && count > MOST_UNANSWERED) continue;
			const isLast = !isReminder && count === MOST_UNANSWERED && turns > 1;
			const { title, body, path } = isLast ? sumUp(turns) : news;
			if (!isReminder && !again) await ctx.db.patch('devices', device, { unanswered: count });
			// The id says nothing to anyone else, and it is the same for everything about this Match
			const tag = isLast ? device : place._id;
			messages.push({ device, message: write(title, body, site + path, tag, turns) });
		}
		if (messages.length) {
			const args = { messages, until: news.until, notice, tries: again?.tries ?? 0 };
			await ctx.scheduler.runAfter(0, internal.notifications.send, args);
		}
		if (about === 'joined') await ctx.db.patch('matchPlaces', place._id, { toldAt: Date.now() });
		return null;
	}
});

interface News {
	title: string;
	body: string;
	/** What a tap opens */
	path: string;
	/** For how long it is true */
	until: number;
}

/** What the player has to know, or null when it is not true any more. Never a Score, or who won. */
async function describe(
	ctx: QueryCtx,
	match: Doc<'matches'>,
	place: Doc<'matchPlaces'>,
	{ about, until, by, since }: Notice
): Promise<News | null> {
	const { code, state, settings, players } = match;
	const size = `${settings.size}×${settings.size}`;
	const path = matchPath(code);
	const seat = seatOf(match, place.player);
	if (seat < 0) return null;
	const others = await namesOf(
		ctx,
		players.filter((_, i) => i !== seat)
	);
	const withOthers = `${size} with ${listOf(others, 3)}`;

	if (about === 'turn' || about === 'reminder') {
		const playing = state === 'running' ? await findGame(ctx, match._id) : null;
		if (playing?.until !== until || playing?.game.toPlay[0] !== seat) return null;
		const text = { path, until: until! };
		if (about === 'reminder')
			return {
				...text,
				title: 'Less than 3 hours left',
				body: `It is your Turn in the ${withOthers}`
			};
		const warning = 'Miss this one too and you are out. ';
		const { missedLast } = playing.game.players[seat];
		return { ...text, title: 'Your Turn', body: `${missedLast ? warning : ''}${withOthers}` };
	}
	if (about === 'over') {
		if (state !== 'over' || place.hasSeenEnd) return null;
		const body = `See how it ended: ${withOthers}`;
		return { title: 'The Match is over', body, path, until: match.until! };
	}
	if (about === 'again') {
		const next = match.next && (await ctx.db.get('matches', match.next));
		if (next?.state !== 'invite' || place.saysNo || seatOf(next, place.player) >= 0) return null;
		const [creator] = await namesOf(ctx, next.players);
		const title = `${creator} wants to play again`;
		return { title, body: 'Are you in?', path: matchPath(next.code), until: next.until! };
	}

	// Both are for the Creator
	if (state !== 'invite' || !others.length) return null;
	const text = { path, until: match.until! };
	if (about === 'joined') {
		const joined = players.find(({ player }) => player === by);
		// Only the first one since the Creator last looked
		if (!joined || (place.toldAt ?? 0) > (place.lookedAt ?? 0)) return null;
		const [name] = await namesOf(ctx, [joined]);
		return { ...text, title: `${name} has joined`, body: 'You can start the Match' };
	}
	const are = others.length === 1 ? 'is' : 'are';
	const body = `${listOf(others, 3)} ${are} waiting for you to start`;
	return { ...text, title: 'Your Invite closes soon', body, until: since + CLOSING };
}

/** The last message before it gets quiet */
const sumUp = (turns: number) => ({
	title: `Your Turn in ${turns} Matches`,
	body: 'Until you open the game, only reminders follow',
	path: '/match'
});

const write = (
	title: string,
	body: string,
	navigate: string,
	tag: string,
	turns: number
): Required<Message> => ({
	web_push: 8030,
	app_badge: `${turns}`,
	notification: { title, body, navigate, tag }
});

const namesOf = (ctx: QueryCtx, players: Doc<'matches'>['players']) =>
	Promise.all(
		players.map(async ({ player }) => {
			const known = player && (await ctx.db.get('players', player));
			return nameOf({ nickname: known?.nickname ?? null, isDeleted: !known });
		})
	);

/** In how many Matches it is their Turn */
const countTurns = async (ctx: QueryCtx, player: Id<'players'>) =>
	(
		await ctx.db
			.query('matchPlaces')
			.withIndex('by_player_hasTurn', (q) => q.eq('player', player).eq('hasTurn', true))
			.take(MOST_AT_ONCE)
	).length;

/** Right after turning them on. If it does not come, the player knows that something is in the way. */
export const welcome = internalMutation({
	args: { device: v.id('devices') },
	returns: v.null(),
	handler: async (ctx, { device }) => {
		const known = await ctx.db.get('devices', device);
		if (!known) return null;
		const turns = await countTurns(ctx, known.player);
		const body = 'You get one when it is your Turn';
		const message = write('Notifications are on', body, `${known.site}/match`, device, turns);
		const args = { messages: [{ device, message }], until: Date.now() + HOUR, tries: 0 };
		await ctx.scheduler.runAfter(0, internal.notifications.send, args);
		return null;
	}
});

export const send = internalAction({
	args: {
		messages: v.array(v.object({ device: v.id('devices'), message: vMessage })),
		until: v.number(),
		/** To look again before the next try. Without it there is only one. */
		notice: v.optional(vNotice),
		tries: v.number()
	},
	returns: v.null(),
	handler: async (ctx, { messages, until, notice, tries }): Promise<null> => {
		const seconds = (until - Date.now()) / SECOND;
		if (seconds <= 0) return null;
		const devices = messages.map(({ device }) => device);
		const addresses = await ctx.runQuery(internal.devices.addresses, { devices });
		const answers = await Promise.all(
			addresses.map(async (address) => {
				const { device, message } = messages.find(({ device }) => device === address.device)!;
				// The companies allow 32 characters
				const topic = message.notification.tag.slice(0, 32);
				return { device, answer: await push(address, message, { seconds, topic }) };
			})
		);
		const those = (wanted: string) =>
			answers.flatMap(({ device, answer }) => (answer === wanted ? device : []));
		const gone = those('gone');
		if (gone.length) await ctx.runMutation(internal.devices.forget, { devices: gone });
		const failed = those('failed');
		if (failed.length && notice && tries < AGAIN.length) {
			const again = { devices: failed, tries: tries + 1 };
			await ctx.scheduler.runAfter(AGAIN[tries], internal.notifications.check, { notice, again });
		}
		return null;
	}
});
