import { MOST_PLAYERS, type MatchRules, type MatchSize } from './match.ts';
import { isSymbols, isSymbolSet, joinSymbols, type Symbols, type SymbolSet } from './symbols.ts';

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;

/**
 * The kinds of Match. A new one is an entry in here, and its own rule in match.ts. The words are in
 * saved Matches, so never change one.
 */
export const KINDS = {
	score: { name: 'Score Match', text: 'The highest Score wins', lives: [null] },
	survival: { name: 'Survival', text: 'Out without Lives', lives: [1, 2, 3] }
} as const satisfies Record<string, { name: string; text: string; lives: (number | null)[] }>;
export type MatchKind = keyof typeof KINDS;

export const MATCH_SIZES = Object.keys(MOST_PLAYERS).map(Number) as MatchSize[];
/** The times per Turn, in seconds */
export const TURN_TIMES = [MINUTE, 5 * MINUTE, DAY, 3 * DAY];

/** What the Creator chooses. Nobody can change it afterwards. */
export interface MatchSettings extends MatchRules {
	kind: MatchKind;
	/** The time per Turn */
	seconds: number;
	/** Null for numbers. The Creator chooses a set, and the Match draws letters from it. */
	symbols: Symbols | null;
	/** Missing in Matches from before there was this choice. They have none. */
	hasHints?: boolean;
	/** The ones that this Match has drawn, as the backend saves them. See `joinSymbols`. */
	letters?: string;
}

/** For the first Match of a player */
export const FIRST_SETTINGS: MatchSettings = {
	kind: 'score',
	size: 9,
	lives: null,
	hasOpenMarks: false,
	seconds: DAY,
	symbols: null,
	hasHints: false
};

/** Whether all of this can be chosen, and goes together */
export function areSettings(settings: {
	[name in keyof MatchSettings]: unknown;
}): settings is MatchSettings & { symbols: SymbolSet | null; letters?: string } {
	const { kind, size, lives, hasOpenMarks, seconds, symbols, hasHints = false } = settings;
	const letters = settings.letters as string | undefined;
	const isOneOf = (choices: readonly unknown[], choice: unknown) => choices.includes(choice);
	return (
		isOneOf(Object.keys(KINDS), kind) &&
		isOneOf(KINDS[kind as MatchKind].lives, lives) &&
		isOneOf(MATCH_SIZES, size) &&
		isOneOf(TURN_TIMES, seconds) &&
		typeof hasOpenMarks === 'boolean' &&
		typeof hasHints === 'boolean' &&
		(symbols === null ||
			(isSymbolSet(symbols) && isSymbols(joinSymbols({ symbols, letters }), size as MatchSize)))
	);
}

/** Such as "9×9 Score Match" */
export const matchName = ({ kind, size }: Pick<MatchSettings, 'kind' | 'size'>) =>
	`${size}×${size} ${KINDS[kind].name}`;

/** In a quick Match everyone plays at the same time, so only those who are there take part. */
export const isQuick = ({ seconds }: Pick<MatchSettings, 'seconds'>) => seconds < DAY;

/** So much time is left when the reminder comes, in milliseconds. Quick Matches have none. */
export const REMINDER = 3 * 60 * MINUTE * 1000;
/** So long before an Invite closes, its Creator hears about it, in milliseconds */
export const CLOSING = DAY * 1000;

/** Running and not started Matches together, for one player */
export const MOST_AT_ONCE = 10;

/** Seconds between Start and the first Turn of a quick Match */
export const COUNTDOWN = 3;

/** Every player in a Match has another one of these colours, which are numbers from 0 */
export const COLOURS = 8;

/** The colour that a player gets: the one they want, or else the first free one */
export function freeColour(taken: number[], wanted?: number): number {
	const free = [...new Array(COLOURS).keys()].filter((colour) => !taken.includes(colour));
	return free.find((colour) => colour === wanted) ?? free[0];
}

/** Numbers and capital letters, without those that look alike */
const CHARACTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;

/** What stands in the link of a Match, such as K7RM4P */
export const makeCode = () =>
	Array.from({ length: CODE_LENGTH }, () => {
		return CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
	}).join('');

export type MatchPath = `/match/${string}`;

/** The same address is the Invite, the running Match and its end. */
export const matchPath = (code: string): MatchPath => `/match/${code}`;

const CODE = new RegExp(`^[${CHARACTERS}]{${CODE_LENGTH}}$`);

/** The code that somebody typed, or in the link that they pasted. Null when there is none. */
export function readCode(text: string): string | null {
	const [, inLink] = text.match(/\/match\/(\w+)/i) ?? [];
	const code = (inLink ?? text).replace(/[\s-]/g, '').toUpperCase();
	return CODE.test(code) ? code : null;
}
