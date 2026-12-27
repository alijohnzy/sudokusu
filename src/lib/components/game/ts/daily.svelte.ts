import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { learnMatches } from '#lib/hasMatches.svelte.ts';
import { findSolution, type Cells } from '#lib/rules/board.ts';
import { addDays, dailyGivens, dailyPath, dayOf, keptSince, readDaily } from '#lib/rules/daily.ts';
import { dailySymbols } from '#lib/rules/holidays.ts';
import { levelAt, LEVEL_SIZES, type Level, type LevelPath } from '#lib/rules/level.ts';
import { isSymbols } from '#lib/rules/symbols.ts';
import { timeLeft } from '../utils/day.svelte.ts';
import { loadBoard, saveBoards, type DailyBoard } from './indexedDB';

type Answer = NonNullable<FunctionReturnType<Connection['api']['daily']['today']>>;

export type Month = Answer['ranking'];

const levelsOf = (day: string) => LEVEL_SIZES.map((size) => ({ level: dailyPath(day, size) }));

interface Day {
	day: string;
	/** True when the clock of this device says that it is this day, and not the backend */
	isOwn?: boolean;
	/** The numbers are missing until the backend has answered */
	levels: (DailyBoard & {
		numbers?: Omit<Answer['levels'][number], 'level' | 'givens' | 'symbols'>;
	})[];
	yesterday: { level: LevelPath; place?: number | null }[];
	/** The first three of this month. Missing until the backend has answered. */
	ranking?: Month;
}

/** The Levels of today. This device knows their boards by itself, so that they open without a connection. */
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
		if (!this.known) {
			const day = await ownDay();
			this.known ??= day;
		}
		const answer = await account
			.ask((client, api) => client.query(api.daily.today, {}))
			.catch(() => null);
		// Somebody signed in meanwhile, so another answer is on its way
		if (question !== this.questions) return;
		if (!answer) return this.goOnAlone(question);
		this.isReachable = true;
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

	/** Days begin without a connection too, and somebody may have put the clock right. */
	private async goOnAlone(question: number): Promise<void> {
		const { known } = this;
		const today = dayOf(Date.now());
		// The backend may know of a later day, when the clock of this device is behind
		const isToday = known?.isOwn ? known.day === today : !known || known.day >= today;
		const own = isToday ? null : await ownDay();
		if (question !== this.questions) return;
		this.known = own ?? known;
		this.isReachable = false;
	}
}

/** What this device knows about today, by its own clock. Null when only the backend has the boards. */
async function ownDay(): Promise<Day | null> {
	const day = dayOf(Date.now());
	const levels = await Promise.all(
		levelsOf(day).map(async ({ level }) => (await loadBoard(level)) ?? makeDaily(level))
	);
	if (!levels.every((board) => board !== null)) return null;
	// Before anybody can tap them, so that they open without waiting for an answer that may not come
	await saveBoards(levels);
	return { day, isOwn: true, levels, yesterday: levelsOf(addDays(day, -1)) };
}

/** The same board that the backend has, or null when it does not come from the day */
function makeDaily(level: LevelPath): DailyBoard | null {
	const { day, size } = readDaily(level)!;
	const givens = dailyGivens(day, size);
	return givens && { level, givens, symbols: dailySymbols(day, size) };
}

/** The backend may know Symbols that this version of the game does not. The board is the same in numbers. */
const boardFrom = (
	level: LevelPath,
	{ givens, symbols }: { givens: Cells; symbols?: string }
): DailyBoard => ({
	level,
	givens,
	symbols: isSymbols(symbols, readDaily(level)!.size) ? symbols : null
});

/**
 * Any Level that can be played now, or null when there is none at this address. Fails when only the
 * backend can say that, and does not answer.
 */
export async function findLevel(path: string, account: Account | null): Promise<Level | null> {
	const daily = readDaily(path);
	if (!daily) return levelAt(path);
	if (!account) return null;
	const { day, size } = daily;
	const level = dailyPath(day, size);
	let board = await loadBoard(level);
	if (!board) {
		board = await askForBoard(level, account);
		if (!board) return null;
		await saveBoards([board]);
	}
	const { givens, symbols } = board;
	return { path: level, size, symbols, givens, solution: findSolution(size, givens)! };
}

async function askForBoard(level: LevelPath, account: Account): Promise<DailyBoard | null> {
	try {
		const answer = await account.ask((client, api) => client.query(api.daily.level, { level }));
		return answer && boardFrom(level, answer);
	} catch (error) {
		// Without the backend, only the clock of this device says which days have begun
		const hasBegun = readDaily(level)!.day <= dayOf(Date.now());
		const board = hasBegun ? makeDaily(level) : null;
		if (!board) throw error;
		return board;
	}
}
