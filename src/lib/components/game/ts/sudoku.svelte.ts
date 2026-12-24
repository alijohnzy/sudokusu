import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { browser } from '$app/env';
import { BOX, makeBoard, type Size } from '#lib/rules/board.ts';
import { starsFor } from '#lib/rules/stars.ts';
import {
	type BoxSize,
	type MistakeCount,
	type Position,
	type SudokuCell,
	type TimeCount,
	type Statistics,
	DEFAULT_STATISTICS,
	type gameState
} from './types';
import { storeInIndexedDB, fetchFromIndexedDB, saveTime, loadTime, GAME_STORE } from './indexedDB';

/** How often the clock is updated, in milliseconds */
const TICK = 100;
/** Without an update for this long, the device was asleep */
const ASLEEP = 10_000;

/**
 * Real time in whole milliseconds, which ignores changes to the device's date.
 * Rounding here, and not each time that passed, keeps errors from adding up.
 */
const now = () => Math.round(performance.now());

/** Adds whole milliseconds to seconds, without the tiny errors that decimals pick up. */
const addMs = (seconds: number, ms: number) => Math.round(seconds * 1000 + ms) / 1000;

export class SudokuGame {
	sudoku: SvelteMap<number, SudokuCell> = new SvelteMap();
	mistakes: MistakeCount = $state({ current: 0, total: 0 });
	statistics: Statistics = $state(DEFAULT_STATISTICS);
	autoPause: number = $state(60);
	size: Size | 0 = $state(0);
	init = $state(true);
	/** In seconds */
	time: TimeCount = $state({ timeElapsed: 0, totalTime: 0 });
	/** The clock runs only while the game is not paused */
	isPaused = $state(true);
	remainingNumbers = new SvelteMap<number, number>();
	boxSize = $derived(this.getBoxSize());
	private countedUntil = 0;
	private lastInput = 0;
	private timer?: ReturnType<typeof setInterval>;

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
			this.size = size as Size;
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

	/** Starts the clock, except on a finished board */
	resume() {
		if (!this.isPaused || this.isPuzzleComplete()) return;
		this.isPaused = false;
		this.countedUntil = this.lastInput = now();
		this.timer = setInterval(() => this.countTime(), TICK);
	}

	pause() {
		if (this.isPaused) return;
		this.countTime();
		this.stopClock();
	}

	togglePause() {
		if (this.isPaused) this.resume();
		else this.pause();
	}

	/** Saves at once, because the app may be closed next. */
	private stopClock() {
		this.isPaused = true;
		clearInterval(this.timer);
		Promise.all([this.saveTime(), this.saveGame(), this.saveStatistics()]).catch(console.error);
	}

	/** Adds the real time since the last call, and pauses the game when nobody is playing. */
	private countTime() {
		const time = now();
		const autoPauseAt = this.autoPause ? this.lastInput + this.autoPause * 1000 : Infinity;
		const wasAsleep = time - this.countedUntil > ASLEEP;
		const passed = wasAsleep ? 0 : Math.min(time, autoPauseAt) - this.countedUntil;
		this.countedUntil = time;

		const secondBefore = Math.floor(this.time.timeElapsed);
		const modeStats = this.statistics.modes[this.size as Size];
		this.time.timeElapsed = addMs(this.time.timeElapsed, passed);
		this.time.totalTime = addMs(this.time.totalTime, passed);
		modeStats.totalPlayTime = addMs(modeStats.totalPlayTime, passed);

		if (Math.floor(this.time.timeElapsed) !== secondBefore) {
			this.saveTime().catch(console.error);
		}
		if (wasAsleep || time >= autoPauseAt) this.stopClock();
	}

	updateInteraction() {
		this.lastInput = now();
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
		this.pause();
		// A finished time counts in tenths of a second
		this.time.timeElapsed = Math.floor(this.time.timeElapsed * 10) / 10;

		const mode = this.size as Size;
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
			this.addCell({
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

	/** The map only notices cells that come and go, so each cell has to be state itself */
	private addCell(values: SudokuCell) {
		const cell = $state(values);
		this.sudoku.set(this.cellID(cell.x, cell.y), cell);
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

	/** Every cell of the row, column, box and number that this correct entry finished. */
	finishedBy(entry: SudokuCell): SudokuCell[] {
		const cells = [...this.sudoku.values()];
		const isNumberFinished = this.remainingNumbers.get(entry.val) === 0;
		return [
			cells.filter((cell) => cell.y === entry.y),
			cells.filter((cell) => cell.x === entry.x),
			cells.filter((cell) => this.isSameBox(cell, entry)),
			cells.filter((cell) => cell.val === entry.val && isNumberFinished)
		]
			.filter((group) => group.every((cell) => cell.isFixed))
			.flat();
	}

	private countMistake() {
		this.mistakes.current++;
		this.mistakes.total++;

		const mode = this.size as Size;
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

	isSameBox(a: Position, b: Position): boolean {
		const { width, height } = this.boxSize;
		return (
			Math.ceil(a.x / width) === Math.ceil(b.x / width) &&
			Math.ceil(a.y / height) === Math.ceil(b.y / height)
		);
	}

	getBoxBorders(x: number, y: number) {
		const boxRow = Math.floor((y - 1) / this.boxSize.height);
		const boxCol = Math.floor((x - 1) / this.boxSize.width);

		return {
			thickRight: x === this.boxSize.width * (boxCol + 1) && x !== this.size,
			thickBottom: y === this.boxSize.height * (boxRow + 1) && y !== this.size
		};
	}

	checkAndHandleCompletion(): boolean {
		const complete = this.isPuzzleComplete();
		if (complete) this.handleGameWon().catch(console.error);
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
			this.size = gameState.size as Size;
			this.mistakes = gameState.mistakes;
			this.autoPause = gameState.autoPause ?? this.autoPause;
			// Clear existing maps
			this.sudoku.clear();
			this.remainingNumbers.clear();

			// Properly load sudoku entries into existing SvelteMap
			for (const [, cell] of gameState.sudoku) {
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

				this.addCell({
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
