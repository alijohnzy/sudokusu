// What only the owner of the game can do, from the Convex dashboard or with "convex run".
import { ConvexError, v } from 'convex/values';
import { nicknameProblem, tidyNickname } from '../lib/rules/nickname.ts';
import { internal } from './_generated/api';
import { internalMutation, type QueryCtx } from './_generated/server';
import { findResult, removeResult as remove } from './leaderboards';
import { vSwitch } from './matchShapes';
import { isRunning, readSwitch } from './matchSwitch';
import * as players from './players';
import { stop } from './turns';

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

/**
 * Opens, pauses or closes Matches for everyone, at once. `mostTraffic` is what they may read and write in
 * a month, in megabytes. `hasExtras` opens finished Matches, "Played with" and the Head-to-Head. What is
 * left out stays as it is.
 */
export const setMatches = internalMutation({
	args: {
		state: v.optional(vSwitch),
		mostTraffic: v.optional(v.number()),
		hasExtras: v.optional(v.boolean())
	},
	returns: v.null(),
	handler: async (ctx, changes) => {
		const known = await ctx.db.query('matchSwitch').first();
		const { state, resumed } = await readSwitch(ctx);
		const goesOn = !isRunning(state) && isRunning(changes.state ?? state);
		const row = { state, resumed: goesOn ? Date.now() : resumed, ...changes };
		if (known) await ctx.db.patch('matchSwitch', known._id, row);
		else await ctx.db.insert('matchSwitch', row);
		if (goesOn) await ctx.scheduler.runAfter(0, internal.turns.resume, { cursor: null });
		return null;
	}
});

/** For one that is broken. It has no winner and counts for nobody. */
export const closeMatch = internalMutation({
	args: { code: v.string() },
	returns: v.null(),
	handler: async (ctx, { code }) => {
		const match = await ctx.db
			.query('matches')
			.withIndex('by_code', (q) => q.eq('code', code))
			.unique();
		if (match?.state !== 'invite' && match?.state !== 'running')
			throw new ConvexError('NO_SUCH_MATCH');
		await stop(ctx, match, 'closed');
		return null;
	}
});

async function find(ctx: QueryCtx, nickname: string) {
	const player = await players.findByNickname(ctx, nickname);
	if (!player) throw new ConvexError('NO_SUCH_PLAYER');
	return player._id;
}
