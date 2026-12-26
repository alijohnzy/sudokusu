// What players can look up about Matches that are over. Pages ask for it once, so nothing here is live.
// headToHead.ts does the counting.
import { getAuthUserId } from '@convex-dev/auth/server';
import { paginationOptsValidator, paginationResultValidator } from 'convex/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { query, type QueryCtx } from './_generated/server';
import { showPlayers, vListed } from './matches';
import { readSwitch } from './matchSwitch';
import { findMatch, findPlace, seatOf } from './turns';
import { playerLevelOf } from './xp';

const NOTHING = { page: [], isDone: true, continueCursor: '' };

/** The Matches of the last 30 days, with the newest first. Null until the owner opens this. */
export const list = query({
	args: { paginationOpts: paginationOptsValidator },
	returns: v.union(
		paginationResultValidator(
			vListed.extend({
				ended: v.number(),
				/** Their numbers. Null when the player has not seen the end, and nothing may tell them. */
				winners: v.union(v.array(v.number()), v.null())
			})
		),
		v.null()
	),
	handler: async (ctx, { paginationOpts }) => {
		if (!(await areOpen(ctx))) return null;
		const player = await getAuthUserId<'players'>(ctx);
		if (!player) return NOTHING;
		const rankings = await ctx.db
			.query('matchRankings')
			.withIndex('by_player', (q) => q.eq('player', player))
			.order('desc')
			.paginate(paginationOpts);
		const shown = await Promise.all(rankings.page.map((row) => showFinished(ctx, row, player)));
		const page = shown.filter((match) => match !== null);
		// A ranking stays for good. Once a Match is gone, so are all before it.
		return { ...rankings, page, isDone: rankings.isDone || page.length < shown.length };
	}
});

/** Everyone the player has finished a Match with, with the last one first, and the player's own totals */
export const playedWith = query({
	args: { paginationOpts: paginationOptsValidator },
	returns: v.union(
		paginationResultValidator(
			v.object({
				/** Null for a hidden player */
				nickname: v.union(v.string(), v.null()),
				/** Their Player Level. Null without a Nickname. */
				playerLevel: v.union(v.number(), v.null()),
				isDeleted: v.boolean(),
				/** How often the player finished ahead of them, and behind */
				ahead: v.number(),
				behind: v.number(),
				/** When their last Match ended */
				last: v.number()
			})
		).extend({ played: v.number(), won: v.number() }),
		v.null()
	),
	handler: async (ctx, { paginationOpts }) => {
		if (!(await areOpen(ctx))) return null;
		const player = await getAuthUserId<'players'>(ctx);
		const known = player && (await ctx.db.get('players', player));
		const { played, won } = (known && known.matches) || { played: 0, won: 0 };
		if (!player) return { ...NOTHING, played, won };
		const rows = await ctx.db
			.query('headToHeads')
			.withIndex('by_player_last', (q) => q.eq('player', player))
			.order('desc')
			.paginate(paginationOpts);
		const page = await Promise.all(
			rows.page.map(async ({ opponent, ahead, behind, last }) => {
				const other = await ctx.db.get('players', opponent);
				const nickname = other?.nickname ?? null;
				return {
					nickname,
					playerLevel: playerLevelOf(other),
					isDeleted: !other,
					ahead,
					behind,
					last
				};
			})
		);
		return { ...rows, page, played, won };
	}
});

/**
 * The Head-to-Head with every player of a Match, by their number. Null for the player who asks, and for
 * those they have not finished a Match with.
 */
export const headToHeads = query({
	args: { code: v.string() },
	returns: v.union(
		v.array(v.union(v.object({ ahead: v.number(), behind: v.number() }), v.null())),
		v.null()
	),
	handler: async (ctx, { code }) => {
		if (!(await areOpen(ctx))) return null;
		const player = await getAuthUserId<'players'>(ctx);
		const match = player && (await findMatch(ctx, code));
		if (!match || seatOf(match, player) < 0) return null;
		return Promise.all(match.players.map((other) => findHeadToHead(ctx, player, other.player)));
	}
});

async function areOpen(ctx: QueryCtx): Promise<boolean> {
	const { state, hasExtras } = await readSwitch(ctx);
	return state !== 'closed' && hasExtras;
}

async function showFinished(
	ctx: QueryCtx,
	{ match: id, _creationTime: ended }: Doc<'matchRankings'>,
	player: Id<'players'>
) {
	const match = await ctx.db.get('matches', id);
	if (!match) return null;
	const { code, settings } = match;
	const { hasSeenEnd } = (await findPlace(ctx, id, player))!;
	// In the order of the players
	const ranking = await ctx.db
		.query('matchRankings')
		.withIndex('by_match', (q) => q.eq('match', id))
		.collect();
	const winners = ranking.flatMap(({ hasWon }, i) => (hasWon ? i : []));
	return {
		code,
		settings,
		players: await showPlayers(ctx, match),
		me: seatOf(match, player),
		ended,
		winners: hasSeenEnd ? winners : null
	};
}

async function findHeadToHead(
	ctx: QueryCtx,
	player: Id<'players'>,
	opponent: Id<'players'> | null
) {
	const row =
		opponent &&
		(await ctx.db
			.query('headToHeads')
			.withIndex('by_player_opponent', (q) => q.eq('player', player).eq('opponent', opponent))
			.unique());
	return row && { ahead: row.ahead, behind: row.behind };
}
