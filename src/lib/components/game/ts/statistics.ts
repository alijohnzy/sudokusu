import { SIGNS, STATISTICS_KEYS } from '#lib/rules/symbols.ts';
import {
	DEFAULT_MODE_STATS,
	DEFAULT_STATISTICS,
	type ModeStats,
	type Statistics
} from './types.ts';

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
	const addMode = (key: string): ModeStats => {
		const [ours, theirs, last] = [here, there, before].map((all) => all?.modes[key]);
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
	// Always in the same order, so that two can be compared
	const keys = STATISTICS_KEYS.filter((key) =>
		[DEFAULT_STATISTICS, here, there].some((all) => all?.modes[key])
	);
	const collections = [here, there, before].map((all) => all?.collection);
	const found = SIGNS.filter((sign) =>
		collections.slice(0, 2).some((collection) => collection?.[sign] !== undefined)
	).map((sign) => {
		const [ours, theirs, last] = collections.map((collection) => collection?.[sign]);
		return [sign, add(ours, theirs, last)];
	});
	return {
		modes: Object.fromEntries(keys.map((key) => [key, addMode(key)])) as Statistics['modes'],
		totalMistakes: add(here?.totalMistakes, there.totalMistakes, before?.totalMistakes),
		totalGamesWon: add(here?.totalGamesWon, there.totalGamesWon, before?.totalGamesWon),
		...(found.length && { collection: Object.fromEntries(found) })
	};
}
