import { beforeEach, describe, expect, it } from 'vitest';
import { clearIndexedDB } from './indexedDB';
import { SudokuGame } from './sudoku.svelte';

describe('SudokuGame statistics', () => {
	beforeEach(clearIndexedDB);

	it('counts a mistake once when the game is won', async () => {
		const game = new SudokuGame();
		await expect.poll(() => game.init).toBe(false);
		await game.reload(4);

		const [id, cell] = [...game.sudoku].find(([, cell]) => !cell.isFixed)!;
		game.isValid(id, (cell.solution % 4) + 1);
		await game.handleGameWon();

		expect(game.statistics.modes[4].gamesWon).toBe(1);
		expect(game.statistics.modes[4].mistakes).toBe(1);
		expect(game.statistics.totalMistakes).toBe(1);
	});
});
