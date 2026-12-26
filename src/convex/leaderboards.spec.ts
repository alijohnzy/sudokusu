import { expect, test, vi } from 'vitest';
import { makeBoard } from '../lib/rules/board.ts';
import { levelPath } from '../lib/rules/level.ts';
import { api, internal } from './_generated/api';
import { finishMany, signIn, startBackend, type Backend } from './spec.setup';

const LEVEL = '/classic/4x4/10439xb0';
const newLevel = () => levelPath(4, makeBoard(4).givens);

/** Signs in and picks that Nickname. Null stays hidden. */
async function join(backend: Backend, name: string, nickname: string | null = name) {
	const player = await signIn(backend, name);
	const pick = (nickname: string | null) => player.mutation(api.players.setNickname, { nickname });
	await pick(nickname);
	return {
		...player,
		pick,
		finish: (time: number, mistakes = 0, level = LEVEL) =>
			player.mutation(api.sync.save, {
				device: 'phone',
				statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 0 },
				startedLevels: [],
				results: [{ level, time, mistakes }]
			}),
		look: (level = LEVEL) => player.query(api.leaderboards.list, { level })
	};
}

/** What somebody without an account sees */
const look = (backend: Backend, level = LEVEL) => backend.query(api.leaderboards.list, { level });
const names = ({ rows }: Awaited<ReturnType<typeof look>>) => rows.map(({ nickname }) => nickname);

test('Stars come first, then time, then Mistakes, and after that players share the place', async () => {
	const backend = startBackend();
	const results: [string, number, number][] = [
		['Many Mistakes', 4, 5],
		['Two Mistakes', 20, 2],
		['One Mistake', 20, 1],
		['Fast Slip', 5, 1],
		['Slow Perfect', 900, 0],
		['Perfect', 30.14, 0],
		['Also Perfect', 30.19, 0]
	];
	for (const [name, time, mistakes] of results)
		await (await join(backend, name)).finish(time, mistakes);

	const { rows, players, mine } = await look(backend);
	expect(rows.map(({ place, nickname }) => [place, nickname])).toEqual([
		[1, 'Perfect'],
		[1, 'Also Perfect'],
		[3, 'Slow Perfect'],
		[4, 'Fast Slip'],
		[5, 'One Mistake'],
		[6, 'Two Mistakes'],
		[7, 'Many Mistakes']
	]);
	expect(rows[0]).toEqual({
		place: 1,
		nickname: 'Perfect',
		playerLevel: 1,
		time: 30.1,
		mistakes: 0
	});
	expect(players).toBe(7);
	expect(mine).toBeNull();
});

test('every Level has its own Leaderboard', async () => {
	const backend = startBackend();
	const ada = await join(backend, 'Ada');
	const grace = await join(backend, 'Grace');
	const level = newLevel();
	await ada.finish(9);
	await grace.finish(8, 0, level);

	expect(names(await look(backend))).toEqual(['Ada']);
	expect(names(await look(backend, level))).toEqual(['Grace']);
	expect(await look(backend, newLevel())).toEqual({ rows: [], players: 0, mine: null });
});

test('hidden players are in no list and no number, and only they see their place', async () => {
	const backend = startBackend();
	const ada = await join(backend, 'Ada');
	const hidden = await join(backend, 'Hidden', null);
	const undecided = await signIn(backend, 'Undecided');
	await ada.finish(20);
	await hidden.finish(10);

	const seen = {
		rows: [{ place: 1, nickname: 'Ada', playerLevel: 1, time: 20, mistakes: 0 }],
		players: 1
	};
	expect(await look(backend)).toEqual({ ...seen, mine: null });
	expect(await undecided.query(api.leaderboards.list, { level: LEVEL })).toEqual({
		...seen,
		mine: null
	});
	expect(await hidden.look()).toEqual({
		...seen,
		mine: { place: 1, nickname: null, playerLevel: null, time: 10, mistakes: 0 }
	});
	expect((await ada.look()).mine).toEqual(seen.rows[0]);
});

