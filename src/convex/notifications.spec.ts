import { verify } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FIRST_SETTINGS } from '../lib/rules/matchSettings.ts';
import { pushKeys } from '../../scripts/push-keys.ts';
import { api, internal } from './_generated/api';
import { PhoneKeys } from './spec.phone';
import { join, pass, signIn, startBackend, type Backend, type Player } from './spec.setup';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Long enough for everything but reminders */
const SOON = 20;

const keys = await pushKeys();
const key = keys.PUSH_PUBLIC_KEY;
let phones: Phone[] = [];

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-24T12:00:00Z');
	vi.stubEnv('PUSH_PUBLIC_KEY', keys.PUSH_PUBLIC_KEY);
	vi.stubEnv('PUSH_PRIVATE_KEY', keys.PUSH_PRIVATE_KEY);
	phones = [];
	vi.stubGlobal('fetch', async (address: string, request: RequestInit) => {
		const phone = phones.find(({ address: { endpoint } }) => endpoint === address)!;
		return new Response(null, { status: phone.receive(request) });
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

/** One that gets our messages */
class Phone {
	#keys = new PhoneKeys();
	/** What the company answers */
	status = 201;
	messages: { title: string; body: string; navigate: string; tag: string; badge?: string }[] = [];
	headers: Record<string, string>[] = [];
	address: { endpoint: string; p256dh: string; auth: string };

	constructor() {
		const { p256dh, auth } = this.#keys;
		const endpoint = `https://fcm.googleapis.com/fcm/send/${phones.length}`;
		this.address = { endpoint, p256dh, auth };
		phones.push(this);
	}

	receive({ headers, body }: RequestInit): number {
		this.headers.push(headers as Record<string, string>);
		if (this.status !== 201) return this.status;
		const { notification, app_badge } = this.#keys.open(Buffer.from(body as Uint8Array));
		this.messages.push({ ...notification, badge: app_badge });
		return this.status;
	}

	get titles() {
		return this.messages.map(({ title }) => title);
	}
}

const site = 'https://sudokusu.app';

/** A phone that has got its first message */
async function turnOn(backend: Backend, player: Player): Promise<Phone> {
	const phone = new Phone();
	await player.mutation(api.devices.turnOn, { address: phone.address, key, site });
	await pass(backend, 1);
	expect(phone.titles).toEqual(['Notifications are on']);
	phone.messages = [];
	phone.headers = [];
	return phone;
}

async function start(...names: string[]) {
	const backend = startBackend();
	const players: Player[] = [];
	for (const name of names) players.push(await join(backend, name));
	return { backend, players };
}

/** Creates a Match with 1 day per Turn, and everybody joins */
async function invite([creator, ...others]: Player[], change: object = {}): Promise<string> {
	const settings = { ...FIRST_SETTINGS, size: 6 as const, ...change };
	const { code } = await creator.mutation(api.matches.create, { settings });
	for (const other of others) await other.mutation(api.matches.join, { code: code! });
	return code!;
}

/** A running Match, with the players in the order of the first Round */
async function begin(players: Player[], change?: object) {
	const code = await invite(players, change);
	await players[0].mutation(api.matches.start, { code, players: players.length });
	const board = async () => (await players[0].query(api.turns.board, { code }))!;
	const { order } = (await players[0].query(api.turns.list, { code }))!;
	return {
		code,
		inOrder: order.map((seat) => players[seat]),
		board,
		current: async () => players[(await board()).game.toPlay[0]],
		leave: (player: Player) => player.mutation(api.matches.leave, { code })
	};
}

describe('turning notifications on', () => {
	test('sends a first message, so that the player sees that it works', async () => {
		const {
			backend,
			players: [ada]
		} = await start('Ada');
		const phone = new Phone();
		const { endpoint } = phone.address;
		expect(await ada.query(api.devices.look, { endpoint })).toEqual({
			key,
			isOn: false
		});
		expect(
			await ada.mutation(api.devices.turnOn, { address: phone.address, key, site })
		).toBeNull();
		expect((await ada.query(api.devices.look, { endpoint })).isOn).toBe(true);
		expect((await ada.query(api.players.me))!.isNotified).toBe(true);
		await pass(backend, 1);
		expect(phone.messages).toMatchObject([
			{ title: 'Notifications are on', navigate: `${site}/match`, badge: '0' }
		]);
	});

	test('proves to the company that the message comes from us', async () => {
		const { backend, players } = await start('Ada');
		const phone = new Phone();
		await players[0].mutation(api.devices.turnOn, { address: phone.address, key, site });
		await pass(backend, 1);
		const [{ Authorization, TTL, Topic, Urgency }] = phone.headers;
		const [, token, ours] = Authorization.match(/^vapid t=(.+), k=(.+)$/)!;
		expect(ours).toBe(key);
		const [head, claims, signature] = token.split('.');
		const bytes = Buffer.from(ours, 'base64url');
		const jwk = {
			kty: 'EC',
			crv: 'P-256',
			x: bytes.subarray(1, 33).toString('base64url'),
			y: bytes.subarray(33).toString('base64url')
		};
		const isOurs = verify(
			'sha256',
			Buffer.from(`${head}.${claims}`),
			{ key: jwk, format: 'jwk', dsaEncoding: 'ieee-p1363' },
			Buffer.from(signature, 'base64url')
		);
		expect(isOurs).toBe(true);
		expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({
			aud: 'https://fcm.googleapis.com',
			exp: Date.now() / 1000 + 12 * HOUR - 1,
			sub: site
		});
		expect({ TTL, Urgency }).toEqual({ TTL: `${HOUR}`, Urgency: 'high' });
		expect(Topic).toMatch(/^[\w-]{1,32}$/);
	});

	test('is not possible before the owner allows it, or for another site', async () => {
		const { players } = await start('Ada');
		const { address } = new Phone();
		await expect(
			players[0].mutation(api.devices.turnOn, { address, key, site: 'https://example.com' })
		).rejects.toThrow('BROKEN');
		const other = (await pushKeys()).PUSH_PUBLIC_KEY;
		await expect(
			players[0].mutation(api.devices.turnOn, { address, key: other, site })
		).rejects.toThrow('OTHER_KEY');
		const strange = { ...address, endpoint: 'https://example.com/push' };
		expect(await players[0].mutation(api.devices.turnOn, { address: strange, key, site })).toBe(
			'UNKNOWN_BROWSER'
		);
		vi.stubEnv('PUSH_PUBLIC_KEY', undefined);
		expect(await players[0].query(api.devices.look, {})).toEqual({ key: null, isOn: false });
		await expect(players[0].mutation(api.devices.turnOn, { address, key, site })).rejects.toThrow(
			'OTHER_KEY'
		);
		expect((await players[0].query(api.players.me))!.isNotified).toBe(false);
	});

	test('changes hands when somebody else signs in on this browser', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const [ada, ben] = players;
		const phone = await turnOn(backend, ada);
		await ben.mutation(api.devices.turnOn, { address: phone.address, key, site });
		const { endpoint } = phone.address;
		expect((await ada.query(api.devices.look, { endpoint })).isOn).toBe(false);
		expect((await ben.query(api.devices.look, { endpoint })).isOn).toBe(true);
		// Only their own
		await ada.mutation(api.devices.turnOff, { endpoint });
		expect((await ben.query(api.devices.look, { endpoint })).isOn).toBe(true);
	});

	test('goes on quietly when the browser has a new address', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const old = await turnOn(backend, players[0]);
		const phone = new Phone();
		const instead = old.address.endpoint;
		await players[0].mutation(api.devices.turnOn, { address: phone.address, key, site, instead });
		await begin(players);
		await pass(backend, 2 * DAY);
		expect(old.messages).toEqual([]);
		expect(phone.titles).toContain('Your Turn');
		expect(phone.titles).not.toContain('Notifications are on');
	});
});

