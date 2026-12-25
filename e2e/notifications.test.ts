import { expect } from '@playwright/test';
import { BROWSER, shown, tap, test } from './background';
import { cells, emptyCells, startGame, unfinishedGame } from './player';

// Players cannot turn notifications on yet. The part that shows them has to be on every device before.

const MATCH = '/match/K7RM4P';
const message = (address: string) => ({
	web_push: 8030,
	notification: {
		title: 'Your Turn',
		body: '9×9 with Ada, Ben and 2 more',
		navigate: address,
		tag: 'one-match'
	}
});

test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send one');
test.use(BROWSER);

test('a message is shown as a notification, and the next one takes its place', async ({
	background: { worker, receive }
}) => {
	const { notification } = message('https://sudokusu.app' + MATCH);
	await receive(JSON.stringify(message(notification.navigate)));
	const { title, body, tag } = notification;
	expect(await shown(worker)).toEqual([{ title, body, tag }]);

	const next = { ...notification, title: 'Less than 3 hours left' };
	await receive(JSON.stringify({ web_push: 8030, notification: next }));
	expect(await shown(worker)).toEqual([{ title: next.title, body, tag }]);
});

test('a message that this version cannot read still says who it is from', async ({
	background: { worker, receive }
}) => {
	await receive('not what we expect');
	expect(await shown(worker)).toMatchObject([{ title: 'SudokuSu' }]);
});

test('a page can ask whether notifications would be shown', async ({ page, background }) => {
	expect(background.worker.url()).toContain('service-worker');
	const answer = await page.evaluate(async () => {
		const { active } = await navigator.serviceWorker.ready;
		const { port1, port2 } = new MessageChannel();
		const answer = new Promise((resolve) => (port1.onmessage = ({ data }) => resolve(data)));
		active!.postMessage('can you show notifications?', [port2]);
		return answer;
	});
	expect(answer).toBe(true);
});

test('a tap opens what the message is about, in the page that is there already', async ({
	page,
	context,
	background: { worker, receive }
}) => {
	const address = new URL('/about', page.url()).href;
	await receive(JSON.stringify(message(address)));
	expect(await shown(worker)).toHaveLength(1);
	expect(await tap(worker, 'Your Turn')).toBe(0);
	await expect(page).toHaveURL(address);
	expect(context.pages()).toHaveLength(1);
});

test('a tap during a normal game saves that game first', async ({
	page,
	background: { worker, receive }
}) => {
	await startGame(page);
	const empty = await emptyCells(page).count();
	await emptyCells(page).first().click();
	for (const number of ['1', '2', '3', '4']) await page.keyboard.press(number);
	await expect(emptyCells(page)).toHaveCount(empty - 1);
	const time = page.getByText(/^Time: /);
	await expect(time).toHaveText('Time: 0:02');

	await receive(JSON.stringify(message(new URL('/about', page.url()).href)));
	await tap(worker, 'Your Turn');
	await expect(page).toHaveURL('/about');
	await page.goto('/');
	await unfinishedGame(page).click();
	await expect(cells(page)).toHaveCount(16);
	await expect(emptyCells(page)).toHaveCount(empty - 1);
	await expect(time).toHaveText(/Time: 0:0[2-9]/);
});
