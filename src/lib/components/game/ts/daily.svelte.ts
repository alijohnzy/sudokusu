import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { learnMatches } from '#lib/hasMatches.svelte.ts';
import { findSolution, type Cells } from '#lib/rules/board.ts';
import { addDays, dailyPath, dayOf, keptSince, readDaily } from '#lib/rules/daily.ts';
import { levelAt, LEVEL_SIZES, type Level, type LevelPath } from '#lib/rules/level.ts';
import { isSymbolSet } from '#lib/rules/symbols.ts';
import { timeLeft } from '../utils/day.svelte.ts';
import { loadBoard, saveBoards, type DailyBoard } from './indexedDB';

type Answer = NonNullable<FunctionReturnType<Connection['api']['daily']['today']>>;

export type Month = Answer['ranking'];

const levelsOf = (day: string) => LEVEL_SIZES.map((size) => ({ level: dailyPath(day, size) }));

interface Day {
	day: string;
	/** The numbers are missing until the backend has answered */
	levels: (DailyBoard & {
		numbers?: Omit<Answer['levels'][number], 'level' | 'givens' | 'symbols'>;
	})[];
	yesterday: { level: LevelPath; place?: number | null }[];
	/** The first three of this month. Missing until the backend has answered. */
	ranking?: Month;
}

/** The Levels of today. Their boards stay on the device, so that they open without a connection. */
export class Daily {
	/** What this device knows. It can be an earlier day, so pages show `today`. */
	private known: Day | null = $state.raw(null);
	/** False when the backend did not answer the last time */
	isReachable = $state(true);
	/** True once the day is over and the next one is not known yet */
	isOver = $derived(!!this.known && !timeLeft(this.known.day));
	/** Null while only the backend knows. Its day counts, even when the clock of this device is wrong. */
	today = $derived(this.isReachable || !this.isOver ? this.known : null);
	private questions = 0;

	/** Asks for the numbers of now. The boards that are on the device do not wait for the answer. */
	async update(account: Account): Promise<void> {
		const question = ++this.questions;
		const day = dayOf(Date.now());
		if (!this.known) {
			const levels = await Promise.all(levelsOf(day).map(({ level }) => loadBoard(level)));
			if (levels.every((board) => board !== null))
				this.known ??= { day, levels, yesterday: levelsOf(addDays(day, -1)) };
		}
		const answer = await account
			.ask((client, api) => client.query(api.daily.today, {}))
			.catch(() => null);
		// Somebody signed in meanwhile, so another answer is on its way
		if (question !== this.questions) return;
		this.isReachable = answer !== null;
		if (!answer) return;
		learnMatches(answer.hasMatches);

		const levels = answer.levels.map(({ level, givens, symbols, ...numbers }) => ({
			...boardFrom(level as LevelPath, { givens, symbols }),
			numbers
		}));
		await saveBoards(levels, keptSince(answer.day));
		this.known = {
			day: answer.day,
			levels,
			yesterday: answer.yesterday as Day['yesterday'],
			ranking: answer.ranking
		};
	}
}

/** The backend may know Symbols that this version of the game does not. The board is the same in numbers. */
const boardFrom = (
	level: LevelPath,
	{ givens, symbols }: { givens: Cells; symbols?: string }
): DailyBoard => ({ level, givens, symbols: isSymbolSet(symbols) ? symbols : null });

/**
 * Any Level that can be played now, or null when there is none at this address. Fails when only the
 * backend knows, and does not answer.
 */
export async function findLevel(path: string, account: Account | null): Promise<Level | null> {
	const daily = readDaily(path);
	if (!daily) return levelAt(path);
	if (!account) return null;
	const { day, size } = daily;
	const level = dailyPath(day, size);
	let board = await loadBoard(level);
	if (!board) {
		const answer = await account.ask((client, api) => client.query(api.daily.level, { level }));
		if (!answer) return null;
		board = boardFrom(level, answer);
		await saveBoards([board]);
	}
	const { givens, symbols } = board;
	return { path: level, size, symbols, givens, solution: findSolution(size, givens)! };
}
