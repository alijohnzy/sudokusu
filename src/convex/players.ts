import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import { components } from './_generated/api';
import { internalMutation, mutation } from './_generated/server';

/** The game asks Google only for the account number, and the profile is never saved. */
export const createFromGoogle = internalMutation({
	args: { method: v.object({ name: v.literal('google'), profile: vGoogleProfile }) },
	returns: v.id('players'),
	handler: (ctx) => ctx.db.insert('players', {})
});

/** Removes everything of the player at once, and signs out all their devices. */
export const deleteAccount = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const player = await getAuthUserId<'players'>(ctx);
		if (!player) throw new ConvexError('NOT_SIGNED_IN');

		await ctx.db.delete('players', player);
		await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId: player });
		const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: player });
		await ctx.runMutation(components.auth.public.revokeSessions, {
			sessionIds: sessions.map(({ sessionId }) => sessionId)
		});
		return null;
	}
});
