import { expect, it } from 'vitest';
import { LEVEL_SIZES } from './level.ts';
import { lastDayOf, monthBefore, monthOf, pointsFor } from './points.ts';

it('gives 40 Points for a perfect day, and at least 10 for finishing all four', () => {
	const day = (mistakes: number) =>
		LEVEL_SIZES.reduce((sum, size) => sum + pointsFor(size, mistakes), 0);
	expect([0, 1, 3, 5].map(day)).toEqual([40, 30, 20, 10]);
});

it('knows the months, also at the end of a year', () => {
	expect(monthOf('2026-12-31')).toBe('2026-12');
	expect(monthBefore('2027-01')).toBe('2026-12');
	expect(monthBefore('2026-12')).toBe('2026-11');
	expect(lastDayOf('2026-12')).toBe('2026-12-31');
	expect(lastDayOf('2028-02')).toBe('2028-02-29');
});
