import { SIZES, type Size } from './board.ts';

/**
 * What a board can show in place of the numbers. Links and saved games hold the word and the board as
 * numbers, so never remove a set, and never change its word or the order of its signs. The signs are
 * for screen readers, `text` is for sentences, and the pictures are in symbols/drawings.ts.
 */
export const SYMBOLS = {
	greek: {
		name: 'Greek',
		text: 'Greek letters',
		signs: ['Gamma', 'Delta', 'Theta', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega']
	},
	japanese: {
		name: 'Japanese',
		text: 'Japanese letters',
		signs: ['a', 'i', 'ke', 'ko', 'te', 'he', 'mu', 'ya', 'yo']
	},
	shapes: {
		name: 'Shapes',
		text: 'shapes',
		signs: ['ring', 'triangle', 'plus', 'heart', 'bolt', 'square', 'star', 'moon', 'hourglass']
	},
	christmas: {
		name: 'Christmas',
		text: 'Christmas pictures',
		signs: [
			'tree',
			'candy cane',
			'gift',
			'snowflake',
			'star',
			'stocking',
			'candle',
			'bauble',
			'gingerbread'
		]
	},
	halloween: {
		name: 'Halloween',
		text: 'Halloween pictures',
		signs: ['pumpkin', 'bat', 'hat', 'candy', 'moon', 'spider', 'ghost', 'cat', 'skull']
	}
} as const satisfies Record<string, { name: string; text: string; signs: readonly string[] }>;

export type SymbolSet = keyof typeof SYMBOLS;

export const SYMBOL_SETS = Object.keys(SYMBOLS) as SymbolSet[];

export const isSymbolSet = (word: unknown): word is SymbolSet =>
	typeof word === 'string' && Object.hasOwn(SYMBOLS, word);

/** What a screen reader says. Null stands for numbers. */
export const nameOf = (symbols: SymbolSet | null, number: number): string =>
	symbols ? SYMBOLS[symbols].signs[number - 1] : String(number);

/** For the end of a sentence about a board, such as " with Greek letters" */
export const inSymbols = (symbols: SymbolSet | null) =>
	symbols ? ` with ${SYMBOLS[symbols].text}` : '';

/** Where the statistics of these games are. Numbers have only the Size, as always. */
export const statisticsKey = (size: Size, symbols: SymbolSet | null) =>
	symbols ? `${symbols}-${size}` : `${size}`;

/** All there are, in the order in which they are saved */
export const STATISTICS_KEYS = [null, ...SYMBOL_SETS].flatMap((symbols) =>
	SIZES.map((size) => statisticsKey(size, symbols))
);
