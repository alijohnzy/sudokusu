import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/env';
import type { Size } from '#lib/rules/board.ts';
import { dayOf, keptSince, readDaily } from '#lib/rules/daily.ts';
import { levelPath, type Level, type LevelPath } from '#lib/rules/level.ts';
import { starsFor } from '#lib/rules/stars.ts';
import { signOf, statisticsKey, type Symbols } from '#lib/rules/symbols.ts';
import { Daily } from './daily.svelte';
import { Matches } from './matches.svelte.ts';
import {
	fetchFromIndexedDB,
	GAME_STORE,
	levelEntry,
	loadAccount,
	loadLevels,
	loadTime,
	replaceEverything,
	resultEntry,
	save,
	saveResult,
	statisticsEntry,
	timeEntry,
	type Entry
} from './indexedDB';
import { addStatistics } from './statistics';
import { Progress } from './progress.svelte.ts';
import { SudokuGame } from './sudoku.svelte';
import { Sync } from './sync.svelte';
import {
	DEFAULT_MODE_STATS,
	DEFAULT_STATISTICS,
	type ModeStats,
	type Place,
	type Result,
	type SavedGame,
	type Statistics
} from './types';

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
	/** Another tab has saved something that this one does not know */
	isOutdated = false;
	sync = new Sync(this);
	daily = new Daily();
	matches = new Matches();
	progress = new Progress();
	/** The statistics of every device of the player together */
	totals = $derived(
		this.sync.otherDevices.reduce((sum, there) => addStatistics(sum, there), this.statistics)
	);
	/** Playing time on every device, in seconds */
	allTime = $derived(
		this.sync.otherDevices
			.flatMap(({ modes }) => Object.values(modes))
			.reduce((sum, { totalPlayTime }) => sum + totalPlayTime, this.totalTime)
	);
	/** One game for each Level, so that a page keeps showing the right one */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- no page depends on it
	private levelGames = new Map<LevelPath, SudokuGame>();

	/** The first Level of today that the player has not finished, or null */
	get nextDaily(): LevelPath | null {
		const { today, isOver } = this.daily;
		const levels = (!isOver && today?.levels) || [];
		return levels.find(({ level }) => !this.results.has(level))?.level ?? null;
	}

	constructor() {
		if (!browser) return;
		this.watchOtherTabs();
		Promise.all(
			[this.loadNormalGame(), this.loadLevels(), this.loadStatistics(), this.loadAccount()].map(
				(loading) => loading.catch(console.error)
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
		const since = keptSince(dayOf(Date.now()));
		for (const [path, saved] of started) {
			// Another tab may have finished it
			if (this.results.has(path)) continue;
			// The account forgets it too
			if ((readDaily(path)?.day ?? since) < since) continue;
			const game = this.levelGame(path);
			if (game.load(saved, saved.timeElapsed)) this.startedLevels.set(path, game);
			game.playedAt = saved.playedAt;
			game.sentTime = saved.sentTime;
			game.removed = saved.removed ?? null;
			game.withNumbers = !!saved.withNumbers;
		}
	}

	private async loadStatistics(): Promise<void> {
		this.statistics =
			((await fetchFromIndexedDB('statistics')) as Statistics | undefined) ?? this.statistics;
	}

	private async loadAccount(): Promise<void> {
		this.sync.account = (await loadAccount()) ?? null;
	}

	/** The game of a Level, which waits for Start when the player has not started it. */
	levelGame(path: LevelPath, size: Size | 0 = 0): SudokuGame {
		const game =
			this.startedLevels.get(path) ?? this.levelGames.get(path) ?? new SudokuGame(this, path, size);
		this.levelGames.set(path, game);
		return game;
	}

	/**
	 * Every tab has its own copy of everything, and saving an old copy would undo what happened in
	 * another tab. So a tab opens again before the player can go on in it.
	 */
	private watchOtherTabs() {
		const openAgain = () => {
			if (this.isOutdated && !document.hidden && !this.runningGame) location.reload();
		};
		otherTabs!.onmessage = () => {
			this.isOutdated = true;
			openAgain();
		};
		document.addEventListener('visibilitychange', openAgain);
	}

	/** Saves these games and what counts over all of them, and tells the other tabs. */
	async save(...games: SudokuGame[]): Promise<void> {
		const entries = games.flatMap((game) => game.toEntries());
		await save([...entries, this.timeEntry, statisticsEntry(this.statistics)]);
		otherTabs?.postMessage('saved');
		this.sync.update();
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

	/** What games of this Size with these Symbols add up to on every device */
	totalsOf(size: Size, symbols: Symbols | null): ModeStats {
		return this.totals.modes[statisticsKey(size, symbols)] ?? DEFAULT_MODE_STATS;
	}

	/** The same for this device only, and ready to be changed */
	statisticsOf({ size, symbols }: SudokuGame): ModeStats {
		const key = statisticsKey(size as Size, symbols);
		this.statistics.modes[key] ??= { ...DEFAULT_MODE_STATS };
		return this.statistics.modes[key];
	}

	/** These are on the screen, so they are in the Collection from now on. Returns whether one is new. */
	find(symbols: Symbols | null, size: number): boolean {
		if (!symbols) return false;
		this.statistics.collection ??= {};
		const { collection } = this.statistics;
		const signs = Array.from({ length: size }, (_, i) => signOf(symbols, i + 1));
		const unknown = signs.filter((sign) => collection[sign] === undefined);
		for (const sign of unknown) collection[sign] = 0;
		return unknown.length > 0;
	}

	/** The player has placed this number. Those that a Combo opens do not count. */
	countPlaced(symbols: Symbols | null, number: number) {
		if (!symbols) return;
		this.statistics.collection ??= {};
		const { collection } = this.statistics;
		const sign = signOf(symbols, number);
		collection[sign] = (collection[sign] ?? 0) + 1;
	}

	/** For a Match, which has no statistics of its own here. The account gets it after the Match. */
	async saveCollection(): Promise<void> {
		await save([statisticsEntry(this.statistics)]);
		otherTabs?.postMessage('saved');
	}

	countMistake(game: SudokuGame) {
		this.statisticsOf(game).mistakes++;
		this.statistics.totalMistakes++;
		save([statisticsEntry(this.statistics)]);
	}

	async countWin(game: SudokuGame): Promise<void> {
		const stats = this.statisticsOf(game);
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
	private addResult(path: LevelPath, { mistakes, timeElapsed, withNumbers }: SudokuGame) {
		this.startedLevels.delete(path);
		if (this.results.has(path)) return;
		const result = {
			mistakes: mistakes.current,
			time: timeElapsed,
			...(withNumbers && { withNumbers })
		};
		this.results.set(path, result);
		saveResult(path, result);
	}

	/** What the account says about a finished Level. Returns what has to be saved. */
	setResult(path: LevelPath, result: Result): Entry[] {
		this.startedLevels.delete(path);
		this.results.set(path, result);
		return [levelEntry(path), resultEntry(path, result)];
	}

	/** Where the player is on another device, unless they are further here. */
	takePlace(place: Place, level: Level): Entry[] {
		if (this.results.has(level.path)) return [];
		const started = this.startedLevels.get(level.path);
		if (started && (started === this.runningGame || started.timeElapsed >= place.time)) return [];
		const game = this.levelGame(level.path, level.size);
		game.setPlace(level, place);
		this.startedLevels.set(level.path, game);
		return game.toEntries();
	}

	/** For another account, which has nothing yet. Returns what has to be saved. */
	forgetSent(): Entry[] {
		const results = [...this.results].flatMap(([path, { time, mistakes, withNumbers }]) =>
			this.setResult(path, { time, mistakes, withNumbers })
		);
		const places = [...this.startedLevels.values()].flatMap((game) => {
			game.sentTime = undefined;
			return game.toEntries();
		});
		return [...results, ...places];
	}

	/** Removes everything except the settings, as if nobody had played on this device. */
	async clear(): Promise<void> {
		this.sync.account = this.sync.added = null;
		this.statistics = DEFAULT_STATISTICS;
		this.totalTime = 0;
		this.startedLevels.clear();
		this.results.clear();
		this.levelGames.clear();
		this.normalGame = new SudokuGame(this);
		await replaceEverything([...this.normalGame.toEntries(), this.timeEntry]);
		otherTabs?.postMessage('saved');
	}

	/**
	 * A board becomes a Level when somebody shares it. The game goes on as its Attempt, so that
	 * nobody can share a board, start a new game, and then play the same board again.
	 */
	share(game: SudokuGame): LevelPath {
		if (game.path) return game.path;
		const path = levelPath(game.size as Size, game.givens, game.symbols);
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
