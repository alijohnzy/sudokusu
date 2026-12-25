import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Browser, type Page } from '@playwright/test';
import { PhoneKeys } from '../../src/convex/spec.phone.ts';
import type { Message } from '../../src/convex/webPush.ts';
import { BROWSER, onIcon, shown, tap, test as base, watchIcon } from '../background';
import { goOn, line, news, play, quietCells, readBoard, startMatch } from '../match';
import {
	createMatch,
	endSignIn,
	heading,
	hideTab,
	joinMatch,
	newName,
	newPlayer,
	press,
	signIn,
	signInButton,
	signUp,
	type Player
} from '../player';

/** The backend waits this long for a page that shows the same, in milliseconds */
const WAIT = 5000;

interface Phone {
	/** What has arrived, with the newest last */
	messages: Message[];
}

/** Gives the browser an address at the company of this test, instead of one at Google */
function pretend({ company, keys }: { company: string; keys: { p256dh: string; auth: string } }) {
	const SAVED = 'pretended';
	const read = () => JSON.parse(localStorage.getItem(SAVED) ?? 'null');
	const make = ({ endpoint, key }: { endpoint: string; key: string }) => ({
		endpoint,
		options: {
			applicationServerKey: Uint8Array.from(
				atob(key.replaceAll('-', '+').replaceAll('_', '/')),
				(character) => character.charCodeAt(0)
			).buffer
		},
		toJSON: () => ({ endpoint, keys }),
		unsubscribe: async () => {
			localStorage.removeItem(SAVED);
			return true;
		}
	});
	Object.assign(PushManager.prototype, {
		getSubscription: async () => read() && make(read()),
		subscribe: async ({ applicationServerKey: key }: { applicationServerKey: string }) => {
			const saved = read() ?? { endpoint: `${company}/${crypto.randomUUID()}`, key };
			localStorage.setItem(SAVED, JSON.stringify(saved));
			return make(saved);
		}
	});
}

const test = base.extend<{ phone: Phone }>({
	phone: async ({ context, background }, use) => {
		const messages: Message[] = [];
		const keys = new PhoneKeys();
		const company = createServer(async (request, response) => {
			const parts: Buffer[] = [];
			for await (const part of request) parts.push(part);
			response.writeHead(201).end();
			const message = keys.open(Buffer.concat(parts));
			await background.receive(JSON.stringify(message));
			messages.push(message);
		});
		await new Promise<void>((resolve) => company.listen(0, 'localhost', resolve));
		const { port } = company.address() as AddressInfo;
		const { p256dh, auth } = keys;
		const args = { company: `http://localhost:${port}`, keys: { p256dh, auth } };
		await context.addInitScript(pretend, args);
		await use({ messages });
		company.close();
	}
});
test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send one');
test.use(BROWSER);

const toggle = (page: Page) => page.getByRole('switch', { name: 'Notifications' });
const offer = (page: Page) => page.getByRole('button', { name: 'Tell me when it is my Turn' });
const titles = ({ messages }: Phone) => messages.map(({ notification }) => notification.title);

/** Turns them on under "Matches", and takes the first message away */
async function turnOn(page: Page, phone: Phone) {
	await page.goto('/match');
	await toggle(page).click();
	await expect(toggle(page)).toBeChecked();
	await expect.poll(() => titles(phone)).toEqual(['Notifications are on']);
	phone.messages.length = 0;
}

/** A Match of two, in which the player with the phone has the first Turn or has just played */
async function startWith(browser: Browser, page: Page, whoseTurn: 'mine' | 'theirs') {
	const { players, path } = await startMatch(browser, { page, Size: '6×6' });
	const me = players.find((player) => player.page === page)!;
	const other = players.find((player) => player !== me)!;
	if ((players[0] === me) !== (whoseTurn === 'mine')) await goOn(players);
	return { me, other, path };
}

/** Their Turn, while the player with the phone has the page closed */
async function playUnseen({ page }: Player) {
	const board = await readBoard(page);
	const [cell] = quietCells(board);
	await play(page, cell, board.solution[cell]);
}

