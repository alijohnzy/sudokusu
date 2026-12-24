import type { Saved, SavedGame, Statistics, TimeCount } from './types';
import { browser } from '$app/env';
const DB_NAME = 'sudokusuDB';
export const GAME_STORE = 'gameState';
const TIME_STORE = 'timeState';
// Not used, but part of the database on every device
const STATS_STORE = 'statsState';
const DB_VERSION = 2;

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
	return new Promise((resolve, reject) => {
		const request = action(transaction.objectStore(store));
		transaction.oncomplete = () => resolve(request.result);
		transaction.onabort = () => reject(transaction.error);
		// Without this the browser waits for the page to answer, which a closing page never does
		transaction.commit();
	});
}

export async function saveTime(time: TimeCount): Promise<void> {
	try {
		const plainTime = JSON.parse(JSON.stringify(time));
		await run(TIME_STORE, 'readwrite', (store) => store.put(plainTime, 'timeCount'));
	} catch (error) {
		console.error('Error saving time:', error);
	}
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

export async function storeInIndexedDB(key: string, value: SavedGame | Statistics): Promise<void> {
	if (!browser) return;
	try {
		const plainValue = JSON.parse(JSON.stringify(value));
		await run(GAME_STORE, 'readwrite', (store) => store.put(plainValue, key));
	} catch (error) {
		console.error('Error storing game state:', error);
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
