import type { Cells, Size } from '#lib/rules/board.ts';
import type { Player } from './player.svelte';
import { SudokuGame } from './sudoku.svelte';

/** One thing to try on a small board. The cells are in reading order, starting with 0. */
export interface Lesson {
	title: string;
	text: string;
	size: Size;
	/** Row by row, with a dot for an empty cell */
	givens: string;
	solution: string;
	/** What the player does, and what they read afterwards */
	task?: string;
	done?: string;
	/** The task is over when this cell has its number, or these Pencil Marks */
	goal?: { cell: number; marks?: number[] };
	/** What is there already */
	selected?: number;
	wrong?: { cell: number; number: number };
	marks?: Record<number, number[]>;
	/** The cell where only one number fits blinks at once, and not after 10 seconds */
	hasHint?: boolean;
	/** Lights up a row, a column and a box */
	showsLines?: boolean;
}

const SMALL = { size: 4, solution: '1234 3412 2143 4321' } as const;
const OPEN = '1... .4.2 2.4. ...1';

export const LESSONS: Lesson[] = [
	{
		title: 'Each number once',
		text: 'Every row, every column and every box has each number exactly once. That is the whole game.',
		...SMALL,
		givens: SMALL.solution,
		showsLines: true
	},
	{
		title: 'Enter a number',
		text: 'Tap a cell and then a number. The pale ones cannot go there, because its row, column or box already has them.',
		...SMALL,
		givens: '12.4 3.1. .1.3 43.1',
		task: 'Fill the empty cell in the top row.',
		done: 'Right! A correct number stays for good.',
		goal: { cell: 2 }
	},
	{
		title: 'Mistakes',
		text: 'A wrong number turns red and costs you Stars. You get 4 without a Mistake, 3 with one or two, and 2 with three or four.',
		...SMALL,
		givens: '12.. 34.2 .14. 4.21',
		wrong: { cell: 3, number: 3 },
		task: 'The red 3 is wrong. Tap it, then enter the right number.',
		done: 'Good. ⌫ takes a wrong number away too, but the Mistake still counts.',
		goal: { cell: 3 }
	},
	{
		title: 'Pencil Marks',
		text: 'Not sure yet? Tap the pencil, or tap the same cell twice. Everything turns green, and your numbers are only small notes. The same way leads back.',
		...SMALL,
		givens: OPEN,
		selected: 1,
		task: 'A 2 or a 3 fits in the cell with the frame. Note both.',
		done: 'They are never a Mistake. Tap a number again to take it away.',
		goal: { cell: 1, marks: [2, 3] }
	},
	{
		title: 'They tidy themselves up',
		text: 'A correct number takes its Pencil Marks away in its whole row, column and box.',
		...SMALL,
		givens: OPEN,
		selected: 4,
		marks: { 1: [2, 3], 3: [3, 4], 6: [1, 3], 12: [3, 4] },
		task: 'Enter the 3 and watch the small ones.',
		done: 'Only the 3 at the top right is still there, because it can still be right.',
		goal: { cell: 4 }
	},
	{
		title: 'Stuck? Wait a moment',
		text: 'Do nothing for 10 seconds, and a cell blinks where only one number fits. That works in your own games and on every Level. In a Match, its Creator decides.',
		...SMALL,
		givens: OPEN,
		hasHint: true,
		task: 'This one blinks right away. Tap it and see which number is left.',
		done: 'That is a Hint. It costs nothing but time.',
		goal: { cell: 2 }
	},
	{
		title: 'Combos',
		text: 'From 6×6 up, the last empty cell of a row, column or box opens by itself. That can open the next one, and so on.',
		size: 6,
		givens: '1.34.6 456123 231564 .642.1 312645 .45.12',
		solution: '123456 456123 231564 564231 312645 645312',
		selected: 1,
		task: 'Enter the 2 in the top row.',
		done: 'One number, and five more for free. Have fun!',
		goal: { cell: 1 }
	}
];

const read = (cells: string): Cells =>
	[...cells.replaceAll(' ', '')].map((cell) => (cell === '.' ? 0 : Number(cell)));

/** A board to try things on, with the rules of the real game. It counts nowhere and is never saved. */
export function practise(player: Player, lesson: Lesson): SudokuGame {
	const { size, wrong, marks } = lesson;
	const givens = read(lesson.givens);
	const game = new SudokuGame(player);
	game.isReplay = true;
	game.setPlace(
		{ size, symbols: null, givens, solution: read(lesson.solution) },
		{
			numbers: givens.map((_, cell) => (cell === wrong?.cell ? wrong.number : 0)),
			pencilMarks: givens.map((_, cell) => marks?.[cell] ?? []),
			time: 0,
			mistakes: 0
		}
	);
	return game;
}