/** So long that a message would be here */
const waitForMessage = (page: Page) => page.waitForTimeout(WAIT + 1500);

test('a player turns them on, and hears about their Turn when they are not looking', async ({
	page,
	browser,
	background: { worker },
	phone
}) => {
	const { other, path } = await startWith(browser, page, 'theirs');
	await page.addInitScript(watchIcon);
	await worker.evaluate(watchIcon);
	await turnOn(page, phone);
	await expect.poll(() => onIcon(page)).toBe(0);
	await expect(page.getByText('We have just sent you one.')).toBeVisible();

	await playUnseen(other);
	await expect.poll(() => titles(phone), { timeout: 2 * WAIT }).toEqual(['Your Turn']);
	const [{ notification, app_badge }] = phone.messages;
	expect(notification.body).toBe(`6×6 with ${other.nickname}`);
	expect(app_badge).toBe('1');
	expect(await onIcon(worker)).toBe(1);
	expect(await onIcon(page)).toBe(1);

	expect(await shown(worker)).toContainEqual(expect.objectContaining({ title: 'Your Turn' }));
	await tap(worker, 'Your Turn');
	await expect(page).toHaveURL(path);
	await expect(news(page)).toContainText('Your Turn', { timeout: 12_000 });
	expect(await shown(worker)).toEqual([]);
});

test('nobody hears about what happens in front of them', async ({ page, browser, phone }) => {
	const { me, other, path } = await startWith(browser, page, 'theirs');
	await turnOn(page, phone);
	await page.goto(path);
	await expect(line(page)).toHaveCount(2);
	await goOn([other, me]);
	await waitForMessage(page);
	expect(titles(phone)).toEqual([]);

	await goOn([me, other]);
	await page.goto('/');
	await playUnseen(other);
	await expect.poll(() => titles(phone), { timeout: 2 * WAIT }).toEqual(['Your Turn']);
});

test('nobody hears about it when they see it on another device', async ({
	page,
	browser,
	phone
}) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const [other, me] = players;
	await signIn(page, me.name);
	await turnOn(page, phone);
	await goOn([other, me]);
	await waitForMessage(page);
	expect(titles(phone)).toEqual([]);
});

test('a muted Match is quiet', async ({ page, browser, phone }) => {
	const { other, path } = await startWith(browser, page, 'theirs');
	const mute = page.getByRole('button', { name: 'Mute this Match' });
	await press(page, 'Menu');
	await expect(page.getByRole('button', { name: 'How a Match works' })).toBeVisible();
	await expect(mute).toBeHidden();

	await turnOn(page, phone);
	await page.goto(path);
	await press(page, 'Menu');
	await mute.click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await press(page, 'Menu');
	await expect(page.getByRole('button', { name: 'Unmute this Match' })).toBeVisible();

	await page.goto('/');
	await playUnseen(other);
	await waitForMessage(page);
	expect(titles(phone)).toEqual([]);
});

test('the page offers them after the own Turn', async ({ page, browser, phone }) => {
	const { me, other } = await startWith(browser, page, 'mine');
	await expect(offer(page)).toBeHidden();
	await goOn([me, other]);
	await expect(news(page)).toContainText('You entered');
	await offer(page).click();
	await expect(news(page)).toHaveText('Notifications are on. You get one when it is your Turn.');
	await expect.poll(() => titles(phone)).toEqual(['Notifications are on']);

	// Then the news has its place again
	await goOn([other, me]);
	await expect(news(page)).toContainText(`${other.nickname} entered`);
	await goOn([me, other]);
	await page.waitForTimeout(4500);
	await expect(news(page)).toContainText('You entered');
});

test('whoever joins can turn them on, or never sees the offer again', async ({
	page,
	browser,
	phone
}) => {
	const [ada, ben] = await Promise.all([newPlayer(browser), newPlayer(browser, page)]);
	await joinMatch(ben, await createMatch(ada));
	await expect(offer(page)).toBeVisible();
	await press(page, 'Do not offer this again');
	await expect(offer(page)).toBeHidden();
	await page.reload();
	await expect(heading(page)).toHaveText('You are in');
	await waitForNothing(page);
	await expect(offer(page)).toBeHidden();

	// The switch is still there
	await turnOn(page, phone);
});

