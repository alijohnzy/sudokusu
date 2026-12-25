import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FIRST_SETTINGS } from '../lib/rules/matchSettings.ts';
import { api, internal } from './_generated/api';
import { join, pass, startBackend, type Backend, type Player } from './spec.setup';

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-24T12:00:00Z');
});
afterEach(() => vi.useRealTimers());

const NAMES = ['Ada', 'Ben', 'Cem', 'Dia'];

async function start(count = 3) {
	const backend = startBackend();
	const players: Player[] = [];
	for (const name of NAMES.slice(0, count)) players.push(await join(backend, name));
	return { backend, players };
}

async function begin(players: Player[]): Promise<string> {
	const [creator, ...others] = players;
	const settings = { ...FIRST_SETTINGS, size: 6 as const };
	const answer = await creator.mutation(api.matches.create, { settings });
	const code = answer.code ?? expect.fail(answer.problem);
	for (const player of others) await player.mutation(api.matches.join, { code });
	await creator.mutation(api.matches.start, { code, players: players.length });
	return code;
}

/** A whole Match. They leave one after the other, so whoever is last here wins. */
async function finish(...players: Player[]): Promise<string> {
	const code = await begin(players);
	for (const player of players.slice(0, -1)) await player.mutation(api.matches.leave, { code });
	// They can end at the very same moment only here
	vi.advanceTimersByTime(1000);
	return code;
}

const watch = (code: string, ...players: Player[]) =>
	Promise.all(players.map((player) => player.mutation(api.turns.watched, { code, steps: 99 })));

const first = (numItems = 20, cursor: string | null = null) => ({
	paginationOpts: { numItems, cursor }
});
const list = async (player: Pick<Player, 'query'>, ...page: Parameters<typeof first>) =>
	(await player.query(api.finishedMatches.list, first(...page))) ?? expect.fail('They are closed');
const playedWith = async (player: Pick<Player, 'query'>, ...page: Parameters<typeof first>) =>
	(await player.query(api.finishedMatches.playedWith, first(...page))) ??
	expect.fail('They are closed');
const between = (player: Pick<Player, 'query'>, code: string) =>
	player.query(api.finishedMatches.headToHeads, { code });
const hide = (backend: Backend) =>
	backend.mutation(internal.owner.setMatches, { hasExtras: false });

describe('finished Matches', () => {
	test('the last one comes first, with who won', async () => {
		const { players } = await start();
		const [ada, ben, cem] = players;
		const one = await finish(ada, ben);
		const two = await finish(ben, cem, ada);
		await watch(one, ada);
		await watch(two, ada);
		const { page, isDone } = await list(ada);
		expect(isDone).toBe(true);
		expect(page).toMatchObject([
			{ code: two, me: 2, winners: [2] },
			{ code: one, me: 0, winners: [1] }
		]);
		expect(page.map(({ ended }) => Math.round((Date.now() - ended) / 1000))).toEqual([1, 2]);
		expect(page[0].players.map(({ nickname }) => nickname)).toEqual(['Ben', 'Cem', 'Ada']);
		expect((await list(cem)).page).toMatchObject([{ code: two }]);
	});

	test('one whose end the player has not seen does not say who won', async () => {
		const { players } = await start(2);
		const [ada, ben] = players;
		const code = await finish(ada, ben);
		await watch(code, ben);
		expect((await list(ada)).page).toMatchObject([{ code, winners: null }]);
		await watch(code, ada);
		expect((await list(ada)).page).toMatchObject([{ code, winners: [1] }]);
	});

	test('one that still runs, or that the owner closed, is not there', async () => {
		const { backend, players } = await start(2);
		await begin(players);
		const code = await begin(players);
		await backend.mutation(internal.owner.closeMatch, { code });
		expect(await list(players[0])).toMatchObject({ page: [], isDone: true });
	});

	test('they come in parts, and go away after 30 days', async () => {
		const { backend, players } = await start(2);
		const [ada] = players;
		const old = await finish(...players);
		await pass(backend, 10 * DAY);
		const codes: string[] = [];
		for (let i = 0; i < 3; i++) codes.unshift(await finish(...players));

		const one = await list(ada, 2);
		expect(one.page.map(({ code }) => code)).toEqual(codes.slice(0, 2));
		expect(one.isDone).toBe(false);
		const two = await list(ada, 2, one.continueCursor);
		expect(two.page.map(({ code }) => code)).toEqual([codes[2], old]);

		await pass(backend, 20 * DAY + HOUR);
		await backend.mutation(internal.matches.keepUp);
		expect(await list(ada, 4)).toMatchObject({
			isDone: true,
			page: codes.map((code) => ({ code }))
		});
		await pass(backend, 10 * DAY);
		await backend.mutation(internal.matches.keepUp);
		expect(await list(ada, 2)).toMatchObject({ page: [], isDone: true });
	});

	test('a deleted account stays without a name, and nobody else sees its Matches', async () => {
		const { backend, players } = await start(2);
		const [ada, ben] = players;
		const code = await finish(ada, ben);
		await watch(code, ada);
		await ben.mutation(api.players.deleteAccount);
		await backend.finishAllScheduledFunctions(vi.runAllTimers);
		const { page } = await list(ada);
		expect(page).toMatchObject([{ winners: [1], players: [{}, { isDeleted: true }] }]);
		expect((await list(backend)).page).toEqual([]);
	});
});

