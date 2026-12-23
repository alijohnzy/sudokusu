import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { browser } from '$app/env';
import { BOX, makeBoard } from '#lib/rules/board.ts';
import { starsFor } from '#lib/rules/stars.ts';
import {
	type BoxSize,
	type GameMode,
	type MistakeCount,
	type SudokuCell,
	type TimeCount,
	type Statistics,
	DEFAULT_STATISTICS,
	type gameState
} from './types';
import { storeInIndexedDB, fetchFromIndexedDB, saveTime, loadTime, GAME_STORE } from './indexedDB';

export class SudokuGame {
	sudoku: SvelteMap<number, SudokuCell> = new SvelteMap();
	mistakes: MistakeCount = $state({ current: 0, total: 0 });
	statistics: Statistics = $state(DEFAULT_STATISTICS);
	autoPause: number = $state(60);
	size: GameMode | 0 = $state(0);
	init = $state(true);
	time: TimeCount = $state({ timeElapsed: 0, totalTime: 0 });
	lastInteractionTime = $state(Date.now());
	remainingNumbers = new SvelteMap<number, number>();
	boxSize = $derived(this.getBoxSize());

	constructor() {
		if (browser) {
			Promise.all([this.loadGame(), this.loadTime(), this.loadStatistics()])
				.then(([loaded]) => {
					if (!loaded) {
						this.reload(); // Default size if no saved game
					}
					this.init = false;
				})
				.catch(console.error);
		} else {
			this.init = false;
		}
	}

	async reload(size = 9) {
		if (this.init) return;
		if (size !== this.size) {
			this.size = size as GameMode;
			this.generateSudoku();
			this.mistakes.current = 0;
			this.time.timeElapsed = 0;
			this.calculateRemainingNumbers();
			this.saveGame();
			this.saveStatistics();
		}
	}
	async reset() {
		this.generateSudoku();
		this.mistakes.current = 0;
		this.calculateRemainingNumbers();
		this.saveGame();
		this.saveStatistics();
	}

	// Add method to update time
	updateTime() {
		this.time.timeElapsed++;
		this.time.totalTime++;

		const mode = this.size as GameMode;
		this.statistics.modes[mode].totalPlayTime++;

		this.saveTime().catch(console.error);
	}

	// Update interaction time
	updateInteraction() {
		this.lastInteractionTime = Date.now();
	}

	async loadTime(): Promise<void> {
		const loadedTime = await loadTime();
		this.time = {
			timeElapsed: loadedTime.timeElapsed ?? 0,
			totalTime: loadedTime.totalTime ?? 0
		};
	}

	getBoxSize(): BoxSize {
		return BOX[this.size || 9];
	}

	reduceRemainingNumbers(val: number) {
		const currentCount = this.remainingNumbers.get(val) ?? 0;
		this.remainingNumbers.set(val, currentCount - 1 > 0 ? currentCount - 1 : 0);
	}

	calculateRemainingNumbers() {
		this.remainingNumbers.clear();

		// Initialize counts
		for (let i = 1; i <= this.size; i++) {
			this.remainingNumbers.set(i, this.size);
		}

		// Subtract used numbers
		for (const cell of this.sudoku.values()) {
			if (cell.isFixed) {
				const current = this.remainingNumbers.get(cell.val) ?? 0;
				this.remainingNumbers.set(cell.val, current - 1);
			}
		}
	}

	private async loadStatistics(): Promise<void> {
		const stats = (await fetchFromIndexedDB('statistics')) as Statistics;
		if (stats) {
			this.statistics = stats;
		}
	}

	private async saveStatistics(): Promise<void> {
		await storeInIndexedDB('statistics', this.statistics);
	}

	async handleGameWon() {
		const mode = this.size as GameMode;
		const modeStats = this.statistics.modes[mode];

		// Mistakes are already added to the statistics as they happen, in countMistake()
		modeStats.gamesWon++;

		switch (starsFor(this.mistakes.current)) {
			case 4:
				modeStats.perfectGames++;
				break;
			case 3:
				modeStats.threeStarGames++;
				break;
			case 2:
				modeStats.twoStarGames++;
				break;
			case 1:
				modeStats.oneStarGames++;
				break;
		}

		if (!modeStats.fastestWin || this.time.timeElapsed < modeStats.fastestWin) {
			modeStats.fastestWin = this.time.timeElapsed;
		}
		if (!modeStats.longestWin || this.time.timeElapsed > modeStats.longestWin) {
			modeStats.longestWin = this.time.timeElapsed;
		}

		this.statistics.totalGamesWon++;

		await this.saveStatistics();
	}

	generateSudoku(): void {
		this.sudoku.clear();
		if (this.size === 0) return; // No size chosen yet

		const { givens, solution } = makeBoard(this.size);
		for (const [i, val] of givens.entries()) {
			const x = (i % this.size) + 1;
			const y = Math.floor(i / this.size) + 1;
			this.sudoku.set(this.cellID(x, y), {
				x,
				y,
				val,
				isFixed: val !== 0,
				isGiven: val !== 0,
				isValid: true,
				solution: solution[i],
				guess: new SvelteSet()
			});
		}
	}

	cellID(x: number, y: number): number {
		return this.size * (y - 1) + x;
	}

