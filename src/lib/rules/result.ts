import type { Cells } from './board.ts';
import { starsFor } from './stars.ts';

/** Nobody is faster than this, not even at a championship. In seconds. */
const LEAST_PER_CELL = 0.3;

/** Below this time a Result cannot be real. */
export const shortestTime = (givens: Cells) =>
	LEAST_PER_CELL * givens.filter((value) => value === 0).length;

/** A finished time counts in tenths of a second */
export const cutToTenths = (seconds: number) => Math.floor(seconds * 10) / 10;

/**
 * What the Leaderboard sorts by, with the lowest first: Stars, then time, then Mistakes. The backend
 * takes any list of numbers, so another Game Mode can have an order of its own.
 */
export const ranking = ({ time, mistakes }: { time: number; mistakes: number }) => [
	-starsFor(mistakes),
	time,
	mistakes
];

/** The places in a sorted list. Equal ones share a place, and the next one does not move up: 1, 1, 3. */
export function placesOf(rows: { ranking: number[] }[]): number[] {
	let place = 1;
	return rows.map(({ ranking }, i) => {
		if (`${ranking}` !== `${rows[i - 1]?.ranking}`) place = i + 1;
		return place;
	});
}
