import { browser } from '$app/env';
import {
	changeSaved,
	fetchFromIndexedDB,
	GAME_STORE,
	loadTime
} from './components/game/ts/indexedDB.ts';
import {
	DEFAULT_MODE_STATS,
	DEFAULT_STATISTICS,
	type ModeStats,
	type MovedData,
	type SavedGame,
	type Statistics,
	type TimeCount
} from './components/game/ts/types.ts';
import { markNewsUnread } from './news.ts';
import { BOX, type Size } from './rules/board.ts';

// The game moved from sudokusu.vercel.app to sudokusu.app. A browser keeps the data of each address
// apart, so the old one sends it along in the link, behind the #. Browsers never send that part to
// a server.

const OLD_HOST = 'sudokusu.vercel.app';
const NEW_ADDRESS = 'https://sudokusu.app';
const MARK = '#move=';
/** How long the new address may take to answer before the game opens here, in milliseconds */
const PATIENCE = 3000;

export const isOldAddress = browser && location.hostname === OLD_HOST;
export const isInstalled = browser && matchMedia('(display-mode: standalone)').matches;
/** Apple keeps the data of an installed game apart from the browser, so a link cannot bring it */
export const isApple = browser && navigator.vendor.startsWith('Apple');

/** True when this page was opened with something new from the old address */
export let hasArrived = false;

/** The link to the new address, with everything that is saved here. */
export async function getMoveLink(): Promise<string> {
	const [statistics, game, time] = await Promise.all([
		fetchFromIndexedDB('statistics') as Promise<Statistics | undefined>,
		fetchFromIndexedDB(GAME_STORE) as Promise<SavedGame | undefined>,
		loadTime()
	]);
	if (!time.totalTime && !statistics?.totalGamesWon) return NEW_ADDRESS;

	let id = localStorage.getItem('move-id');
	if (!id) localStorage.setItem('move-id', (id = crypto.randomUUID()));
	const data: MovedData = {
		id,
		statistics: statistics ?? DEFAULT_STATISTICS,
		time,
		game: game ?? null,
		theme: localStorage.getItem('theme'),
		knowsTutorial: localStorage.getItem('tutorial-completed') === 'true'
	};
	return `${NEW_ADDRESS}/${MARK}${btoa(JSON.stringify(data))}`;
}

/** Goes on to the new address. An installed game cannot do that by itself. */
export async function leaveOldAddress(): Promise<void> {
	if (!isOldAddress || isInstalled || !(await isNewAddressReachable())) return;
	location.replace(await getMoveLink());
	// The game must not start while the page is leaving
	await new Promise(() => {});
}

/**
 * Loads a picture, because that is all a page may know about another address. Older versions do not
 * know this file: their service worker answers for the ones it knows, whatever the address.
 */
async function isNewAddressReachable(): Promise<boolean> {
	if (!navigator.onLine) return false;
	const picture = new Image();
	picture.src = `${NEW_ADDRESS}/reachable.svg?${Date.now()}`;
	const outOfPatience = new Promise((_, reject) => setTimeout(reject, PATIENCE));
	return Promise.race([picture.decode(), outOfPatience]).then(
		() => true,
		() => false
	);
}

/** Saves what the link brought along. This has to happen before the game loads. */
export async function receiveData(): Promise<void> {
	if (!location.hash.startsWith(MARK)) return;
	try {
		const data = unpack(location.hash);
		if (data) await addToSaved(data);
	} finally {
		history.replaceState(history.state, '', location.pathname + location.search);
	}
}

/** Opens the link that the old game copied. Returns false when there is none. */
export async function pasteData(): Promise<boolean> {
	const link = await navigator.clipboard.readText().catch(() => '');
	const hash = link.trim().replace(`${NEW_ADDRESS}/`, '');
	if (!unpack(hash)) return false;
	location.hash = hash;
	location.reload();
	return true;
}

/** Loads the game again when another tab received data. It would save its own statistics over it. */
export function watchOtherTabs() {
	new BroadcastChannel(MARK).onmessage = () => location.reload();
}

/** Anyone can write a link, so this lets nothing through that the game cannot open. */
function unpack(hash: string): MovedData | null {
	if (!hash.startsWith(MARK)) return null;
	try {
		const data = JSON.parse(atob(hash.slice(MARK.length)));
		if (typeof data.id !== 'string' || !data.statistics.modes || !data.time) return null;
		return { ...data, game: isGame(data.game) ? data.game : null };
	} catch {
		return null;
	}
}

