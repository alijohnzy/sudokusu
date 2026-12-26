// The quests of the week: three for everyone, and an extra for those who play Matches. They come from
// the week alone, so only what players did for them is saved.
import { getAuthUserId } from '@convex-dev/auth/server';
import { v } from 'convex/values';
import { addDays, dayOf } from '../lib/rules/daily.ts';
import {
	ALL_QUESTS_XP,
	NOTHING,
	QUEST_XP,
	questsOf,
	weekOf,
	type Counts,
	type Quest
} from '../lib/rules/quests.ts';
import type { Id } from './_generated/dataModel';
import { query, type MutationCtx, type QueryCtx } from './_generated/server';
import { readSwitch } from './matchSwitch';
import { addXp, readDailyResults } from './xp';

const vQuest = v.object({
	id: v.string(),
	text: v.string(),
	goal: v.number(),
	/** How far the player is, up to the goal */
	count: v.number(),
	isDone: v.boolean(),
	xp: v.number()
});

/** Null while signed out, and before there are Daily Levels */
export const mine = query({
	args: {},
	returns: v.union(
		v.object({
			/** The Monday that it began on */
			week: v.string(),
			main: v.array(vQuest),
			/** For finishing all of `main`, on top */
			bonus: v.number(),
			/** Null for as long as nobody can play Matches */
			extra: v.union(vQuest, v.null())
		}),
		v.null()
	),
	handler: async (ctx) => {
		const player = await getAuthUserId<'players'>(ctx);
		// Queries must not read the clock, so the week goes by the newest Daily Level
		const newest = await ctx.db
			.query('dailyLevels')
			.withIndex('by_isOpen_day_size', (q) => q.eq('isOpen', true))
			.order('desc')
			.first();
		if (!player || !newest) return null;
		const week = weekOf(newest.day);
		const { progress, done } = await readProgress(ctx, player, week);
		const show = (quest: Quest) => {
			const { id, text, goal } = quest;
			const isDone = done.includes(id);
			const count = isDone ? goal : Math.min(goal, quest.count(progress));
			return { id, text, goal, count, isDone, xp: QUEST_XP };
		};
		const { main, extra } = questsOf(week);
		const hasMatches = (await readSwitch(ctx)).state !== 'closed';
		return {
			week,
			main: main.map(show),
			bonus: ALL_QUESTS_XP,
			extra: hasMatches ? show(extra) : null
		};
	}
});

/**
 * Gives the XP for every quest that is finished now, and returns how much that was. Has to run whenever a
 * player did something that can count, after it is saved. `news` is what cannot be looked up later.
 */
export async function checkQuests(
	ctx: MutationCtx,
	player: Id<'players'>,
	news: Partial<Counts> = {}
): Promise<number> {
	const week = weekOf(dayOf(Date.now()));
	const { row, progress, done } = await readProgress(ctx, player, week);
	const { counts } = progress;
	for (const key of Object.keys(NOTHING) as (keyof Counts)[]) counts[key] += news[key] ?? 0;

	const { main, extra } = questsOf(week);
	const finished = [...main, extra]
		.filter((quest) => !done.includes(quest.id) && quest.count(progress) >= quest.goal)
		.map(({ id }) => id);
	if (!finished.length && !Object.values(news).some(Boolean)) return 0;

	const now = { week, counts, done: [...done, ...finished] };
	if (row) await ctx.db.patch('quests', row._id, now);
	else await ctx.db.insert('quests', { player, ...now });

	const hasAll = (ids: string[]) => main.every(({ id }) => ids.includes(id));
	const bonus = hasAll(now.done) && !hasAll(done) ? ALL_QUESTS_XP : 0;
	const xp = finished.length * QUEST_XP + bonus;
	if (xp) await addXp(ctx, player, xp);
	return xp;
}

/** What the player did in that week, and the ids of the quests that have given their XP */
async function readProgress(ctx: QueryCtx, player: Id<'players'>, week: string) {
	const row = await findRow(ctx, player);
	const isNow = row?.week === week;
	return {
		row,
		progress: {
			results: await readDailyResults(ctx, player, week, addDays(week, 7)),
			counts: { ...(isNow ? row.counts : NOTHING) }
		},
		done: isNow ? row.done : []
	};
}

const findRow = (ctx: QueryCtx, player: Id<'players'>) =>
	ctx.db
		.query('quests')
		.withIndex('by_player', (q) => q.eq('player', player))
		.unique();

/** For a deleted account */
export async function forgetQuests(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	const row = await findRow(ctx, player);
	if (row) await ctx.db.delete('quests', row._id);
}
