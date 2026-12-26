import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { areSettings, FIRST_SETTINGS } from '../lib/rules/matchSettings.ts';
import { api, internal } from './_generated/api';
import { join, pass, signIn, startBackend, type Backend, type Player } from './spec.setup';

const DAY = 24 * 60 * 60;

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-24T12:00:00Z');
});
afterEach(() => vi.useRealTimers());

const create = (player: Player, change: object = {}) =>
	player.mutation(api.matches.create, { settings: { ...FIRST_SETTINGS, ...change } });

/** Creates a Match, and returns its code */
async function invite(player: Player, change?: object): Promise<string> {
	const answer = await create(player, change);
	if (!answer.code) throw new Error(answer.problem);
	return answer.code;
}

const enter = (player: Player, code: string, colour?: number) =>
	player.mutation(api.matches.join, { code, colour });
const begin = (player: Player, code: string, players: number) =>
	player.mutation(api.matches.start, { code, players });
const show = (somebody: Pick<Backend, 'query'>, code: string) =>
	somebody.query(api.matches.show, { code });

/** What somebody sees who may see all of it */
async function look(somebody: Pick<Backend, 'query'>, code: string) {
	const shown = await show(somebody, code);
	if (!shown?.players) throw new Error(`Only sees ${shown?.state}`);
	return { ...shown, names: shown.players.map(({ nickname }) => nickname) };
}

async function start(...names: string[]) {
	const backend = startBackend();
	const players: Player[] = [];
	for (const name of names) players.push(await join(backend, name));
	return { backend, players };
}

