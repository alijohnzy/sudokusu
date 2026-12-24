import type { Statistics, MistakeCount, TimeCount } from './types';
import { browser } from '$app/env';
const DB_NAME = 'sudokusuDB';
export const GAME_STORE = 'gameState';
const TIME_STORE = 'timeState';
// Not used, but part of the database on every device
const STATS_STORE = 'statsState';
const DB_VERSION = 2;

export type gameStateType = {
	size: number;
	mistakes: MistakeCount;
	sudoku: (
		| number
		| {
				guess: number[];
				x: number;
				y: number;
				val: number;
				isFixed: boolean;
				isValid: boolean;
				solution: number;
		  }
	)[][];
	remainingNumbers: [number, number][];
};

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

async function openTransaction(store: string, mode: IDBTransactionMode) {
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

export async function storeInIndexedDB(
	key: string,
	value: gameStateType | Statistics
): Promise<void> {
	if (!browser) return;
	try {
		const plainValue = JSON.parse(JSON.stringify(value));
		await run(GAME_STORE, 'readwrite', (store) => store.put(plainValue, key));
	} catch (error) {
		console.error('Error storing game state:', error);
	}
}

export async function fetchFromIndexedDB(key: string): Promise<gameStateType | Statistics | null> {
	if (!browser) return null;
	try {
		return await run(GAME_STORE, 'readonly', (store) => store.get(key));
	} catch (error) {
		console.error('Error fetching data from IndexedDB:', error);
		throw error;
	}
}

export async function clearIndexedDB(): Promise<void> {
	await run(GAME_STORE, 'readwrite', (store) => store.clear());
}
