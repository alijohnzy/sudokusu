import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { BOX, makeBoard, type Cells, type Size } from '#lib/rules/board.ts';
import { comboAfter } from '#lib/rules/combo.ts';
import { endOf, readDaily } from '#lib/rules/daily.ts';
import type { Level, LevelPath } from '#lib/rules/level.ts';
import { cutToTenths } from '#lib/rules/result.ts';
import {
	drawSymbols,
	isSymbols,
	joinSymbols,
	splitSymbols,
	type Symbols,
	type SymbolSet
} from '#lib/rules/symbols.ts';
import { STUCK } from '../utils/stuck.ts';
import { gameEntry, levelEntry, save, type Entry } from './indexedDB';
import type { Player } from './player.svelte';
import type {
	BoxSize,
	MistakeCount,
	Place,
	Position,
	SavedGame,
	Solved,
	SudokuCell
} from './types';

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

/** One board and its clock. What counts over all games is in the `Player`. */
export class SudokuGame {
	sudoku: SvelteMap<number, SudokuCell> = new SvelteMap();
	mistakes: MistakeCount = $state({ current: 0, total: 0 });
	/** 0 until there is a game */
	size: Size | 0 = $state(0);
	/** The address of a Level, or null for a normal game */
	path: LevelPath | null = $state(null);
	/**
	 * A Replay changes neither the Result nor the statistics, and is not saved. The same goes for a
	 * Daily Level that somebody starts after its day.
	 */
	isReplay = $state(false);
	/** What the board shows. Null for numbers. */
	symbols: Symbols | null = $state(null);
	/** The Symbols of a Daily Level while the player has numbers in their place */
	removed: Symbols | null = $state(null);
	/** Whether the clock ever ran with numbers in place of them, which gives less XP */
	withNumbers = $state(false);
	/** In seconds */
	timeElapsed = $state(0);
	/** The clock runs only while the game is not paused */
	isPaused = $state(true);
	remainingNumbers = new SvelteMap<number, number>();
	boxSize = $derived(this.getBoxSize());
	private isStuck = $state(false);
	/** The one that blinks, or null until the player seems to be stuck */
	hint = $derived.by(() => (this.isStuck ? this.certainCell : null));
	/** When it was last saved, by the device's date. Only good for putting games in order. */
	playedAt = 0;
	/** The time of the place that the account has */
	sentTime: number | undefined = $state();
	private countedUntil = 0;
	private lastInput = 0;
	private timer?: ReturnType<typeof setInterval>;

	constructor(
		private player: Player,
		path: LevelPath | null = null,
		size: Size | 0 = 0
	) {
		this.path = path;
		this.size = size;
	}

	/** Replaces the normal game with a new one, which draws its own letters. The clock waits for `resume()`. */
	newGame(size: Size, symbols: SymbolSet | null = null) {
		const { givens, solution } = makeBoard(size);
		this.symbols = drawSymbols(symbols, size);
		this.setBoard(size, givens, solution);
		// Older versions, which may still open offline, replace the board when this is another size
		localStorage.setItem('gamemode-size', String(size));
		this.player.save(this);
	}

	/**
	 * Starts the Attempt, or plays just for fun when there can be none any more. Only a Daily Level can
	 * have numbers in place of its Symbols: any other one would be another Level then.
	 */
	startLevel({ path, size, symbols, givens, solution }: Level, wantsNumbers = false) {
		const daily = readDaily(path);
		const isTooLate = !!daily && Date.now() >= endOf(daily.day);
		this.isReplay = this.player.results.has(path) || isTooLate;
		this.showSymbols(symbols, !!daily && wantsNumbers);
		this.withNumbers = false;
		this.setBoard(size, givens, solution);
		if (this.isReplay) return;
		this.player.startedLevels.set(path, this);
		this.player.save(this);
	}

	private showSymbols(symbols: Symbols | null, wantsNumbers: boolean) {
		this.symbols = wantsNumbers ? null : symbols;
		this.removed = wantsNumbers ? symbols : null;
	}

	/** Whether numbers can take the place of the Symbols, or go again. Once played with, they stay. */
	get canSwitch(): boolean {
		if (!this.path || !readDaily(this.path)) return false;
		return this.removed ? this.isReplay || !this.withNumbers : !!this.symbols;
	}

	/** Puts numbers in place of the Symbols, or back. It counts once the clock runs again. */
	switchSymbols() {
		this.showSymbols(this.symbols ?? this.removed, !this.removed);
		this.player.save(this);
	}

