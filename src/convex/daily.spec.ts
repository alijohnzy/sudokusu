import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { hasOneSolution } from '../lib/rules/board.ts';
import { dailyGivens } from '../lib/rules/daily.ts';
import { api, internal } from './_generated/api';
import { signIn, startBackend, type Backend } from './spec.setup';

const NOON = '2026-12-24T12:00:00Z';
const level = (day: string, size = 4) => `/daily/${day}/${size}x${size}`;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOON);
});
afterEach(() => vi.useRealTimers());

/** Goes to another time, with the job that runs at midnight UTC and every hour */
async function wait(backend: Backend, until: string) {
	vi.setSystemTime(until);
	await backend.mutation(internal.daily.keepUp);
}

async function start(until = NOON) {
	const backend = startBackend();
	await wait(backend, until);
	return backend;
}

const board = (backend: Backend, path: string) => backend.query(api.daily.board, { level: path });
const today = async (backend: Pick<Backend, 'query'>) => (await backend.query(api.daily.today))!;

async function join(backend: Backend, name: string, nickname: string | null = name) {
	const player = await signIn(backend, name);
	await player.mutation(api.players.setNickname, { nickname });
	const save = (what: object) =>
		player.mutation(api.sync.save, {
			device: 'phone',
			statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
			startedLevels: [],
			results: [],
			...what
		});
	return {
		...player,
		finish: async (level: string, time = 60, mistakes = 0) =>
			(await save({ results: [{ level, time, mistakes }] }))[0],
		leave: (level: string, time: number) =>
			save({
				startedLevels: [
					{
						level,
						numbers: Array(16).fill(0),
						pencilMarks: Array(16).fill([]),
						time,
						mistakes: 0
					}
				]
			}),
		places: async () => (await player.query(api.sync.changes, {}))!.startedLevels,
		streak: async () => (await player.query(api.players.me))!.streak
	};
}

test('every day has four boards of its own, which stay the same', async () => {
	const backend = await start();
	const { day, levels } = await today(backend);
	expect(day).toBe('2026-12-24');
	expect(levels.map(({ level }) => level)).toEqual([4, 6, 8, 9].map((size) => level(day, size)));
	for (const [i, size] of ([4, 6, 8, 9] as const).entries()) {
		expect(hasOneSolution(size, levels[i].givens)).toBe(true);
		expect(await board(backend, levels[i].level)).toEqual(levels[i].givens);
	}

	await wait(backend, '2026-12-24T23:59:59Z');
	expect((await today(backend)).levels).toEqual(levels);
	await wait(backend, '2026-12-25T00:00:00Z');
	const next = await today(backend);
	expect(next.day).toBe('2026-12-25');
	expect(next.levels[3].givens).not.toEqual(levels[3].givens);
	expect(next.yesterday.map(({ level }) => level)).toEqual(levels.map(({ level }) => level));
	expect(await board(backend, levels[0].level)).toEqual(levels[0].givens);
});

test('the boards are the ones that a device makes from the day alone', async () => {
	const backend = await start('2027-03-01T12:00:00Z');
	const { day, levels } = await today(backend);
	expect(levels.map(({ givens }) => givens)).toEqual(
		([4, 6, 8, 9] as const).map((size) => dailyGivens(day, size))
	);
});

test('boards that were made by chance stay on days that have begun, and only there', async () => {
	const backend = await start('2026-12-26T12:00:00Z');
	const byChance = [1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 4, 0];
	await backend.run(async (ctx) => {
		for (const { _id, size } of await ctx.db.query('dailyLevels').collect())
			if (size === 4) await ctx.db.patch('dailyLevels', _id, { givens: byChance });
	});
	await wait(backend, '2026-12-26T13:00:00Z');
	expect((await today(backend)).levels[0].givens).toEqual(byChance);
	for (const day of ['2026-12-27', '2026-12-28']) {
		await wait(backend, `${day}T00:00:00Z`);
		expect((await today(backend)).levels[0].givens).toEqual(dailyGivens(day, 4));
	}
});