describe('"Your Turn"', () => {
	test('says which Match it is, and waits until the Turn ends', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const { inOrder, code } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		const [first] = inOrder;
		await first.mutation(api.matches.leave, { code });
		await pass(backend, SOON);
		const names = players.filter((player) => player !== inOrder[1]);
		const known = await names[0].query(api.matches.show, { code });
		const others = known!
			.players!.map(({ nickname }) => nickname)
			.filter((_, i) => players[i] !== inOrder[1]);
		expect(phone.messages).toMatchObject([
			{
				title: 'Your Turn',
				body: `6×6 with ${others[0]}, ${others[1]} and ${others[2]}`,
				navigate: `${site}/match/${code}`,
				badge: '1'
			}
		]);
		expect(phone.headers[0].TTL).toBe(`${DAY - 5}`);
	});

	test('does not come to somebody who is looking at the Match', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const { inOrder, code, leave, current } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		await leave(inOrder[0]);
		expect(await current()).toBe(inOrder[1]);
		await pass(backend, 2);
		await inOrder[1].mutation(api.notifications.looked, { code });
		await pass(backend, SOON);
		expect(phone.messages).toEqual([]);
	});

	test('does not come when the Turn is over already', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const { inOrder, leave } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		await leave(inOrder[0]);
		await pass(backend, 2);
		await leave(inOrder[1]);
		await pass(backend, SOON);
		expect(phone.messages).toEqual([]);
	});

	test('comes when the page was closed just before', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder, code } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		await pass(backend, DAY - 3);
		await inOrder[1].mutation(api.notifications.looked, { code });
		await pass(backend, SOON);
		expect(phone.titles).toEqual(['Your Turn']);
	});

	test('warns after a Missed Turn', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder } = await begin(players);
		const phone = await turnOn(backend, inOrder[0]);
		await pass(backend, 2 * DAY + SOON);
		const [reminder, again] = phone.messages;
		expect(reminder.title).toBe('Less than 3 hours left');
		expect(again.title).toBe('Your Turn');
		expect(again.body).toMatch(/^Miss this one too and you are out\. 6×6 with (Ada|Ben)$/);
	});
});

