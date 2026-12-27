import { beforeEach, describe, expect, it } from 'vitest';
import { hasOneSolution } from '#lib/rules/board.ts';
import { dailyPath, dayOf } from '#lib/rules/daily.ts';
import { levelAt, type Level } from '#lib/rules/level.ts';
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

describe('the Collection', () => {
	const LEVEL = levelAt('/classic/6x6/greek-02468A/18S3RM8S5akRJBv9rh')!;
	const found = {
		'greek-0': 0,
		'greek-2': 0,
		'greek-4': 0,
		'greek-6': 0,
		'greek-8': 0,
		'greek-A': 0
	};

	it('has every letter that was on the screen, and counts the ones that the player placed', async () => {
		const { player, game } = await openGame();
		game.startLevel(LEVEL);
		expect(player.statistics.collection).toBeUndefined();
		game.resume();
		expect(player.statistics.collection).toEqual(found);

		const first = game.cellID(4, 2);
		game.enterNumber(first, 2);
		expect(player.statistics.collection).toEqual(found);
		// A Combo opens four more cells, which the player has not placed
		expect(game.enterNumber(first, 1)).toHaveLength(5);
		expect(game.enterNumber(first, 1)).toEqual([]);
		expect(player.statistics.collection).toEqual({ ...found, 'greek-0': 1 });

		game.pause();
		await expect
			.poll(async () => (await openGame()).player.totals.collection)
			.toEqual({ ...found, 'greek-0': 1 });
	});

	it('does not count a Replay, and numbers are not in it', async () => {
		const { player, game } = await openGame();
		game.newGame(4);
		game.resume();
		game.pause();
		player.results.set(LEVEL.path, { mistakes: 0, time: 60 });
		game.startLevel(LEVEL);
		game.resume();
		game.enterNumber(game.cellID(4, 2), 1);
		game.pause();
		expect(player.statistics.collection).toBeUndefined();
	});
});

