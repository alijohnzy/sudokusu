import type { Cells } from './board.ts';

/** Nobody is faster than this, not even at a championship. In seconds. */
const LEAST_PER_CELL = 0.3;

/** Below this time a Result cannot be real. */
export const shortestTime = (givens: Cells) =>
	LEAST_PER_CELL * givens.filter((value) => value === 0).length;

/** A finished time counts in tenths of a second */
export const cutToTenths = (seconds: number) => Math.floor(seconds * 10) / 10;
