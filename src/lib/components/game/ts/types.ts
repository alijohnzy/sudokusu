import type { Size } from '#lib/rules/board.ts';
import type { SvelteSet } from 'svelte/reactivity';

export interface BoxSize {
	width: number;
	height: number;
}
/** A place on the board, counted from 1 */
export interface Position {
	x: number;
	y: number;
}
/** Cells that light up one after the other. A new `id` starts it again. */
export interface Glow {
	id: number;
	/** How far away each cell is from where it starts, by cell id */
	cells: Map<number, number>;
}
export interface MistakeCount {
	current: number;
	total: number;
}
export interface TimeCount {
	timeElapsed: number;
	totalTime: number;
}

export interface SudokuCell extends Position {
	guess: SvelteSet<number>;
	val: number;
	isFixed: boolean;
	/** One of the Givens. Unknown in games saved before this was added, so those cannot be shared. */
	isGiven?: boolean;
	isValid: boolean;
	solution: number;
}

/** A game as it is saved, with lists in the place of sets and maps */
export interface SavedGame {
	size: number;
	autoPause: number;
	sudoku: [number, Omit<SudokuCell, 'guess'> & { guess: number[] }][];
	remainingNumbers: [number, number][];
	mistakes: MistakeCount;
}

/** A Level that was started and not finished */
export interface SavedLevel extends SavedGame {
	timeElapsed: number;
	playedAt: number;
}

/** How a player finished a Level the first time */
export interface Result {
	mistakes: number;
	/** In seconds, cut to tenths */
	time: number;
}

export interface ModeStats {
	gamesWon: number;
	fastestWin: number | null;
	longestWin: number | null;
	totalPlayTime: number;
	mistakes: number;
	perfectGames: number;
	threeStarGames: number;
	twoStarGames: number;
	oneStarGames: number;
}

export interface Statistics {
	modes: {
		[key in Size]: ModeStats;
	};
	totalMistakes: number;
	totalGamesWon: number;
}

export const DEFAULT_MODE_STATS: ModeStats = {
	gamesWon: 0,
	fastestWin: null,
	longestWin: null,
	mistakes: 0,
	totalPlayTime: 0,
	perfectGames: 0,
	threeStarGames: 0,
	twoStarGames: 0,
	oneStarGames: 0
};

export const DEFAULT_STATISTICS: Statistics = {
	modes: {
		2: { ...DEFAULT_MODE_STATS },
		4: { ...DEFAULT_MODE_STATS },
		6: { ...DEFAULT_MODE_STATS },
		8: { ...DEFAULT_MODE_STATS },
		9: { ...DEFAULT_MODE_STATS }
	},
	totalMistakes: 0,
	totalGamesWon: 0
};

/** What a device sends from the old address to the new one, see src/lib/moving.ts */
export interface MovedData {
	/** Stays the same on this device, so that nothing is counted twice */
	id: string;
	statistics: Statistics;
	time: TimeCount;
	game: SavedGame | null;
	theme: string | null;
	knowsTutorial: boolean;
}

/** Everything in the database */
export interface Saved {
	game?: SavedGame;
	statistics?: Statistics;
	time?: TimeCount;
	/** What already came from the old address, by id */
	received?: Record<string, MovedData>;
}
