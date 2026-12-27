import type { Cells } from '#lib/rules/board.ts';
import type { LevelPath } from '#lib/rules/level.ts';
import type { Symbols } from '#lib/rules/symbols.ts';
import type {
	Result,
	Saved,
	SavedAccount,
	SavedGame,
	SavedLevel,
	Statistics,
	TimeCount
} from './types';
import { browser } from '$app/env';
const DB_NAME = 'sudokusuDB';
export const GAME_STORE = 'gameState';
const TIME_STORE = 'timeState';
// Not used, but part of the database on every device
const STATS_STORE = 'statsState';
const DB_VERSION = 2;

// Levels are saved next to the normal game, under one of these words and their path. A store of their
// own would need a new version of the database, which older versions of the game cannot open.
const STARTED = 'started:';
const RESULT = 'result:';
const ACCOUNT = 'account';
/** The Givens of a Daily Level, because its address does not have them */
const BOARD = 'board:';
/** Its Symbols, unless it has numbers. Not in one entry with the board, which older versions read too. */
const SYMBOLS = 'symbols:';

let connection: Promise<IDBDatabase> | null = null;

/** Keeps one connection open. A save made while the app is closing has no time to open one. */
function openDB(): Promise<IDBDatabase> {
	connection ??= new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onerror = () => {
			connection = null;
			reject(request.error);
		};
		request.onsuccess = () => {
			const db = request.result;
			db.onclose = () => (connection = null);
			// Another tab wants to delete or upgrade the database
			db.onversionchange = () => {
				db.close();
				connection = null;
			};
			resolve(db);
		};

		request.onupgradeneeded = () => {
			const db = request.result;
			for (const store of [GAME_STORE, TIME_STORE, STATS_STORE]) {
				if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
			}
		};
	});
	return connection;
}

async function openTransaction(store: string | string[], mode: IDBTransactionMode) {
	try {
		return (await openDB()).transaction(store, mode);
	} catch {
		// Phones may drop the connection while the app is in the background, so try once more
		connection = null;
		return (await openDB()).transaction(store, mode);
	}
}

async function run<T>(
	store: string,
	mode: IDBTransactionMode,
	action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const transaction = await openTransaction(store, mode);
	const request = action(transaction.objectStore(store));
	await finish(transaction);
	return request.result;
}

function finish(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onabort = () => reject(transaction.error);
		// Without this the browser waits for the page to answer, which a closing page never does
		transaction.commit();
	});
}

/** Something to save, or to remove when there is no value. Without a `store` it goes to the games. */
export interface Entry {
	store?: typeof TIME_STORE;
	key: string;
	value?: SavedGame | SavedLevel | Result | Statistics | TimeCount | SavedAccount;
}

export const gameEntry = (value: SavedGame): Entry => ({ key: GAME_STORE, value });
export const levelEntry = (path: LevelPath, value?: SavedLevel): Entry => ({
	key: STARTED + path,
	value
});
export const resultEntry = (path: LevelPath, value: Result): Entry => ({
	key: RESULT + path,
	value
});
export const statisticsEntry = (value: Statistics): Entry => ({ key: 'statistics', value });
export const timeEntry = (value: TimeCount): Entry => ({
	store: TIME_STORE,
	key: 'timeCount',
	value
});

/** Saves everything in one step. A page that is closing has no time for a second one. */
export async function save(entries: Entry[]): Promise<void> {
	try {
		const transaction = await openTransaction([GAME_STORE, TIME_STORE], 'readwrite');
		write(transaction, entries);
		await finish(transaction);
	} catch (error) {
		console.error('Error saving the game:', error);
	}
}

function write(transaction: IDBTransaction, entries: Entry[]) {
	const plain: Entry[] = JSON.parse(JSON.stringify(entries));
	for (const { store = GAME_STORE, key, value } of plain) {
		if (value === undefined) transaction.objectStore(store).delete(key);
		else transaction.objectStore(store).put(value, key);
	}
}

/** Saves what `change` returns for the account that is on this device, in one step. */
async function changeForAccount(change: (saved?: SavedAccount) => Entry[]): Promise<void> {
	const transaction = await openTransaction([GAME_STORE, TIME_STORE], 'readwrite');
	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onabort = () => reject(transaction.error);
		const request = transaction.objectStore(GAME_STORE).get(ACCOUNT);
		request.onsuccess = () => write(transaction, change(request.result));
	});
}

/** Every tab has to use the same device, or the account would count its statistics twice. */
export async function claimAccount(account: SavedAccount, entries: Entry[]): Promise<SavedAccount> {
	let claimed = account;
	await changeForAccount((saved) => {
		if (saved?.player !== account.player) return [...entries, { key: ACCOUNT, value: account }];
		claimed = saved;
		return [];
	});
	return claimed;
}

/** Saves nothing when another tab has signed out, which removed everything of the account. */
export const saveForAccount = (account: SavedAccount, entries: Entry[]) =>
	changeForAccount((saved) =>
		saved?.device === account.device ? [...entries, { key: ACCOUNT, value: account }] : []
	);

