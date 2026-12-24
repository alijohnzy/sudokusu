// What only the owner of the game can do, from the Convex dashboard or with "convex run".
import { ConvexError, v } from 'convex/values';
import { nicknameProblem, tidyNickname } from '../lib/rules/nickname.ts';
import { internalMutation, type QueryCtx } from './_generated/server';
import { findResult, removeResult as remove } from './leaderboards';
import * as players from './players';

export const rename = internalMutation({
	args: { from: v.string(), to: v.string() },
	returns: v.null(),
	handler: async (ctx, { from, to }) => {
		const player = await find(ctx, from);
		const nickname = tidyNickname(to);
		const problem = nicknameProblem(nickname);
		if (problem) throw new ConvexError(problem);
		const known = await players.findByNickname(ctx, nickname);
		if (known && known._id !== player) throw new ConvexError('TAKEN');
		await players.saveNickname(ctx, player, nickname);
		return null;
	}
});

/** The player can pick another Nickname afterwards */
export const hide = internalMutation({
	args: { nickname: v.string() },
	returns: v.null(),
	handler: async (ctx, { nickname }) => {
		await players.saveNickname(ctx, await find(ctx, nickname), null);
		return null;
	}
});

/** Like "Delete account" in the game. Nobody can bring it back. */
export const deletePlayer = internalMutation({
	args: { nickname: v.string() },
	returns: v.null(),
	handler: async (ctx, { nickname }) => {
		await players.deletePlayer(ctx, await find(ctx, nickname));
		return null;
	}
});

/** For one that cannot be real. `link` is the link of the Level. */
export const removeResult = internalMutation({
	args: { nickname: v.string(), link: v.string() },
	returns: v.null(),
	handler: async (ctx, { nickname, link }) => {
		const level = link.replace(/^https?:\/\/[^/]+/, '');
		const result = await findResult(ctx, await find(ctx, nickname), level);
		if (!result) throw new ConvexError('NO_SUCH_RESULT');
		await remove(ctx, result);
		return null;
	}
});

async function find(ctx: QueryCtx, nickname: string) {
	const player = await players.findByNickname(ctx, nickname);
	if (!player) throw new ConvexError('NO_SUCH_PLAYER');
	return player._id;
}
