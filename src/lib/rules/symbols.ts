import type { Size } from './board.ts';

/**
 * What a board can show in place of the numbers. The word is part of links, which never expire: never
 * remove a set, change its word or the order of its Symbols. The names are for screen readers.
 */
export const SYMBOLS = {
	greek: {
		name: 'Greek',
		signs: ['Gamma', 'Delta', 'Theta', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega']
	},
	christmas: {
		name: 'Christmas',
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
	easter: {
		name: 'Easter',
		signs: ['egg', 'rabbit', 'chick', 'tulip', 'basket', 'carrot', 'lamb', 'butterfly', 'nest']
	}
} as const satisfies Record<string, { name: string; signs: readonly string[] }>;

export type SymbolSet = keyof typeof SYMBOLS;

export const isSymbolSet = (word: string): word is SymbolSet => Object.hasOwn(SYMBOLS, word);

/** What a screen reader says. Null stands for numbers. */
export const nameOf = (symbols: SymbolSet | null, number: number): string =>
	symbols ? SYMBOLS[symbols].signs[number - 1] : String(number);

/** Where the statistics of these games are. Numbers have only the Size, as always. */
export const statisticsKey = (size: Size, symbols: SymbolSet | null) =>
	symbols ? `${symbols}-${size}` : `${size}`;
