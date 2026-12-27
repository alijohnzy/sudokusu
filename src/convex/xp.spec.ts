import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import { finishMany, join, signIn, startBackend, type Backend, type Player } from './spec.setup';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

/** Goes to noon on another day, with the job that opens its boards */
async function wait(backend: Backend, day: string) {
	vi.setSystemTime(`${day}T12:00:00Z`);
	await backend.mutation(internal.daily.keepUp);
}

async function start(day = '2026-12-24') {
	const backend = startBackend();
	await wait(backend, day);
	return backend;
}

// Nothing here finishes a quest of this week, see quests.spec.ts for those
const level = (day: string, size = 4) => `/daily/${day}/${size}x${size}`;

interface Result {
	mistakes: number;
	time: number;
	withNumbers: boolean;
}

/** Returns what the account says about it */
async function finish(
	player: Player,
	level: string,
	{ mistakes = 0, time = 100, withNumbers }: Partial<Result> = {}
) {
	const answers = await player.mutation(api.sync.save, {
		device: 'phone',
		statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
		startedLevels: [],
		results: [{ level, time, mistakes, withNumbers }]
	});
	return answers[0];
}

const xp = async (player: Player) => (await player.query(api.players.me))!.xp;

test('a Daily Level gives XP, and the first one of a day more for the Streak', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	expect(await xp(ada)).toBe(0);
	expect(await finish(ada, level('2026-12-24'))).toMatchObject({
		earned: { result: 9, streak: 5 }
	});
	expect(await finish(ada, level('2026-12-24', 9), { mistakes: 1 })).toMatchObject({
		earned: { result: 17, streak: 0 }
	});
	expect(await xp(ada)).toBe(9 + 5 + 17);

	await wait(backend, '2026-12-25');
	expect((await finish(ada, level('2026-12-25'))).earned).toEqual({ result: 9, streak: 10 });
	// A day without one ends the Streak, and takes nothing away
	await wait(backend, '2026-12-27');
	expect((await finish(ada, level('2026-12-27'))).earned).toEqual({ result: 9, streak: 5 });
	expect(await xp(ada)).toBe(31 + 19 + 14);
});

test('with numbers in place of its Symbols, a Daily Level gives half the XP', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const path = level('2026-12-24', 9);
	const answer = { withNumbers: true, earned: { result: 9, streak: 5 } };
	expect(await finish(ada, path, { mistakes: 1, withNumbers: true })).toMatchObject(answer);
	expect(await xp(ada)).toBe(14);
	// The Points stay the same, and other devices get to know about it
	const month = (await backend.query(api.monthlyRanking.list, {}))!.thisMonth;
	expect(month.rows[0]).toMatchObject({ nickname: 'Ada', points: 12 });
	const { results } = (await ada.query(api.sync.changes, {}))!;
	expect(results).toEqual([{ level: path, time: 100, mistakes: 1, withNumbers: true }]);
	// Finishing it again with the Symbols changes nothing
	expect(await finish(ada, path)).toMatchObject({ withNumbers: true });
	expect(await xp(ada)).toBe(14);

	const link = `https://sudokusu.app${path}`;
	await backend.mutation(internal.owner.removeResult, { nickname: 'Ada', link });
	expect(await xp(ada)).toBe(5);
});

test('it is also half when they had numbers on another device, or for a while', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const path = level('2026-12-24');
	const leave = (place: { time: number; withNumbers?: boolean }) =>
		ada.mutation(api.sync.save, {
			device: 'phone',
			statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
			startedLevels: [
				{
					level: path,
					numbers: Array(16).fill(0),
					pencilMarks: Array(16).fill([]),
					mistakes: 0,
					...place
				}
			],
			results: []
		});
	await leave({ time: 10, withNumbers: true });
	// An older version of the game says nothing about it
	await leave({ time: 20 });
	const { startedLevels } = (await ada.query(api.sync.changes, {}))!;
	expect(startedLevels).toMatchObject([{ time: 20, withNumbers: true }]);
	expect(await finish(ada, path)).toMatchObject({ withNumbers: true, earned: { result: 5 } });
});

