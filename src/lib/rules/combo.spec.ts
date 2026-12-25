import { describe, expect, it } from 'vitest';
import { makeBoard, SIZES, type Cells } from './board.ts';
import { comboAfter, mostOpened } from './combo.ts';

/** A finished 6×6 board, with boxes of 3×2 */
const FULL = [
	[1, 2, 3, 4, 5, 6],
	[4, 5, 6, 1, 2, 3],
	[2, 3, 1, 5, 6, 4],
	[5, 6, 4, 2, 3, 1],
	[3, 1, 2, 6, 4, 5],
	[6, 4, 5, 3, 1, 2]
].flat();
/** The cell in this row and column, counted from 0 */
const at = (row: number, column: number) => 6 * row + column;
const without = (...empty: number[]) => FULL.map((value, i) => (empty.includes(i) ? 0 : value));

describe('a Combo', () => {
	it.each([
		['row', at(0, 0), at(0, 5), [at(4, 5), at(5, 5)]],
		['column', at(0, 0), at(5, 0), [at(5, 4), at(5, 5)]],
		['box', at(0, 0), at(1, 1), [at(1, 4), at(1, 5)]]
	])('opens the last empty cell of a %s', (_, entered, last, others) => {
		expect(comboAfter(6, without(last, ...others), entered)).toEqual([last]);
	});

	it('goes on from every cell that it opens', () => {
		const chain = [at(0, 5), at(3, 5), at(3, 1)];
		// It ends here, because every row, column and box of these has two of them
		const left = [at(4, 1), at(4, 3), at(5, 1), at(5, 3)];
		expect(comboAfter(6, without(...chain, ...left), at(0, 0))).toEqual(chain);
	});

	it('leaves a row, column or box with two empty cells alone', () => {
		const cells = without(at(0, 4), at(0, 5), at(1, 1), at(1, 2), at(4, 0), at(5, 0));
		expect(comboAfter(6, cells, at(0, 0))).toEqual([]);
	});

	it('only starts around the number just entered', () => {
		expect(comboAfter(6, without(at(5, 5)), at(0, 0))).toEqual([]);
	});

	it('can finish the board', () => {
		const { givens, solution } = makeBoard(9);
		const cells = [...givens];
		let entered = 0;
		for (const [i, value] of solution.entries()) {
			if (cells[i]) continue;
			cells[i] = value;
			entered++;
			for (const opened of comboAfter(9, cells, i)) cells[opened] = solution[opened];
		}
		expect(cells).toEqual(solution);
		expect(entered).toBeLessThan(givens.filter((value) => !value).length);
	});

	it.each([
		[2, [0, 2, 2, 1]],
		[4, [1, 0, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1]]
	] as [2 | 4, Cells][])('does not exist on %i×%i', (size, cells) => {
		expect(comboAfter(size, cells, size === 2 ? 1 : 0)).toEqual([]);
	});
});

it.each(SIZES)('opens no more cells of a %i×%i than it can', (size) => {
	const shuffled = (items: number[]) =>
		items.map((item) => [Math.random(), item]).sort(([a], [b]) => a - b);
	for (let round = 0; round < 40; round++) {
		const cells: Cells = new Array(size * size).fill(0);
		let opened = 0;
		for (const [, i] of shuffled([...cells.keys()])) {
			if (cells[i]) continue;
			cells[i] = 1;
			for (const other of comboAfter(size, cells, i)) {
				cells[other] = 1;
				opened++;
			}
		}
		expect(cells).not.toContain(0);
		expect(opened).toBeLessThanOrEqual(mostOpened(size));
	}
});
