import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import { join, signIn, startBackend, type Backend, type Player } from './spec.setup';

// The quests of this week: 5 Daily Levels, 30 Stars on them, 300 letters or pictures, and one Match
const MONDAY = '2026-12-28';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

/** Goes to noon on another day, with the job that opens its boards */
async function wait(backend: Backend, day: string) {
	vi.setSystemTime(`${day}T12:00:00Z`);
	await backend.mutation(internal.daily.keepUp);
}

async function start(day = MONDAY) {
	const backend = startBackend();
	await wait(backend, day);
	return backend;
}

interface What {
	/** Sizes of Daily Levels, on that day */
	daily?: { day: string; sizes: number[]; mistakes?: number };
	/** How many letters the device has placed so far */
	letters?: number;
	device?: string;
}

/** Returns the answers of the account */
const save = (player: Player, { daily, letters = 0, device = 'phone' }: What) =>
	player.mutation(api.sync.save, {
		device,
		statistics: {
			modes: {},
			totalMistakes: 0,
			totalGamesWon: 0,
			...(letters && { collection: { 'greek-1': letters } })
		},
		startedLevels: [],
		results: (daily?.sizes ?? []).map((size) => ({
			level: `/daily/${daily!.day}/${size}x${size}`,
			time: 100,
			mistakes: daily!.mistakes ?? 0
		}))
	});

const xp = async (player: Player) => (await player.query(api.players.me))!.xp;
const progress = async (player: Player) => {
	const { main, extra } = (await player.query(api.quests.mine))!;
	return [...main, extra!].map(({ count, goal, isDone }) =>
		isDone ? 'done' : `${count} of ${goal}`
	);
};

test('a finished quest gives its XP once, and all three give more', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	expect(await backend.query(api.quests.mine)).toBeNull();
	expect(await ada.query(api.quests.mine)).toMatchObject({
		week: MONDAY,
		main: [{ id: 'levels-5', text: 'Finish 5 Daily Levels', xp: 100 }, {}, {}],
		bonus: 50
	});
	expect(await progress(ada)).toEqual(['0 of 5', '0 of 30', '0 of 300', '0 of 1']);

	await save(ada, { daily: { day: MONDAY, sizes: [4, 6, 8, 9] } });
	expect(await progress(ada)).toEqual(['4 of 5', '16 of 30', '0 of 300', '0 of 1']);
	let before = await xp(ada);
	await wait(backend, '2026-12-29');
	const [answer] = await save(ada, { daily: { day: '2026-12-29', sizes: [4] } });
	expect(answer.earned).toEqual({ result: 9, streak: 10, quests: 100 });
	expect(await xp(ada)).toBe(before + 119);
	expect(await progress(ada)).toEqual(['done', '20 of 30', '0 of 300', '0 of 1']);

	const [next] = await save(ada, { daily: { day: '2026-12-29', sizes: [6] } });
	expect(next.earned).toEqual({ result: 13, streak: 0 });
	const answers = await save(ada, { daily: { day: '2026-12-29', sizes: [8, 9] } });
	// Two at once, and the last one says it
	expect(answers.map(({ earned }) => earned!.quests)).toEqual([undefined, 100]);

	before = await xp(ada);
	await save(ada, { letters: 299 });
	expect(await progress(ada)).toEqual(['done', 'done', '299 of 300', '0 of 1']);
	await save(ada, { letters: 300 });
	expect(await progress(ada)).toEqual(['done', 'done', 'done', '0 of 1']);
	expect(await xp(ada)).toBe(before + 100 + 50);
	await save(ada, { letters: 900 });
	expect(await xp(ada)).toBe(before + 100 + 50);
});

test('a device only counts what is new, together with the others', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	// What it brings along at sign-in is from before
	await save(ada, { letters: 5000 });
	expect((await progress(ada))[2]).toBe('0 of 300');
	await save(ada, { letters: 5100 });
	await save(ada, { letters: 5100 });
	await save(ada, { device: 'computer', letters: 700 });
	await save(ada, { device: 'computer', letters: 750 });
	expect((await progress(ada))[2]).toBe('150 of 300');
	// Nothing is taken away
	await save(ada, { letters: 10 });
	expect((await progress(ada))[2]).toBe('150 of 300');
});

test('every Monday starts over with other quests', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await save(ada, { letters: 1 });
	await save(ada, { letters: 101, daily: { day: MONDAY, sizes: [4] } });
	await wait(backend, '2027-01-03');
	expect(await progress(ada)).toEqual(['1 of 5', '4 of 30', '100 of 300', '0 of 1']);

	await wait(backend, '2027-01-04');
	expect(await ada.query(api.quests.mine)).toMatchObject({
		week: '2027-01-04',
		main: [{ text: 'Get 12 Stars on Daily Levels' }, { goal: 120 }, { goal: 3 }]
	});
	expect(await progress(ada)).toEqual(['0 of 12', '0 of 120', '0 of 3', '0 of 2']);
	await save(ada, { letters: 111 });
	expect(await progress(ada)).toEqual(['0 of 12', '10 of 120', '0 of 3', '0 of 2']);
	expect(await backend.run((ctx) => ctx.db.query('quests').collect())).toHaveLength(1);
});

test('nobody sees the quest for Matches while they are closed', async () => {
	const backend = await start();
	const ada = await signIn(backend, 'Ada');
	await backend.mutation(internal.owner.setMatches, { state: 'closed' });
	expect((await ada.query(api.quests.mine))!.extra).toBeNull();
});

test('a deleted account leaves nothing behind', async () => {
	const backend = await start();
	const ada = await join(backend, 'Ada');
	await save(ada, { letters: 1 });
	await save(ada, { letters: 2 });
	expect(await backend.run((ctx) => ctx.db.query('quests').collect())).toHaveLength(1);
	await ada.mutation(api.players.deleteAccount);
	expect(await backend.run((ctx) => ctx.db.query('quests').collect())).toEqual([]);
});
