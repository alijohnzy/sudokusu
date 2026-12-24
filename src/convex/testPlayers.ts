// Signs in without Google, for development and tests. The live backend is deployed without this file,
// and none of it works unless TEST_PLAYERS is "yes".
import { createFunctionHandle, type FunctionReturnType } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import { components, internal } from './_generated/api';
import { env, internalMutation, mutation } from './_generated/server';
import { LIFETIMES } from './auth';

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

export const create = internalMutation({
	args: { method: v.object({ name: v.string(), profile: v.object({}) }) },
	returns: v.id('players'),
	handler: (ctx) => ctx.db.insert('players', {})
});
