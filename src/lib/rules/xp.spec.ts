import { expect, it } from 'vitest';
import { LEVEL_SIZES } from './level.ts';
import { playerLevel, streakXp, xpFor, xpOfPast } from './xp.ts';

it('gives 5 XP and the Points for a Daily Level', () => {
	expect(LEVEL_SIZES.map((size) => xpFor(size, 0))).toEqual([9, 13, 17, 21]);
	expect(LEVEL_SIZES.map((size) => xpFor(size, 9))).toEqual([6, 7, 8, 9]);
});

it('gives half of that with numbers in place of the Symbols, rounded up', () => {
	expect(LEVEL_SIZES.map((size) => xpFor(size, 0, true))).toEqual([5, 7, 9, 11]);
	expect(LEVEL_SIZES.map((size) => xpFor(size, 9, true))).toEqual([3, 4, 4, 5]);
});

it('gives more for every day of a Streak, for a week', () => {
	expect([1, 2, 6, 7, 8, 365].map(streakXp)).toEqual([5, 10, 30, 35, 35, 35]);
});

it('begins at Player Level 1, and every next one takes longer', () => {
	expect(playerLevel(0)).toEqual({ level: 1, xp: 0, needed: 75 });
	expect(playerLevel(74)).toEqual({ level: 1, xp: 74, needed: 75 });
	expect(playerLevel(75)).toEqual({ level: 2, xp: 0, needed: 100 });
	expect(playerLevel(75 + 100 + 3)).toEqual({ level: 3, xp: 3, needed: 125 });
	// Somebody who has played all four every day for years
	expect(playerLevel(150_000).level).toBe(108);
});

it('counts what a player did before there was any XP', () => {
	expect(xpOfPast([])).toBe(0);
	const on = (day: string, mistakes = 0) => ({ day, size: 4 as const, mistakes });
	expect(xpOfPast([on('2026-12-24')])).toBe(9 + 5);
	expect(xpOfPast([{ ...on('2026-12-24'), withNumbers: true }])).toBe(5 + 5);
	expect(
		xpOfPast([
			// In any order, and with a day in between
			on('2026-12-27'),
			on('2026-12-25'),
			{ day: '2026-12-24', size: 9, mistakes: 9 },
			on('2026-12-24')
		])
	).toBe(9 + 9 + 9 + 9 + 5 + 10 + 5);
});
