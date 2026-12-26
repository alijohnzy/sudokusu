// The ranking of players by their Points in a month. The Points change in the same step as the Results
// that they come from, so only leaderboards.ts changes them.
import { TableAggregate } from '@convex-dev/aggregate';
import { getAuthUserId } from '@convex-dev/auth/server';
import { v, type Infer } from 'convex/values';
import { currentDays, readDaily } from '../lib/rules/daily.ts';
import { isWin, monthBefore, monthlyRanking, monthOf, pointsFor } from '../lib/rules/points.ts';
import { placesOf } from '../lib/rules/result.ts';
import { components } from './_generated/api';
import type { DataModel, Doc, Id } from './_generated/dataModel';
import { query, type MutationCtx, type QueryCtx } from './_generated/server';
import type { vResult } from './schema';
import { playerLevelOf } from './xp';

/** How many players a list shows */
const TOP = 50;

/** Counts the public rows of each month, so that nobody's place needs the whole list */
const places = new TableAggregate<{
	Namespace: string;
	Key: number[];
	DataModel: DataModel;
	TableName: 'monthlyPoints';
}>(components.aggregate, {
	name: 'months',
	namespace: ({ month }) => month,
	sortKey: ({ ranking }) => ranking
});

const vRow = v.object({
	/** Players with the same Points and playing time share a place */
	place: v.number(),
	/** Null when nobody else can see this row */
	nickname: v.union(v.string(), v.null()),
	/** Their Player Level. Null when nobody else can see this row. */
	playerLevel: v.union(v.number(), v.null()),
	points: v.number(),
	games: v.number(),
	/** How many of the games have three or four Stars */
	wins: v.number(),
	/** How many days it is now. Null for a month that is over. */
	streak: v.union(v.number(), v.null())
});

export const vMonth = v.object({
	month: v.string(),
	rows: v.array(vRow),
	/** How many players are on it, also below the last row */
	players: v.number(),
	mine: v.union(vRow, v.null())
});

/** Null until there are Daily Levels */
export const list = query({
	args: {},
	returns: v.union(v.object({ thisMonth: vMonth, lastMonth: vMonth }), v.null()),
	handler: async (ctx) => {
		const newest = await ctx.db
			.query('dailyLevels')
			.withIndex('by_isOpen_day_size', (q) => q.eq('isOpen', true))
			.order('desc')
			.first();
		if (!newest) return null;
		const month = monthOf(newest.day);
		return {
			thisMonth: await readMonth(ctx, month, newest.day),
			lastMonth: await readMonth(ctx, monthBefore(month), newest.day)
		};
	}
});

/** Queries must not read the clock, so whoever calls this knows which day it is. */
export async function readMonth(
	ctx: QueryCtx,
	month: string,
	today: string,
	top = TOP
): Promise<Infer<typeof vMonth>> {
	const me = await getAuthUserId<'players'>(ctx);
	const [best, players, own] = await Promise.all([
		ctx.db
			.query('monthlyPoints')
			.withIndex('by_month_isPublic_ranking', (q) => q.eq('month', month).eq('isPublic', true))
			.take(top),
		places.count(ctx, { namespace: month }),
		me && findMonth(ctx, me, month)
	]);
	const row = async (total: Doc<'monthlyPoints'>, place: number) => {
		const player = await ctx.db.get('players', total.player);
		const { points, games, wins } = total;
		const isOver = month !== monthOf(today);
		const streak = isOver ? null : currentDays(player?.streak ?? null, today);
		const nickname = player?.nickname ?? null;
		return { place, nickname, playerLevel: playerLevelOf(player), points, games, wins, streak };
	};
	const order = placesOf(best);
	return {
		month,
		rows: await Promise.all(best.map((total, i) => row(total, order[i]))),
		players,
		mine: own && (await row(own, await findPlace(ctx, own)))
	};
}

const findPlace = async (ctx: QueryCtx, { month, ranking }: Doc<'monthlyPoints'>) =>
	1 +
	(await places.count(ctx, {
		namespace: month,
		bounds: { upper: { key: ranking, inclusive: false } }
	}));

const findMonth = (ctx: QueryCtx, player: Id<'players'>, month: string) =>
	ctx.db
		.query('monthlyPoints')
		.withIndex('by_player_month', (q) => q.eq('player', player).eq('month', month))
		.unique();

/** Adds a Result to the month of its Daily Level, or takes it away. Others earn no Points. */
export async function changePoints(
	ctx: MutationCtx,
	{ player, level, time, mistakes }: Infer<typeof vResult> & { player: Id<'players'> },
	change: 'add' | 'remove',
	isPublic: boolean
): Promise<void> {
	const daily = readDaily(level);
	if (!daily) return;
	const month = monthOf(daily.day);
	const known = await findMonth(ctx, player, month);
	// The account is being deleted, and its months went first
	if (!known && change === 'remove') return;

	const sign = change === 'add' ? 1 : -1;
	const games = (known?.games ?? 0) + sign;
	if (known && !games) return removeMonth(ctx, known);
	const points = (known?.points ?? 0) + sign * pointsFor(daily.size, mistakes);
	const totals = {
		points,
		// In whole tenths, because the sum of 0.1 and 0.2 is not quite 0.3
		time: Math.round(10 * ((known?.time ?? 0) + sign * time)) / 10,
		games,
		wins: (known?.wins ?? 0) + sign * Number(isWin(mistakes))
	};
	const news = { ...totals, ranking: monthlyRanking(totals) };
	if (known) await ctx.db.patch('monthlyPoints', known._id, news);
	const id =
		known?._id ?? (await ctx.db.insert('monthlyPoints', { player, month, ...news, isPublic }));
	const total = (await ctx.db.get('monthlyPoints', id))!;
	if (!total.isPublic) return;
	if (known) await places.replace(ctx, known, total);
	else await places.insert(ctx, total);
}

async function removeMonth(ctx: MutationCtx, total: Doc<'monthlyPoints'>): Promise<void> {
	await ctx.db.delete('monthlyPoints', total._id);
	if (total.isPublic) await places.delete(ctx, total);
}

/** A player has only one for each month, so these all go in one step. */
const allOf = (ctx: QueryCtx, player: Id<'players'>) =>
	ctx.db
		.query('monthlyPoints')
		.withIndex('by_player_month', (q) => q.eq('player', player))
		.collect();

export async function removeAllPoints(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	for (const total of await allOf(ctx, player)) await removeMonth(ctx, total);
}

/** Puts the player on the lists, or takes them off. */
export async function showPoints(
	ctx: MutationCtx,
	player: Id<'players'>,
	isPublic: boolean
): Promise<void> {
	for (const total of await allOf(ctx, player)) {
		if (total.isPublic === isPublic) continue;
		await ctx.db.patch('monthlyPoints', total._id, { isPublic });
		if (isPublic) await places.insert(ctx, total);
		else await places.delete(ctx, total);
	}
}
