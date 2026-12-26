import { setOf, type Symbols, type SymbolSet } from '#lib/rules/symbols.ts';
import type { SudokuCell } from '../ts/types';
import { effects } from './effects.svelte.ts';

/** For the style of an element: a colour, and the one for dark mode */
const colour = (day: string, night: string) => `--day: ${day}; --night: ${night}`;

const CIRCLE = 'M12 0a12 12 0 0 1 0 24a12 12 0 0 1 0-24z';
const LEAF = 'M12 0C19 5 20.5 12 13 19L14 24H11L11.6 19C3.5 12 5 5 12 0z';

const LEAVES = [
	colour('#ea580c', '#c2410c'),
	colour('#f59e0b', '#a16207'),
	colour('#b45309', '#7c2d12')
];

/** Leaves on a mound. Always the same ones, because this is a drawing. */
function heapOfLeaves(width: number, height: number) {
	const parts = [];
	for (let i = 0; i < 34; i++) {
		const x = (i * 89) % width;
		const y = 7 + ((i * 53) % (height - 7));
		// Most lie flat
		const turn = 90 + ((i * 47) % 100) - 50;
		// The ones at the edges are there twice, so that the next piece goes on without a seam
		for (const at of [x - width, x, x + width])
			if (at > -10 && at < width + 10)
				parts.push({ d: leafAt(at, y, turn), colour: LEAVES[i % 3] });
	}
	return [
		{ d: `M0 10Q${width / 4} 4 ${width / 2} 10T${width} 10V${height}H0z`, colour: LEAVES[2] },
		...parts
	];
}

/** A leaf 18 pixels long, turned around its middle */
function leafAt(x: number, y: number, turn: number): string {
	const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
	const at = (dx: number, dy: number) =>
		`${(x + dx * cos - dy * sin).toFixed(1)} ${(y + dx * sin + dy * cos).toFixed(1)}`;
	return `M${at(0, -9)}C${at(6, -4)} ${at(6, 3)} ${at(0, 9)}C${at(-6, 3)} ${at(-6, -4)} ${at(0, -9)}z`;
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
		heap: { width: 190, height: 32, parts: heapOfLeaves(190, 32) },
		crumb: { d: LEAF, width: 15, colours: LEAVES }
	}
};

/** What belongs to the pictures of a board, or else snow in winter. Nothing for a player who turned it off. */
export function weatherFor(symbols: Symbols | null): Weather | undefined {
	if (!effects.isOn) return;
	return (
		(symbols && WEATHER[setOf(symbols)]) ?? (effects.isSnowTime ? WEATHER.christmas : undefined)
	);
}

/** The edges fall off once for about so many numbers, but not for the first ones */
const TOO_MUCH = 12;
/** How much of the height is gone then */
const LOST = 0.6;

/** What lies on a board */
export interface OnBoard {
	/** From 0 to 1 */
	height: number;
	/** How often there was too much, so that the edges fell off */
	slides: number;
}

/**
 * Every number that the player finds adds the same, and a finished board is always full. So a large
 * one loses its edges more often, and the smallest ones never do.
 */
export function heapOn(cells: Pick<SudokuCell, 'isFixed' | 'isGiven'>[]): OnBoard {
	const own = cells.filter(({ isGiven }) => !isGiven);
	const found = own.filter(({ isFixed }) => isFixed);
	const most = Math.max(0, Math.round(own.length / TOO_MUCH) - 1);
	const all = ((1 + LOST * most) * found.length) / (own.length || 1);
	const slides = Math.min(most, Math.max(0, Math.floor((all - 1) / LOST) + 1));
	return { height: all - LOST * slides, slides };
}
