import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as base, type Page } from '@playwright/test';
import { board, knowsTutorial, paused, startGame, startPage, unfinishedGame } from './player';

/** Passes everything on to the real server, until a test makes it fail. */
class Connection {
	state: 'works' | 'gone' | 'server error' | 'no answer' = 'works';
	/** A file that has another name since an update, and never arrives. Such as `entry/start` */
	silent: string | null = null;
	url = '';
}

const test = base.extend<{ connection: Connection }>({
	connection: async ({ baseURL }, use) => {
		const connection = new Connection();
		const server = createServer(async (request, response) => {
			if (connection.state === 'gone') return request.socket.destroy();
			if (connection.state === 'no answer') return;
			if (connection.state === 'server error') return response.writeHead(503).end('Server error');
			if (request.url!.includes('/updated/')) return;

			const answer = await fetch(new URL(request.url!, baseURL));
			const headers: Record<string, string> = {};
			for (const name of ['content-type', 'cache-control']) {
				const value = answer.headers.get(name);
				if (value) headers[name] = value;
			}
			response.writeHead(answer.status, headers);
			if (connection.silent && headers['content-type']?.startsWith('text/html')) {
				const page = await answer.text();
				return response.end(
					page.replaceAll(`/${connection.silent}.`, `/updated/${connection.silent}.`)
				);
			}
			response.end(Buffer.from(await answer.arrayBuffer()));
		});
		await new Promise<void>((resolve) => server.listen(0, resolve));
		connection.url = `http://localhost:${(server.address() as AddressInfo).port}`;

		await use(connection);

		server.closeAllConnections();
		server.close();
	}
});

/** Opens the game for the first time, starts a board, and waits until everything is saved. */
async function visitOnce(page: Page, connection: Connection) {
	await knowsTutorial(page);
	await page.goto(connection.url);
	await startGame(page);
	await expect(page.getByText('Time: 0:01')).toBeVisible();
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
}

for (const state of ['gone', 'server error', 'no answer'] as const) {
	test(`after one visit the game opens with the connection: ${state}`, async ({
		page,
		connection
	}) => {
		await visitOnce(page, connection);
		const before = await board(page);

		connection.state = state;
		await page.reload();
		await paused(page).getByRole('button', { name: 'Resume' }).click();
		await expect.poll(() => board(page)).toBe(before);

		await page.goto(connection.url);
		await expect(startPage(page)).toBeVisible();
		await expect(unfinishedGame(page)).toBeVisible();
	});
}

// Whatever the reason is, the window stayed empty until the player loaded it again
for (const file of ['entry/start', 'assets/0']) {
	test(`the game opens when a file of an update never arrives: ${file}`, async ({
		page,
		connection
	}) => {
		await visitOnce(page, connection);

		connection.silent = file;
		await page.goto(connection.url, { waitUntil: 'commit' });
		await expect(startPage(page)).toBeVisible({ timeout: 15_000 });
		await expect(unfinishedGame(page)).toBeVisible();
	});
}

test('the first visit starts again when a file never arrives', async ({ page, connection }) => {
	connection.silent = 'entry/start';
	await page.goto(connection.url, { waitUntil: 'commit' });
	connection.silent = null;
	await expect(startPage(page)).toBeVisible({ timeout: 15_000 });
});

test('a Level that was never opened before starts without a connection', async ({
	page,
	connection
}) => {
	await visitOnce(page, connection);

	connection.state = 'gone';
	await page.goto(`${connection.url}/classic/4x4/10439xb0`);
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.locator('[data-cell]')).toHaveCount(16);
});

test('an unknown link leads to the start page, also offline', async ({ page, connection }) => {
	await visitOnce(page, connection);

	connection.state = 'gone';
	await page.goto(`${connection.url}/a/link/from/a/friend`);
	await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
	await page.getByRole('link', { name: 'Home' }).click();
	await expect(unfinishedGame(page)).toBeVisible();
});

test('a link of a newer version says what to do without a connection', async ({
	page,
	connection,
	context
}) => {
	await visitOnce(page, connection);

	await context.setOffline(true);
	await page.goto(`${connection.url}/classic/4x4/klingon/10439xb0`);
	await expect(
		page.getByRole('heading', { name: 'This link may need a newer version.' })
	).toBeVisible();
});

test('About and Privacy can be read without a connection', async ({ page, connection }) => {
	await visitOnce(page, connection);

	connection.state = 'gone';
	await page.goto(connection.url);
	await page.getByRole('link', { name: 'Privacy' }).click();
	await expect(page.getByRole('heading', { name: 'Privacy', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Play', exact: true }).click();
	await expect(unfinishedGame(page)).toBeVisible();
});

test('only the game itself is saved', async ({ page, connection }) => {
	await visitOnce(page, connection);
	await page.reload();
	const saved = await page.evaluate(async () => {
		await fetch('/_app/version.json');
		const caches = await Promise.all(
			(await window.caches.keys()).map(async (name) => (await window.caches.open(name)).keys())
		);
		return caches.flat().map((request) => new URL(request.url).pathname);
	});

	expect(saved).toContain('/');
	expect(saved.filter((path) => !path.startsWith('/_app/immutable/')).sort()).toEqual([
		'/',
		'/about',
		'/christmas/64.png',
		'/ios/64.png',
		'/privacy'
	]);
});
