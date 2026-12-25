import { makeBoard, type Cells, type Size } from './board.ts';
import { LEVEL_SIZES, type LevelPath } from './level.ts';
import { randomFrom } from './random.ts';

const DAY = 24 * 60 * 60 * 1000;

/** Days look like 2026-12-24, and start at midnight UTC for everyone at once. */
export const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The day on this device. Only for what has nothing to do with Daily Levels. */
export const localDayOf = (time: number) =>
	dayOf(time - new Date(time).getTimezoneOffset() * 60 * 1000);
export const addDays = (day: string, days: number) => dayOf(Date.parse(day) + days * DAY);
export const endOf = (day: string) => Date.parse(day) + DAY;

/** The board is not in this address, because it comes from the day itself: see `dailyGivens`. */
export const dailyPath = (day: string, size: Size): LevelPath => `/daily/${day}/${size}x${size}`;

/** Which Daily Level has this address, or null for any other address */
export function readDaily(path: string): { day: string; size: Size } | null {
	const [, mode, day = '', sizeText] = path.split('/');
	const size = LEVEL_SIZES.find((size) => sizeText === `${size}x${size}`);
	if (mode !== 'daily' || !size || !isDay(day)) return null;
	return dailyPath(day, size) === path ? { day, size } : null;
}

/** Whether the calendar has this day, which it does not for 2026-02-31 */
const isDay = (day: string) =>
	/^\d{4}-\d\d-\d\d$/.test(day) && !!Date.parse(day) && addDays(day, 0) === day;

/** The boards of earlier days were made by chance, so only the backend knows them. */
const FIRST_DAY = '2026-12-27';

/**
 * The Givens of a Daily Level, or null when they do not come from the day. The same day and Size give
 * the same board on every device and in the backend, forever. A device without a connection can have
 * an old version of the game, so nothing that this uses may ever give another board. To make them in
 * another way, add a day from which that way counts, and keep this one for the days before.
 */
export const dailyGivens = (day: string, size: Size): Cells | null =>
	day < FIRST_DAY ? null : makeBoard(size, randomFrom(`${day} ${size}`)).givens;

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
