import { BOX, type Cells, type Size } from './board.ts';

/** On a smaller board, a Combo would do nearly everything. */
const hasCombos = (size: Size) => size >= 6;

/** The row, the column and the box of a cell */
export function groupsOf(size: Size, cell: number): number[][] {
	const { width, height } = BOX[size];
	const row = (i: number) => Math.floor(i / size);
	const column = (i: number) => i % size;
	const box = (i: number) => Math.floor(row(i) / height) * height + Math.floor(column(i) / width);
	const all = [...new Array(size * size).keys()];
	return [row, column, box].map((of) => all.filter((i) => of(i) === of(cell)));
}

/**
 * The cells that open after a correct number, in the order in which they do. Each is the last empty
 * one in the row, column or box of the number or of a cell that opened before it. Cells count from 0
 * in reading order, and a wrong number counts as empty.
 */
export function comboAfter(size: Size, cells: Cells, entered: number): number[] {
	if (!hasCombos(size)) return [];
	const isEmpty = cells.map((value) => !value);
	isEmpty[entered] = false;

	const solved = [entered];
	// Also goes over the cells that it adds
	for (const cell of solved) {
		for (const group of groupsOf(size, cell)) {
			const empty = group.filter((i) => isEmpty[i]);
			if (empty.length !== 1) continue;
			isEmpty[empty[0]] = false;
			solved.push(empty[0]);
		}
	}
	return solved.slice(1);
}

/**
 * The most cells that Combos can open in one game: one for each row, column and box. But boxes side
 * by side cover whole rows, so when they and all but one of these rows are full, the last row is too.
 * The same goes for columns. So every such group of boxes takes one away.
 */
export function mostOpened(size: Size): number {
	const { width, height } = BOX[size];
	return hasCombos(size) ? 3 * size - size / height - size / width : 0;
}
