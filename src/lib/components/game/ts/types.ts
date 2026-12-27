import type { Size } from '#lib/rules/board.ts';
import type { Symbols, SymbolSet } from '#lib/rules/symbols.ts';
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
/** A cell that got its correct number, from the player or by a Combo */
export interface Solved {
	cell: SudokuCell;
	/** Every cell of the row, column, box and number that this finished */
	finished: SudokuCell[];
}
/** What the board shows after a correct number, with the milliseconds that each cell waits */
export interface Glow {
	/** The cells that light up */
	lit: Map<ShownCell, number>;
	/** The cells that get their number */
	opened: Map<ShownCell, number>;
}
export interface MistakeCount {
	current: number;
	total: number;
}
export interface TimeCount {
	timeElapsed: number;
	totalTime: number;
}

/** What the board shows of one cell. The board knows it again by the object, so that stays the same. */
export interface ShownCell extends Position {
	/** 0 when it is empty */
	readonly val: number;
	/** Shown darker, because nobody can change it */
	readonly isFixed: boolean;
	/** False for a wrong number */
	readonly isValid: boolean;
	readonly guess: ReadonlySet<number>;
	/** What a Match adds */
	readonly match?: MatchLook;
}

/** Colours are the ones of players, for CSS. */
export interface MatchLook {
	/** Of the number, or null for one of the Givens */
	color: string | null;
	/** Who entered it, for a screen reader */
	by: string | null;
	/** The number waits for the player to enter it */
	isPrepared: boolean;
	/** A wrong number that somebody has just entered. It is big for a moment. */
	tried: number | null;
	/** The wrong numbers that everyone has seen here */
	wrong: number[];
	/** Of each Open Pencil Mark, by its number */
	marks: Record<number, string>;
	/** Around the last move, the cell of a second number, and those that can be picked for it */
	frame: { kind: 'entered' | 'opened' | 'second' | 'choice'; color: string } | null;
	/** Whether the player has just seen for the first time that somebody else filled it */
	isNew: boolean;
	/** While the player looks at the numbers of only one player */
	isTheirs: boolean | null;
}

export interface SudokuCell extends ShownCell {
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
	/** Missing for numbers */
	symbols?: SymbolSet;
	/** The ones that this board has drawn. Missing for pictures, and in games from before December 26, 2026. */
	letters?: string;
	autoPause: number;
	sudoku: [number, Omit<SudokuCell, 'guess'> & { guess: number[] }][];
	remainingNumbers: [number, number][];
	mistakes: MistakeCount;
}

/** A Level that was started and not finished */
export interface SavedLevel extends SavedGame {
	timeElapsed: number;
	playedAt: number;
	/** The time of the place that the account has */
	sentTime?: number;
	/** The Symbols of a Daily Level while there are numbers in their place */
	removed?: Symbols;
	withNumbers?: boolean;
}

/** How a player finished a Level the first time */
export interface Result {
	mistakes: number;
	/** In seconds, cut to tenths */
	time: number;
	/** Only on a Daily Level: the player had numbers in place of its Symbols, which gives less XP. */
	withNumbers?: boolean;
	/** The account has given its answer. Missing for as long as the Result has to be sent. */
	isSent?: boolean;
	/** Why this is not what the player played, see src/convex/sync.ts */
	note?: 'KNOWN' | 'SAVED_PLACE' | 'TOO_FAST' | 'TOO_LATE' | 'BROKEN';
	/** The XP that it gave. Missing when it did not count for a Daily Level, or on another device. */
	earned?: { result: number; streak: number; quests?: number };
}

/** True when the account did not take the Result at all */
export const isRefused = (note: Result['note']) =>
	!!note && note !== 'KNOWN' && note !== 'SAVED_PLACE';

/** Where a player stopped in a started Level, for their other devices */
export interface Place {
	level: string;
	/** Every cell in reading order, with 0 for an empty one */
	numbers: number[];
	pencilMarks: number[][];
	time: number;
	mistakes: number;
	withNumbers?: boolean;
}

/** What this device knows about the account of the player */
export interface SavedAccount {
	player: string;
	/** What the statistics of this device are called in the account */
	device: string;
	/** Of every device, as the account has them */
	statistics: Record<string, Statistics>;
	/** This device has every Result that the account got before this moment */
	resultsUntil: number;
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
	/** By Size, and with other Symbols by their statisticsKey, once there is a game with them */
	modes: { [key in Size]: ModeStats } & { [key: string]: ModeStats };
	totalMistakes: number;
	totalGamesWon: number;
	/**
	 * Every letter and picture that the player has seen on a board, such as greek-3, with how often they
	 * have placed it. Missing before the first one.
	 */
	collection?: Record<string, number>;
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
