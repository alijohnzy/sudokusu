import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError } from 'convex/values';
import type { Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';

/** The player who asks. Never take a player from what a browser sends. */
export async function signedInPlayer(ctx: QueryCtx): Promise<Id<'players'>> {
	const player = await getAuthUserId<'players'>(ctx);
	if (!player) throw new ConvexError('NOT_SIGNED_IN');
	return player;
}