export const loadAccount = () => fetchFromIndexedDB(ACCOUNT) as Promise<SavedAccount | undefined>;

/** Removes the games, the statistics and the account, and saves these entries in their place. */
export async function replaceEverything(entries: Entry[]): Promise<void> {
	const transaction = await openTransaction([GAME_STORE, TIME_STORE], 'readwrite');
	const games = transaction.objectStore(GAME_STORE);
	for (const word of [STARTED, RESULT]) games.delete(allWith(word));
	for (const key of ['statistics', ACCOUNT]) games.delete(key);
	write(transaction, entries);
	await finish(transaction);
}

export async function loadTime(): Promise<TimeCount> {
	const none = { timeElapsed: 0, totalTime: 0 };
	try {
		return (await run(TIME_STORE, 'readonly', (store) => store.get('timeCount'))) ?? none;
	} catch (error) {
		console.error('Error loading time:', error);
		return none;
	}
}

export async function fetchFromIndexedDB(key: string): Promise<unknown> {
	if (!browser) return null;
	try {
		return await run(GAME_STORE, 'readonly', (store) => store.get(key));
	} catch (error) {
		console.error('Error fetching data from IndexedDB:', error);
		throw error;
	}
}

/** What the address of a Daily Level does not say */
export interface DailyBoard {
	level: LevelPath;
	givens: Cells;
	symbols: Symbols | null;
}

export async function loadBoard(level: LevelPath): Promise<DailyBoard | null> {
	const [givens, symbols] = await Promise.all(
		[BOARD, SYMBOLS].map((word) => fetchFromIndexedDB(word + level).catch(() => undefined))
	);
	return givens
		? { level, givens: givens as Cells, symbols: (symbols as Symbols | undefined) ?? null }
		: null;
}

/** Also removes the boards from before the day `since`. */
export async function saveBoards(boards: DailyBoard[], since = ''): Promise<void> {
	try {
		await run(GAME_STORE, 'readwrite', (store) => {
			for (const { level, givens, symbols } of boards) {
				store.put(givens, BOARD + level);
				if (symbols) store.put(symbols, SYMBOLS + level);
				else store.delete(SYMBOLS + level);
			}
			const before = (word: string) =>
				IDBKeyRange.bound(`${word}/daily/`, `${word}/daily/${since}`);
			store.delete(before(SYMBOLS));
			return store.delete(before(BOARD));
		});
	} catch (error) {
		console.error('Error saving the Daily Levels:', error);
	}
}

const allWith = (word: string) => IDBKeyRange.bound(word, `${word}\uffff`);

async function loadAll<T>(word: string): Promise<[LevelPath, T][]> {
	const range = allWith(word);
	let keys: IDBRequest<IDBValidKey[]>;
	const values = await run(GAME_STORE, 'readonly', (store) => {
		keys = store.getAllKeys(range);
		return store.getAll(range);
	});
	return keys!.result.map((key, i) => [String(key).slice(word.length) as LevelPath, values[i]]);
}

export async function loadLevels() {
	const [started, results] = await Promise.all([
		loadAll<SavedLevel>(STARTED),
		loadAll<Result>(RESULT)
	]);
	return { started, results };
}

/** Replaces the started Level. When another tab finished it before, that Result stays. */
export async function saveResult(path: LevelPath, result: Result): Promise<void> {
	try {
		await run(GAME_STORE, 'readwrite', (store) => {
			store.add(result, RESULT + path).onerror = (event) => event.preventDefault();
			return store.delete(STARTED + path);
		});
	} catch (error) {
		console.error('Error storing a Result:', error);
	}
}

/** Reads everything, and saves what `change` returns. Both happen in one step, or not at all. */
export async function changeSaved(change: (saved: Saved) => Saved): Promise<void> {
	const transaction = await openTransaction([GAME_STORE, TIME_STORE], 'readwrite');
	const games = transaction.objectStore(GAME_STORE);
	const times = transaction.objectStore(TIME_STORE);
	const places = {
		game: { store: games, key: GAME_STORE },
		statistics: { store: games, key: 'statistics' },
		received: { store: games, key: 'received' },
		time: { store: times, key: 'timeCount' }
	};

	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onabort = () => reject(transaction.error);

		const saved: Saved = {};
		const names = Object.keys(places) as (keyof Saved)[];
		const requests = names.map((name) => places[name].store.get(places[name].key));
		// They are answered in this order, so with the last one everything is there
		requests.at(-1)!.onsuccess = () => {
			for (const [i, name] of names.entries()) saved[name] = requests[i].result;
			for (const [name, value] of Object.entries(change(saved))) {
				const { store, key } = places[name as keyof Saved];
				if (value !== undefined) store.put(value, key);
			}
		};
	});
}

export async function clearIndexedDB(): Promise<void> {
	await run(GAME_STORE, 'readwrite', (store) => store.clear());
}
