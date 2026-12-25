import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../src/convex/_generated/api.js';
import { makeBoard } from '../../src/lib/rules/board.ts';
import { levelPath } from '../../src/lib/rules/level.ts';
import {
	accountButton,
	BACKEND,
	board,
	cells,
	emptyCells,
	finishGame,
	finishScreen,
	knowsTutorial,
	leaderboard,
	LINK,
	newName,
	ownRow,
	paused,
	press,
	result,
	signIn,
	signInButton,
	signUp,
	solve,
	start,
	startedLevels,
	startGame,
	startLevel,
	startPage,
	statistics,
	unfinishedGame
} from '../player';

const added = (page: Page) => page.getByText(/^Added to your account/);
const note = (page: Page) => page.getByRole('note');

/** The clock of the page can be moved on, because nobody finishes a Level in less than 3.3 seconds */
async function prepare(page: Page) {
	await knowsTutorial(page);
	await page.clock.install();
	return page;
}

async function newDevice(browser: Browser) {
	return prepare(await (await browser.newContext()).newPage());
}

async function home(page: Page) {
	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
}

/** Finishes a 2×2, which is no Level */
async function finishSmallGame(page: Page) {
	await startGame(page, 2);
	await finishGame(page);
	await finishScreen(page).getByRole('button', { name: 'Home' }).click();
	await expect(startPage(page)).toBeVisible();
}

/** Opens the saved game again, because Firefox keeps the connections that are open already */
async function goOffline(page: Page, context: BrowserContext) {
	await expect(accountButton(page)).toContainText('Synced');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
	await context.setOffline(true);
	await page.reload();
	await expect(accountButton(page)).toContainText('Synced');
}

async function finishLevel(page: Page, { seconds = 5, mistakes = 0 } = {}) {
	await page.goto(LINK);
	await startLevel(page);
	await page.clock.fastForward(seconds * 1000);
	await solve(page, { mistakes });
}

/** Any Level except the one of the link */
async function startOtherLevel(page: Page) {
	await page.goto(levelPath(4, makeBoard(4).givens));
	await startLevel(page);
	await page.clock.fastForward(5000);
	await home(page);
}

async function gamesWon(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Statistics' });
	await press(page, 'Statistics');
	const number = await statistics(page, 'Total Games').textContent();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	return Number(number);
}

