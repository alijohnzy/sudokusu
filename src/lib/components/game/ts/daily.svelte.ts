import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { findSolution, type Cells } from '#lib/rules/board.ts';
import { addDays, dailyPath, dayOf, keptSince, readDaily } from '#lib/rules/daily.ts';
import { levelAt, LEVEL_SIZES, type Level, type LevelPath } from '#lib/rules/level.ts';
import { timeLeft } from '../utils/day.svelte.ts';
import { loadBoard, saveBoards } from './indexedDB';

type Answer = NonNullable<FunctionReturnType<Connection['api']['daily']['today']>>;

export type Month = Answer['ranking'];

const levelsOf = (day: string) => LEVEL_SIZES.map((size) => ({ level: dailyPath(day, size) }));

interface Day {
	day: string;
	/** The numbers are missing until the backend has answered */
	levels: { level: LevelPath; numbers?: Omit<Answer['levels'][number], 'level' | 'givens'> }[];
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
			const levels = levelsOf(day);
			const boards = await Promise.all(levels.map(({ level }) => loadBoard(level)));
			if (boards.every(Boolean))
				this.known ??= { day, levels, yesterday: levelsOf(addDays(day, -1)) };
		}
		const answer = await account
			.ask((client, api) => client.query(api.daily.today, {}))
			.catch(() => null);
		// Somebody signed in meanwhile, so another answer is on its way
		if (question !== this.questions) return;
		this.isReachable = answer !== null;
		if (!answer) return;

		const boards = answer.levels.map(({ level, givens }): [LevelPath, Cells] => [
			level as LevelPath,
			givens
		]);
		await saveBoards(boards, keptSince(answer.day));
		this.known = {
			day: answer.day,
			levels: answer.levels.map(({ level, players, perfect, fastest, average, place }) => ({
				level: level as LevelPath,
				numbers: { players, perfect, fastest, average, place }
			})),
			yesterday: answer.yesterday as Day['yesterday'],
			ranking: answer.ranking
		};
	}
}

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
	const saved = await loadBoard(level);
	const givens =
		saved ?? (await account.ask((client, api) => client.query(api.daily.board, { level })));
	if (!givens) return null;
	if (!saved) await saveBoards([[level, givens]]);
	return { path: level, size, symbols: null, givens, solution: findSolution(size, givens)! };
}