describe('the reminder', () => {
	test('comes once, 3 hours before the end of a slow Turn', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder } = await begin(players);
		const phone = await turnOn(backend, inOrder[0]);
		await pass(backend, 21 * HOUR - 10);
		expect(phone.messages).toEqual([]);
		await pass(backend, 2 * HOUR);
		expect(phone.messages).toMatchObject([
			{
				title: 'Less than 3 hours left',
				body: expect.stringMatching(/^It is your Turn in the 6×6 with (Ada|Ben)$/)
			}
		]);
	});

	test('does not come once the player has played', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const { inOrder, leave } = await begin(players);
		const phone = await turnOn(backend, inOrder[0]);
		await leave(inOrder[0]);
		await pass(backend, DAY - MINUTE);
		expect(phone.messages).toEqual([]);
	});
});

test('in a quick Match, only the own Turn and the end are worth a message', async () => {
	const { backend, players } = await start('Ada', 'Ben');
	const [ada, ben] = players;
	const phones = [await turnOn(backend, ada), await turnOn(backend, ben)];
	const { board } = await begin(players, { seconds: 5 * MINUTE });
	await pass(backend, 5 * MINUTE + 10);
	const titles = () => phones.map(({ titles }) => titles);
	expect(titles()).toEqual([['Your Turn'], ['Your Turn']]);
	// It ends as soon as one of them has missed two
	await pass(backend, 20 * MINUTE);
	expect((await board()).game.winners).toEqual([]);
	expect(titles().sort((a, b) => a.length - b.length)).toEqual([
		['Your Turn', 'The Match is over'],
		['Your Turn', 'Your Turn', 'The Match is over']
	]);
});