	/** Enters a number, or erases it with 0. A correct number stays for good. */
	enterNumber(id: number, num: number): void {
		const cell = this.sudoku.get(id);
		// Entering the number already showing is not another Mistake
		if (!cell || cell.isFixed || cell.val === num) return;

		cell.val = num;
		cell.isValid = num === 0 || num === cell.solution;
		if (!cell.isValid) {
			this.countMistake();
		} else if (num !== 0) {
			cell.isFixed = true;
			cell.guess.clear();
			this.updateGuessesInBox(cell.x, cell.y, num);
			this.reduceRemainingNumbers(num);
		}
	}

	private countMistake() {
		this.mistakes.current++;
		this.mistakes.total++;

		const mode = this.size as GameMode;
		this.statistics.modes[mode].mistakes++;
		this.statistics.totalMistakes++;
		this.saveStatistics();
	}

	getUsedNumbersInBox(x: number, y: number): Set<number> {
		const boxStartX = Math.floor((x - 1) / this.boxSize.width) * this.boxSize.width + 1;
		const boxStartY = Math.floor((y - 1) / this.boxSize.height) * this.boxSize.height + 1;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- made new on every call
		const usedNumbers = new Set<number>();

		for (let i = boxStartY; i < boxStartY + this.boxSize.height; i++) {
			for (let j = boxStartX; j < boxStartX + this.boxSize.width; j++) {
				const id = this.size * (i - 1) + j;
				const cell = this.sudoku.get(id);
				if (cell?.val && cell.val > 0) {
					usedNumbers.add(cell.val);
				}
			}
		}

		return usedNumbers;
	}

	updateGuessesInBox(x: number, y: number, num: number): void {
		const boxStartX = Math.floor((x - 1) / this.boxSize.width) * this.boxSize.width + 1;
		const boxStartY = Math.floor((y - 1) / this.boxSize.height) * this.boxSize.height + 1;

		// Iterate through all cells in the same box
		for (let i = boxStartY; i < boxStartY + this.boxSize.height; i++) {
			for (let j = boxStartX; j < boxStartX + this.boxSize.width; j++) {
				const id = this.size * (i - 1) + j;
				const cell = this.sudoku.get(id);
				// Remove the correctly guessed number from other cells' guesses
				if (cell?.guess.has(num)) {
					cell.guess.delete(num);
				}
			}
		}
	}

	getBoxBorders(x: number, y: number) {
		const boxRow = Math.floor((y - 1) / this.boxSize.height);
		const boxCol = Math.floor((x - 1) / this.boxSize.width);

		return {
			thickRight: x === this.boxSize.width * (boxCol + 1) && x !== this.size,
			thickBottom: y === this.boxSize.height * (boxRow + 1) && y !== this.size
		};
	}

	async checkAndHandleCompletion(): Promise<boolean> {
		const complete = this.isPuzzleComplete();
		if (complete) {
			await this.handleGameWon();
		}
		return complete;
	}

	isPuzzleComplete(): boolean {
		if (this.remainingNumbers.size === 0) return false;
		const complete = Array.from(this.remainingNumbers.values()).every((count) => count === 0);
		return complete;
	}

	async saveGame(): Promise<void> {
		const gameState = {
			size: this.size,
			mistakes: this.mistakes,
			autoPause: this.autoPause,
			sudoku: Array.from(this.sudoku.entries()).map(([id, cell]) => [
				id,
				{
					...cell,
					// Convert SvelteSet to Array before saving
					guess: Array.from(cell.guess.values())
				}
			]),
			remainingNumbers: Array.from(this.remainingNumbers.entries())
		};

		await storeInIndexedDB(GAME_STORE, gameState);
	}

	async loadGame(): Promise<boolean> {
		try {
			const gameState = (await fetchFromIndexedDB(GAME_STORE)) as gameState;
			if (!gameState) {
				this.reset();
				return false;
			}
			this.size = gameState.size as GameMode;
			this.mistakes = gameState.mistakes;
			this.autoPause = gameState.autoPause ?? this.autoPause;
			// Clear existing maps
			this.sudoku.clear();
			this.remainingNumbers.clear();

			// Properly load sudoku entries into existing SvelteMap
			for (const [id, cell] of gameState.sudoku) {
				const guessSet = new SvelteSet<number>();

				if (cell.guess && Array.isArray(cell.guess)) {
					for (const num of cell.guess) {
						guessSet.add(num);
					}
				} else if (cell.guess && typeof cell.guess === 'object') {
					for (const num of cell.guess) {
						guessSet.add(num);
					}
				}

				this.sudoku.set(Number(id), {
					x: cell.x,
					y: cell.y,
					val: cell.val,
					isFixed: cell.isFixed,
					isGiven: cell.isGiven,
					isValid: cell.isValid,
					solution: cell.solution,
					guess: guessSet
				});
			}

			// Load remaining numbers into existing SvelteMap
			for (const [num, count] of gameState.remainingNumbers) {
				this.remainingNumbers.set(Number(num), count);
			}

			return true;
		} catch (error) {
			console.error('Error loading game:', error);
			this.reset();
			return false;
		}
	}

	async saveTime(): Promise<void> {
		await saveTime(this.time);
	}
}
