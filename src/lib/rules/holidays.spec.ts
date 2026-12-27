import { describe, expect, it } from 'vitest';
import { addDays } from './daily.ts';
import { dailySymbols, fallingOn, isHatTime, seasonOn } from './holidays.ts';
import { isSymbols, nameOf, setOf, SYMBOL_SETS, SYMBOLS } from './symbols.ts';

/** Every day of two years, with the turn of a year in the middle */
const days = Array.from({ length: 730 }, (_, i) => addDays('2026-07-01', i));

describe('a season', () => {
	it('starts and ends on time, and has one name also after New Year', () => {
		const seasons = days.flatMap((day) => {
			const season = seasonOn(day);
			return season ? [{ day, ...season }] : [];
		});
		const [first, last] = [new Map<string, string>(), new Map<string, string>()];
		for (const { day, name } of seasons) {
			if (!first.has(name)) first.set(name, day);
			last.set(name, day);
		}
		expect([...first].map(([name, day]) => [name, day, last.get(name)])).toEqual([
			['halloween-2026', '2026-10-17', '2026-10-31'],
			['christmas-2026', '2026-12-01', '2027-01-07'],
			['lunar-2027', '2027-01-23', '2027-02-20'],
			['halloween-2027', '2027-10-17', '2027-10-31'],
			['christmas-2027', '2027-12-01', '2028-01-07'],
			['lunar-2028', '2028-01-12', '2028-02-09']
		]);
		expect(seasonOn('2027-01-03')?.symbols).toBe('christmas');
	});
});

it('snows in December and January, and petals fall until the end of Chinese New Year', () => {
	const petals = days.filter((day) => fallingOn(day) === 'lunar');
	expect([petals[0], petals[19], petals[20], petals.at(-1)]).toEqual([
		'2027-02-01',
		'2027-02-20',
		'2028-02-01',
		'2028-02-09'
	]);
	const snowy = days.filter((day) => fallingOn(day) === 'christmas');
	expect(snowy).toHaveLength(2 * 62);
	expect([snowy[0], snowy[61], snowy[62], snowy[123]]).toEqual([
		'2026-12-01',
		'2027-01-31',
		'2027-12-01',
		'2028-01-31'
	]);
});

it('has a hat on the logo from December until the middle of January', () => {
	const hats = days.filter(isHatTime);
	expect(hats).toHaveLength(2 * (31 + 15));
	expect([hats[0], hats[45], hats[46], hats[91]]).toEqual([
		'2026-12-01',
		'2027-01-15',
		'2027-12-01',
		'2028-01-15'
	]);
});

describe('the Symbols of the Daily Levels', () => {
	const SIZES = [4, 6, 8, 9] as const;
	const HOLIDAYS = ['halloween', 'christmas', 'lunar'];
	const setOn = (day: string) => setOf(dailySymbols(day, 9));

	it('are one set a day for every Size, and the ones of a holiday only then', () => {
		for (const day of days)
			expect(new Set(SIZES.map((size) => setOf(dailySymbols(day, size)))).size).toBe(1);
		const special = days.slice(0, 365).filter((day) => HOLIDAYS.includes(setOn(day)));
		expect(special.map((day) => [day, setOn(day)])).toEqual([
			['2026-10-31', 'halloween'],
			['2026-12-24', 'christmas'],
			['2026-12-25', 'christmas'],
			['2026-12-26', 'christmas'],
			['2027-02-05', 'lunar'],
			['2027-02-06', 'lunar'],
			['2027-02-07', 'lunar']
		]);
	});

	it('are all the others in turn, with letters and pictures one after the other', () => {
		const spring = days.filter((day) => day >= '2027-03-01' && day < '2027-10-01').map(setOn);
		const others = SYMBOL_SETS.filter((set) => !HOLIDAYS.includes(set)).sort();
		for (const [i, set] of spring.slice(others.length).entries()) {
			expect(spring.slice(i, i + others.length).sort()).toEqual(others);
			expect('areLetters' in SYMBOLS[set]).not.toBe('areLetters' in SYMBOLS[spring[i + 9]]);
		}
	});

	it('come from the day alone, and a bigger board has all of a smaller one', () => {
		for (const day of days) {
			const names = SIZES.map((size) => {
				const symbols = dailySymbols(day, size);
				expect(dailySymbols(day, size)).toBe(symbols);
				expect(isSymbols(symbols, size), symbols).toBe(true);
				return Array.from({ length: size }, (_, i) => nameOf(symbols, i + 1));
			});
			for (const [i, smaller] of names.slice(0, -1).entries())
				expect(names[i + 1]).toEqual(expect.arrayContaining(smaller));
		}
	});

	it('are others when their set comes back', () => {
		const greek = days.filter((day) => setOn(day) === 'greek').map((day) => dailySymbols(day, 9));
		expect(new Set(greek).size).toBe(greek.length);
	});
});

it('knows when the Chinese year begins, until 2035', () => {
	// By the Hong Kong Observatory. The calendar of a device is one day off when the new moon comes around
	// midnight in China, as in 2027 and 2030.
	const calendar = new Intl.DateTimeFormat('en-u-ca-chinese', {
		month: 'numeric',
		day: 'numeric',
		timeZone: 'UTC'
	});
	const isNewYear = (day: string) => {
		const parts = calendar.formatToParts(new Date(day));
		return ['month', 'day'].every(
			(type) => parts.find((part) => part.type === type)?.value === '1'
		);
	};
	const everyDay = Array.from({ length: 9 * 365 + 2 }, (_, i) => addDays('2027-01-01', i));
	// The holiday has the day before and the day after too
	const middle = everyDay.filter(
		(day) =>
			setOf(dailySymbols(addDays(day, -1), 6)) === 'lunar' &&
			setOf(dailySymbols(addDays(day, 1), 6)) === 'lunar'
	);
	expect(middle).toHaveLength(9);
	for (const day of middle)
		expect(
			[-1, 0, 1].some((days) => isNewYear(addDays(day, days))),
			day
		).toBe(true);
});