test('a Result from a device whose clock is ahead waits for its day', async () => {
	const backend = await start('2026-12-31T23:55:00Z');
	const ada = await join(backend, 'Ada');
	const path = level('2027-01-01');
	expect(await ada.finish(path)).toBeUndefined();
	expect(await ada.finish(level('2027-01-02'))).toMatchObject({ note: 'BROKEN' });
	// The day has begun, but its boards are not open yet
	vi.setSystemTime('2027-01-01T00:00:01Z');
	expect(await ada.finish(path)).toBeUndefined();
	await wait(backend, '2027-01-01T00:00:02Z');
	expect(await ada.finish(path)).toEqual({ level: path, time: 60, mistakes: 0 });
	expect(await ada.streak()).toMatchObject({ last: '2027-01-01', days: 1 });
});

test('on a holiday, one of the boards has its pictures', async () => {
	const backend = await start('2026-12-23T12:00:00Z');
	const shown = async (day: string) => {
		await wait(backend, `${day}T00:00:00Z`);
		return (await today(backend)).levels.map(({ symbols }) => symbols);
	};
	const { levels } = await today(backend);
	expect(levels.map(({ symbols }) => symbols)).toEqual(Array(4).fill(undefined));
	for (const day of ['2026-12-24', '2026-12-25', '2026-12-26'])
		expect(await shown(day)).toEqual([undefined, 'christmas', undefined, undefined]);

	const path = level('2026-12-26', 6);
	const { givens } = (await today(backend)).levels[1];
	const ask = (path: string) => backend.query(api.daily.level, { level: path });
	expect(await ask(path)).toEqual({ givens, symbols: 'christmas' });
	expect(await ask(level('2026-12-26', 4))).not.toHaveProperty('symbols');
	expect(await ask(level('2026-12-27', 6))).toBeNull();
	expect(await ask('/classic/4x4/greek/10439xb0')).toBeNull();
	// Pages from before there were Symbols show the same board in numbers
	expect(await board(backend, path)).toEqual(givens);

	expect(await shown('2026-12-27')).toEqual(Array(4).fill(undefined));
});

test('boards from before a holiday was known get its pictures until their day starts', async () => {
	const backend = await start('2026-12-24T12:00:00Z');
	await backend.run(async (ctx) => {
		for (const { _id } of await ctx.db.query('dailyLevels').collect())
			await ctx.db.patch('dailyLevels', _id, { symbols: undefined });
	});
	const { levels } = await today(backend);

	await wait(backend, '2026-12-24T13:00:00Z');
	expect((await today(backend)).levels).toEqual(levels);
	await wait(backend, '2026-12-25T00:00:00Z');
	expect((await today(backend)).levels[1].symbols).toBe('christmas');
});

test('nobody sees a board before its day', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const tomorrow = level('2026-12-25');
	expect(await board(backend, tomorrow)).toBeNull();
	expect(await ada.finish(tomorrow)).toBeUndefined();
	expect((await backend.query(api.leaderboards.list, { level: tomorrow })).rows).toEqual([]);

	// It is ready, and only waits for its day
	const ready = await backend.run((ctx) =>
		ctx.db
			.query('dailyLevels')
			.filter((q) => q.eq(q.field('isOpen'), false))
			.collect()
	);
	expect(ready).toHaveLength(7 * 4);
	await wait(backend, '2026-12-25T00:00:00Z');
	expect(await board(backend, tomorrow)).toEqual(
		ready.find(({ day, size }) => day === '2026-12-25' && size === 4)!.givens
	);
});

test.each([
	'/daily/2026-12-24/5x5',
	'/daily/2026-12-24',
	'/daily/today/4x4',
	'/daily/2020-01-01/4x4'
])('there is no Daily Level at %s', async (path) => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	expect(await board(backend, path)).toBeNull();
	expect(await ada.finish(path)).toMatchObject({ note: 'BROKEN' });
});

test('a Result counts only when it arrives before midnight UTC', async () => {
	const backend = await start();
	const [ada, grace] = [await join(backend, 'Ada'), await join(backend, 'Grace')];
	const path = level('2026-12-24');

	vi.setSystemTime('2026-12-24T23:59:59.999Z');
	expect(await ada.finish(path, 60)).toEqual({ level: path, time: 60, mistakes: 0 });
	vi.setSystemTime('2026-12-25T00:00:00Z');
	expect(await grace.finish(path, 50)).toMatchObject({ note: 'TOO_LATE' });
	// Also when it arrives again, because the first answer got lost
	expect(await ada.finish(path, 60)).toEqual({ level: path, time: 60, mistakes: 0 });

	const { rows } = await backend.query(api.leaderboards.list, { level: path });
	expect(rows.map(({ nickname }) => nickname)).toEqual(['Ada']);
	expect(await grace.streak()).toBeUndefined();
});

