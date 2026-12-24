import { beforeEach, describe, expect, it } from 'vitest';
import { hasOneSolution } from '#lib/rules/board.ts';
import { clearIndexedDB } from './indexedDB';
import { Player } from './player.svelte';
import type { SudokuGame } from './sudoku.svelte';
import type { SudokuCell } from './types';

beforeEach(clearIndexedDB);

async function openGame() {
	const player = new Player();
	await expect.poll(() => player.isLoading).toBe(false);
	return { player, game: player.normalGame };
}

/** Starts a new 4×4 and picks an empty cell with two different wrong numbers for it. */
async function startGame() {
	const { player, game } = await openGame();
	game.newGame(4);
	const [id, cell] = [...game.sudoku].find(([, cell]) => !cell.isFixed)!;
	const [wrong, otherWrong] = [1, 2, 3, 4].filter((number) => number !== cell.solution);
	return { player, game, id, right: cell.solution, wrong, otherWrong };
}

describe('SudokuGame statistics', () => {
	it('counts a mistake once when the game is won', async () => {
		const { player, game, id, wrong } = await startGame();

		game.enterNumber(id, wrong);
		await game.handleGameWon();

		expect(player.statistics.modes[4].gamesWon).toBe(1);
		expect(player.statistics.modes[4].mistakes).toBe(1);
		expect(player.statistics.totalMistakes).toBe(1);
	});
});

describe('entering a number', () => {
	it('counts every wrong number as a Mistake', async () => {
		const { game, id, wrong, otherWrong } = await startGame();

		game.enterNumber(id, wrong);
		game.enterNumber(id, otherWrong);
		game.enterNumber(id, wrong);

		expect(game.mistakes.current).toBe(3);
	});

	it('does not count the number already showing again', async () => {
		const { game, id, wrong } = await startGame();

		game.enterNumber(id, wrong);
		game.enterNumber(id, wrong);

		expect(game.mistakes.current).toBe(1);
		expect(game.sudoku.get(id)).toMatchObject({ val: wrong, isValid: false });
	});

	it('counts a wrong number again after it was erased', async () => {
		const { game, id, wrong } = await startGame();

		game.enterNumber(id, wrong);
		game.enterNumber(id, 0);
		expect(game.sudoku.get(id)).toMatchObject({ val: 0, isValid: true });
		game.enterNumber(id, wrong);

		expect(game.mistakes.current).toBe(2);
	});

	it('keeps a correct number for good', async () => {
		const { game, id, right, wrong } = await startGame();
		const left = game.remainingNumbers.get(right)!;

		game.enterNumber(id, right);
		game.enterNumber(id, right);
		game.enterNumber(id, wrong);

		expect(game.mistakes.current).toBe(0);
		expect(game.sudoku.get(id)).toMatchObject({ val: right, isFixed: true });
		expect(game.remainingNumbers.get(right)).toBe(left - 1);
	});
});

describe('a correct number', () => {
	/** Enters every solution except the last, and returns which cells each entry finished. */
	it('finishes a row, column, box or number with its last cell', async () => {
		const { game } = await startGame();
		const cells = [...game.sudoku.values()];
		const place = (cell: SudokuCell) => {
			game.enterNumber(game.cellID(cell.x, cell.y), cell.solution);
			return new Set(game.finishedBy(cell));
		};

		for (const cell of cells) {
			const wasEmpty = !cell.isFixed;
			const finished = place(cell);
			if (!wasEmpty) continue;

			const isDone = (group: SudokuCell[]) => group.every((other) => other.isFixed);
			const row = cells.filter((other) => other.y === cell.y);
			const sameNumber = cells.filter((other) => other.solution === cell.solution);
			expect(row.every((other) => finished.has(other))).toBe(isDone(row));
			expect(sameNumber.every((other) => finished.has(other))).toBe(isDone(sameNumber));
			expect([...finished].every((other) => other.isFixed)).toBe(true);
		}
		expect(game.isPuzzleComplete()).toBe(true);
	});
});

describe('the numbers used around a cell', () => {
	it('are the correct ones in its row, column and box', async () => {
		const { game } = await openGame();
		game.newGame(9);

		for (const cell of game.sudoku.values()) {
			const used = game.getUsedNumbers(cell);
			for (const other of game.sudoku.values()) {
				const isNear = other.x === cell.x || other.y === cell.y || game.isSameBox(other, cell);
				if (other.isGiven && isNear) expect(used).toContain(other.val);
			}
			if (!cell.isGiven) expect(used).not.toContain(cell.solution);
		}
	});

	it('do not include a Mistake in another cell', async () => {
		const { game } = await openGame();
		game.newGame(9);
		const empty = [...game.sudoku.values()].filter((cell) => !cell.isFixed);
		const [cell, wrong] = empty
			.flatMap((cell) => empty.map((other) => [cell, other]))
			.find(([a, b]) => a.y === b.y && a.solution !== b.solution)!;

		game.enterNumber(game.cellID(wrong.x, wrong.y), cell.solution);

		expect(wrong.isValid).toBe(false);
		expect(game.getUsedNumbers(cell)).not.toContain(cell.solution);
		expect(game.getUsedNumbers(wrong)).toContain(cell.solution);
	});
});

describe('a new board', () => {
	const givens = (game: SudokuGame) =>
		[...game.sudoku.values()].map((cell) => (cell.isGiven ? cell.val : 0));

	it('has exactly one solution', async () => {
		const { game } = await openGame();
		game.newGame(9);

		expect(hasOneSolution(9, givens(game))).toBe(true);
	});

	it('remembers its Givens after numbers were entered and the game was reopened', async () => {
		const { game, id, right } = await startGame();
		const before = givens(game);

		game.enterNumber(id, right);
		await game.save();
		const { game: reopened } = await openGame();

		expect(reopened.sudoku.get(id)).toMatchObject({ val: right, isFixed: true });
		expect(givens(reopened)).toEqual(before);
		expect(before.filter(Boolean).length).toBeGreaterThan(0);
	});
});
