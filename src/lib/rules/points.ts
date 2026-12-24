import type { Size } from './board.ts';
import { addDays } from './daily.ts';
import { LEVEL_SIZES } from './level.ts';
import { starsFor } from './stars.ts';

/** How many Points each Star on a Daily Level earns: 1 on a 4×4, up to 4 on a 9×9 */
export const pointsPerStar = (size: Size) => LEVEL_SIZES.findIndex((known) => known === size) + 1;
export const pointsFor = (size: Size, mistakes: number) => pointsPerStar(size) * starsFor(mistakes);

export const isWin = (mistakes: number) => starsFor(mistakes) >= 3;

/** Months look like 2026-12, and start at midnight UTC on the 1st. */
export const monthOf = (day: string) => day.slice(0, 7);
export const monthBefore = (month: string) => monthOf(addDays(`${month}-01`, -1));
export function lastDayOf(month: string): string {
	const next = monthOf(addDays(`${month}-01`, 31));
	return addDays(`${next}-01`, -1);
}

/** What the Monthly Ranking sorts by, with the lowest first: Points, then playing time */
export const monthlyRanking = ({ points, time }: { points: number; time: number }) => [
	-points,
	time
];