describe('played with', () => {
	test('everyone once, with the last one first and the own totals', async () => {
		const { players } = await start();
		const [ada, ben, cem] = players;
		await watch(await finish(cem, ben, ada), ada, ben);
		await watch(await finish(ada, ben), ada, ben);
		expect(await playedWith(ada)).toMatchObject({
			played: 2,
			won: 1,
			isDone: true,
			page: [
				{ nickname: 'Ben', ahead: 1, behind: 1 },
				{ nickname: 'Cem', ahead: 1, behind: 0 }
			]
		});
		expect(await playedWith(ben)).toMatchObject({
			played: 2,
			won: 1,
			page: [{ nickname: 'Ada', ahead: 1, behind: 1 }, { nickname: 'Cem' }]
		});
		expect(await playedWith(cem)).toMatchObject({ played: 0, won: 0, page: [] });
		const one = await playedWith(ada, 1);
		expect(one).toMatchObject({ isDone: false, page: [{ nickname: 'Ben' }] });
		expect((await playedWith(ada, 1, one.continueCursor)).page).toMatchObject([
			{ nickname: 'Cem' }
		]);
	});

	test('a Match counts for the day of its end, whenever the player looks', async () => {
		const { backend, players } = await start();
		const [ada, ben, cem] = players;
		// Ada never looks at the end of this one
		await finish(ada, ben);
		await pass(backend, 29 * DAY);
		await watch(await finish(cem, ada), ada);
		await pass(backend, 2 * DAY);
		await backend.mutation(internal.matches.keepUp);
		const { page } = await playedWith(ada);
		expect(page).toMatchObject([{ nickname: 'Cem' }, { nickname: 'Ben' }]);
		expect(page.map(({ last }) => Math.round((Date.now() - last) / DAY / 1000))).toEqual([2, 31]);
	});

	test('a hidden player has no name, and a deleted one is gone', async () => {
		const { backend, players } = await start();
		const [ada, ben, cem] = players;
		await watch(await finish(cem, ben, ada), ada);
		await ben.mutation(api.players.setNickname, { nickname: null });
		await cem.mutation(api.players.deleteAccount);
		await backend.finishAllScheduledFunctions(vi.runAllTimers);
		expect((await playedWith(ada)).page).toMatchObject([{ nickname: null, isDeleted: false }]);
	});

	test('a visitor has played with nobody', async () => {
		const { backend } = await start(1);
		expect(await playedWith(backend)).toMatchObject({ played: 0, won: 0, page: [] });
	});
});

describe('the Head-to-Head in a Match', () => {
	test('it is there for everyone the player has finished a Match with', async () => {
		const { players } = await start();
		const [ada, ben] = players;
		await watch(await finish(ada, ben), ada);
		const code = await begin(players);
		expect(await between(ada, code)).toEqual([null, { ahead: 0, behind: 1 }, null]);
		// Ben has not seen the end, so nothing tells them about it
		expect(await between(ben, code)).toEqual([null, null, null]);
	});

	test('the Match itself counts once the player has seen its end', async () => {
		const { players } = await start(2);
		const [ada, ben] = players;
		const code = await finish(ada, ben);
		expect(await between(ben, code)).toEqual([null, null]);
		await watch(code, ben);
		expect(await between(ben, code)).toEqual([{ ahead: 1, behind: 0 }, null]);
	});

	test('nobody else can ask', async () => {
		const { backend, players } = await start();
		const [ada, ben, cem] = players;
		const code = await begin([ada, ben]);
		expect(await between(cem, code)).toBeNull();
		expect(await between(backend, code)).toBeNull();
		expect(await between(ada, 'AAAAAA')).toBeNull();
	});
});

describe('until the owner opens them', () => {
	test('nothing is there', async () => {
		const { backend, players } = await start(2);
		const [ada, ben] = players;
		const code = await finish(ada, ben);
		await watch(code, ada);
		const sees = async () => {
			const shown = await ada.query(api.matches.show, { code });
			const mine = await ada.query(api.matches.mine);
			return [shown && 'hasExtras' in shown && shown.hasExtras, mine!.hasExtras];
		};
		expect(await sees()).toEqual([true, true]);
		await hide(backend);
		expect(await sees()).toEqual([false, false]);
		expect(await ada.query(api.finishedMatches.list, first())).toBeNull();
		expect(await ada.query(api.finishedMatches.playedWith, first())).toBeNull();
		expect(await between(ada, code)).toBeNull();
	});

	test('the live game has none until then', async () => {
		const { backend, players } = await start(1);
		vi.stubEnv('TEST_PLAYERS', undefined);
		const set = (change: object) => backend.mutation(internal.owner.setMatches, change);
		await set({ state: 'open' });
		expect(await players[0].query(api.finishedMatches.list, first())).toBeNull();
		await set({ hasExtras: true });
		expect(await players[0].query(api.finishedMatches.list, first())).toMatchObject({ page: [] });
		await set({ state: 'closed' });
		expect(await players[0].query(api.finishedMatches.list, first())).toBeNull();
	});
});
