// The XP of every player. Only what the backend has checked gives some.
import type { Infer } from 'convex/values';
import { readDaily } from '../lib/rules/daily.ts';
import { playerLevel, xpFor, xpOfPast } from '../lib/rules/xp.ts';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import type { vResult } from './schema';

/** How many players from before there was any XP are counted at once */
const BATCH = 20;

/**
 * What everyone sees next to a Nickname. Null for hidden and deleted players, and for those whose past
 * is not counted yet.
 */
export const playerLevelOf = (player: Doc<'players'> | null): number | null =>
	player?.nickname && player.xp !== undefined ? playerLevel(player.xp).level : null;

export const readXp = async (ctx: QueryCtx, player: Doc<'players'>): Promise<number> =>
	player.xp ?? (await countPast(ctx, player._id));

export async function addXp(ctx: MutationCtx, id: Id<'players'>, xp: number): Promise<void> {
	const player = await ctx.db.get('players', id);
	// The account is being deleted
	if (!player) return;
	await ctx.db.patch('players', id, { xp: Math.max(0, (await readXp(ctx, player)) + xp) });
}

/**
 * For a Result that comes or goes. Has to run before that, because the XP of a player without any is
 * counted from their Results. The Streak keeps what it gave.
 */
export async function changeXp(
	ctx: MutationCtx,
	{ player, level, mistakes, withNumbers }: Infer<typeof vResult> & { player: Id<'players'> },
	change: 'add' | 'remove'
): Promise<void> {
	const daily = readDaily(level);
	if (!daily) return;
	const xp = xpFor(daily.size, mistakes, withNumbers);
	await addXp(ctx, player, change === 'add' ? xp : -xp);
}

/** True when there may be more of them */
export async function countOldPlayers(ctx: MutationCtx): Promise<boolean> {
	const old = await ctx.db
		.query('players')
		.withIndex('by_xp', (q) => q.eq('xp', undefined))
		.take(BATCH);
	for (const { _id } of old) await addXp(ctx, _id, 0);
	return old.length === BATCH;
}

const countPast = async (ctx: QueryCtx, player: Id<'players'>) =>
	xpOfPast(await readDailyResults(ctx, player));

/** From the first of these days until the day before the other one, or all there are */
export async function readDailyResults(
	ctx: QueryCtx,
	player: Id<'players'>,
	from = '',
	// Comes after every digit
	until = ':'
) {
	const results = await ctx.db
		.query('results')
		.withIndex('by_player_level', (q) =>
			q.eq('player', player).gte('level', `/daily/${from}`).lt('level', `/daily/${until}`)
		)
		.collect();
	return results.map(({ level, mistakes, withNumbers }) => ({
		...readDaily(level)!,
		mistakes,
		withNumbers
	}));
}
