import type { MatchSettings } from '#lib/rules/matchSettings.ts';
import { SYMBOLS } from '#lib/rules/symbols.ts';
import type { MatchPlayer } from '../ts/match.svelte.ts';

// What a Match is called on the screen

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

/** Where the player is, such as "today at 14:20" or "Monday at 09:05" */
export function momentName(moment: number, now: number): string {
	const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
	const days = Math.round((midnight(moment) - midnight(now)) / 1000 / DAY);
	const format = (options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat('en-GB', options).format(moment);
	const day = ['today', 'tomorrow'][days] ?? format({ weekday: 'long' });
	return `${day} at ${format({ hour: '2-digit', minute: '2-digit' })}`;
}

export const livesName = (lives: number) => countName(lives, 'Life', 'Lives');

export const marksName = (hasOpenMarks: boolean) => (hasOpenMarks ? 'Open' : 'Secret');

export const symbolsName = (symbols: MatchSettings['symbols']) =>
	symbols ? SYMBOLS[symbols].name : 'Numbers';

/** All settings that are not in the name of the Match */
export const factsOf = ({ lives, symbols, hasOpenMarks, seconds }: MatchSettings): string[] => [
	...(lives ? [livesName(lives)] : []),
	symbolsName(symbols),
	`${marksName(hasOpenMarks)} Pencil Marks`,
	`${timeName(seconds)} per Turn`
];

type Named = Pick<MatchPlayer, 'nickname' | 'isDeleted'>;

export const nameOf = ({ nickname, isDeleted }: Named) =>
	nickname ?? (isDeleted ? 'Deleted player' : 'Hidden player');

/** Two letters of the Nickname, from its first two words when it has them */
export function lettersOf({ nickname }: Named): string {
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

/** Such as "Ada, Ben and Zoe", or "Ada, Ben and 2 others" */
export function listOf(names: string[], most = Infinity): string {
	if (names.length > most)
		return listOf([...names.slice(0, most - 1), `${names.length - most + 1} others`]);
	return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
