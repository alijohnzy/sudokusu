import { afterEach, expect, test, vi } from 'vitest';
import { makeBoard } from '../lib/rules/board.ts';
import { levelPath } from '../lib/rules/level.ts';
import { api } from './_generated/api';
import { LIMITS, limits } from './limits';
import { finishMany, signIn as signInDevice, startBackend, type Backend } from './spec.setup';

/** A 4×4 with 11 empty cells */
const LEVEL = '/classic/4x4/10439xb0';
const NUMBERS = [...'0030100034000003'].map(Number);
const newLevel = () => levelPath(4, makeBoard(4).givens);

const mode = {
	gamesWon: 0,
	fastestWin: null,
	longestWin: null,
	totalPlayTime: 0,
	mistakes: 0,
	perfectGames: 0,
	threeStarGames: 0,
	twoStarGames: 0,
	oneStarGames: 0
};
const statistics = (totalGamesWon: number) => ({
	modes: { 2: mode, 4: { ...mode, gamesWon: totalGamesWon }, 6: mode, 8: mode, 9: mode },
	totalMistakes: 0,
	totalGamesWon
});

const place = (time: number, mistakes = 0, level = LEVEL) => ({
	level,
	numbers: NUMBERS,
	pencilMarks: NUMBERS.map((number) => (number ? [] : [1, 2])),
	time,
	mistakes
});

async function signIn(backend: Backend, name: string) {
	const device = await signInDevice(backend, name);
	const save = (what: object) =>
		device.mutation(api.sync.save, {
			device: 'phone',
			statistics: statistics(0),
			startedLevels: [],
			results: [],
			...what
		});
	return {
		...device,
		save,
		finish: async (time: number, mistakes = 0, level = LEVEL) =>
			(await save({ results: [{ level, time, mistakes }] }))[0],
		changes: async (last?: { player: string; resultsUntil: number }) => {
			const known = last && { player: last.player, resultsUntil: last.resultsUntil };
			return (await device.query(api.sync.changes, { known }))!;
		}
	};
}

afterEach(() => {
	vi.useRealTimers();
});

test('every device counts its own statistics', async () => {
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');

	await ada.save({ device: 'phone', statistics: statistics(2) });
	await ada.save({ device: 'computer', statistics: statistics(5) });
	await ada.save({ device: 'phone', statistics: statistics(3) });

	expect((await ada.changes()).statistics).toEqual({
		phone: statistics(3),
		computer: statistics(5)
	});
	expect((await grace.changes()).statistics).toEqual({});
});

test('the place with more playing time wins, and Mistakes never go away', async () => {
	const ada = await signIn(startBackend(), 'Ada');
	const places = async () => (await ada.changes()).startedLevels;

	await ada.save({ startedLevels: [place(20, 3)] });
	expect(await places()).toEqual([place(20, 3)]);
	await ada.save({ startedLevels: [place(10, 5)] });
	expect(await places()).toEqual([place(20, 3)]);
	await ada.save({ startedLevels: [place(30, 1)] });
	expect(await places()).toEqual([place(30, 3)]);
});

test('only the first Result of a Level counts', async () => {
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	await ada.save({ startedLevels: [place(5)] });

	const first = { level: LEVEL, time: 12.3, mistakes: 1 };
	expect(await ada.finish(12.39, 1)).toEqual(first);
	expect(await ada.finish(8, 0)).toEqual({ ...first, note: 'KNOWN' });
	// Sent twice, because the first answer got lost
	expect(await ada.finish(12.39, 1)).toEqual(first);
	expect(await grace.finish(8)).toEqual({ level: LEVEL, time: 8, mistakes: 0 });

	// The Level is not started any more, also when another device still thinks so
	await ada.save({ startedLevels: [place(60)] });
	const { startedLevels, results } = await ada.changes();
	expect(startedLevels).toEqual([]);
	expect(results).toEqual([first]);
});

test('starting over on another device does not take back time or Mistakes', async () => {
	const ada = await signIn(startBackend(), 'Ada');
	await ada.save({ startedLevels: [place(40.25, 2)] });
	expect(await ada.finish(9, 0)).toEqual({
		level: LEVEL,
		time: 40.2,
		mistakes: 2,
		note: 'SAVED_PLACE'
	});

	const level = newLevel();
	await ada.save({ startedLevels: [place(20.19, 0, level)] });
	expect(await ada.finish(20.1, 0, level)).toEqual({ level, time: 20.1, mistakes: 0 });
});