	/** True for a board that somebody started and did not finish */
	get isUnfinished(): boolean {
		return this.size !== 0 && this.timeElapsed > 0 && !this.isPuzzleComplete();
	}

	/** The original board, before anybody entered a number */
	get givens(): Cells {
		return [...this.sudoku.values()].map((cell) => (cell.isGiven ? cell.solution : 0));
	}

	/** Games saved before December 2026 do not know their Givens, and a 2×2 is never a Level. */
	get canBeShared(): boolean {
		if (this.path) return true;
		return this.size > 2 && [...this.sudoku.values()].every((cell) => cell.isGiven !== undefined);
	}

	/** The first cell where only one number fits */
	get certainCell(): SudokuCell | null {
		const isCertain = (cell: SudokuCell) =>
			!cell.isFixed && this.getUsedNumbers(cell).size === this.size - 1;
		return [...this.sudoku.values()].find(isCertain) ?? null;
	}

	/** Starts the clock, except on a finished board */
	resume() {
		if (!this.isPaused || this.isPuzzleComplete()) return;
		this.isPaused = false;
		if (this.removed) this.withNumbers = true;
		this.player.runningGame = this;
		if (!this.isReplay) this.player.find(this.symbols, this.size);
		this.updateInteraction();
		this.countedUntil = this.lastInput;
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
		this.isStuck = false;
		clearInterval(this.timer);
		this.player.runningGame = null;
		this.player.save(this);
	}

	/** Adds the real time since the last call, and pauses the game when nobody is playing. */
	private countTime() {
		const time = now();
		const { autoPause } = this.player;
		const autoPauseAt = autoPause ? this.lastInput + autoPause * 1000 : Infinity;
		const wasAsleep = time - this.countedUntil > ASLEEP;
		const passed = wasAsleep ? 0 : Math.min(time, autoPauseAt) - this.countedUntil;
		this.countedUntil = time;

		const secondBefore = Math.floor(this.timeElapsed);
		this.timeElapsed = addMs(this.timeElapsed, passed);
		if (!this.isReplay) {
			const modeStats = this.player.statisticsOf(this);
			this.player.totalTime = addMs(this.player.totalTime, passed);
			modeStats.totalPlayTime = addMs(modeStats.totalPlayTime, passed);
		}

		if (Math.floor(this.timeElapsed) !== secondBefore) {
			this.player.saveTime(this);
		}
		this.isStuck = time - this.lastInput >= STUCK;
		if (wasAsleep || time >= autoPauseAt) this.stopClock();
	}

