import { findSolution, SIZES, type Cells, type Size } from './board.ts';
import { isSymbolSet, type SymbolSet } from './symbols.ts';

/**
 * The address of a Level. A shared Level has its whole board in there, so the same board is always the
 * same Level. For Daily Levels see daily.ts.
 */
export type LevelPath = ClassicPath | `/daily/${string}/${string}`;
type ClassicPath = `/classic/${string}/${string}`;

export interface Level {
	path: LevelPath;
	size: Size;
	/** Null for numbers */
	symbols: SymbolSet | null;
	givens: Cells;
	solution: Cells;
}

/** A 2×2 has only two empty cells, so it stays a tutorial */
export const LEVEL_SIZES = SIZES.filter((size) => size !== 2);

// Links never expire. To change how a board is written, add a new version next to this one.
const VERSION = '1';
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = BigInt(DIGITS.length);

/** All cells together are one large number, with a digit from 0 to `size` for each cell. */
const countBoards = (size: Size) => BigInt(size + 1) ** BigInt(size * size);

/** How many letters the largest board needs. Shorter ones are filled up, so there is one spelling. */
function lengthFor(size: Size): number {
	let length = 0;
	while (BASE ** BigInt(length) < countBoards(size)) length++;
	return length;
}

export function levelPath(size: Size, givens: Cells, symbols: SymbolSet | null = null): LevelPath {
	let rest = givens.reduce((sum, value) => sum * BigInt(size + 1) + BigInt(value), 0n);
	let board = '';
	for (let i = lengthFor(size); i > 0; i--) {
		board = DIGITS[Number(rest % BASE)] + board;
		rest /= BASE;
	}
	// The board stays last, so that a link which a chat cuts off is refused
	return `/classic/${size}x${size}/${symbols ? `${symbols}/` : ''}${VERSION}${board}`;
}

function readGivens(size: Size, board: string): Cells | null {
	const digits = [...board.slice(1)].map((letter) => DIGITS.indexOf(letter));
	if (board[0] !== VERSION || digits.length !== lengthFor(size) || digits.includes(-1)) return null;

	let rest = digits.reduce((sum, digit) => sum * BASE + BigInt(digit), 0n);
	if (rest >= countBoards(size)) return null;
	const givens: Cells = [];
	for (let i = size * size; i > 0; i--) {
		givens.unshift(Number(rest % BigInt(size + 1)));
		rest /= BigInt(size + 1);
	}
	return givens;
}

/**
 * Reads the two parts of a link that say which board it is. Anyone can write a link, so it says
 * when one is `broken`, or `unfair` because nobody could compete on that board.
 */
export function readLevel(
	sizeText: string,
	board: string,
	symbols: SymbolSet | null = null
): Level | 'broken' | 'unfair' {
	const size = LEVEL_SIZES.find((size) => sizeText === `${size}x${size}`);
	const givens = size && readGivens(size, board);
	if (!givens) return 'broken';

	const filled = givens.filter(Boolean).length / givens.length;
	const solution = filled >= 0.3 && filled <= 0.7 && findSolution(size, givens);
	if (!solution) return 'unfair';
	return { path: levelPath(size, givens, symbols), size, symbols, givens, solution };
}

/** The shared Level at this address, or null when there is none */
export function levelAt(path: string): Level | null {
	const [, mode, size = '', ...rest] = path.split('/');
	const symbols = rest.length > 1 && isSymbolSet(rest[0]) ? rest[0] : null;
	const level = mode === 'classic' && readLevel(size, rest.at(-1)!, symbols);
	return level && typeof level === 'object' && level.path === path ? level : null;
}
