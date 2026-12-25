import type { Size } from './board.ts';
import { LEVEL_SIZES, type LevelPath } from './level.ts';

const DAY = 24 * 60 * 60 * 1000;

/** Days look like 2026-12-24, and start at midnight UTC for everyone at once. */
export const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The day on this device. Only for what has nothing to do with Daily Levels. */
export const localDayOf = (time: number) =>
	dayOf(time - new Date(time).getTimezoneOffset() * 60 * 1000);
export const addDays = (day: string, days: number) => dayOf(Date.parse(day) + days * DAY);
export const endOf = (day: string) => Date.parse(day) + DAY;

/** The board is not in this address, so that nobody can play it before its day. */
export const dailyPath = (day: string, size: Size): LevelPath => `/daily/${day}/${size}x${size}`;

/** Which Daily Level has this address, or null for any other address */
export function readDaily(path: string): { day: string; size: Size } | null {
	const [, mode, day = '', sizeText] = path.split('/');
	const size = LEVEL_SIZES.find((size) => sizeText === `${size}x${size}`);
	if (mode !== 'daily' || !size || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
	return dailyPath(day, size) === path ? { day, size } : null;
}

/** A started Daily Level goes away this many days after its own */
const KEPT_DAYS = 30;
/** Started Daily Levels from before this day are gone */
export const keptSince = (today: string) => addDays(today, -KEPT_DAYS);

/** The days in a row on which a player finished a Daily Level in time */
export interface Streak {
	/** The last of these days */
	last: string;
	days: number;
	longest: number;
}

export function continueStreak(streak: Streak | undefined, day: string): Streak {
	if (streak?.last === day) return streak;
	const days = streak?.last === addDays(day, -1) ? streak.days + 1 : 1;
	return { last: day, days, longest: Math.max(days, streak?.longest ?? 0) };
}

/** How long the streak is today. It ends once a whole day went by without a Daily Level. */
export const currentDays = (streak: Streak | null, today: string) =>
	streak && streak.last >= addDays(today, -1) ? streak.days : 0;
