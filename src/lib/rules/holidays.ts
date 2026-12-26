import type { Size } from './board.ts';
import type { SymbolSet } from './symbols.ts';

interface Holiday {
	symbols: SymbolSet;
	/** When the start page suggests them. Both days belong to it, and it may go over New Year. */
	season: { from: string; to: string };
	/** When a Daily Level shows them */
	days: string[];
}

/** The boards of Daily Levels are made a week ahead, so release a new holiday long before its days. */
const HOLIDAYS: Holiday[] = [
	{ symbols: 'halloween', season: { from: '10-17', to: '10-31' }, days: ['10-31'] },
	{
		symbols: 'christmas',
		season: { from: '12-01', to: '01-07' },
		days: ['12-24', '12-25', '12-26']
	}
];

/** One a day is enough, because nobody can change the Symbols of a Daily Level. */
const DAILY_SIZE: Size = 6;

export interface Season {
	symbols: SymbolSet;
	/** Another one every year, such as christmas-2026 */
	name: string;
}

/** The season on a day like 2026-12-24, or null */
export function seasonOn(day: string): Season | null {
	const date = day.slice(5);
	for (const { symbols, season } of HOLIDAYS) {
		const { from, to } = season;
		const isLate = date >= from;
		const isEarly = date <= to;
		if (from <= to ? !isLate || !isEarly : !isLate && !isEarly) continue;
		// After New Year it is still the season of the year before
		const year = Number(day.slice(0, 4)) - (isLate ? 0 : 1);
		return { symbols, name: `${symbols}-${year}` };
	}
	return null;
}

/** When it snows behind the menus and every board */
export const isSnowTime = (day: string) => ['12', '01'].includes(day.slice(5, 7));

/** When the logo and the icon of the game wear the hat of Santa Claus */
export function isHatTime(day: string): boolean {
	const date = day.slice(5);
	return date >= '12-01' || date <= '01-15';
}

/** What a Daily Level shows in place of numbers, or null */
export function dailySymbols(day: string, size: Size): SymbolSet | null {
	if (size !== DAILY_SIZE) return null;
	return HOLIDAYS.find(({ days }) => days.includes(day.slice(5)))?.symbols ?? null;
}