describe('numbers in place of the Symbols of a Daily Level', () => {
	const symbols = 'greek-0369';
	const shared = levelAt(`/classic/4x4/${symbols}/10439xb0`)!;
	const daily = (): Level => ({ ...shared, path: dailyPath(dayOf(Date.now()), 4) });
	const shown = ({ symbols, withNumbers, canSwitch }: SudokuGame) => ({
		symbols,
		withNumbers,
		canSwitch
	});

	it('count once the clock runs with them, and then they stay', async () => {
		const { player, game } = await openLevel(daily());
		game.resume();
		game.pause();
		expect(shown(game)).toEqual({ symbols, withNumbers: false, canSwitch: true });
		game.switchSymbols();
		expect(shown(game)).toEqual({ symbols: null, withNumbers: false, canSwitch: true });
		// It was only a look
		game.switchSymbols();
		game.resume();
		game.pause();
		expect(shown(game)).toEqual({ symbols, withNumbers: false, canSwitch: true });

		game.switchSymbols();
		game.resume();
		game.pause();
		const now = { symbols: null, withNumbers: true, canSwitch: false };
		expect(shown(game)).toEqual(now);
		expect(game.toPlace()).toMatchObject({ withNumbers: true });
		await expect
			.poll(async () => {
				const saved = (await openGame()).player.startedLevels.get(game.path!);
				return saved && shown(saved);
			})
			.toEqual(now);

		for (const [id, cell] of game.sudoku) game.enterNumber(id, cell.solution);
		await game.handleGameWon();
		expect(player.results.get(game.path!)).toMatchObject({ withNumbers: true });
		expect(player.statistics.modes[4].gamesWon).toBe(1);

		// For fun, both are possible at any time
		game.startLevel(daily(), true);
		game.resume();
		game.pause();
		expect(game.canSwitch).toBe(true);
		game.switchSymbols();
		expect(game.symbols).toBe(symbols);
	});

	it('are not there on a shared Level, which would be another one with them', async () => {
		const { game } = await openLevel(shared, true);
		game.resume();
		game.pause();
		expect(shown(game)).toEqual({ symbols, withNumbers: false, canSwitch: false });
	});

	async function openLevel(level: Level, wantsNumbers = false) {
		const { player } = await openGame();
		const game = player.levelGame(level.path, level.size);
		game.startLevel(level, wantsNumbers);
		return { player, game };
	}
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
			const [step] = game.enterNumber(game.cellID(cell.x, cell.y), cell.solution);
			return new Set(step?.finished);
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

/** In the same row, column or box */
const isNear = (game: SudokuGame, a: SudokuCell, b: SudokuCell) =>
	a.x === b.x || a.y === b.y || game.isSameBox(a, b);

describe('Pencil Marks', () => {
	it('go away in the row, column and box of a correct number, and nowhere else', async () => {
		const { game } = await openGame();
		game.newGame(9);
		const cells = [...game.sudoku.values()];
		const empty = cells.filter((cell) => !cell.isFixed);
		for (const cell of empty) for (let number = 1; number <= 9; number++) cell.guess.add(number);
		const [entry] = empty;
		const id = game.cellID(entry.x, entry.y);

		// A Mistake says nothing about the other cells
		game.enterNumber(id, (entry.solution % 9) + 1);
		for (const cell of empty) expect(cell.guess.size).toBe(9);

		const solved = game.enterNumber(id, entry.solution).map(({ cell }) => cell);
		for (const cell of empty.filter((cell) => !solved.includes(cell)))
			for (let number = 1; number <= 9; number++) {
				const isRuledOut = solved.some((one) => one.val === number && isNear(game, one, cell));
				expect(cell.guess.has(number)).toBe(!isRuledOut);
			}
	});
});

describe('a Combo', () => {
	const idOf = (game: SudokuGame, { x, y }: SudokuCell) => game.cellID(x, y);
	const emptyCells = (game: SudokuGame) => [...game.sudoku.values()].filter((cell) => !cell.val);

	/** Enters correct numbers until one of them opens more cells. */
	async function startCombo(size: 6 | 8 | 9, prepare?: (game: SudokuGame) => void) {
		const { player, game } = await openGame();
		game.newGame(size);
		prepare?.(game);
		for (const cell of game.sudoku.values()) {
			const left = new Map(game.remainingNumbers);
			const steps = game.enterNumber(idOf(game, cell), cell.solution);
			if (steps.length > 1) return { player, game, steps, left };
		}
		throw new Error('A board always has one');
	}

	it.each([6, 8, 9] as const)(
		'opens cells as if the player had entered them on %i×%i',
		async (size) => {
			const { game, steps, left } = await startCombo(size, (game) => {
				for (const cell of emptyCells(game))
					for (let number = 1; number <= size; number++) cell.guess.add(number);
			});

			for (const { cell, finished } of steps) {
				expect(cell).toMatchObject({ val: cell.solution, isFixed: true, isValid: true });
				expect(cell.guess.size).toBe(0);
				for (const other of game.sudoku.values())
					if (isNear(game, cell, other)) expect(other.guess).not.toContain(cell.val);
				// It was the last one somewhere
				if (cell !== steps[0].cell) expect(finished).toContain(cell);
				left.set(cell.val, left.get(cell.val)! - 1);
			}
			expect(new Map(game.remainingNumbers)).toEqual(left);
			expect(game.mistakes.current).toBe(0);
		}
	);

	it('is saved with the number that started it', async () => {
		const { game, steps } = await startCombo(9);
		await game.save();

		const { game: reopened } = await openGame();
		for (const { cell } of steps)
			expect(reopened.sudoku.get(idOf(game, cell))).toMatchObject({ val: cell.val, isFixed: true });
		expect(emptyCells(reopened).length).toBe(emptyCells(game).length);
	});

	it('does not start with a Mistake, and replaces one', async () => {
		const { game } = await openGame();
		// Three numbers finish it, see e2e/combos.test.ts
		game.startLevel(levelAt('/classic/6x6/18S3RM8S5akRJBv9rh')!);
		const first = game.sudoku.get(game.cellID(4, 2))!;
		const opened = game.sudoku.get(game.cellID(6, 2))!;

		expect(game.enterNumber(idOf(game, opened), 6)).toEqual([]);
		expect(game.enterNumber(idOf(game, first), 2)).toEqual([]);
		expect(emptyCells(game)).toHaveLength(12);

		const steps = game.enterNumber(idOf(game, first), 1);
		expect(steps.map(({ cell }) => cell.val)).toEqual([1, 3, 4, 2, 3]);
		expect(opened).toMatchObject({ val: 3, isFixed: true, isValid: true });
		expect(game.mistakes.current).toBe(2);
	});

	it.each([2, 4] as const)('does not exist on %i×%i', async (size) => {
		const { game } = await openGame();
		game.newGame(size);
		for (const cell of emptyCells(game))
			expect(game.enterNumber(idOf(game, cell), cell.solution)).toHaveLength(1);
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
				if (other.isGiven && isNear(game, cell, other)) expect(used).toContain(other.val);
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
