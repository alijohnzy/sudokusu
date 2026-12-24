import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/env';
import type { Size } from '#lib/rules/board.ts';
import { levelPath, type LevelPath } from '#lib/rules/level.ts';
import { starsFor } from '#lib/rules/stars.ts';
import {
	fetchFromIndexedDB,
	GAME_STORE,
	loadLevels,
	loadTime,
	save,
	saveResult,
	statisticsEntry,
	timeEntry
} from './indexedDB';
import { SudokuGame } from './sudoku.svelte';
import { DEFAULT_STATISTICS, type Result, type SavedGame, type Statistics } from './types';

/** Tells the other tabs that something was saved */
const otherTabs = browser ? new BroadcastChannel('saved') : null;

/** Everything on this device: the games, what they add up to, and the settings. */
export class Player {
	/** While the saved games are on their way, nothing else is known yet */
	isLoading = $state(true);
	statistics: Statistics = $state(DEFAULT_STATISTICS);
	/** Of all games together, in seconds */
	totalTime = $state(0);
	/** After how many seconds without input the clock stops. 0 turns this off. */
	autoPause = $state(60);
	/** The one game that is not a Level. A new one replaces it. */
	normalGame = $state.raw(new SudokuGame(this));
	/** The Attempts that are not finished */
	startedLevels = new SvelteMap<LevelPath, SudokuGame>();
	results = new SvelteMap<LevelPath, Result>();
	/** The one whose clock runs */
	runningGame: SudokuGame | null = null;

	constructor() {
		if (!browser) return;
		this.watchOtherTabs();
		Promise.all(
			[this.loadNormalGame(), this.loadLevels(), this.loadStatistics()].map((loading) =>
				loading.catch(console.error)
			)
		).then(() => (this.isLoading = false));
	}

	private async loadNormalGame(): Promise<void> {
		const { timeElapsed, totalTime } = await loadTime();
		this.totalTime = totalTime ?? 0;
		const saved = (await fetchFromIndexedDB(GAME_STORE)) as SavedGame | undefined;
		if (!saved) return;
		this.autoPause = saved.autoPause ?? this.autoPause;
		this.normalGame.load(saved, timeElapsed ?? 0);
	}

	private async loadLevels(): Promise<void> {
		const { started, results } = await loadLevels();
		for (const [path, result] of results) this.results.set(path, result);
		for (const [path, saved] of started) {
			// Another tab may have finished it
			if (this.results.has(path)) continue;
			const game = new SudokuGame(this, path);
			if (game.load(saved, saved.timeElapsed)) this.startedLevels.set(path, game);
			game.playedAt = saved.playedAt;
		}
	}

	private async loadStatistics(): Promise<void> {
		this.statistics =
			((await fetchFromIndexedDB('statistics')) as Statistics | undefined) ?? this.statistics;
	}

	/**
	 * Every tab has its own copy of everything, and saving an old copy would undo what happened in
	 * another tab. So a tab opens again before the player can go on in it.
	 */
	private watchOtherTabs() {
		let isOutdated = false;
		const openAgain = () => {
			if (isOutdated && !document.hidden && !this.runningGame) location.reload();
		};
		otherTabs!.onmessage = () => {
			isOutdated = true;
			openAgain();
		};
		document.addEventListener('visibilitychange', openAgain);
	}

	/** Saves these games and what counts over all of them, and tells the other tabs. */
	async save(...games: SudokuGame[]): Promise<void> {
		const entries = games.flatMap((game) => game.toEntries());
		await save([...entries, this.timeEntry, statisticsEntry(this.statistics)]);
		otherTabs?.postMessage('saved');
	}

	/** For every second that passes. A Level has its time in its own entry. */
	async saveTime(game: SudokuGame): Promise<void> {
		await save([this.timeEntry, ...(game.path ? game.toEntries() : [])]);
	}

	private get timeEntry() {
		return timeEntry({ timeElapsed: this.normalGame.timeElapsed, totalTime: this.totalTime });
	}

	/** Settings are saved together with the normal game, also when there is none */
	saveSettings() {
		this.save(this.normalGame);
	}

	countMistake(size: Size) {
		this.statistics.modes[size].mistakes++;
		this.statistics.totalMistakes++;
		save([statisticsEntry(this.statistics)]);
	}

	async countWin(game: SudokuGame): Promise<void> {
		const stats = this.statistics.modes[game.size as Size];
		const time = game.timeElapsed;

		// Mistakes and time are already added while playing
		stats.gamesWon++;
		this.statistics.totalGamesWon++;
		const stars = starsFor(game.mistakes.current);
		if (stars === 4) stats.perfectGames++;
		else if (stars === 3) stats.threeStarGames++;
		else if (stars === 2) stats.twoStarGames++;
		else stats.oneStarGames++;
		if (!stats.fastestWin || time < stats.fastestWin) stats.fastestWin = time;
		if (!stats.longestWin || time > stats.longestWin) stats.longestWin = time;

		if (game.path) this.addResult(game.path, game);
		await this.save();
	}

	/** Only the first finish of a Level counts */
	private addResult(path: LevelPath, { mistakes, timeElapsed }: SudokuGame) {
		this.startedLevels.delete(path);
		if (this.results.has(path)) return;
		const result = { mistakes: mistakes.current, time: timeElapsed };
		this.results.set(path, result);
		saveResult(path, result);
	}

	/**
	 * A board becomes a Level when somebody shares it. The game goes on as its Attempt, so that
	 * nobody can share a board, start a new game, and then play the same board again.
	 */
	share(game: SudokuGame): LevelPath {
		if (game.path) return game.path;
		const path = levelPath(game.size as Size, game.givens);
		if (game.isPuzzleComplete()) {
			this.addResult(path, game);
			this.save();
		} else {
			game.path = path;
			this.startedLevels.set(path, game);
			this.normalGame = new SudokuGame(this);
			this.save(game, this.normalGame);
		}
		return path;
	}
}
