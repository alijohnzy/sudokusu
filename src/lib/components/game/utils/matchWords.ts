import type { MatchSettings } from '#lib/rules/matchSettings.ts';
import { SYMBOLS } from '#lib/rules/symbols.ts';
import type { MatchPlayer } from '../ts/match.svelte.ts';

// What a Match is called on the screen

const HOUR = 60 * 60;

const count = (number: number, one: string, many = `${one}s`) =>
	`${number} ${number === 1 ? one : many}`;

export const timeName = (seconds: number) =>
	seconds < HOUR ? count(seconds / 60, 'minute') : count(seconds / (24 * HOUR), 'day');

export const livesName = (lives: number) => count(lives, 'Life', 'Lives');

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

/** Such as "Ada, Ben and Zoe" */
export const listOf = (names: string[]) =>
	names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
