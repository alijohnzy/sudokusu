import type { Size } from '#lib/rules/board.ts';
import { DEFAULT_MODE_STATS, type ModeStats, type Statistics } from './types.ts';

/** Old versions of the game saved less, and a link can say anything */
export const number = (value: unknown) => (Number.isFinite(value) ? (value as number) : 0);

/** Adds what is new since the last time, rounded because decimals do not add up exactly. */
export const add = (here: unknown, there: unknown, before?: unknown) =>
	Math.round((number(here) + Math.max(0, number(there) - number(before))) * 1000) / 1000;

/** Adds up two statistics, without the part of `there` that `here` already has. */
export function addStatistics(
	here: Statistics | undefined,
	there: Statistics,
	before?: Statistics
): Statistics {
	const addMode = (size: Size): ModeStats => {
		const [ours, theirs, last] = [here, there, before].map((all) => all?.modes[size]);
		const keys = Object.keys(DEFAULT_MODE_STATS) as (keyof ModeStats)[];
		const sums = keys.map((key) => [key, add(ours?.[key], theirs?.[key], last?.[key])]);
		// 0 and null both mean that no board was finished yet
		const wins = [ours, theirs]
			.flatMap((mode) => [mode?.fastestWin, mode?.longestWin])
			.filter((time) => number(time) > 0) as number[];
		return {
			...Object.fromEntries(sums),
			fastestWin: wins.length ? Math.min(...wins) : null,
			longestWin: wins.length ? Math.max(...wins) : null
		};
	};
	return {
		modes: { 2: addMode(2), 4: addMode(4), 6: addMode(6), 8: addMode(8), 9: addMode(9) },
		totalMistakes: add(here?.totalMistakes, there.totalMistakes, before?.totalMistakes),
		totalGamesWon: add(here?.totalGamesWon, there.totalGamesWon, before?.totalGamesWon)
	};
}
