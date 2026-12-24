import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v, type Infer } from 'convex/values';
import { nicknameKey, nicknameProblem, tidyNickname } from '../lib/rules/nickname.ts';
import { components } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
	internalMutation,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { hasBlockedWord } from './blockedWords';
import { limits } from './limits';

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
	handler: (ctx) => ctx.db.insert('players', {})
});

/** What the game shows to the player themselves. Null when nobody is signed in. */
export const me = query({
	args: {},
	returns: v.union(v.object({ nickname: v.optional(vNickname) }), v.null()),
	handler: async (ctx) => {
		const id = await getAuthUserId<'players'>(ctx);
		const player = id && (await ctx.db.get('players', id));
		return player ? { nickname: player.nickname } : null;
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

async function signedInPlayer(ctx: QueryCtx): Promise<Id<'players'>> {
	const player = await getAuthUserId<'players'>(ctx);
	if (!player) throw new ConvexError('NOT_SIGNED_IN');
	return player;
}

export const findByNickname = (ctx: QueryCtx, nickname: string) =>
	ctx.db
		.query('players')
		.withIndex('by_nicknameKey', (q) => q.eq('nicknameKey', nicknameKey(nickname)))
		.unique();

/** Whoever calls this has checked that the Nickname is free */
export const saveNickname = (ctx: MutationCtx, player: Id<'players'>, nickname: string | null) =>
	ctx.db.patch('players', player, {
		nickname,
		nicknameKey: nickname === null ? undefined : nicknameKey(nickname)
	});

export async function deletePlayer(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	await ctx.db.delete('players', player);
	await limits.reset(ctx, 'changeNickname', { key: player });
	await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId: player });
	const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: player });
	await ctx.runMutation(components.auth.public.revokeSessions, {
		sessionIds: sessions.map(({ sessionId }) => sessionId)
	});
}
