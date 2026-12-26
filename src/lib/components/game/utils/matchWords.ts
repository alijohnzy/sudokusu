import type { MatchSettings } from '#lib/rules/matchSettings.ts';
import { listOf, type Named } from '#lib/rules/names.ts';
import { setOf, SYMBOLS } from '#lib/rules/symbols.ts';

export { listOf, nameOf } from '#lib/rules/names.ts';

// What a Match is called on the screen

/** How often the player finished ahead of somebody, and behind */
export interface HeadToHead {
	ahead: number;
	behind: number;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Such as "1 Turn" or "5 Turns" */
export const countName = (number: number, one: string, many = `${one}s`) =>
	`${number} ${number === 1 ? one : many}`;

export const timeName = (seconds: number) =>
	seconds < HOUR ? countName(seconds / MINUTE, 'minute') : countName(seconds / DAY, 'day');

/** What is left of a Turn, such as "0:42", "35 min", "23 h" or "2 days" */
export function leftName(milliseconds: number): string {
	const seconds = Math.ceil(milliseconds / 1000);
	if (seconds > 2 * DAY) return `${Math.floor(seconds / DAY)} days`;
	if (seconds > 2 * HOUR) return `${Math.floor(seconds / HOUR)} h`;
	if (seconds > 10 * MINUTE) return `${Math.floor(seconds / MINUTE)} min`;
	return `${Math.floor(seconds / MINUTE)}:${String(seconds % MINUTE).padStart(2, '0')}`;
}

/** How many days there are from now to another moment, where the player is */
function daysTo(moment: number, now: number): number {
	const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
	return Math.round((midnight(moment) - midnight(now)) / 1000 / DAY);
}
const format = (moment: number, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat('en-GB', options).format(moment);

/** Such as "today at 14:20" or "Monday at 09:05" */
export function momentName(moment: number, now: number): string {
	const day = ['today', 'tomorrow'][daysTo(moment, now)] ?? format(moment, { weekday: 'long' });
	return `${day} at ${format(moment, { hour: '2-digit', minute: '2-digit' })}`;
}

/** When something was, such as "today", "yesterday" or "23 December" */
export function dateName(moment: number, now = Date.now()): string {
	const days = -daysTo(moment, now);
	// The clock of the device can be late
	if (days < 2) return days === 1 ? 'yesterday' : 'today';
	const isLongAgo = days > 300;
	return format(moment, { day: 'numeric', month: 'long', ...(isLongAgo && { year: 'numeric' }) });
}

/** Such as "You were ahead 3 times, Ben 2" */
export function headToHeadName({ ahead, behind }: HeadToHead, name: string): string {
	const times = (number: number) => (number === 1 ? 'once' : number ? `${number} times` : 'never');
	if (!ahead && !behind) return 'So far, nobody was ahead';
	if (!ahead) return `You were never ahead, ${name} ${times(behind)}`;
	const isShort = ahead > 1 && behind > 1;
	return `You were ahead ${times(ahead)}, ${name} ${isShort ? behind : times(behind)}`;
}

export const livesName = (lives: number) => countName(lives, 'Life', 'Lives');

export const marksName = (hasOpenMarks: boolean) => (hasOpenMarks ? 'Open' : 'Secret');

export const hintsName = (hasHints = false) => (hasHints ? 'On' : 'Off');

export const symbolsName = (symbols: MatchSettings['symbols']) =>
	symbols ? SYMBOLS[setOf(symbols)].name : 'Numbers';

/** All settings that are not in the name of the Match */
export const factsOf = ({
	lives,
	symbols,
	hasOpenMarks,
	hasHints,
	seconds
}: MatchSettings): string[] => [
	...(lives ? [livesName(lives)] : []),
	symbolsName(symbols),
	`${marksName(hasOpenMarks)} Pencil Marks`,
	...(hasHints ? ['Hints'] : []),
	`${timeName(seconds)} per Turn`
];

/** Two letters of the Nickname, from its first two words when it has them */
export function lettersOf({ nickname }: Pick<Named, 'nickname'>): string {
	if (!nickname) return '?';
	const [first, second] = nickname.split(/[ _-]+/).filter(Boolean);
	const letters =
		second && /^\p{L}/u.test(second) ? [...first][0] + [...second][0].toUpperCase() : first;
	return [...letters].slice(0, 2).join('');
}

/** The headline at the end, for the names of those who won */
export function endName(winners: string[]): string {
	if (!winners.length) return 'Nobody won';
	if (winners.length > 1) return `${listOf(winners)} share the win`;
	return `${winners[0]} won${winners[0] === 'You' ? '!' : ''}`;
}