test.each([
	['too fast to be true', LEVEL, 3.2, 0, 'TOO_FAST'],
	['with a time that is not a number', LEVEL, NaN, 0, 'BROKEN'],
	['with half a Mistake', LEVEL, 60, 0.5, 'BROKEN'],
	['of a damaged link', '/classic/4x4/10439xb', 60, 0, 'BROKEN'],
	['of a board with many solutions', levelPath(4, Array(16).fill(0)), 60, 0, 'BROKEN'],
	['of something else', '/play', 60, 0, 'BROKEN']
])('a Result %s is refused', async (_, level, time, mistakes, note) => {
	const ada = await signIn(startBackend(), 'Ada');
	expect(await ada.finish(time, mistakes, level)).toEqual({ level, time, mistakes, note });
	expect((await ada.changes()).results).toEqual([]);
});

test('Combos open cells, so a 9×9 can be faster than one number at a time', async () => {
	const ada = await signIn(startBackend(), 'Ada');
	const board = () => {
		const { givens } = makeBoard(9);
		return { level: levelPath(9, givens), empty: givens.filter((value) => !value).length };
	};
	const [real, tooFast] = [board(), board()];
	expect(await ada.finish(0.3 * real.empty - 5, 0, real.level)).not.toHaveProperty('note');
	expect(await ada.finish(0.3 * (tooFast.empty - 21) - 0.1, 0, tooFast.level)).toMatchObject({
		note: 'TOO_FAST'
	});
});

test.each([
	['a damaged link', { ...place(9), level: '/classic/4x4/1' }],
	['too few cells', { ...place(9), numbers: [1, 2, 3] }],
	['numbers that are too high', { ...place(9), numbers: Array(16).fill(5) }],
	['too many pencil marks', { ...place(9), pencilMarks: Array(16).fill([1, 2, 3, 4, 1]) }],
	['no time', { ...place(9), time: -1 }]
])('a place with %s is not saved', async (_, broken) => {
	const ada = await signIn(startBackend(), 'Ada');
	await ada.save({ startedLevels: [broken, place(9, 0, newLevel())] });
	expect((await ada.changes()).startedLevels).toHaveLength(1);
});

test('more than 120 Results in an hour wait', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const ada = await signIn(startBackend(), 'Ada');
	const levels = new Set<string>();
	while (levels.size < 121) levels.add(newLevel());
	const results = [...levels].map((level) => ({ level, time: 60, mistakes: 0 }));

	const answers = await ada.save({ results });
	expect(answers.map(({ level }) => level)).toEqual([...levels].slice(0, 120));
	expect(await ada.save({ results: results.slice(120) })).toEqual([]);
	vi.setSystemTime(Date.now() + 60 * 60 * 1000);
	expect(await ada.save({ results: results.slice(120) })).toHaveLength(1);
});

test('more than 120 new started Levels in an hour wait, and the known ones go on', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const ada = await signIn(startBackend(), 'Ada');
	const levels = new Set<string>();
	while (levels.size < 121) levels.add(newLevel());
	const places = [...levels].map((level) => place(9, 0, level));

	await ada.save({ startedLevels: places.slice(0, 120) });
	await expect(ada.save({ startedLevels: places.slice(120) })).rejects.toThrow('TOO_MANY');
	await ada.save({ startedLevels: [{ ...places[0], time: 20 }] });
	expect((await ada.changes()).startedLevels.map(({ time }) => time)).toContain(20);
	vi.setSystemTime(Date.now() + 60 * 60 * 1000);
	await ada.save({ startedLevels: places.slice(120) });
	expect((await ada.changes()).startedLevels).toHaveLength(121);
});

test('a player can add 50 devices a day', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const ada = await signIn(startBackend(), 'Ada');
	for (let i = 0; i < 50; i++) await ada.save({ device: `phone ${i}` });

	await expect(ada.save({ device: 'one more' })).rejects.toThrow('TOO_MANY');
	await ada.save({ device: 'phone 0', statistics: statistics(1) });
	vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
	await ada.save({ device: 'one more' });
	expect(Object.keys((await ada.changes()).statistics)).toHaveLength(51);
});