test('a board without Symbols always gives all the XP', async () => {
	const backend = await start();
	await backend.run(async (ctx) => {
		for (const { _id } of await ctx.db.query('dailyLevels').collect())
			await ctx.db.patch('dailyLevels', _id, { symbols: undefined });
	});
	const ada = await join(backend, 'Ada');
	const answer = await finish(ada, level('2026-12-24'), { withNumbers: true });
	expect(answer.earned).toEqual({ result: 9, streak: 5 });
	expect(answer).not.toHaveProperty('withNumbers');
	const shared = await finish(ada, '/classic/4x4/greek/10439xb0', { withNumbers: true });
	expect(shared).not.toHaveProperty('withNumbers');
});

test('only a Result that counts for a Daily Level gives XP, and only once', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	// A shared Level, one that is over, and one that is too fast
	expect(await finish(ada, '/classic/4x4/10439xb0')).not.toHaveProperty('earned');
	expect(await finish(ada, level('2026-12-23'))).not.toHaveProperty('earned');
	expect(await finish(ada, level('2026-12-24'), { time: 0.1 })).not.toHaveProperty('earned');
	expect(await xp(ada)).toBe(0);

	await finish(ada, level('2026-12-24'));
	expect(await finish(ada, level('2026-12-24'))).not.toHaveProperty('earned');
	expect(await xp(ada)).toBe(14);
});

test('everyone sees the Player Level next to a Nickname, but not the one of a hidden player', async () => {
	const backend = await start();
	const [ada, grace] = [await join(backend, 'Ada'), await join(backend, 'Grace')];
	for (const size of [4, 6, 8])
		for (const player of [ada, grace]) await finish(player, level('2026-12-24', size));
	// 9 + 13 + 17 + 5 is not enough for the next Player Level
	const look = async () => {
		const { rows } = await backend.query(api.leaderboards.list, { level: level('2026-12-24') });
		return rows.map(({ nickname, playerLevel }) => [nickname, playerLevel]);
	};
	expect(await look()).toEqual([
		['Ada', 1],
		['Grace', 1]
	]);
	await wait(backend, '2026-12-25');
	await finish(ada, level('2026-12-25'));
	await finish(ada, level('2026-12-25', 6));
	expect(await look()).toEqual([
		['Ada', 2],
		['Grace', 1]
	]);
	const month = (await backend.query(api.monthlyRanking.list, {}))!.thisMonth;
	expect(month.rows[0]).toMatchObject({ nickname: 'Ada', playerLevel: 2 });

	await ada.mutation(api.players.setNickname, { nickname: null });
	const { mine } = await ada.query(api.leaderboards.list, { level: level('2026-12-24') });
	expect(mine).toMatchObject({ nickname: null, playerLevel: null });
	expect(await xp(ada)).toBe(44 + 32);
});

test('players from before there was any XP get it for what they did', async () => {
	const backend = await start();
	const names = Array.from({ length: 25 }, (_, i) => `Player ${i}`);
	const players = await Promise.all(names.map((name) => signIn(backend, name)));
	const [ada, grace] = players;
	for (const player of [ada, grace])
		await finishMany(backend, player.id, [
			level('2026-12-22'),
			level('2026-12-23'),
			level('2026-12-23', 8),
			'/classic/4x4/10439xb0'
		]);
	await backend.run(async (ctx) => {
		for (const { _id } of await ctx.db.query('players').collect())
			await ctx.db.patch('players', _id, { xp: undefined });
	});

	const past = 9 + 9 + 17 + 5 + 10;
	// Also in the moment before the backend has counted
	expect(await xp(ada)).toBe(past);
	await finish(ada, level('2026-12-24'));
	expect(await xp(ada)).toBe(past + 9 + 5);

	await backend.mutation(internal.daily.keepUp);
	await backend.finishAllScheduledFunctions(() => {});
	const saved = await backend.run((ctx) => ctx.db.query('players').collect());
	const at = (id: string) => saved.find(({ _id }) => _id === id)!.xp;
	expect(saved).toHaveLength(25);
	expect(saved.every(({ xp }) => xp !== undefined)).toBe(true);
	expect([at(ada.id), at(grace.id), at(players[24].id)]).toEqual([past + 14, past, 0]);
});

test('a Result that the owner removes takes its XP along', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await finish(ada, level('2026-12-24'));
	await finish(ada, level('2026-12-24', 8));
	await backend.mutation(internal.owner.removeResult, {
		nickname: 'Ada',
		link: `https://sudokusu.app${level('2026-12-24', 8)}`
	});
	expect(await xp(ada)).toBe(14);
});