/** As when the sign-in ran out, or the browser lost it */
async function endSignIn(page: Page) {
	await page.evaluate(() => {
		for (const key of Object.keys(localStorage)) {
			if (key.includes('sudokusu')) localStorage.removeItem(key);
		}
	});
	await page.reload();
	await expect(signInButton(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await prepare(page);
});

test('signed-out games join the account, and every device shows the sum', async ({
	page,
	browser
}) => {
	const name = newName();
	await home(page);
	await finishSmallGame(page);
	await finishLevel(page);
	await signUp(page, name);
	await expect(added(page)).toHaveText('Added to your account: 2 finished games.');
	await expect(accountButton(page)).toContainText('Synced');

	const other = await newDevice(browser);
	await signIn(other, name);
	await expect.poll(() => gamesWon(other)).toBe(2);
	await expect(added(other)).toBeHidden();
	await finishSmallGame(other);
	await expect.poll(() => gamesWon(page)).toBe(3);

	await other.goto(LINK);
	await expect(result(other)).toContainText('0 Mistakes');
	await other.reload();
	await home(other);
	expect(await gamesWon(other)).toBe(3);
});

test('a started Level goes on on another device', async ({ page, browser }) => {
	const name = newName();
	await signUp(page, name);
	const other = await newDevice(browser);
	await signIn(other, name);

	await page.goto(LINK);
	await startLevel(page);
	await page.locator('[data-cell="1-1"]').click();
	for (const key of ['2', '4']) await page.keyboard.press(key);
	await page.locator('[data-cell="2-1"]').click();
	for (const key of ['c', '2', '3', 'c']) await page.keyboard.press(key);
	await page.clock.fastForward(5000);
	// Without the Mistake, which takes a moment to disappear
	await expect(page.locator('[data-cell="1-1"]')).toHaveText('4');
	const before = await board(page);
	await press(page, 'Pause');

	await expect(startedLevels(other)).toContainText(/0:0[5-9]/);
	await startedLevels(other).click();
	await expect.poll(() => board(other)).toBe(before);
	await expect(other.getByText('Mistakes: 1')).toBeVisible();
	for (let i = 0; i < 4; i++) await other.clock.fastForward(8000);
	await other.locator('[data-cell="1-1"]').click();
	await press(other, 'Pause');

	// The first device still shows the Level, and goes on from there
	await expect(paused(page)).toContainText(/Current Game: 0:[34]/);
	await paused(other).getByRole('button', { name: 'Resume' }).click();
	await expect(cells(other).first()).toBeVisible();
	await solve(other);
	await expect(result(page)).toContainText('1 Mistake');
	await expect(paused(page)).toBeHidden();
	await home(page);
	await expect(startedLevels(page)).toBeHidden();
});

test('finished games wait on the device until there is a connection', async ({
	page,
	context,
	browser
}) => {
	const name = newName();
	await signUp(page, name);
	await goOffline(page, context);
	await finishSmallGame(page);
	await expect(accountButton(page)).toContainText('1 game waiting');
	await finishLevel(page);
	await home(page);
	await expect(accountButton(page)).toContainText('2 games waiting');
	expect(await gamesWon(page)).toBe(2);

	await context.setOffline(false);
	await expect(accountButton(page)).toContainText('Synced', { timeout: 10_000 });
	const other = await newDevice(browser);
	await signIn(other, name);
	await expect.poll(() => gamesWon(other)).toBe(2);
});

test('signing out removes everything, and signing in brings it back', async ({ page }) => {
	const name = newName();
	await signUp(page, name);
	await finishLevel(page);
	await home(page);
	await expect(accountButton(page)).toContainText('Synced');
	await accountButton(page).click();
	await press(page, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
	expect(await gamesWon(page)).toBe(0);
	await page.goto(LINK);
	await expect(start(page)).toBeVisible();

	// The next person starts with nothing
	await signUp(page);
	await expect(added(page)).toBeHidden();
	await expect(accountButton(page)).toContainText('Synced');
	expect(await gamesWon(page)).toBe(0);
	await accountButton(page).click();
	await press(page, 'Sign out');

	await expect(signInButton(page)).toBeVisible();
	await signIn(page, name);
	await expect.poll(() => gamesWon(page)).toBe(1);
	await page.goto(LINK);
	await expect(result(page)).toBeVisible();
	await home(page);
	expect(await gamesWon(page)).toBe(1);
});

test('signing out warns about what would be lost', async ({ page, context }) => {
	const name = newName();
	await signUp(page, name);
	await goOffline(page, context);
	await finishSmallGame(page);
	await startGame(page);
	await page.clock.fastForward(5000);
	await page.goBack();
	await expect(unfinishedGame(page)).toBeVisible();

	await accountButton(page).click();
	await press(page, 'Sign out');
	await expect(page.getByRole('dialog')).toContainText(
		'1 finished game and your unfinished 4×4 game'
	);
	await press(page, 'Stay signed in');
	await press(page, 'Sign out');
	await press(page, 'Sign out anyway');
	await expect(signInButton(page)).toBeVisible();
	await expect(unfinishedGame(page)).toBeHidden();
	expect(await gamesWon(page)).toBe(0);
});

test('only the first Result of a Level counts, and the game says so', async ({ page, browser }) => {
	const name = newName();
	await signUp(page, name);
	await finishLevel(page, { seconds: 8, mistakes: 1 });
	await expect(note(page)).toBeHidden();

	const other = await newDevice(browser);
	await finishLevel(other);
	await signUp(other).catch(() => {});
	await expect(note(other)).toBeHidden();
	await accountButton(other).click();
	await press(other, 'Sign out');
	await expect(signInButton(other)).toBeVisible();

	await finishLevel(other);
	await signIn(other, name);
	await expect(added(other)).toBeVisible();
	await expect(accountButton(other)).toContainText('Synced');
	await other.goto(LINK);
	await expect(result(other)).toContainText('1 Mistake');
	await expect(note(other)).toContainText('only the first Result counts');
});

/** Answers instead of the backend, like one that cannot take what is sent */
async function refuse(page: Page, isRefused: (sent: { startedLevels: object[] }) => boolean) {
	await page.routeWebSocket(/./, (connection) => {
		const server = connection.connectToServer();
		connection.onMessage((message) => {
			const { type, udfPath, requestId, args } = JSON.parse(String(message));
			if (type !== 'Mutation' || !/^sync(\.js)?:save$/.test(udfPath) || !isRefused(args[0]))
				return server.send(message);
			const answer = { type: 'MutationResponse', requestId, success: false };
			connection.send(JSON.stringify({ ...answer, result: 'Too busy', logLines: [] }));
		});
	});
}

test('a Result that the backend could not take is sent again', async ({ page }) => {
	let failures = 0;
	await refuse(page, () => failures < 2 && !!++failures);
	await finishLevel(page);
	await signUp(page);
	await expect(accountButton(page)).toContainText('1 game waiting');
	await expect.poll(() => failures).toBe(1);
	await page.clock.fastForward(9000);
	await expect.poll(() => failures).toBe(2);
	await page.clock.fastForward(9000);
	await expect(accountButton(page)).toContainText('Synced');
});

test('a Result does not wait for started Levels that the account cannot take', async ({ page }) => {
	await refuse(page, ({ startedLevels }) => startedLevels.length > 0);
	await finishLevel(page);
	await startOtherLevel(page);
	await signUp(page);
	await expect(accountButton(page)).toContainText('Not synced');
	await page.goto(LINK);
	await expect(ownRow(page)).toBeVisible();
});

test('a Result that is too fast does not count', async ({ page }) => {
	await signUp(page);
	await page.clock.pauseAt(Date.now() + 60_000);
	await page.goto(LINK);
	await start(page).click();
	await page.clock.runFor(1000);
	await expect(emptyCells(page)).toHaveCount(11);
	await solve(page).catch(() => {});
	await page.clock.resume();
	await expect(finishScreen(page)).toBeVisible();
	await expect(note(page)).toContainText('nobody can be that fast');
	await expect(leaderboard(page)).not.toContainText(/Loading|You/);
	await home(page);
	await expect(accountButton(page)).toContainText('Synced');
	expect(await gamesWon(page)).toBe(1);
});

test('a sign-in that ends by itself keeps everything for its player', async ({ page }) => {
	const name = newName();
	await signUp(page, name);
	await finishSmallGame(page);
	await expect(accountButton(page)).toContainText('Synced');

	await endSignIn(page);
	expect(await gamesWon(page)).toBe(1);
	await finishSmallGame(page);
	await signIn(page, name);
	await expect(accountButton(page)).toContainText('Synced');
	await expect(added(page)).toBeHidden();
	expect(await gamesWon(page)).toBe(2);

	// Nobody else gets these games
	await endSignIn(page);
	await signUp(page);
	await expect.poll(() => gamesWon(page)).toBe(0);
	await expect(added(page)).toBeHidden();
});

test('two tabs count the same device once', async ({ page, context, browser }) => {
	const name = newName();
	await home(page);
	await finishSmallGame(page);
	const otherTab = await prepare(await context.newPage());
	await home(otherTab);
	await signUp(page, name);
	await expect(accountButton(otherTab)).toContainText('Synced');
	await expect(accountButton(page)).toContainText('Synced');

	const other = await newDevice(browser);
	await signIn(other, name);
	await expect.poll(() => gamesWon(other)).toBe(1);
});

test('deleting the account clears its other devices too', async ({ page, browser }) => {
	const name = newName();
	await signUp(page, name);
	await finishSmallGame(page);
	const other = await newDevice(browser);
	await signIn(other, name);
	await expect.poll(() => gamesWon(other)).toBe(1);
	await expect(accountButton(page)).toContainText('Synced');

	await accountButton(page).click();
	await press(page, 'Delete account');
	await press(page, 'Delete my account');
	for (const device of [page, other]) {
		await expect(signInButton(device)).toBeVisible();
		await expect(async () => expect(await gamesWon(device)).toBe(0)).toPass();
	}
});

test('an account that nobody used for years is gone, and the games stay on the device', async ({
	page,
	browser
}) => {
	const backend = new ConvexHttpClient(BACKEND);
	const longAgo = (name: string) =>
		backend.mutation(api.testPlayers.setLastVisit, { name, month: '2000-01' });
	const name = newName();
	await signUp(page, name);
	await finishLevel(page);
	await home(page);
	await expect(accountButton(page)).toContainText('Synced');

	// Opening the game is enough to keep it
	await longAgo(name);
	await page.reload();
	await startOtherLevel(page);
	await expect(accountButton(page)).toContainText('Synced');
	await backend.mutation(api.testPlayers.removeUnused, {});
	const other = await newDevice(browser);
	await signIn(other, name);
	await expect(startedLevels(other)).toBeVisible();

	await endSignIn(page);
	await longAgo(name);
	await backend.mutation(api.testPlayers.removeUnused, {});
	await expect(signInButton(other)).toBeVisible();
	await page.reload();
	await expect(startedLevels(page)).toBeVisible();
	await signUp(page, name);
	await expect(added(page)).toHaveText(
		'Added to your account: 1 finished game and 1 started Level.'
	);
	await expect(accountButton(page)).toContainText('Synced');

	const another = await newDevice(browser);
	await signIn(another, name);
	await expect(startedLevels(another)).toBeVisible();
	await another.goto(LINK);
	await expect(result(another)).toContainText('0 Mistakes');
});
