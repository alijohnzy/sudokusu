// The four Levels of every day.
import { v } from 'convex/values';
import { makeBoard, type Cells, type Size } from '../lib/rules/board.ts';
import {
	addDays,
	dailyGivens,
	dailyPath,
	dayOf,
	keptSince,
	readDaily
} from '../lib/rules/daily.ts';
import { dailySymbols } from '../lib/rules/holidays.ts';
import { levelAt, LEVEL_SIZES } from '../lib/rules/level.ts';
import { monthOf } from '../lib/rules/points.ts';
import { internal } from './_generated/api';
import { internalMutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { findMyPlace, summarize } from './leaderboards';
import { readSwitch } from './matchSwitch';
import { readMonth, vMonth } from './monthlyRanking';
import { countOldPlayers } from './xp';

/** For how many days the boards are ready before they are needed */
const AHEAD = 7;
const BATCH = 100;
/** How many players of the Monthly Ranking the start page shows */
const TOP = 3;

const vPlace = v.union(v.number(), v.null());

/** What the start page shows. Null until there are boards. */
export const today = query({
	args: {},
	returns: v.union(
		v.object({
			day: v.string(),
			levels: v.array(
				v.object({
					level: v.string(),
					givens: v.array(v.number()),
					symbols: v.optional(v.string()),
					/** How many finished it, and how many of them without a Mistake */
					players: v.number(),
					perfect: v.number(),
					fastest: v.union(v.number(), v.null()),
					average: v.union(v.number(), v.null()),
					/** Of the player who asks. Null for hidden players, and without a Result. */
					place: vPlace
				})
			),
			yesterday: v.array(v.object({ level: v.string(), place: vPlace })),
			ranking: vMonth,
			/** Whether the start page leads to Matches. In here, because a question of its own costs more. */
			hasMatches: v.boolean()
		}),
		v.null()
	),
	handler: async (ctx) => {
		const open = await ctx.db
			.query('dailyLevels')
			.withIndex('by_isOpen_day_size', (q) => q.eq('isOpen', true))
			.order('desc')
			.take(2 * LEVEL_SIZES.length);
		if (!open.length) return null;

		const { day } = open[0];
		const on = (wanted: string) =>
			open
				.filter(({ day }) => day === wanted)
				.map(({ size, givens, symbols }) => ({
					level: dailyPath(wanted, size as Size),
					givens,
					symbols
				}))
				.reverse();
		return {
			day,
			levels: await Promise.all(
				on(day).map(async ({ level, givens, symbols }) => ({
					level,
					givens,
					symbols,
					...(await summarize(ctx, level)),
					place: await findMyPlace(ctx, level)
				}))
			),
			yesterday: await Promise.all(
				on(addDays(day, -1)).map(async ({ level }) => ({
					level,
					place: await findMyPlace(ctx, level)
				}))
			),
			ranking: await readMonth(ctx, monthOf(day), day, TOP),
			hasMatches: (await readSwitch(ctx)).state !== 'closed'
		};
	}
});

/** A Daily Level, or null when there is none or its day has not started */
export const level = query({
	args: { level: v.string() },
	returns: v.union(
		v.object({ givens: v.array(v.number()), symbols: v.optional(v.string()) }),
		v.null()
	),
	handler: async (ctx, { level }) => {
		const known = readDaily(level) && (await findLevel(ctx, level));
		return known ? { givens: known.givens, symbols: known.symbols ?? undefined } : null;
	}
});

/** Only its Givens, for pages from before there were Symbols */
export const board = query({
	args: { level: v.string() },
	returns: v.union(v.array(v.number()), v.null()),
	handler: async (ctx, { level }) =>
		(readDaily(level) && (await findLevel(ctx, level))?.givens) ?? null
});

interface Level {
	size: Size;
	givens: Cells;
	symbols?: string | null;
	/** Only for a Daily Level */
	day?: string;
}

/** Any Level that can be played now, or null */
export async function findLevel(ctx: QueryCtx, path: string): Promise<Level | null> {
	const daily = readDaily(path);
	if (!daily) return levelAt(path);
	const level = await findBoard(ctx, daily.day, daily.size);
	return level?.isOpen ? { ...daily, givens: level.givens, symbols: level.symbols } : null;
}

const findBoard = (ctx: QueryCtx, day: string, size: Size) =>
	ctx.db
		.query('dailyLevels')
		.withIndex('by_day_size', (q) => q.eq('day', day).eq('size', size))
		.unique();

/** Opens the boards of today, and makes the ones of the next days. Doing it twice changes nothing. */
export const keepUp = internalMutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const today = dayOf(Date.now());
		for (let i = 0; i <= AHEAD; i++) {
			const day = addDays(today, i);
			const isOpen = i === 0;
			for (const size of LEVEL_SIZES) {
				const known = await findBoard(ctx, day, size);
				if (known?.isOpen) continue;
				// A holiday or the way to make boards may be newer than a board that nobody has seen yet
				const symbols = dailySymbols(day, size) ?? undefined;
				const givens = dailyGivens(day, size) ?? known?.givens ?? makeBoard(size).givens;
				if (!known) await ctx.db.insert('dailyLevels', { day, size, givens, symbols, isOpen });
				else if (isOpen || known.symbols !== symbols || String(known.givens) !== String(givens))
					await ctx.db.patch('dailyLevels', known._id, { givens, symbols, isOpen });
			}
		}
		await forgetStartedLevels(ctx, today);
		if (await countOldPlayers(ctx)) await ctx.scheduler.runAfter(0, internal.daily.keepUp, {});
		return null;
	}
});

async function forgetStartedLevels(ctx: MutationCtx, today: string): Promise<void> {
	const old = await ctx.db
		.query('startedLevels')
		.withIndex('by_level', (q) =>
			q.gte('level', '/daily/').lt('level', `/daily/${keptSince(today)}`)
		)
		.take(BATCH);
	for (const { _id } of old) await ctx.db.delete('startedLevels', _id);
	if (old.length === BATCH) await ctx.scheduler.runAfter(0, internal.daily.keepUp, {});
}
