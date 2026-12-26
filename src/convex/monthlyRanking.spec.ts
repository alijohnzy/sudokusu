import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { addDays } from '../lib/rules/daily.ts';
import { api, internal } from './_generated/api';
import { finishMany, signIn, startBackend, type Backend } from './spec.setup';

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

const level = (day: string, size = 4) => `/daily/${day}/${size}x${size}`;

/** Signs in and picks that Nickname. Null stays hidden. */
async function join(backend: Backend, name: string, nickname: string | null = name) {
	const player = await signIn(backend, name);
	const pick = (nickname: string | null) => player.mutation(api.players.setNickname, { nickname });
	await pick(nickname);
	return {
		...player,
		pick,
		/** On the day that it is now */
		finish: async (size: number, { mistakes = 0, time = 100, day = '' } = {}) => {
			const today = new Date().toISOString().slice(0, 10);
			const results = [{ level: level(day || today, size), time, mistakes }];
			await player.mutation(api.sync.save, {
				device: 'phone',
				statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
				startedLevels: [],
				results
			});
		}
	};
}

const look = async (backend: Pick<Backend, 'query'>) =>
	(await backend.query(api.monthlyRanking.list, {}))!;
type List = Awaited<ReturnType<typeof look>>['thisMonth'];
const points = ({ rows }: List) =>
	rows.map(({ place, nickname, points }) => [place, nickname, points]);

test('Points are Stars times 1, 2, 3 or 4 for the four Sizes', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await ada.finish(4);
	expect(points((await look(backend)).thisMonth)).toEqual([[1, 'Ada', 4]]);
	await ada.finish(6, { mistakes: 1 });
	await ada.finish(8, { mistakes: 4 });
	await ada.finish(9, { mistakes: 20 });
	expect((await look(backend)).thisMonth).toEqual({
		month: '2026-12',
		players: 1,
		rows: [
			{
				place: 1,
				nickname: 'Ada',
				playerLevel: 1,
				points: 4 + 3 * 2 + 2 * 3 + 4,
				games: 4,
				// With at least three Stars
				wins: 2,
				streak: 1
			}
		],
		mine: null
	});

	await wait(backend, '2026-12-25');
	for (const size of [4, 6, 8, 9]) await ada.finish(size);
	expect((await look(backend)).thisMonth.rows[0]).toMatchObject({
		points: 20 + 40,
		games: 8,
		wins: 6,
		streak: 2
	});
});

test('only Results that a Daily Level counts earn Points', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const save = (level: string, time: number) =>
		ada.mutation(api.sync.save, {
			device: 'phone',
			statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
			startedLevels: [],
			results: [{ level, time, mistakes: 0 }]
		});
	await save('/classic/4x4/10439xb0', 100);
	await ada.finish(4, { time: 1 });
	await ada.finish(4, { day: '2026-12-23' });
	expect((await look(backend)).thisMonth).toMatchObject({ rows: [], players: 0 });

	await ada.finish(4, { mistakes: 1 });
	// Once more, from another device
	await ada.finish(4);
	expect((await look(backend)).thisMonth.rows).toMatchObject([{ points: 3, games: 1 }]);
});

test('with equal Points less playing time is better, and after that players share the place', async () => {
	const backend = await start();
	const [ada, grace, kathleen, mary] = [
		await join(backend, 'Ada'),
		await join(backend, 'Grace'),
		await join(backend, 'Kathleen'),
		await join(backend, 'Mary')
	];
	// The sum of these depends on the order, because computers do not count tenths exactly
	await ada.finish(4, { time: 30.1 });
	await ada.finish(6, { time: 40.2 });
	await ada.finish(8, { time: 50.3 });
	await grace.finish(8, { time: 50.3 });
	await grace.finish(6, { time: 40.2 });
	await grace.finish(4, { time: 30.1 });
	await kathleen.finish(9, { time: 300 });
	await kathleen.finish(6, { time: 300 });
	await mary.finish(9, { time: 60 });
	await mary.finish(6, { time: 60.5 });
	expect(points((await look(backend)).thisMonth)).toEqual([
		[1, 'Mary', 24],
		[2, 'Ada', 24],
		[2, 'Grace', 24],
		[4, 'Kathleen', 24]
	]);
});

test('every month starts over, and the last one stays as it was', async () => {
	const backend = await start('2026-12-30');
	const [ada, grace] = [await join(backend, 'Ada'), await join(backend, 'Grace')];
	await ada.finish(9);
	await grace.finish(4);
	await wait(backend, '2026-12-31');
	await grace.finish(4);
	expect((await look(backend)).thisMonth.rows.map(({ streak }) => streak)).toEqual([1, 2]);

	await wait(backend, '2027-01-01');
	expect(await look(grace)).toEqual({
		thisMonth: { month: '2027-01', players: 0, rows: [], mine: null },
		lastMonth: {
			month: '2026-12',
			players: 2,
			// A streak goes on in the next month, so it says nothing about the last one
			rows: [
				{ place: 1, nickname: 'Ada', playerLevel: 1, points: 16, games: 1, wins: 1, streak: null },
				{ place: 2, nickname: 'Grace', playerLevel: 1, points: 8, games: 2, wins: 2, streak: null }
			],
			mine: {
				place: 2,
				nickname: 'Grace',
				playerLevel: 1,
				points: 8,
				games: 2,
				wins: 2,
				streak: null
			}
		}
	});

	await grace.finish(6);
	expect(points((await look(backend)).thisMonth)).toEqual([[1, 'Grace', 8]]);
	expect(points((await look(backend)).lastMonth)).toEqual([
		[1, 'Ada', 16],
		[2, 'Grace', 8]
	]);
	await wait(backend, '2027-02-01');
	expect(points((await look(backend)).lastMonth)).toEqual([[1, 'Grace', 8]]);
});

