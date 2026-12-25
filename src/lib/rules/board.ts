export type Size = 2 | 4 | 6 | 8 | 9;
export const SIZES: Size[] = [2, 4, 6, 8, 9];

/** Every cell of a board in reading order. 0 is an empty cell. */
export type Cells = number[];

export const BOX: Record<Size, { width: number; height: number }> = {
	2: { width: 2, height: 1 },
	4: { width: 2, height: 2 },
	6: { width: 3, height: 2 },
	8: { width: 4, height: 2 },
	9: { width: 3, height: 3 }
};

/**
 * Normal boards need about a thousand steps at most. Trick boards can need billions, which would
 * freeze the game.
 */
const MAX_STEPS = 100_000;

/** How many Givens a new board has. A few boards need one more to keep a single solution. */
const GIVENS: Record<Size, number> = { 2: 2, 4: 5, 6: 11, 8: 26, 9: 32 };

export function shuffle<T>(items: T[], random = Math.random): T[] {
	for (let i = items.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[items[i], items[j]] = [items[j], items[i]];
	}
	return items;
}

/**
 * Finds up to `limit` solutions, or none at all if the board is too hard. With `random`, it looks
 * for them in an order that depends on it.
 */
function solve(size: Size, board: Cells, limit: number, random?: () => number): Cells[] {
	const box = BOX[size];
	const cells = [...board];
	const empty: number[] = [];
	const solutions: Cells[] = [];
	let steps = 0;

	// The numbers used in each row, column and box, one bit per number
	const rows = new Array(size).fill(0);
	const columns = new Array(size).fill(0);
	const boxes = new Array(size).fill(0);
	const rowOf = (i: number) => Math.floor(i / size);
	const columnOf = (i: number) => i % size;
	const boxOf = (i: number) =>
		Math.floor(rowOf(i) / box.height) * (size / box.width) + Math.floor(columnOf(i) / box.width);

	const isUsed = (i: number, number: number) =>
		(rows[rowOf(i)] | columns[columnOf(i)] | boxes[boxOf(i)]) & (1 << number);
	const toggle = (i: number, number: number) => {
		rows[rowOf(i)] ^= 1 << number;
		columns[columnOf(i)] ^= 1 << number;
		boxes[boxOf(i)] ^= 1 << number;
	};
	const optionsFor = (i: number) => {
		const options: number[] = [];
		for (let number = 1; number <= size; number++) if (!isUsed(i, number)) options.push(number);
		return options;
	};

	for (const [i, number] of cells.entries()) {
		if (!number) empty.push(i);
		else if (isUsed(i, number)) return [];
		else toggle(i, number);
	}
	if (random) shuffle(empty, random);

	/** Returns true when the search can stop. */
	function search(): boolean {
		if (++steps > MAX_STEPS) return true;
		if (!empty.length) return solutions.push([...cells]) === limit;

		// The cell with the fewest options has the fewest wrong turns
		let best = 0;
		let options = optionsFor(empty[0]);
		for (let k = 1; k < empty.length && options.length > 1; k++) {
			const others = optionsFor(empty[k]);
			if (others.length < options.length) [best, options] = [k, others];
		}

		if (random) shuffle(options, random);
		const [i] = empty.splice(best, 1);
		const stop = options.some((number) => {
			cells[i] = number;
			toggle(i, number);
			const stop = search();
			toggle(i, number);
			return stop;
		});
		cells[i] = 0;
		empty.push(i);
		return stop;
	}

	search();
	return steps > MAX_STEPS ? [] : solutions;
}

/** The only solution, or null when there are none, several, or it takes too long to find out. */
export function findSolution(size: Size, cells: Cells): Cells | null {
	const solutions = solve(size, cells, 2);
	return solutions.length === 1 ? solutions[0] : null;
}

export const hasOneSolution = (size: Size, cells: Cells) => findSolution(size, cells) !== null;

/**
 * Makes a random board with exactly one solution. The same `random` makes the same board, and Daily
 * Levels need that forever: see daily.ts before changing anything that this uses.
 */
export function makeBoard(size: Size, random = Math.random): { givens: Cells; solution: Cells } {
	const [solution] = solve(size, new Array(size * size).fill(0), 1, random);
	const givens = [...solution];
	let left = givens.length;

	for (const i of shuffle([...givens.keys()], random)) {
		if (left === GIVENS[size]) break;
		givens[i] = 0;
		if (hasOneSolution(size, givens)) left--;
		else givens[i] = solution[i];
	}
	return { givens, solution };
}
