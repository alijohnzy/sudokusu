import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { getAuthUserId } from '@convex-dev/auth/server';
import { v, type Infer } from 'convex/values';
import { dayOf } from '../lib/rules/daily.ts';
import { nicknameKey, nicknameProblem, tidyNickname } from '../lib/rules/nickname.ts';
import { monthOf } from '../lib/rules/points.ts';
import { components, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
	internalMutation,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { hasBlockedWord } from './blockedWords';
import { countAnswer, forgetDevices, isNotified } from './devices';
import { followNickname, removeResult } from './leaderboards';
import { forgetLimits, limits } from './limits';
import { forgetInMatches, leaveAll } from './matches';
import { removeAllPoints } from './monthlyRanking';
import { forgetQuests } from './quests';
import { vStreak } from './schema';
import { signedInPlayer } from './signedIn';
import { readXp } from './xp';

/** An account goes away when nobody has used it for this long */
const KEPT_YEARS = 3;

const vNickname = v.union(v.string(), v.null());
const vNicknameProblem = v.union(
	v.literal('LENGTH'),
	v.literal('CHARACTERS'),
	v.literal('BLOCKED'),
	v.literal('TAKEN'),
	v.literal('TOO_MANY')
);
export type NicknameProblem = Infer<typeof vNicknameProblem>;

/** The game asks Google only for the account number, and the profile is never saved. */
export const createFromGoogle = internalMutation({
	args: { method: v.object({ name: v.literal('google'), profile: vGoogleProfile }) },
	returns: v.id('players'),
	handler: (ctx) => addPlayer(ctx)
});

export const addPlayer = (ctx: MutationCtx) =>
	ctx.db.insert('players', { lastVisit: thisMonth(), xp: 0 });

const thisMonth = () => monthOf(dayOf(Date.now()));

/** What the game shows to the player themselves. Null when nobody is signed in. */
export const me = query({
	args: {},
	returns: v.union(
		v.object({
			nickname: v.optional(vNickname),
			streak: v.optional(vStreak),
			xp: v.number(),
			/** On any device. Only then a page has to say what the player sees there. */
			isNotified: v.boolean()
		}),
		v.null()
	),
	handler: async (ctx) => {
		const id = await getAuthUserId<'players'>(ctx);
		const player = id && (await ctx.db.get('players', id));
		if (!player) return null;
		const { nickname, streak } = player;
		const xp = await readXp(ctx, player);
		return { nickname, streak, xp, isNotified: await isNotified(ctx, player._id) };
	}
});

/** For a device that is signed out, and does not know why. Anyone may ask. */
export const find = query({
	args: { player: v.string() },
	returns: v.union(
		v.literal('HERE'),
		/** By the player or the owner */
		v.literal('DELETED'),
		/** Removed because nobody had used it for years */
		v.literal('GONE')
	),
	handler: async (ctx, args) => {
		const player = ctx.db.normalizeId('players', args.player);
		if (!player) return 'GONE';
		if (await ctx.db.get('players', player)) return 'HERE';
		const deleted = await ctx.db
			.query('deletedPlayers')
			.withIndex('by_player', (q) => q.eq('player', player))
			.first();
		return deleted ? 'DELETED' : 'GONE';
	}
});

/** The game calls this when a signed-in player opens it. Returns the time on the server. */
export const visit = mutation({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		const id = await signedInPlayer(ctx);
		const player = await ctx.db.get('players', id);
		if (player && player.lastVisit !== thisMonth())
			await ctx.db.patch('players', id, { lastVisit: thisMonth() });
		if (player) await countAnswer(ctx, player._id);
		return Date.now();
	}
});

/** One after the other. A month only counts once it is over, so nobody loses a day. */
export const removeUnused = internalMutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const [year, month] = thisMonth().split('-');
		const oldest = `${Number(year) - KEPT_YEARS}-${month}`;
		const unused = await ctx.db
			.query('players')
			.withIndex('by_lastVisit', (q) => q.lt('lastVisit', oldest))
			.first();
		if (!unused) return null;
		await removePlayer(ctx, unused._id);
		await ctx.scheduler.runAfter(0, internal.players.removeUnused, {});
		return null;
	}
});

/** Null hides the player. Returns what is wrong with the Nickname, or null once the player has it. */
export const setNickname = mutation({
	args: { nickname: vNickname },
	returns: v.union(vNicknameProblem, v.null()),
	handler: async (ctx, args) => {
		const player = await signedInPlayer(ctx);
		if (args.nickname === null) {
			await saveNickname(ctx, player, null);
			return null;
		}

		const nickname = tidyNickname(args.nickname);
		const problem = nicknameProblem(nickname);
		if (problem) return problem;
		if (hasBlockedWord(nickname)) return 'BLOCKED';
		const known = await findByNickname(ctx, nickname);
		if (known && known._id !== player) return 'TAKEN';
		if (known?.nickname === nickname) return null;
		const { ok } = await limits.limit(ctx, 'changeNickname', { key: player });
		if (!ok) return 'TOO_MANY';
		await saveNickname(ctx, player, nickname);
		return null;
	}
});

/** Removes everything of the player at once, and signs out all their devices. */
export const deleteAccount = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		await deletePlayer(ctx, await signedInPlayer(ctx));
		return null;
	}
});

export const findByNickname = (ctx: QueryCtx, nickname: string) =>
	ctx.db
		.query('players')
		.withIndex('by_nicknameKey', (q) => q.eq('nicknameKey', nicknameKey(nickname)))
		.unique();

/** Whoever calls this has checked that the Nickname is free */
export async function saveNickname(
	ctx: MutationCtx,
	player: Id<'players'>,
	nickname: string | null
): Promise<void> {
	await ctx.db.patch('players', player, {
		nickname,
		nicknameKey: nickname === null ? undefined : nicknameKey(nickname)
	});
	await followNickname(ctx, player);
}

/** The devices of the player find out, and remove everything too. */
export async function deletePlayer(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	await removePlayer(ctx, player);
	await ctx.db.insert('deletedPlayers', { player });
}

/** Ends every sign-in at once. When there is very much to remove, the rest follows within moments. */
async function removePlayer(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	await leaveAll(ctx, player);
	await ctx.db.delete('players', player);
	await forgetLimits(ctx, player);
	await forgetDevices(ctx, player);
	await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId: player });
	const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: player });
	await ctx.runMutation(components.auth.public.revokeSessions, {
		sessionIds: sessions.map(({ sessionId }) => sessionId)
	});
	await removeAllPoints(ctx, player);
	await forgetQuests(ctx, player);
	await deleteGames(ctx, player);
}

export const deleteMoreGames = internalMutation({
	args: { player: v.id('players') },
	returns: v.null(),
	handler: async (ctx, { player }) => {
		await deleteGames(ctx, player);
		return null;
	}
});

async function deleteGames(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	const BATCH = 100;
	const { db } = ctx;
	const results = await db
		.query('results')
		.withIndex('by_player', (q) => q.eq('player', player))
		.take(BATCH);
	const others = [
		...(await db
			.query('startedLevels')
			.withIndex('by_player_level', (q) => q.eq('player', player))
			.take(BATCH)),
		...(await db
			.query('deviceStatistics')
			.withIndex('by_player_device', (q) => q.eq('player', player))
			.take(BATCH))
	];
	for (const result of results) await removeResult(ctx, result);
	for (const { _id } of others) await db.delete(_id);
	const inMatches = await forgetInMatches(ctx, player, BATCH);
	if (results.length + others.length + inMatches >= BATCH) {
		await ctx.scheduler.runAfter(0, internal.players.deleteMoreGames, { player });
	}
}
