// What stays of a finished Match: its final ranking, and how often two players finished ahead of each
// other.
import { placesIn, type Match } from '../lib/rules/match.ts';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';

export async function saveRanking(
	ctx: MutationCtx,
	{ _id: match, players, settings }: Doc<'matches'>,
	game: Match
): Promise<void> {
	const { kind, size, symbols } = settings;
	const places = placesIn(game);
	for (const [i, { player }] of players.entries()) {
		await ctx.db.insert('matchRankings', {
			match,
			player,
			place: places[i],
			score: game.players[i].score,
			hasWon: game.winners!.includes(i),
			gameMode: 'classic',
			kind,
			size,
			symbols
		});
	}
}

/**
 * Counts a finished Match for one player. Only their own rows change, so that nobody learns who won
 * before they have seen the end. Returns whether it counts.
 */
export async function countMatch(
	ctx: MutationCtx,
	match: Id<'matches'>,
	player: Id<'players'>
): Promise<boolean> {
	const ranking = await ctx.db
		.query('matchRankings')
		.withIndex('by_match', (q) => q.eq('match', match))
		.collect();
	const mine = ranking.find((row) => row.player === player);
	const known = await ctx.db.get('players', player);
	// A Match that nobody won counts for nobody
	if (!mine || !known || !ranking.some(({ hasWon }) => hasWon)) return false;

	const { played, won } = known.matches ?? { played: 0, won: 0 };
	const matches = { played: played + 1, won: won + Number(mine.hasWon) };
	await ctx.db.patch('players', player, { matches });

	for (const { player: opponent, place } of ranking) {
		if (!opponent || opponent === player) continue;
		const row = await ctx.db
			.query('headToHeads')
			.withIndex('by_player_opponent', (q) => q.eq('player', player).eq('opponent', opponent))
			.unique();
		// A shared place counts for neither
		const counts = {
			ahead: (row?.ahead ?? 0) + Number(mine.place < place),
			behind: (row?.behind ?? 0) + Number(mine.place > place),
			// They can see the ends in another order, or never look at one
			last: Math.max(row?.last ?? 0, mine._creationTime)
		};
		if (row) await ctx.db.patch('headToHeads', row._id, counts);
		else await ctx.db.insert('headToHeads', { player, opponent, ...counts });
	}
	return true;
}

/** For a deleted account. Returns how many rows it was, and more than `most` need another call. */
export async function forgetRankings(
	ctx: MutationCtx,
	player: Id<'players'>,
	most: number
): Promise<number> {
	const rankings = await ctx.db
		.query('matchRankings')
		.withIndex('by_player', (q) => q.eq('player', player))
		.take(most);
	const own = await ctx.db
		.query('headToHeads')
		.withIndex('by_player_opponent', (q) => q.eq('player', player))
		.take(most);
	const ofOthers = await ctx.db
		.query('headToHeads')
		.withIndex('by_opponent', (q) => q.eq('opponent', player))
		.take(most);
	for (const { _id } of rankings) await ctx.db.patch('matchRankings', _id, { player: null });
	for (const { _id } of [...own, ...ofOthers]) await ctx.db.delete('headToHeads', _id);
	return rankings.length + own.length + ofOthers.length;
}
