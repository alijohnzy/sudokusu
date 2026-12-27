import type { Size } from './board.ts';
import { addDays } from './daily.ts';
import { randomFrom } from './random.ts';
import { drawSymbols, type Symbols, type SymbolSet } from './symbols.ts';

interface Holiday {
	symbols: SymbolSet;
	/** When the start page suggests them. Both days belong to it, and it may go over New Year. */
	season: { from: string; to: string };
	/** When the Daily Levels show them */
	days: string[];
}

/** Another day every year, by the moon */
const CHINESE_NEW_YEARS = [
	'2027-02-06',
	'2028-01-26',
	'2029-02-13',
	'2030-02-03',
	'2031-01-23',
	'2032-02-11',
	'2033-01-31',
	'2034-02-19',
	'2035-02-08'
];

/** The ones that begin in a year */
function holidaysIn(year: number): Holiday[] {
	const chineseNewYears = CHINESE_NEW_YEARS.filter((day) => day.startsWith(`${year}`));
	return [
		{
			symbols: 'halloween',
			season: { from: `${year}-10-17`, to: `${year}-10-31` },
			days: [`${year}-10-31`]
		},
		{
			symbols: 'christmas',
			season: { from: `${year}-12-01`, to: `${year + 1}-01-07` },
			days: [`${year}-12-24`, `${year}-12-25`, `${year}-12-26`]
		},
		// It ends with the Lantern Festival
		...chineseNewYears.map((day): Holiday => ({
			symbols: 'lunar',
			season: { from: addDays(day, -14), to: addDays(day, 14) },
			days: [addDays(day, -1), day, addDays(day, 1)]
		}))
	];
}

const yearOf = (day: string) => Number(day.slice(0, 4));

export interface Season {
	symbols: SymbolSet;
	/** Another one every year, such as christmas-2026 */
	name: string;
}

/** The season on a day like 2026-12-24, or null */
export function seasonOn(day: string): Season | null {
	// After New Year it can still be a season of the year before
	for (const year of [yearOf(day), yearOf(day) - 1])
		for (const { symbols, season } of holidaysIn(year))
			if (day >= season.from && day <= season.to) return { symbols, name: `${symbols}-${year}` };
	return null;
}

/**
 * What falls behind the menus and every board, by the pictures that it belongs to: snow in December and
 * January, and then petals until Chinese New Year is over. Null for the rest of the year.
 */
export function fallingOn(day: string): 'christmas' | 'lunar' | null {
	if (['12', '01'].includes(day.slice(5, 7))) return 'christmas';
	return seasonOn(day)?.symbols === 'lunar' ? 'lunar' : null;
}

/** When the logo and the icon of the game wear the hat of Santa Claus */
export function isHatTime(day: string): boolean {
	const date = day.slice(5);
	return date >= '12-01' || date <= '01-15';
}

/** What Daily Levels show between the holidays, one after the other. Letters and pictures take turns. */
const DAILY_SETS: SymbolSet[] = [
	'shapes',
	'chinese',
	'sea',
	'katakana',
	'animals',
	'greek',
	'space',
	'japanese',
	'food',
	'korean'
];
const DAY = 24 * 60 * 60 * 1000;

function dailySet(day: string): SymbolSet {
	const holiday = holidaysIn(yearOf(day)).find(({ days }) => days.includes(day));
	return holiday?.symbols ?? DAILY_SETS[(Date.parse(day) / DAY) % DAILY_SETS.length];
}

/**
 * What a Daily Level shows in place of numbers. All Sizes of a day have the same set, and a bigger board
 * has every letter or picture of the smaller ones. A device without a connection makes them too, but what
 * the backend says counts, so a new version may change them.
 */
export const dailySymbols = (day: string, size: Size): Symbols =>
	drawSymbols(dailySet(day), size, randomFrom(`${day} symbols`));