test('a device only gets the Results that it does not have', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	const levels = [LEVEL, newLevel(), newLevel()];
	const finish = async (level: string) => {
		vi.setSystemTime(Date.now() + 60 * 60 * 1000);
		await ada.finish(12, 0, level);
	};
	await finish(levels[0]);
	await finish(levels[1]);
	const known = await ada.changes();
	expect(known).toMatchObject({ results: [{ level: levels[0] }, { level: levels[1] }] });
	expect(known.hasMore).toBe(false);

	// The last one comes again, because another one may have been saved at the same moment
	await finish(levels[2]);
	const next = await ada.changes(known);
	expect(next.results.map(({ level }) => level)).toEqual(levels.slice(1));
	expect(next.resultsUntil).toBeGreaterThan(known.resultsUntil);

	// Somebody else signs in on that device
	await grace.finish(20);
	expect((await grace.changes(known)).results).toHaveLength(1);
});

test('statistics are kept for every Size and set of Symbols that exists', async () => {
	const ada = await signIn(startBackend(), 'Ada');
	const save = (modes: Record<string, typeof mode>) =>
		ada.save({ statistics: { ...statistics(1), modes } });
	for (const key of ['5', 'greek-5', 'klingon-9', 'greek', 'greek-9-9', '9-greek', 'toString', ''])
		await expect(save({ 9: mode, [key]: mode }), key).rejects.toThrow('BROKEN');
	await expect(save({ 9: mode, 'greek-9': mode, 'christmas-4': mode })).resolves.toEqual([]);
});

test('the Collection is kept for every letter and picture that exists', async () => {
	const ada = await signIn(startBackend(), 'Ada');
	const save = (collection: Record<string, number>) =>
		ada.save({ statistics: { ...statistics(1), collection } });
	for (const key of ['greek', 'greek-z', 'christmas-K', 'klingon-0', 'greek-00', 'toString'])
		await expect(save({ 'greek-0': 1, [key]: 1 }), key).rejects.toThrow('BROKEN');
	await save({ 'greek-0': 0, 'japanese-j': 12, 'christmas-J': 3 });
	expect((await ada.changes()).statistics.phone.collection).toEqual({
		'greek-0': 0,
		'japanese-j': 12,
		'christmas-J': 3
	});
	// A version from before there was one
	await ada.save({ device: 'old phone', statistics: statistics(1) });
	expect((await ada.changes()).statistics['old phone']).toEqual(statistics(1));
});

test('only signed-in players save and read', async () => {
	const backend = startBackend();
	expect(await backend.query(api.sync.changes, {})).toBeNull();
	await expect(
		backend.mutation(api.sync.save, {
			device: 'phone',
			statistics: statistics(1),
			startedLevels: [],
			results: []
		})
	).rejects.toThrow('NOT_SIGNED_IN');
});

test('deleting an account removes everything of the player', async () => {
	vi.useFakeTimers();
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	for (const player of [ada, grace]) {
		await player.finish(12);
		await player.save({ startedLevels: [place(9, 0, newLevel())] });
	}
	// More than fits into one step
	await finishMany(
		backend,
		ada.id,
		Array.from({ length: 1200 }, (_, i) => `/old/${i}`)
	);

	await ada.mutation(api.players.deleteAccount);
	await backend.finishAllScheduledFunctions(vi.runAllTimers);

	const left = await backend.run(async (ctx) => [
		...(await ctx.db.query('results').collect()),
		...(await ctx.db.query('startedLevels').collect()),
		...(await ctx.db.query('deviceStatistics').collect())
	]);
	expect(left.map(({ player }) => player)).toEqual([grace.id, grace.id, grace.id]);
	// How often the player did something is gone too
	const used = (key: string) =>
		backend.run(async (ctx) => {
			const look = (name: string) => limits.getValue(ctx, name as 'finishLevel', { key });
			const values = await Promise.all(LIMITS.map(look));
			return values.filter(({ value, config }) => value < config.rate);
		});
	expect(await used(grace.id)).toHaveLength(3);
	expect(await used(ada.id)).toHaveLength(0);
});