describe('the end', () => {
	test('is no news for those who have seen it, or who left', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const { code, leave, board } = await begin(players);
		const [ada, ben, cem, dia] = players;
		const phones = [];
		for (const player of players) phones.push(await turnOn(backend, player));
		await leave(ada);
		await leave(ben);
		await leave(cem);
		const { steps, game } = await board();
		expect(game.winners).toEqual([3]);
		await dia.mutation(api.turns.watched, { code, steps });
		for (const phone of phones) phone.messages = [];
		await pass(backend, SOON);
		expect(phones.flatMap(({ titles }) => titles)).not.toContain('The Match is over');
	});

	test('never says who won', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const { code, inOrder, leave } = await begin(players);
		const [, second, third] = inOrder;
		const phone = await turnOn(backend, third);
		await leave(inOrder[0]);
		await leave(second);
		await pass(backend, SOON);
		expect(phone.messages.at(-1)).toMatchObject({
			title: 'The Match is over',
			body: expect.stringMatching(/^See how it ended: 6×6 with (Ada|Ben|Cem) and (Ada|Ben|Cem)$/),
			navigate: `${site}/match/${code}`,
			badge: '0'
		});
	});

	test('can lead to another Match, which only those hear about who have not answered', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const [ada, ben, cem] = players;
		const { code } = await begin(players);
		await pass(backend, 9 * DAY);
		const phones = [];
		for (const player of players) phones.push(await turnOn(backend, player));
		const { code: next } = await ada.mutation(api.matches.playAgain, { code });
		await ben.mutation(api.matches.playAgain, { code });
		await cem.mutation(api.matches.sayNo, { code });
		await pass(backend, SOON);
		const asked = phones.map(({ titles }) => titles.includes('Ada wants to play again'));
		expect(asked).toEqual([false, false, false, true]);
		expect(phones[3].messages[0]).toMatchObject({
			body: 'Are you in?',
			navigate: `${site}/match/${next}`
		});
	});
});

describe('the Creator', () => {
	test('hears about the first player who joins after they last looked', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem', 'Dia');
		const [ada, ben, cem, dia] = players;
		const phone = await turnOn(backend, ada);
		const code = await invite([ada]);
		await ben.mutation(api.matches.join, { code });
		await cem.mutation(api.matches.join, { code });
		await pass(backend, SOON);
		expect(phone.messages).toMatchObject([
			{
				title: 'Ben has joined',
				body: 'You can start the Match',
				navigate: `${site}/match/${code}`
			}
		]);
		await ada.mutation(api.notifications.looked, { code });
		await pass(backend, 1);
		await dia.mutation(api.matches.join, { code });
		await pass(backend, SOON);
		expect(phone.titles).toEqual(['Ben has joined', 'Dia has joined']);
	});

	test('hears that the Invite closes soon, when others are waiting', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const [ada, ben, cem] = players;
		const phone = await turnOn(backend, ada);
		await invite([ada]);
		await invite([ada, ben, cem]);
		phone.messages = [];
		await pass(backend, 6 * DAY + SOON);
		expect(phone.messages.slice(1)).toMatchObject([
			{ title: 'Your Invite closes soon', body: 'Ben and Cem are waiting for you to start' }
		]);
	});
});

describe('a player who does not react', () => {
	test('gets 3 messages, and then only reminders until they open the game', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const phone = await turnOn(backend, players[0]);
		// Within a day, it is the Turn of Ada in all of them
		for (let i = 0; i < 5; i++) await begin(players);
		await pass(backend, DAY + SOON);
		const count = (title: RegExp) => phone.titles.filter((one) => title.test(one)).length;
		expect(count(/^Your Turn/)).toBe(3);
		expect(phone.messages.filter(({ title }) => /^Your Turn in/.test(title))).toMatchObject([
			{ navigate: `${site}/match`, body: 'Until you open the game, only reminders follow' }
		]);

		phone.messages = [];
		await players[0].mutation(api.players.visit, {});
		await begin(players);
		await pass(backend, DAY + SOON);
		expect(count(/^Your Turn/)).toBeGreaterThan(0);
	});
});

