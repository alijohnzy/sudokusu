import type { Size } from './board.ts';
import { continueStreak, type Streak } from './daily.ts';
import { pointsFor } from './points.ts';

/** For finishing a Daily Level: 6 to 21, or half of that with numbers in place of its Symbols */
export function xpFor(size: Size, mistakes: number, withNumbers = false): number {
	const xp = 5 + pointsFor(size, mistakes);
	return withNumbers ? Math.ceil(xp / 2) : xp;
}

/** For the first Daily Level of a day, on top. It grows for a week. */
export const streakXp = (days: number) => 5 * Math.min(days, 7);

interface PlayerLevel {
	level: number;
	/** How much of the way to the next one is done */
	xp: number;
	/** How long that way is. Every one is longer than the one before. */
	needed: number;
}

/** Everyone begins at 1 with nothing. */
export function playerLevel(total: number): PlayerLevel {
	let xp = total;
	for (let level = 1; ; level++) {
		const needed = 50 + 25 * level;
		if (xp < needed) return { level, xp, needed };
		xp -= needed;
	}
}

/** What a player would have earned with these Daily Levels, for the time before there was any XP */
export function xpOfPast(
	results: { day: string; size: Size; mistakes: number; withNumbers?: boolean }[]
): number {
	const days = [...new Set(results.map(({ day }) => day))].sort();
	let xp = results.reduce(
		(sum, { size, mistakes, withNumbers }) => sum + xpFor(size, mistakes, withNumbers),
		0
	);
	let streak: Streak | undefined;
	for (const day of days) {
		streak = continueStreak(streak, day);
		xp += streakXp(streak.days);
	}
	return xp;
}
