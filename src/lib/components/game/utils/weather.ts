import { setOf, type Symbols, type SymbolSet } from '#lib/rules/symbols.ts';
import type { SudokuCell } from '../ts/types';
import { effects } from './effects.svelte.ts';

/** For the style of an element: a colour, and the one for dark mode */
const colour = (day: string, night: string) => `--day: ${day}; --night: ${night}`;

const CIRCLE = 'M12 0a12 12 0 0 1 0 24a12 12 0 0 1 0-24z';
const LEAF = 'M12 0C19 5 20.5 12 13 19L14 24H11L11.6 19C3.5 12 5 5 12 0z';
/** Of a plum tree */
const PETAL =
	'M12 24C8 21 3 15.5 3 9.5C3 4 6.4 1 9.6 1C11 1 12 2.4 12 3.4C12 2.4 13 1 14.4 1C17.6 1 21 4 21 9.5C21 15.5 16 21 12 24z';

const LEAVES = [
	colour('#ea580c', '#c2410c'),
	colour('#f59e0b', '#a16207'),
	colour('#b45309', '#7c2d12')
];

const PETALS = [
	colour('#f472b6', '#be185d'),
	colour('#fbcfe8', '#9d174d'),
	colour('#f9a8d4', '#831843')
];

/** Leaves or petals on a mound. Always the same ones, because this is a drawing. */
function heapOf(colours: string[], width: number, height: number, length: number, wide: number) {
	const parts = [];
	for (let i = 0; i < 34; i++) {
		const x = (i * 89) % width;
		const y = 7 + ((i * 53) % (height - 7));
		// Most lie flat
		const turn = 90 + ((i * 47) % 100) - 50;
		// The ones at the edges are there twice, so that the next piece goes on without a seam
		for (const at of [x - width, x, x + width])
			if (at > -10 && at < width + 10)
				parts.push({ d: leafAt(at, y, turn, length, wide), colour: colours[i % 3] });
	}
	return [
		{ d: `M0 10Q${width / 4} 4 ${width / 2} 10T${width} 10V${height}H0z`, colour: colours[2] },
		...parts
	];
}

/** A leaf of this length and half this width, turned around its middle, all in pixels */
function leafAt(x: number, y: number, turn: number, length: number, wide: number): string {
	const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
	const at = (dx: number, dy: number) =>
		`${(x + dx * cos - dy * sin).toFixed(1)} ${(y + dx * sin + dy * cos).toFixed(1)}`;
	const [end, low, high] = [length / 2, length / 6, -length / 4.5];
	return `M${at(0, -end)}C${at(wide, high)} ${at(wide, low)} ${at(0, end)}C${at(-wide, low)} ${at(-wide, high)} ${at(0, -end)}z`;
}

export interface Weather {
	/** What falls, 24 by 24 like the Symbols */
	piece: string;
	colours: string[];
	/** Of the nearest ones, in pixels */
	width: number;
	/** How far they turn to both sides, in degrees */
	turn: number;
	/** A piece of what lies there, which repeats itself */
	heap: { width: number; height: number; parts: { d: string; colour: string }[] };
	/** The small pieces that fall off a board, 24 by 24. The width of the largest ones is in pixels. */
	crumb: { d: string; width: number; colours: string[] };
	/** For what sticks together: the large one, 28 by 16, in the colours of what lies there */
	block?: string;
}

const WEATHER: Partial<Record<SymbolSet, Weather>> = {
	christmas: {
		piece: CIRCLE,
		colours: [colour('#a5c2e8', '#52627c')],
		width: 7,
		turn: 0,
		heap: {
			width: 240,
			height: 32,
			parts: [
				{
					d: 'M0 9C20 9 28 1 50 1S84 11 106 11S138 4 160 4S214 9 240 9V32H0z',
					colour: colour('#b6cdec', '#64748b')
				},
				{
					d: 'M0 11C20 11 28 3 50 3S84 13 106 13S138 6 160 6S214 11 240 11V32H0z',
					colour: colour('#e8f1fc', '#94a3b8')
				}
			]
		},
		crumb: {
			d: 'M4 9C2 3 10 0 14 2S23 4 23 11S21 23 14 22S9 24 5 21S0 13 4 9z',
			width: 7,
			colours: [colour('#c3d6f0', '#94a3b8')]
		},
		block:
			'M2 5C4 2 8 1 12 2S20 0 24 2S27 6 26 9S28 14 24 15S15 14 12 15S6 16 3 15S0 12 1 10S1 7 2 5z'
	},
	halloween: {
		piece: LEAF,
		colours: LEAVES,
		width: 14,
		turn: 80,
		heap: { width: 190, height: 32, parts: heapOf(LEAVES, 190, 32, 18, 6) },
		crumb: { d: LEAF, width: 15, colours: LEAVES }
	},
	lunar: {
		piece: PETAL,
		colours: PETALS,
		width: 11,
		turn: 120,
		heap: { width: 190, height: 32, parts: heapOf(PETALS, 190, 32, 13, 7) },
		crumb: { d: PETAL, width: 11, colours: PETALS }
	}
};

/** What belongs to the pictures of a board, or else what falls everywhere. Nothing for a player who turned it off. */
export function weatherFor(symbols: Symbols | null): Weather | undefined {
	if (!effects.isOn) return;
	const { everywhere } = effects;
	return (symbols && WEATHER[setOf(symbols)]) ?? (everywhere ? WEATHER[everywhere] : undefined);
}

/** How much of the height is gone when the edges fall off */
const LOST = 0.6;

/** What lies on a board */
export interface OnBoard {
	/** From 0 to 1 */
	height: number;
	/** Whether there was too much already, so that the edges fell off */
	hasFallen: boolean;
}

/**
 * Every number that the player finds adds the same, and a finished board is always full. On 8×8 and
 * 9×9 the edges fall off once, after two thirds of the game. More often would be nothing special.
 */
export function heapOn(cells: Pick<SudokuCell, 'isFixed' | 'isGiven'>[]): OnBoard {
	const own = cells.filter(({ isGiven }) => !isGiven);
	const share = own.filter(({ isFixed }) => isFixed).length / (own.length || 1);
	if (cells.length < 64) return { height: share, hasFallen: false };
	const all = (1 + LOST) * share;
	return all < 1 ? { height: all, hasFallen: false } : { height: all - LOST, hasFallen: true };
}