/** Long enough for the page to ask the backend */
const waitForNothing = (page: Page) => page.waitForTimeout(1000);

test('nobody is asked in a quick Match', async ({ page, browser, phone }) => {
	const ada = await newPlayer(browser, page);
	await createMatch(ada, { Time: '5 minutes' });
	await waitForNothing(page);
	await expect(offer(page)).toBeHidden();
	await createMatch(ada, { Time: '1 day' });
	await expect(offer(page)).toBeVisible();
	expect(titles(phone)).toEqual([]);
});

test('the Creator hears who has joined, but not while they see it', async ({
	page,
	browser,
	phone
}) => {
	const [ada, ben, zoe] = await Promise.all([
		newPlayer(browser, page),
		newPlayer(browser),
		newPlayer(browser)
	]);
	await turnOn(page, phone);
	const path = await createMatch(ada);
	await joinMatch(ben, path);
	await expect(page.getByRole('button', { name: 'Start with 2 players' })).toBeVisible();
	await waitForMessage(page);
	expect(titles(phone)).toEqual([]);

	await hideTab(page);
	await joinMatch(zoe, path);
	const expected = [`${zoe.nickname} has joined`];
	await expect.poll(() => titles(phone), { timeout: 2 * WAIT }).toEqual(expected);
});

test('signing out turns them off', async ({ page, phone }) => {
	const name = newName();
	await signUp(page, name);
	await turnOn(page, phone);
	await page.reload();
	await expect(toggle(page)).toBeChecked();

	await page.goto('/');
	await press(page, 'Account');
	await press(page, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
	const saved = () => page.evaluate(() => Object.keys(localStorage));
	expect(await saved()).not.toContain('pretended');
	expect(await saved()).not.toContain('notifications');

	await signIn(page, name);
	await page.goto('/match');
	await expect(toggle(page)).not.toBeChecked();
});

test('signing out also counts for what another tab has turned on', async ({
	page,
	context,
	phone
}) => {
	await signUp(page);
	const other = await context.newPage();
	await turnOn(other, phone);
	await other.close();
	await press(page, 'Account');
	await press(page, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
	expect(await page.evaluate(() => Object.keys(localStorage))).not.toContain('pretended');
});

test('a sign-in that has ended turns them off on this device', async ({ page, phone }) => {
	await signUp(page);
	await turnOn(page, phone);
	await endSignIn(page);
	await expect
		.poll(() => page.evaluate(() => Object.keys(localStorage)))
		.not.toContain('pretended');
});

test('the switch turns them off again', async ({ page, phone }) => {
	await signUp(page);
	await turnOn(page, phone);
	await toggle(page).click();
	await expect(toggle(page)).not.toBeChecked();
	await page.reload();
	await expect(toggle(page)).not.toBeChecked();
	await toggle(page).click();
	await expect(toggle(page)).toBeChecked();
});

test('a blocked page says how to allow them', async ({ page, phone, context }) => {
	await signUp(page);
	await context.clearPermissions();
	await page.addInitScript(() => {
		Notification.requestPermission = async () => {
			Object.defineProperty(Notification, 'permission', { value: 'denied' });
			return 'denied';
		};
	});
	await page.goto('/match');
	await toggle(page).click();
	await expect(page.getByText('They are blocked. Allow them')).toBeVisible();
	await expect(toggle(page)).toBeHidden();
	expect(titles(phone)).toEqual([]);
});

test('an iPhone needs the game on the Home Screen first', async ({ page, browser }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.' });
		Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
		Reflect.deleteProperty(window, 'PushManager');
	});
	const ada = await newPlayer(browser, page);
	await createMatch(ada);
	await offer(page).click();
	const steps = page.getByRole('dialog', { name: 'Notifications on iPhone and iPad' });
	await expect(steps.getByRole('listitem')).toHaveCount(3);
	await steps.getByRole('button', { name: 'Close' }).click();
	await page.goto('/match');
	await page.getByRole('button', { name: 'Show how' }).click();
	await expect(steps).toBeVisible();
});
