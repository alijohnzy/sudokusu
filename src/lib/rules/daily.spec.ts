import { expect, it } from 'vitest';
import { addDays, currentDays, dailyPath, dayOf, readDaily } from './daily.ts';

it('knows the address of every Daily Level', () => {
	expect(dailyPath('2026-12-24', 9)).toBe('/daily/2026-12-24/9x9');
	expect(readDaily('/daily/2026-12-24/9x9')).toEqual({ day: '2026-12-24', size: 9 });
});

it.each([
	'/classic/4x4/10439xb0',
	'/daily/2026-12-24/2x2',
	'/daily/2026-12-24/9x9/',
	'/daily/24-12-2026/9x9',
	'/daily/2026-12-24',
	'/daily'
])('%s is no Daily Level', (path) => {
	expect(readDaily(path)).toBeNull();
});

it('starts a day at midnight UTC, also at the end of a year', () => {
	expect(dayOf(Date.parse('2026-12-31T23:59:59.999Z'))).toBe('2026-12-31');
	expect(dayOf(Date.parse('2027-01-01T01:30:00+03:00'))).toBe('2026-12-31');
	expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
	expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
});

it('ends a streak once a whole day went by', () => {
	const streak = { last: '2026-12-24', days: 5, longest: 8 };
	expect(currentDays(streak, '2026-12-24')).toBe(5);
	expect(currentDays(streak, '2026-12-25')).toBe(5);
	expect(currentDays(streak, '2026-12-26')).toBe(0);
	expect(currentDays(undefined, '2026-12-24')).toBe(0);
});
