// The ranking of players on each Level. Every change to a Result goes through here, so that the lists,
// the places and the number of players can never disagree.
import { TableAggregate } from '@convex-dev/aggregate';
import { getAuthUserId } from '@convex-dev/auth/server';
import { v, type Infer } from 'convex/values';
import { placesOf, ranking } from '../lib/rules/result.ts';
import { components, internal } from './_generated/api';
import type { DataModel, Doc, Id } from './_generated/dataModel';
import { internalMutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { changePoints, showPoints } from './monthlyRanking';
import { vResult } from './schema';
import { changeXp, playerLevelOf } from './xp';

/** How many players a list shows */
const TOP = 50;
/** How many Results of a player change in one step */
const BATCH = 100;

/** Counts the public Results on each Level, so that nobody's place needs the whole list */
const places = new TableAggregate<{
	Namespace: string;
	Key: number[];
	DataModel: DataModel;
	TableName: 'results';
}>(components.aggregate, {
	name: 'leaderboards',
	namespace: ({ level }) => level,
	sortKey: ({ ranking }) => ranking,
	sumValue: ({ time }) => time
});

const vRow = v.object({
	/** Players with the same Stars, time and Mistakes share a place */
	place: v.number(),
	nickname: v.string(),
	/** Their Player Level. Null in a row that nobody else can see. */
	playerLevel: v.union(v.number(), v.null()),
	time: v.number(),
	mistakes: v.number()
});
/** The Nickname is null when nobody else can see this row */
const vMine = vRow.omit('nickname').extend({ nickname: v.union(v.string(), v.null()) });

/** The Leaderboard of a Level, which anyone can see. */
export const list = query({
	args: {
		level: v.string(),
		/** What the player has on their device. The Result in the account counts when there is one. */
		mine: v.optional(v.object({ time: v.number(), mistakes: v.number() }))
	},
	returns: v.object({
		rows: v.array(vRow),
		/** How many players are on it, also below the last row */
		players: v.number(),
		mine: v.union(vMine, v.null())
	}),
	handler: async (ctx, { level, mine }) => {
		const [best, count, own] = await Promise.all([
			ctx.db
				.query('results')
				.withIndex('by_level_isPublic_ranking', (q) => q.eq('level', level).eq('isPublic', true))
				.take(TOP),
			places.count(ctx, { namespace: level }),
			findMine(ctx, level)
		]);
		const players = await Promise.all(best.map(({ player }) => ctx.db.get('players', player)));

		const rows: Infer<typeof vRow>[] = [];
		const order = placesOf(best);
		for (const [i, { time, mistakes }] of best.entries()) {
			// Somebody who has just hidden is still here for a moment
			const nickname = players[i]?.nickname;
			const playerLevel = playerLevelOf(players[i]);
			if (nickname) rows.push({ place: order[i], nickname, playerLevel, time, mistakes });
		}
		const counts = own ?? mine;
		const me = own && (await ctx.db.get('players', own.player));
		return {
			rows,
			players: count,
			mine: counts
				? {
						place: await findPlace(ctx, level, ranking(counts)),
						nickname: me?.nickname ?? null,
						playerLevel: playerLevelOf(me),
						time: counts.time,
						mistakes: counts.mistakes
					}
				: null
		};
	}
});

/** How everyone did on a Level. Counts the same players as its Leaderboard. */
export async function summarize(ctx: QueryCtx, level: string) {
	const [stars] = ranking({ time: 0, mistakes: 0 });
	const [players, perfect, time, fastest] = await Promise.all([
		places.count(ctx, { namespace: level }),
		places.count(ctx, {
			namespace: level,
			bounds: {
				lower: { key: [stars], inclusive: true },
				upper: { key: [stars + 1], inclusive: false }
			}
		}),
		places.sum(ctx, { namespace: level }),
		ctx.db
			.query('results')
			.withIndex('by_level_isPublic_time', (q) => q.eq('level', level).eq('isPublic', true))
			.first()
	]);
	return {
		players,
		perfect,
		fastest: fastest?.time ?? null,
		average: players ? time / players : null
	};
}

/** Null for a hidden player, and without a Result */
export async function findMyPlace(ctx: QueryCtx, level: string): Promise<number | null> {
	const own = await findMine(ctx, level);
	return own?.isPublic ? findPlace(ctx, level, own.ranking) : null;
}

async function findMine(ctx: QueryCtx, level: string): Promise<Doc<'results'> | null> {
	const player = await getAuthUserId<'players'>(ctx);
	return player && findResult(ctx, player, level);
}

/** Null for a hidden player */
async function findNickname(ctx: QueryCtx, player: Id<'players'>): Promise<string | null> {
	return (await ctx.db.get('players', player))?.nickname ?? null;
}

const findPlace = async (ctx: QueryCtx, level: string, key: number[]) =>
	1 + (await places.count(ctx, { namespace: level, bounds: { upper: { key, inclusive: false } } }));

export const findResult = (ctx: QueryCtx, player: Id<'players'>, level: string) =>
	ctx.db
		.query('results')
		.withIndex('by_player_level', (q) => q.eq('player', player).eq('level', level))
		.unique();

/** Whoever calls this has checked the Result, and that it is the first one of the player */
export async function addResult(
	ctx: MutationCtx,
	result: Infer<typeof vResult> & { player: Id<'players'> }
): Promise<void> {
	await changeXp(ctx, result, 'add');
	const isPublic = (await findNickname(ctx, result.player)) !== null;
	const row = { ...result, ranking: ranking(result), isPublic };
	const id = await ctx.db.insert('results', row);
	if (isPublic) await places.insert(ctx, (await ctx.db.get('results', id))!);
	await changePoints(ctx, result, 'add', isPublic);
}

export async function removeResult(ctx: MutationCtx, result: Doc<'results'>): Promise<void> {
	await changeXp(ctx, result, 'remove');
	await ctx.db.delete('results', result._id);
	if (result.isPublic) await places.delete(ctx, result);
	await changePoints(ctx, result, 'remove', result.isPublic);
}

/**
 * Puts a player on the Leaderboards and the Monthly Ranking, or takes them off, depending on their
 * Nickname.
 * When there are very many, the rest follows within moments.
 */
export async function followNickname(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	const isPublic = (await findNickname(ctx, player)) !== null;
	await showPoints(ctx, player, isPublic);
	const results = await ctx.db
		.query('results')
		.withIndex('by_player_isPublic', (q) => q.eq('player', player).eq('isPublic', !isPublic))
		.take(BATCH);
	for (const result of results) {
		await ctx.db.patch('results', result._id, { isPublic });
		if (isPublic) await places.insert(ctx, result);
		else await places.delete(ctx, result);
	}
	if (results.length === BATCH)
		await ctx.scheduler.runAfter(0, internal.leaderboards.followMore, { player });
}

export const followMore = internalMutation({
	args: { player: v.id('players') },
	returns: v.null(),
	handler: async (ctx, { player }) => {
		await followNickname(ctx, player);
		return null;
	}
});