describe('an Invite', () => {
	test('shows anyone who invites them, who has joined and what they will play', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const code = await invite(ada, { size: 6, symbols: 'greek' });
		expect(await enter(ben, code)).toBeNull();

		const guest = await look(backend, code);
		expect(guest).toMatchObject({ state: 'invite', me: null, names: ['Ada', 'Ben'] });
		expect(guest.settings).toMatchObject({ ...FIRST_SETTINGS, size: 6, symbols: 'greek' });
		expect((await look(ben, code)).me).toBe(1);
		expect(await show(backend, 'AAAAAA')).toBeNull();
		expect(await enter(ben, 'AAAAAA')).toBe('CLOSED');
	});

	test('has Hints only when its Creator chose them, which older versions of the game cannot', async () => {
		const { players } = await start('Ada');
		const { hasHints, ...older } = FIRST_SETTINGS;
		expect(hasHints).toBe(false);
		const { code } = await players[0].mutation(api.matches.create, { settings: older });
		expect((await look(players[0], code!)).settings).toEqual(older);
		const other = await invite(players[0], { hasHints: true });
		expect((await look(players[0], other)).settings.hasHints).toBe(true);
	});

	test('has letters of its own, which nobody can choose', async () => {
		const { players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const drawn = [];
		for (let i = 0; i < 5; i++) {
			const code = await invite(ada, { size: 6, symbols: 'japanese', letters: '012345' });
			await enter(ben, code);
			const { settings } = await look(ada, code);
			expect(areSettings(settings)).toBe(true);
			expect(settings.letters).toHaveLength(6);
			expect((await look(ben, code)).settings).toEqual(settings);
			drawn.push(settings.letters);
		}
		expect(new Set(drawn).size).toBeGreaterThan(1);

		const pictures = await invite(ada, { symbols: 'christmas' });
		expect((await look(ada, pictures)).settings).not.toHaveProperty('letters');
		for (const broken of [
			{ symbols: 'japanese-012345678' },
			{ symbols: 'japanese', letters: '0123' },
			{ symbols: 'christmas', letters: '012345678' }
		])
			await expect(create(ada, broken)).rejects.toThrow('BROKEN');
	});

	test('needs a Nickname, but looking at it does not', async () => {
		const { backend, players } = await start('Ada');
		const code = await invite(players[0]);
		const hidden = await signIn(backend, 'Ben');

		expect((await look(hidden, code)).names).toEqual(['Ada']);
		expect(await enter(hidden, code)).toBe('NO_NICKNAME');
		expect(await create(hidden)).toEqual({ problem: 'NO_NICKNAME' });
		await hidden.mutation(api.players.setNickname, { nickname: null });
		expect(await enter(hidden, code)).toBe('NO_NICKNAME');
		await expect(backend.mutation(api.matches.join, { code })).rejects.toThrow('NOT_SIGNED_IN');
	});

	test('gives everyone another colour, their last one if it is free', async () => {
		const { players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const code = await invite(ada);
		await enter(ben, code, 5);
		await enter(cem, code, 5);
		const colours = async () => (await look(ada, code)).players.map(({ colour }) => colour);
		expect(await colours()).toEqual([0, 5, 1]);

		const pick = (player: Player, colour: number) =>
			player.mutation(api.matches.pickColour, { code, colour });
		expect(await pick(cem, 7)).toBe(true);
		expect(await pick(cem, 5)).toBe(false);
		expect(await pick(cem, 8)).toBe(false);
		expect(await colours()).toEqual([0, 5, 7]);
	});

	test('is full with 4 players on a 6×6, until somebody leaves', async () => {
		const { players } = await start('Ada', 'Ben', 'Cem', 'Dia', 'Eva');
		const [ada, ben, , , eva] = players;
		const code = await invite(ada, { size: 6 });
		for (const player of players.slice(1, 4)) expect(await enter(player, code)).toBeNull();
		expect(await enter(eva, code)).toBe('FULL');

		await ben.mutation(api.matches.leave, { code });
		expect(await enter(eva, code)).toBeNull();
		expect((await look(ada, code)).names).toEqual(['Ada', 'Cem', 'Dia', 'Eva']);
		expect(await enter(ben, code)).toBe('FULL');
	});

	test('closes for everyone when the Creator leaves', async () => {
		const { players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const code = await invite(ada);
		await enter(ben, code);
		await ada.mutation(api.matches.leave, { code });
		for (const player of players) expect(await show(player, code)).toEqual({ state: 'closed' });
		expect(await enter(cem, code)).toBe('CLOSED');
		expect(await begin(ada, code, 2)).toBe('CLOSED');
	});

	test('lets only the Creator remove somebody, who cannot come back', async () => {
		const { players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const code = await invite(ada);
		await enter(ben, code, 4);
		await enter(cem, code);
		const remove = (player: Player, colour: number, nickname: string) =>
			player.mutation(api.matches.remove, { code, colour, nickname });
		await expect(remove(cem, 4, 'Ben')).rejects.toThrow('NOT_THE_CREATOR');
		// Somebody else has this colour by now
		await remove(ada, 4, 'Cem');
		expect((await look(ada, code)).names).toEqual(['Ada', 'Ben', 'Cem']);
		await remove(ada, 4, 'Ben');
		expect((await look(ada, code)).names).toEqual(['Ada', 'Cem']);
		expect(await show(ben, code)).toEqual({ state: 'removed' });
		expect(await enter(ben, code)).toBe('REMOVED');
		// The Creator only leaves by themselves
		await remove(ada, 0, 'Ada');
		expect((await look(ada, code)).names).toEqual(['Ada', 'Cem']);
	});

	test('closes after 7 days, and is gone 30 days later', async () => {
		const { backend, players } = await start('Ada');
		const code = await invite(players[0]);
		const wait = async (days: number) => {
			await pass(backend, days * DAY);
			await backend.mutation(internal.matches.keepUp);
			return (await show(backend, code))?.state;
		};
		expect(await wait(6.9)).toBe('invite');
		expect(await wait(0.2)).toBe('closed');
		expect(await wait(29.9)).toBe('closed');
		expect(await wait(0.2)).toBeUndefined();
	});

	test('takes only settings that the game offers', async () => {
		const { players } = await start('Ada');
		await expect(create(players[0], { seconds: 5 })).rejects.toThrow('BROKEN');
		await expect(create(players[0], { lives: 3 })).rejects.toThrow('BROKEN');
	});
});

describe('the start', () => {
	test('is up to the Creator, with whoever has joined', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const [ada, ben, cem, dia] = players;
		const code = await invite(ada);
		expect(await begin(ada, code, 1)).toBe('TOO_FEW');
		await enter(ben, code);
		await enter(cem, code);
		await expect(begin(ben, code, 3)).rejects.toThrow('NOT_THE_CREATOR');
		// Somebody joined while the Creator was pressing the button
		expect(await begin(ada, code, 2)).toBe('CHANGED');
		expect(await begin(ada, code, 3)).toBeNull();

		expect(await look(cem, code)).toMatchObject({ state: 'running', me: 2 });
		expect(await enter(dia, code)).toBe('STARTED');
		for (const outsider of [dia, backend])
			expect(await show(outsider, code)).toEqual({ state: 'started' });
	});

	test('of a quick Match is only for those who are here', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const code = await invite(ada, { seconds: 60 });
		await enter(ben, code);
		await enter(cem, code);
		const here = async () => (await look(ada, code)).players.map(({ isHere }) => isHere);
		const wait = async (seconds: number, ...waiting: Player[]) => {
			for (let i = 0; i < seconds; i += 10) {
				for (const player of waiting) await player.mutation(api.matches.here, { code });
				await pass(backend, 10);
			}
		};
		expect(await here()).toEqual([true, true, true]);
		await wait(20, ada, cem);
		expect(await here()).toEqual([true, true, true]);
		await wait(10, ada, cem);
		expect(await here()).toEqual([true, false, true]);
		await wait(10, ada, ben, cem);
		expect(await here()).toEqual([true, true, true]);
		await wait(30, cem);
		expect(await here()).toEqual([false, false, true]);

		// The Creator is there, because they press the button
		expect(await begin(ada, code, 3)).toBe('CHANGED');
		expect(await begin(ada, code, 2)).toBeNull();
		expect((await look(ada, code)).names).toEqual(['Ada', 'Cem']);
		expect(await show(ben, code)).toEqual({ state: 'started' });
	});
});

describe('one player', () => {
	test('can be in 10 Matches at once', async () => {
		const { players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const codes: string[] = [];
		for (let i = 0; i < 9; i++) codes.push(await invite(ada));
		const other = await invite(ben);
		expect(await enter(ada, other)).toBeNull();
		expect(await create(ada)).toEqual({ problem: 'TOO_MANY' });
		await ada.mutation(api.matches.leave, { code: codes[0] });
		expect(await create(ada)).toHaveProperty('code');
		expect(await create(ada)).toEqual({ problem: 'TOO_MANY' });
		expect(await create(ben)).toHaveProperty('code');
	});

	test('can create 20 a day, and join 50', async () => {
		const { players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		for (let i = 0; i < 20; i++) {
			const code = await invite(ada);
			await ada.mutation(api.matches.leave, { code });
		}
		expect(await create(ada)).toEqual({ problem: 'TOO_OFTEN' });

		const code = await invite(ben);
		for (let i = 0; i < 50; i++) {
			expect(await enter(ada, code)).toBeNull();
			await ada.mutation(api.matches.leave, { code });
		}
		expect(await enter(ada, code)).toBe('TOO_OFTEN');
		vi.setSystemTime('2026-12-26T12:00:00Z');
		expect(await enter(ada, code)).toBeNull();
	});
});

describe('hiding and deleting', () => {
	test('a hidden player stays in, without a name', async () => {
		const { players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const code = await invite(ada);
		await enter(ben, code);
		await ben.mutation(api.players.setNickname, { nickname: null });
		expect((await look(ada, code)).players[1]).toMatchObject({ nickname: null, isDeleted: false });
		await ben.mutation(api.players.setNickname, { nickname: 'Benny' });
		expect((await look(ada, code)).names).toEqual(['Ada', 'Benny']);
	});

	test('before the start, a deleted player is gone, and the Creator takes the Invite along', async () => {
		const { players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const code = await invite(ada);
		await enter(ben, code);
		await enter(cem, code);
		await ben.mutation(api.players.deleteAccount);
		expect((await look(ada, code)).names).toEqual(['Ada', 'Cem']);
		await ada.mutation(api.players.deleteAccount);
		expect(await show(cem, code)).toEqual({ state: 'closed' });
	});
});

describe('the switch of the owner', () => {
	const set = (backend: Backend, change: object) =>
		backend.mutation(internal.owner.setMatches, change);

	test('closed: there are no Matches', async () => {
		vi.stubEnv('TEST_PLAYERS', 'yes');
		const { backend, players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const code = await invite(ada);
		await backend.mutation(internal.daily.keepUp);
		expect(await backend.query(api.matches.exist)).toBe(true);
		await set(backend, { state: 'closed' });
		expect(await backend.query(api.matches.exist)).toBe(false);
		expect((await backend.query(api.daily.today))!.hasMatches).toBe(false);
		expect(await show(ada, code)).toBeNull();
		expect(await enter(ben, code)).toBe('CLOSED');
		expect(await create(ada)).toEqual({ problem: 'PAUSED' });
		await set(backend, { state: 'open' });
		expect((await look(ada, code)).names).toEqual(['Ada']);
		expect((await backend.query(api.daily.today))!.hasMatches).toBe(true);
	});

	test('closed is what it is until the owner opens it', async () => {
		const { backend, players } = await start('Ada');
		vi.stubEnv('TEST_PLAYERS', undefined);
		expect(await create(players[0])).toEqual({ problem: 'PAUSED' });
		await set(backend, { state: 'open' });
		expect(await create(players[0])).toHaveProperty('code');
	});

	test('no new Matches: nobody creates or starts one', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const code = await invite(ada);
		await set(backend, { state: 'no new' });
		expect(await create(ada)).toEqual({ problem: 'NO_NEW' });
		expect(await enter(ben, code)).toBeNull();
		expect(await begin(ada, code, 2)).toBe('NO_NEW');
	});

	test('the traffic of a month can be used up, and then comes back', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		await set(backend, { mostTraffic: 1.5 });
		const codes = [await invite(ada), await invite(ada, { seconds: 60 }), await invite(ada)];
		for (const code of codes) await enter(ben, code);
		// On a 9×9, a slow one needs 1.05 megabytes and a quick one with 2 players 0.7
		expect(await begin(ada, codes[0], 2)).toBeNull();
		expect(await begin(ada, codes[1], 2)).toBeNull();
		expect(await begin(ada, codes[2], 2)).toBe('MONTH_IS_FULL');
		expect(await create(ada)).toEqual({ problem: 'MONTH_IS_FULL' });
		vi.setSystemTime('2027-01-01T00:00:00Z');
		expect(await begin(ada, codes[2], 2)).toBeNull();
	});
});
