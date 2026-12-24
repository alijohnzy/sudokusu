import { describe, expect, it } from 'vitest';
import { hasOneSolution, makeBoard, type Size } from './board.ts';

/** Reads a board written as text, where a dot is an empty cell. */
const cells = (text: string) =>
	[...text].filter((c) => /[\d.]/.test(c)).map((c) => (c === '.' ? 0 : Number(c)));

describe('hasOneSolution', () => {
	it('accepts a board with exactly one solution', () => {
		expect(
			hasOneSolution(
				9,
				cells(`
					53. .7. ...
					6.. 195 ...
					.98 ... .6.
					8.. .6. ..3
					4.. 8.3 ..1
					7.. .2. ..6
					.6. ... 28.
					... 419 ..5
					... .8. .79`)
			)
		).toBe(true);
	});

	it('refuses a board with two solutions', () => {
		// The 1s and 2s of the first and third row can swap places
		expect(hasOneSolution(4, cells('..34 3412 ..43 4321'))).toBe(false);
		expect(hasOneSolution(4, cells('1.34 3412 ..43 4321'))).toBe(true);
	});

	it.each([
		['row', '1313 2424 3131 4242'],
		['column', '1234 3412 1234 3412'],
		['box', '1234 2341 3412 4123']
	])('refuses a full board that repeats a number only in a %s', (_, text) => {
		expect(hasOneSolution(4, cells(text))).toBe(false);
	});

	it('uses boxes of three wide and two high on a 6×6', () => {
		expect(hasOneSolution(6, cells('123456 456123 231564 564231 312645 645312'))).toBe(true);
	});

	it('gives up on a trick board instead of freezing the game', () => {
		// 17 numbers and no solution. Without a limit this takes a computer half a minute.
		const start = performance.now();
		expect(
			hasOneSolution(
				9,
				cells('.....5.8....6.1.43..........1.5........1.6...3.......553.....61........4.........')
			)
		).toBe(false);
		expect(performance.now() - start).toBeLessThan(1000);
	});
});

describe('makeBoard', () => {
	// Width and height of the boxes, and the number of Givens players are used to
	const sizes: [Size, number, number, number][] = [
		[2, 2, 1, 2],
		[4, 2, 2, 5],
		[6, 3, 2, 11],
		[8, 4, 2, 26],
		[9, 3, 3, 32]
	];

	/** Counts solutions by trying every number in every cell, up to two. */
	function countSolutions(size: number, width: number, height: number, board: number[]): number {
		const i = board.indexOf(0);
		if (i < 0) return 1;
		const [x, y] = [i % size, Math.floor(i / size)];
		let count = 0;
		for (let number = 1; number <= size && count < 2; number++) {
			const clash = board.some((other, j) => {
				const [x2, y2] = [j % size, Math.floor(j / size)];
				const sameBox =
					Math.floor(x / width) === Math.floor(x2 / width) &&
					Math.floor(y / height) === Math.floor(y2 / height);
				return other === number && (x === x2 || y === y2 || sameBox);
			});
			if (!clash) count += countSolutions(size, width, height, board.with(i, number));
		}
		return count;
	}

	it.each(sizes)(
		'makes boards of size %i with exactly one solution',
		(size, width, height, usual) => {
			for (let n = 0; n < 20; n++) {
				const { givens, solution } = makeBoard(size);
				expect(countSolutions(size, width, height, givens)).toBe(1);

				expect(solution).toHaveLength(size * size);
				expect(givens).toEqual(solution.map((number, i) => (givens[i] ? number : 0)));
				const shown = givens.filter(Boolean).length;
				expect(shown).toBeGreaterThanOrEqual(usual);
				expect(shown).toBeLessThanOrEqual(usual + 3);
			}
		}
	);

	it('makes a different board every time', () => {
		expect(makeBoard(9).solution).not.toEqual(makeBoard(9).solution);
	});
});