test('a streak that a player missed is not shown any more', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await ada.finish(4);
	const streak = async () => (await look(backend)).thisMonth.rows[0].streak;
	await wait(backend, '2026-12-25');
	expect(await streak()).toBe(1);
	await wait(backend, '2026-12-26');
	expect(await streak()).toBe(0);
});

test('hidden players collect Points that only they see', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	const hidden = await join(backend, 'Hidden', null);
	const beginner = await join(backend, 'Beginner');
	await ada.finish(4);
	await hidden.finish(9);
	await hidden.finish(8);

	expect((await look(ada)).thisMonth).toMatchObject({ players: 1, mine: { place: 1 } });
	expect(points((await look(hidden)).thisMonth)).toEqual([[1, 'Ada', 4]]);
	expect((await look(hidden)).thisMonth.mine).toMatchObject({
		place: 1,
		nickname: null,
		points: 28
	});
	expect((await look(beginner)).thisMonth.mine).toBeNull();

	await hidden.pick('Lemon Otter');
	expect((await look(hidden)).thisMonth).toMatchObject({ players: 2, mine: { place: 1 } });
	expect(points((await look(backend)).thisMonth)).toEqual([
		[1, 'Lemon Otter', 28],
		[2, 'Ada', 4]
	]);
	await hidden.finish(6);
	await ada.pick(null);
	await ada.finish(6);
	expect((await look(backend)).thisMonth.players).toBe(1);
	expect(points((await look(backend)).thisMonth)).toEqual([[1, 'Lemon Otter', 36]]);
	expect((await look(ada)).thisMonth.mine).toMatchObject({ place: 2, points: 12 });
});

test('Results that go away take their Points along', async () => {
	const backend = await start();
	const cheater = await join(backend, 'Cheater');
	const ada = await join(backend, 'Ada');
	await cheater.finish(9, { time: 60.3 });
	await cheater.finish(4, { mistakes: 5, time: 60.4 });
	await ada.finish(4, { mistakes: 5, time: 60.5 });
	const remove = (size: number) =>
		backend.mutation(internal.owner.removeResult, {
			nickname: 'Cheater',
			link: `https://sudokusu.app${level('2026-12-24', size)}`
		});

	await remove(9);
	expect((await look(cheater)).thisMonth.mine).toMatchObject({ points: 1, games: 1, wins: 0 });
	// Its time is gone as well, or Ada would be the first
	expect(points((await look(backend)).thisMonth)).toEqual([
		[1, 'Cheater', 1],
		[2, 'Ada', 1]
	]);
	await remove(4);
	expect((await look(cheater)).thisMonth).toMatchObject({ players: 1, mine: null });

	await ada.mutation(api.players.deleteAccount);
	expect((await look(backend)).thisMonth).toMatchObject({ players: 0, rows: [] });
	await wait(backend, '2027-01-02');
	expect((await look(backend)).lastMonth).toMatchObject({ players: 0, rows: [] });
});

test('hiding and deleting also work for a player with very many Results', async () => {
	vi.useFakeTimers();
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await finishMany(
		backend,
		ada.id,
		Array.from({ length: 150 }, (_, i) => level(addDays('2026-12-24', -i)))
	);
	const finishWork = () => backend.finishAllScheduledFunctions(vi.runAllTimers);
	const oldest = () =>
		backend.query(api.leaderboards.list, { level: level(addDays('2026-12-24', -149)) });
	const rows = () => backend.run((ctx) => ctx.db.query('monthlyPoints').collect());
	expect((await look(backend)).lastMonth).toMatchObject({ players: 1, rows: [{ points: 120 }] });

	await ada.pick(null);
	expect((await look(backend)).lastMonth).toMatchObject({ players: 0, rows: [] });
	await finishWork();
	expect(await oldest()).toMatchObject({ players: 0 });
	await ada.pick('Ada');
	await finishWork();
	expect(await oldest()).toMatchObject({ players: 1 });
	expect((await look(backend)).lastMonth).toMatchObject({ players: 1, rows: [{ points: 120 }] });

	await ada.mutation(api.players.deleteAccount);
	expect(await rows()).toEqual([]);
	await finishWork();
	expect(await rows()).toEqual([]);
	expect((await look(backend)).lastMonth).toMatchObject({ players: 0, rows: [] });
});

test('a long list ends after 50 players, and the start page shows three', async () => {
	const backend = await start();
	for (let i = 1; i <= 52; i++)
		await (await join(backend, `Player ${i}`)).finish(4, { time: 100 + i });
	const last = await join(backend, 'Last');
	await last.finish(4, { mistakes: 9 });

	const { thisMonth } = await look(last);
	expect(thisMonth.rows).toHaveLength(50);
	expect(thisMonth).toMatchObject({ players: 53, mine: { place: 53, nickname: 'Last' } });

	const { ranking } = (await last.query(api.daily.today))!;
	expect(ranking).toEqual({ ...thisMonth, rows: thisMonth.rows.slice(0, 3) });
});

test('without any boards there is no ranking', async () => {
	expect(await startBackend().query(api.monthlyRanking.list, {})).toBeNull();
});
