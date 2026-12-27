// Signs in without Google, for development and tests. The live backend is deployed without this file,
// and none of it works unless TEST_PLAYERS is "yes".
import { createFunctionHandle, type FunctionReturnType } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import { components, internal } from './_generated/api';
import { env, internalMutation, mutation } from './_generated/server';
import { makeBoard } from '../lib/rules/board.ts';
import { addDays, dailyGivens, dayOf } from '../lib/rules/daily.ts';
import { LEVEL_SIZES } from '../lib/rules/level.ts';
import { weekOf } from '../lib/rules/quests.ts';
import { LIFETIMES } from './auth';
import { addPlayer } from './players';
import { forgetQuests } from './quests';
import { stopTimer } from './turns';

const settings = {
	claims: { method: 'test', profile: {} },
	componentPath: 'testPlayers',
	...LIFETIMES
};

type Session = FunctionReturnType<typeof components.auth.public._internal_dangerous_signIn>;

/** The same name is the same player, on every device. */
export const signIn = mutation({
	args: { name: v.string() },
	handler: async (ctx, { name }): Promise<Session> => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');

		const known = await ctx.db
			.query('testPlayers')
			.withIndex('by_name', (q) => q.eq('name', name))
			.unique();
		if (known && (await ctx.db.get('players', known.player))) {
			return ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
				...settings,
				userId: known.player
			});
		}

		if (known) await ctx.db.delete('testPlayers', known._id);
		const tokens = await ctx.runMutation(components.auth.public._internal_dangerous_signUp, {
			...settings,
			createUserHandle: await createFunctionHandle(internal.testPlayers.create)
		});
		const player = ctx.db.normalizeId('players', tokens.userId)!;
		await ctx.db.insert('testPlayers', { name, player });
		return tokens;
	}
});

/** A new backend has no yesterday. */
export const makeYesterday = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const day = addDays(dayOf(Date.now()), -1);
		for (const size of LEVEL_SIZES) {
			const known = await ctx.db
				.query('dailyLevels')
				.withIndex('by_day_size', (q) => q.eq('day', day).eq('size', size))
				.unique();
			if (known) continue;
			const givens = dailyGivens(day, size) ?? makeBoard(size).givens;
			await ctx.db.insert('dailyLevels', { day, size, givens, isOpen: true });
		}
		return null;
	}
});

/** As if this player had not opened the game since that month */
export const setLastVisit = mutation({
	args: { name: v.string(), month: v.string() },
	returns: v.null(),
	handler: async (ctx, { name, month }) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const known = await ctx.db
			.query('testPlayers')
			.withIndex('by_name', (q) => q.eq('name', name))
			.unique();
		await ctx.db.patch('players', known!.player, { lastVisit: month });
		return null;
	}
});

/** As if this player had earned that much */
export const setXp = mutation({
	args: { name: v.string(), xp: v.number() },
	returns: v.null(),
	handler: async (ctx, { name, xp }) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const known = await ctx.db
			.query('testPlayers')
			.withIndex('by_name', (q) => q.eq('name', name))
			.unique();
		await ctx.db.patch('players', known!.player, { xp });
		return null;
	}
});

/**
 * As if this player had done enough this week for every quest that is only counted, whichever ones there
 * are. The next game finishes them. `done` are the ones that are finished already.
 */
export const almostFinishQuests = mutation({
	args: { name: v.string(), done: v.optional(v.array(v.string())) },
	returns: v.null(),
	handler: async (ctx, { name, done = [] }) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const known = await ctx.db
			.query('testPlayers')
			.withIndex('by_name', (q) => q.eq('name', name))
			.unique();
		const { player } = known!;
		await forgetQuests(ctx, player);
		await ctx.db.insert('quests', {
			player,
			week: weekOf(dayOf(Date.now())),
			counts: { bigGames: 1000, nines: 1000, symbolGames: 1000, signs: 1000, matches: 0 },
			done
		});
		return null;
	}
});

/** What happens every night */
export const removeUnused = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx): Promise<null> => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		return ctx.runMutation(internal.players.removeUnused);
	}
});

/** A time per Turn that nobody can choose, so that a test does not wait for a minute */
export const hurry = mutation({
	args: { code: v.string(), seconds: v.number() },
	returns: v.null(),
	handler: async (ctx, { code, seconds }) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const match = await ctx.db
			.query('matches')
			.withIndex('by_code', (q) => q.eq('code', code))
			.unique();
		await ctx.db.patch('matches', match!._id, { settings: { ...match!.settings, seconds } });
		return null;
	}
});

/** For what a page shows at the end of a Turn */
export const endTurnIn = mutation({
	args: { code: v.string(), seconds: v.number() },
	returns: v.null(),
	handler: async (ctx, { code, seconds }) => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const { _id: match } = (await ctx.db
			.query('matches')
			.withIndex('by_code', (q) => q.eq('code', code))
			.unique())!;
		const playing = await ctx.db
			.query('matchGames')
			.withIndex('by_match', (q) => q.eq('match', match))
			.unique();
		await stopTimer(ctx, playing!.timer);
		const until = Date.now() + 1000 * seconds;
		const timer = await ctx.scheduler.runAt(until, internal.turns.timeUp, { match, until });
		await ctx.db.patch('matchGames', playing!._id, { until, timer });
		return null;
	}
});

/** What happens when the waiting page of this player has been silent for 25 seconds */
export const goAway = mutation({
	args: { code: v.string(), name: v.string() },
	returns: v.null(),
	handler: async (ctx, { code, name }): Promise<null> => {
		if (env.TEST_PLAYERS !== 'yes') throw new ConvexError('NO_TEST_PLAYERS');
		const match = await ctx.db
			.query('matches')
			.withIndex('by_code', (q) => q.eq('code', code))
			.unique();
		const known = await ctx.db
			.query('testPlayers')
			.withIndex('by_name', (q) => q.eq('name', name))
			.unique();
		return ctx.runMutation(internal.matches.gone, { match: match!._id, player: known!.player });
	}
});

export const create = internalMutation({
	args: { method: v.object({ name: v.string(), profile: v.object({}) }) },
	returns: v.id('players'),
	handler: (ctx) => addPlayer(ctx)
});