test('each Level says how many finished it and how fast, without the hidden players', async () => {
	const backend = await start();
	const path = level('2026-12-24');
	const [ada, grace] = [await join(backend, 'Ada'), await join(backend, 'Grace')];
	const hidden = await join(backend, 'Hidden', null);
	expect((await today(backend)).levels[0]).toMatchObject({
		players: 0,
		perfect: 0,
		fastest: null,
		average: null
	});

	await ada.finish(path, 90.4, 0);
	await grace.finish(path, 30.2, 3);
	await hidden.finish(path, 9, 0);
	await (await join(backend, 'Kathleen')).finish(path, 60, 1);
	expect((await today(backend)).levels[0]).toMatchObject({
		players: 3,
		perfect: 1,
		fastest: 30.2,
		average: expect.closeTo(60.2),
		place: null
	});
	expect((await today(grace)).levels[0].place).toBe(3);
	expect((await today(hidden)).levels[0].place).toBeNull();

	await wait(backend, '2026-12-25T00:00:00Z');
	expect((await today(grace)).yesterday.map(({ place }) => place)).toEqual([3, null, null, null]);
	expect((await today(grace)).levels[0]).toMatchObject({ players: 0, place: null });
});

test('one Daily Level a day keeps the streak', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const finishOn = async (day: string, ...sizes: number[]) => {
		await wait(backend, `${day}T18:00:00Z`);
		for (const size of sizes) await ada.finish(level(day, size), 300, 9);
		return ada.streak();
	};
	expect(await finishOn('2026-12-30', 4)).toEqual({ last: '2026-12-30', days: 1, longest: 1 });
	expect(await finishOn('2026-12-31', 9, 4, 6)).toEqual({
		last: '2026-12-31',
		days: 2,
		longest: 2
	});
	expect(await finishOn('2027-01-01', 8)).toMatchObject({ days: 3, longest: 3 });
	// A Level that somebody shared does not help
	await wait(backend, '2027-01-02T12:00:00Z');
	await ada.finish('/classic/4x4/10439xb0');
	expect(await finishOn('2027-01-03', 4)).toEqual({ last: '2027-01-03', days: 1, longest: 3 });
});

test('a started Daily Level goes away after 30 days, and a shared one stays', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const [daily, shared] = [level('2026-12-24'), '/classic/4x4/10439xb0'];
	await ada.leave(daily, 20);
	await ada.leave(shared, 20);
	const places = async () => (await ada.places()).map(({ level }) => level).sort();

	await wait(backend, '2027-01-23T23:00:00Z');
	expect(await places()).toEqual([shared, daily].sort());
	await wait(backend, '2027-01-24T00:00:00Z');
	expect(await places()).toEqual([shared]);
	// A device that still has it does not bring it back
	await ada.leave(daily, 30);
	expect(await places()).toEqual([shared]);
});

test('also when more players started one than fit in one step', async () => {
	vi.useFakeTimers();
	vi.setSystemTime(NOON);
	const backend = await start();
	const players = await Promise.all(
		Array.from({ length: 101 }, (_, i) => join(backend, `Ada ${i}`, null))
	);
	for (const { leave } of players) await leave(level('2026-12-24'), 20);

	await wait(backend, '2027-01-24T00:00:00Z');
	await backend.finishAllScheduledFunctions(vi.runAllTimers);
	for (const { places } of players) expect(await places()).toEqual([]);
});

test('without the backend for a while, the next day still has its boards', async () => {
	const backend = await start();
	await wait(backend, '2027-02-10T07:00:00Z');
	const { day, levels, yesterday } = await today(backend);
	expect(day).toBe('2027-02-10');
	expect(levels).toHaveLength(4);
	expect(yesterday).toEqual([]);
});