test('a Result that is not in the account sees where it would be', async () => {
	const backend = startBackend();
	const ada = await join(backend, 'Ada');
	await ada.finish(20);
	await (await join(backend, 'Grace')).finish(30);
	const mine = { time: 25, mistakes: 0 };

	const visitor = await backend.query(api.leaderboards.list, { level: LEVEL, mine });
	expect(visitor).toMatchObject({ players: 2, mine: { ...mine, place: 2, nickname: null } });
	expect(names(visitor)).toEqual(['Ada', 'Grace']);
	// The account knows better than the device
	const own = await ada.query(api.leaderboards.list, { level: LEVEL, mine });
	expect(own.mine).toEqual({ place: 1, nickname: 'Ada', playerLevel: 1, time: 20, mistakes: 0 });
});

test('the list shows the first 50, and everyone their real place', async () => {
	const backend = startBackend();
	for (let i = 1; i <= 52; i++) await (await join(backend, `Player ${i}`)).finish(10 + i);
	const ada = await join(backend, 'Ada');
	await ada.finish(100);

	const { rows, players, mine } = await ada.look();
	expect(rows).toHaveLength(50);
	expect(rows.at(-1)).toMatchObject({ place: 50, nickname: 'Player 50' });
	expect(players).toBe(53);
	expect(mine).toMatchObject({ place: 53, nickname: 'Ada' });
});

test('old Results follow the Nickname, also when there are very many', async () => {
	vi.useFakeTimers();
	const backend = startBackend();
	const ada = await join(backend, 'Ada', null);
	const grace = await join(backend, 'Grace');
	const levels = Array.from({ length: 250 }, (_, i) => `/classic/4x4/${i}`);
	await finishMany(backend, ada.id, levels);
	for (const level of [levels[0], levels[249]]) await finishMany(backend, grace.id, [level]);
	const lists = async () => {
		await backend.finishAllScheduledFunctions(vi.runAllTimers);
		const [first, last] = [await look(backend, levels[0]), await look(backend, levels[249])];
		expect([first.players, last.players]).toEqual([first.rows.length, last.rows.length]);
		expect(names(last)).toEqual(names(first));
		return names(first).sort();
	};

	expect(await lists()).toEqual(['Grace']);
	await ada.pick('Ada');
	expect(await lists()).toEqual(['Ada', 'Grace']);
	await ada.pick('Lemon Otter');
	expect(await lists()).toEqual(['Grace', 'Lemon Otter']);
	await backend.mutation(internal.owner.hide, { nickname: 'Lemon Otter' });
	expect(await lists()).toEqual(['Grace']);
	// Changing their mind before everything is done
	await ada.pick('Ada');
	await ada.pick(null);
	await ada.pick('Ada');
	expect(await lists()).toEqual(['Ada', 'Grace']);
	await ada.mutation(api.players.deleteAccount);
	expect(await lists()).toEqual(['Grace']);
	vi.useRealTimers();
});

test('the list shows nobody who has just hidden or deleted their account', async () => {
	const backend = startBackend();
	const levels = Array.from({ length: 250 }, (_, i) => `/classic/4x4/${i}`);
	for (const name of ['Ada', 'Grace']) {
		const player = await join(backend, name);
		await finishMany(backend, player.id, levels);
		if (name === 'Ada') await player.pick(null);
		else await player.mutation(api.players.deleteAccount);
	}
	for (const level of levels) expect(names(await look(backend, level))).toEqual([]);
});

test('the owner removes a Result, and everybody below moves up', async () => {
	const backend = startBackend();
	const cheater = await join(backend, 'Cheater');
	const ada = await join(backend, 'Ada');
	const level = newLevel();
	await cheater.finish(4);
	await cheater.finish(40, 0, level);
	await ada.finish(20);
	expect((await ada.look()).mine).toMatchObject({ place: 2 });

	const remove = (link: string) =>
		backend.mutation(internal.owner.removeResult, { nickname: 'cheater', link });
	await remove(`https://sudokusu.app${LEVEL}`);
	expect(await ada.look()).toMatchObject({ players: 1, mine: { place: 1 } });
	expect(names(await look(backend, level))).toEqual(['Cheater']);
	await expect(remove(LEVEL)).rejects.toThrow('NO_SUCH_RESULT');
});