/** Very old versions saved no auto-pause and no empty pencil marks, and those games still open. */
function isGame(game: SavedGame | null): boolean {
	const isUpTo = (max: number, value: number) => value >= 0 && value <= max;
	try {
		const { size, sudoku, remainingNumbers, mistakes, autoPause = 0 } = game!;
		return (
			size in BOX &&
			sudoku.length === size * size &&
			sudoku.every(
				([, { x, y, val, solution, guess = [] }]) =>
					[x, y, solution].every((value) => value >= 1 && isUpTo(size, value)) &&
					isUpTo(size, val) &&
					guess.every((value) => isUpTo(size, value))
			) &&
			remainingNumbers.every(([, count]) => isUpTo(size, count)) &&
			[mistakes.current, mistakes.total, autoPause].every(Number.isFinite)
		);
	} catch {
		return false;
	}
}

async function addToSaved(data: MovedData): Promise<void> {
	await changeSaved(({ statistics, time, game, received = {} }) => {
		const before = received[data.id];
		if (JSON.stringify(before) === JSON.stringify(data)) return {};
		hasArrived = true;

		const isNewGame = JSON.stringify(before?.game) !== JSON.stringify(data.game);
		const takesGame = isNewGame && progress(data.game, data.time) > progress(game, time);
		// The page starts a new board when this is another size than the saved game
		if (takesGame) localStorage.setItem('gamemode-size', String(data.game!.size));

		if (!before) {
			if (data.theme && !localStorage.getItem('theme')) localStorage.setItem('theme', data.theme);
			if (data.knowsTutorial) localStorage.setItem('tutorial-completed', 'true');
			// Whoever only played at the old address looked like someone new here
			if (!time?.totalTime) markNewsUnread();
		}
		return {
			statistics: addStatistics(statistics, data.statistics, before?.statistics),
			time: {
				timeElapsed: number((takesGame ? data.time : time)?.timeElapsed),
				totalTime: add(time?.totalTime, data.time.totalTime, before?.time.totalTime)
			},
			game: takesGame ? data.game! : game,
			received: { ...received, [data.id]: data }
		};
	});
	new BroadcastChannel(MARK).postMessage('received');
}

/** 0 when there is nothing to keep, 1 for a finished game and 2 for an unfinished one */
function progress(game?: SavedGame | null, time?: TimeCount): number {
	if (!game || !time?.timeElapsed) return 0;
	return game.remainingNumbers.some(([, count]) => count > 0) ? 2 : 1;
}

const number = (value: unknown) => (Number.isFinite(value) ? (value as number) : 0);

/** Adds what is new since the last time, rounded because decimals do not add up exactly. */
const add = (here: unknown, there: unknown, before: unknown) =>
	Math.round((number(here) + Math.max(0, number(there) - number(before))) * 1000) / 1000;

function addStatistics(
	here: Statistics | undefined,
	there: Statistics,
	before: Statistics | undefined
): Statistics {
	const addMode = (size: Size): ModeStats => {
		const [ours, theirs, last] = [here, there, before].map((all) => all?.modes[size]);
		const keys = Object.keys(DEFAULT_MODE_STATS) as (keyof ModeStats)[];
		const sums = keys.map((key) => [key, add(ours?.[key], theirs?.[key], last?.[key])]);
		// 0 and null both mean that no board was finished yet
		const wins = [ours, theirs]
			.flatMap((mode) => [mode?.fastestWin, mode?.longestWin])
			.filter((time) => number(time) > 0) as number[];
		return {
			...Object.fromEntries(sums),
			fastestWin: wins.length ? Math.min(...wins) : null,
			longestWin: wins.length ? Math.max(...wins) : null
		};
	};
	return {
		modes: { 2: addMode(2), 4: addMode(4), 6: addMode(6), 8: addMode(8), 9: addMode(9) },
		totalMistakes: add(here?.totalMistakes, there.totalMistakes, before?.totalMistakes),
		totalGamesWon: add(here?.totalGamesWon, there.totalGamesWon, before?.totalGamesWon)
	};
}