describe('a message never comes', () => {
	test('about a Match that the player has muted', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder, code } = await begin(players);
		const phone = await turnOn(backend, inOrder[0]);
		await inOrder[0].mutation(api.notifications.mute, { code, isMuted: true });
		expect(await inOrder[0].mutation(api.turns.visit, { code })).toMatchObject({
			isMuted: true
		});
		await pass(backend, 5 * DAY);
		expect(phone.messages).toEqual([]);
	});

	test('to a device where they are off, or whose player is gone', async () => {
		const { backend, players } = await start('Ada', 'Ben', 'Cem');
		const phones = [];
		for (const player of players) phones.push(await turnOn(backend, player));
		await players[0].mutation(api.devices.turnOff, { endpoint: phones[0].address.endpoint });
		await begin(players);
		await players[1].mutation(api.players.deleteAccount, {});
		await pass(backend, 5 * DAY);
		expect(phones[0].messages).toEqual([]);
		expect(phones[1].messages).toEqual([]);
		expect(phones[2].messages).not.toEqual([]);
		const rows = await backend.run((ctx) => ctx.db.query('devices').collect());
		expect(rows).toHaveLength(1);
	});

	test('while Matches are paused', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const phone = await turnOn(backend, players[0]);
		await begin(players);
		await backend.mutation(internal.owner.setMatches, { state: 'paused' });
		await pass(backend, 3 * DAY);
		expect(phone.messages).toEqual([]);
	});
});

describe('the company', () => {
	test('says when a browser is gone, and then it is forgotten', async () => {
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		phone.status = 410;
		await pass(backend, DAY + SOON);
		expect(phone.headers).toHaveLength(1);
		const { endpoint } = phone.address;
		expect((await inOrder[1].query(api.devices.look, { endpoint })).isOn).toBe(false);
	});

	test('gets a message again when it had a problem, for as long as it is true', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { backend, players } = await start('Ada', 'Ben');
		const { inOrder, code } = await begin(players);
		const phone = await turnOn(backend, inOrder[1]);
		phone.status = 503;
		await pass(backend, DAY + 10);
		expect(phone.headers).toHaveLength(1);
		phone.status = 201;
		await pass(backend, 30);
		expect(phone.titles).toEqual(['Your Turn']);

		await inOrder[1].mutation(api.notifications.looked, { code });
		phone.status = 503;
		phone.headers = [];
		await pass(backend, 21 * HOUR);
		await pass(backend, HOUR);
		// The reminder, and two more tries
		expect(phone.headers).toHaveLength(3);
	});

	test('also gets the name of whoever joined again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { backend, players } = await start('Ada', 'Ben');
		const phone = await turnOn(backend, players[0]);
		phone.status = 503;
		await invite(players);
		await pass(backend, 10);
		phone.status = 201;
		await pass(backend, 30);
		expect(phone.titles).toEqual(['Ben has joined']);
	});

	test('leaves no address in the logs when it is out of reach', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { backend, players } = await start('Ada');
		const { address } = new Phone();
		vi.stubGlobal('fetch', async (address: string) => {
			throw new Error(`error sending request for url (${address})`);
		});
		await players[0].mutation(api.devices.turnOn, { address, key, site });
		await pass(backend, 1);
		expect(log.mock.calls).toEqual([['fcm.googleapis.com is out of reach']]);
	});
});

test('somebody without notifications costs nothing extra', async () => {
	const { backend, players } = await start('Ada', 'Ben');
	const { code } = await begin(players);
	const places = () => backend.run((ctx) => ctx.db.query('matchPlaces').collect());
	const before = await places();
	await players[0].mutation(api.notifications.looked, { code });
	const stranger = await signIn(backend, 'Zoe');
	await stranger.mutation(api.notifications.looked, { code });
	await pass(backend, SOON);
	expect(await places()).toEqual(before);
});