	updateInteraction() {
		this.lastInput = now();
		this.isStuck = false;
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

	async handleGameWon() {
		this.pause();
		this.timeElapsed = cutToTenths(this.timeElapsed);
		if (!this.isReplay) await this.player.countWin(this);
	}

	private setBoard(size: Size, givens: Cells, solution: Cells) {
		this.size = size;
		this.sudoku.clear();
		for (const [i, val] of givens.entries()) {
			this.addCell({
				x: (i % size) + 1,
				y: Math.floor(i / size) + 1,
				val,
				isFixed: val !== 0,
				isGiven: val !== 0,
				isValid: true,
				solution: solution[i],
				guess: new SvelteSet()
			});
		}
		this.mistakes.current = 0;
		this.timeElapsed = 0;
		this.calculateRemainingNumbers();
	}

	/** The map only notices cells that come and go, so each cell has to be state itself */
	private addCell(values: SudokuCell) {
		const cell = $state(values);
		this.sudoku.set(this.cellID(cell.x, cell.y), cell);
	}

	cellID(x: number, y: number): number {
		return this.size * (y - 1) + x;
	}

	/**
	 * Enters a number, or erases it with 0. A correct number stays for good and can start a Combo.
	 * Returns every cell that is solved now, in order, so nothing after a Mistake.
	 */
	enterNumber(id: number, num: number): Solved[] {
		const cell = this.sudoku.get(id);
		// Entering the number already showing is not another Mistake
		if (!cell || cell.isFixed || cell.val === num) return [];

		if (num !== cell.solution) {
			cell.val = num;
			cell.isValid = num === 0;
			if (num) this.countMistake();
			return [];
		}
		if (!this.isReplay) this.player.countPlaced(this.symbols, num);
		const cells = [...this.sudoku.values()];
		const solved = cells.map((cell) => (cell.isFixed ? cell.val : 0));
		const opened = comboAfter(this.size as Size, solved, cells.indexOf(cell));
		return [cell, ...opened.map((i) => cells[i])].map((cell) => {
			this.solve(cell);
			return { cell, finished: this.finishedBy(cell) };
		});
	}

	private solve(cell: SudokuCell) {
		cell.val = cell.solution;
		cell.isValid = true;
		cell.isFixed = true;
		cell.guess.clear();
		for (const other of this.sudoku.values())
			if (this.isNear(other, cell)) other.guess.delete(cell.val);
		this.reduceRemainingNumbers(cell.val);
	}

	/** Every cell of the row, column, box and number that this correct entry finished. */
	private finishedBy(entry: SudokuCell): SudokuCell[] {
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

		if (!this.isReplay) this.player.countMistake(this);
	}

	/**
	 * The numbers that cannot go in a cell, because its row, column or box has them. A wrong number
	 * elsewhere does not count: it may well belong here.
	 */
	getUsedNumbers(cell: SudokuCell): Set<number> {
		const near = [...this.sudoku.values()].filter(
			(other) => other === cell || (other.isFixed && this.isNear(other, cell))
		);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- made new on every call
		return new Set(near.map((other) => other.val).filter(Boolean));
	}

	/** In the same row, column or box */
	private isNear(a: Position, b: Position): boolean {
		return a.x === b.x || a.y === b.y || this.isSameBox(a, b);
	}

	isSameBox(a: Position, b: Position): boolean {
		const { width, height } = this.boxSize;
		return (
			Math.ceil(a.x / width) === Math.ceil(b.x / width) &&
			Math.ceil(a.y / height) === Math.ceil(b.y / height)
		);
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

	async save(): Promise<void> {
		await save(this.toEntries());
	}

	/** What there is to save of this game */
	toEntries(): Entry[] {
		const saved: SavedGame = {
			size: this.size,
			...(this.symbols && splitSymbols(this.symbols)),
			mistakes: this.mistakes,
			autoPause: this.player.autoPause,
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
		if (!this.path) return [gameEntry(saved)];

		// Not before Start, and not after the finish
		if (this.player.startedLevels.get(this.path) !== this) return [];
		this.playedAt = Date.now();
		const { path, timeElapsed, playedAt, sentTime, withNumbers } = this;
		const removed = this.removed ?? undefined;
		return [levelEntry(path, { ...saved, timeElapsed, playedAt, sentTime, removed, withNumbers })];
	}

	/** Where the player is in this Level, for their other devices */
	toPlace(): Place {
		const cells = [...this.sudoku.values()];
		return {
			level: this.path!,
			numbers: cells.map((cell) => cell.val),
			pencilMarks: cells.map((cell) => [...cell.guess]),
			time: this.timeElapsed,
			mistakes: this.mistakes.current,
			...(this.withNumbers && { withNumbers: true })
		};
	}

	/** Goes to where the player was on another device. The board may be on the screen already. */
	setPlace(
		{ size, symbols, givens, solution }: Omit<Level, 'path'>,
		{ numbers, pencilMarks, time, mistakes, withNumbers = false }: Omit<Place, 'level'>
	) {
		this.showSymbols(symbols, withNumbers);
		this.withNumbers = withNumbers;
		if (!this.sudoku.size) this.setBoard(size, givens, solution);
		for (const [i, cell] of [...this.sudoku.values()].entries()) {
			cell.val = givens[i] || numbers[i];
			cell.isFixed = cell.val === cell.solution;
			cell.isValid = cell.isFixed || cell.val === 0;
			cell.guess.clear();
			for (const number of pencilMarks[i]) cell.guess.add(number);
		}
		this.mistakes = { current: mistakes, total: mistakes };
		this.timeElapsed = this.sentTime = time;
		this.calculateRemainingNumbers();
	}

	/** Returns false when the saved game is damaged. */
	load(saved: SavedGame, timeElapsed: number): boolean {
		try {
			this.size = saved.size as Size | 0;
			// A newer version of the game may know more of them
			const symbols = joinSymbols(saved);
			this.symbols = isSymbols(symbols, this.size) ? symbols : null;
			for (const [, cell] of saved.sudoku) {
				this.addCell({
					x: cell.x,
					y: cell.y,
					val: cell.val,
					isFixed: cell.isFixed,
					isGiven: cell.isGiven,
					isValid: cell.isValid,
					solution: cell.solution,
					guess: new SvelteSet(cell.guess)
				});
			}
			for (const [num, count] of saved.remainingNumbers) {
				this.remainingNumbers.set(Number(num), count);
			}
			this.mistakes = saved.mistakes;
			this.timeElapsed = timeElapsed;
			return true;
		} catch (error) {
			console.error('Error loading game:', error);
			this.size = 0;
			this.sudoku.clear();
			this.remainingNumbers.clear();
			return false;
		}
	}
}
