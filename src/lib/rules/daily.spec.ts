import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasOneSolution } from './board.ts';
import { addDays, currentDays, dailyGivens, dailyPath, dayOf, endOf, readDaily } from './daily.ts';
import { LEVEL_SIZES } from './level.ts';

it('knows the address of every Daily Level', () => {
	expect(dailyPath('2026-12-24', 9)).toBe('/daily/2026-12-24/9x9');
	expect(readDaily('/daily/2026-12-24/9x9')).toEqual({ day: '2026-12-24', size: 9 });
});

it.each([
	'/classic/4x4/10439xb0',
	'/daily/2026-12-24/2x2',
	'/daily/2026-12-24/9x9/',
	'/daily/24-12-2026/9x9',
	'/daily/2026-02-31/9x9',
	'/daily/2026-13-01/9x9',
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

// Temporal does the same in another way. The game cannot use it, because many phones do not know it yet.
describe.each([
	['Pacific/Kiritimati', -14 * 60],
	['Asia/Kathmandu', -(5 * 60 + 45)],
	['Europe/Istanbul', -3 * 60],
	['America/New_York', 5 * 60],
	['Pacific/Pago_Pago', 11 * 60]
])('on a device in %s', (zone, offset) => {
	beforeEach(() => vi.stubEnv('TZ', zone));
	afterEach(() => vi.unstubAllEnvs());

	it('it is the same day as everywhere', () => {
		const from = Temporal.Instant.from('2026-12-27T00:00:00Z');
		expect(new Date(from.epochMilliseconds).getTimezoneOffset()).toBe(offset);
		// A whole year with its changes to summer time, at every time of day
		for (let minutes = 0; minutes < 370 * 24 * 60; minutes += 421) {
			const moment = from.add({ minutes });
			const day = moment.toZonedDateTimeISO('UTC').toPlainDate();
			expect(dayOf(moment.epochMilliseconds)).toBe(`${day}`);
			expect(addDays(`${day}`, 1)).toBe(`${day.add({ days: 1 })}`);
			expect(endOf(`${day}`)).toBe(day.add({ days: 1 }).toZonedDateTime('UTC').epochMilliseconds);
		}
	});
});

describe('the board of a day', () => {
	const days = (count: number) => Array.from({ length: count }, (_, i) => addDays('2026-12-27', i));

	// These must never change. See `dailyGivens` when this fails.
	it('is the same forever', () => {
		expect(LEVEL_SIZES.map((size) => dailyGivens('2026-12-27', size)!.join(''))).toEqual([
			'2300002000104000',
			'600000052001001034000500000000103006',
			'7010840646000305050060400040000000715800005000310060470000270600',
			'560730920700050060020009000090005031045000609010896040004000806070000190900400000'
		]);
		const hash = createHash('sha256');
		for (const day of days(400))
			for (const size of LEVEL_SIZES) hash.update(dailyGivens(day, size)!.join(''));
		expect(hash.digest('hex')).toBe(
			'b7a150e6596b11c3a115bb46eca6905031ea7c17d4dd3576cdcaf91f63cfc77b'
		);
	});

	it('has one solution, and is another one every day', () => {
		for (const size of LEVEL_SIZES) {
			const boards = days(100).map((day) => dailyGivens(day, size)!);
			for (const board of boards) expect(hasOneSolution(size, board)).toBe(true);
			if (size > 4) expect(new Set(boards.map(String)).size).toBe(100);
		}
	});

	it('is only known to the backend when it was made by chance', () => {
		expect(dailyGivens('2026-12-26', 9)).toBeNull();
	});
});

it('ends a streak once a whole day went by', () => {
	const streak = { last: '2026-12-24', days: 5, longest: 8 };
	expect(currentDays(streak, '2026-12-24')).toBe(5);
	expect(currentDays(streak, '2026-12-25')).toBe(5);
	expect(currentDays(streak, '2026-12-26')).toBe(0);
	expect(currentDays(null, '2026-12-24')).toBe(0);
});
