import { expect, test, type Page } from '@playwright/test';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../src/convex/_generated/api.js';
import { addDays, dailyGivens, dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
import { dailySymbols } from '../../src/lib/rules/holidays.ts';
import { setOf, SYMBOLS } from '../../src/lib/rules/symbols.ts';
import {
	accountButton,
	BACKEND,
	cells,
	finishScreen,
	knowsTutorial,
	leaderboard,
	newNickname,
	ownRow,
	pick,
	press,
	result,
	signIn,
	signUp,
	solutionOf,
	solve,
	start,
	startLevel,
	statistics,
	watchMovement
} from '../player';

const HOUR = 3_600_000;

const section = (page: Page) => page.getByRole('region', { name: "Today's Levels" });
/** Of a Level of today, on the start page */
const card = (page: Page, size: number) =>
	section(page).getByRole('button', { name: new RegExp(`^${size}×${size} .*(Play|Continue|:)`) });
const yesterday = (page: Page, size: number) =>
	section(page).getByRole('button', {
		name: new RegExp(`^${size}×${size} (Results|\\d+(st|nd|rd|th))$`)
	});
/** On the page of a Level: its Symbols, or numbers */
const choice = (page: Page, name: string) =>
	page.getByRole('group', { name: 'What the board shows' }).getByRole('button', { name });
const home = (page: Page) => press(page, 'Home');

async function finish(page: Page, { mistakes = 0 } = {}) {
	await startLevel(page);
	await page.clock.fastForward(5000);
	await solve(page, { mistakes, solution: await solutionOf(page) });
}

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	await page.clock.install();
});

test('the start page has four Levels for today, and shows how everyone did', async ({ page }) => {
	const nickname = newNickname();
	await signIn(page);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	for (const size of [4, 6, 8, 9]) await expect(card(page, size)).toBeEnabled();
	await expect(section(page)).toContainText(/\d+ (h \d+ )?min left/);
	await expect(section(page)).toContainText('Finish any one to start a streak.');

	await card(page, 4).click();
	await expect(page).toHaveURL(new RegExp(`${dailyPath(dayOf(Date.now()), 4)}$`));
	await expect(page.getByRole('heading', { name: '4×4 Daily Level' })).toBeVisible();
	await expect(page.getByText(/It counts for another \d+/)).toBeVisible();
	await finish(page, { mistakes: 1 });
	await expect(finishScreen(page)).toContainText('4×4 Daily Level completed!');
	await expect(ownRow(page)).toContainText(nickname);

	await home(page);
	await expect(card(page, 4).getByRole('img')).toHaveAccessibleName('3 of 4 Stars');
	await expect(card(page, 4)).toContainText(/0:\d\d\.\d, \d+(st|nd|rd|th)/);
	await expect(card(page, 4)).toContainText(
		/Finished ?[1-9]\d* ?Perfect ?\d+ ?Fastest ?0:\d\d\.\d ?Average ?0:\d\d$/
	);
	await expect(section(page)).toContainText('1-day streak. Safe for today.');
});

test('signing in after a Daily Level still gets a place for it', async ({ page }) => {
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await finish(page);
	await signIn(page);
	// The second one when this test is the first to finish it
	await expect(card(page, 4)).toContainText(/0:\d\d\.\d ?(Finished|Nobody else yet)/);
	await pick(page, newNickname());
	await expect(card(page, 4)).toContainText(/0:\d\d\.\d, \d+(st|nd|rd|th)/);
	await expect(section(page)).toContainText('1-day streak. Safe for today.');
});

test('the finish screen goes on with the next Level of today', async ({ page }) => {
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await finish(page);
	await press(page, "Next: today's 6×6");
	await expect(page.getByRole('heading', { name: '6×6 Daily Level' })).toBeVisible();
	await expect(start(page)).toBeVisible();
});

test('a started Daily Level goes on from its card, also on another device', async ({
	page,
	browser
}) => {
	const name = await signUpAs(page);
	await card(page, 4).click();
	await startLevel(page);
	await page.clock.fastForward(5000);
	await page.goBack();
	await expect(card(page, 4)).toContainText(/Continue 0:0[5-9]/);
	await expect(page.getByRole('heading', { name: 'Continue' })).toBeHidden();
	await expect(accountButton(page)).toContainText('Synced');

	const other = await (await browser.newContext()).newPage();
	await knowsTutorial(other);
	await signIn(other, name);
	await expect(card(other, 4)).toContainText(/Continue 0:0[5-9]/);
	await card(other, 4).click();
	await expect(cells(other)).toHaveCount(16);
	await expect(other.getByText(/^Time: 0:(0[5-9]|1)/)).toBeVisible();
});

test("today's Levels can be played without a connection and count later", async ({ page }) => {
	await signUpAs(page);
	await expect(card(page, 4)).toBeEnabled();
	await takeOffline(page);
	await expect(card(page, 4)).toBeEnabled();
	await expect(card(page, 9)).toBeEnabled();

	await card(page, 4).click();
	await finish(page);
	await expect(finishScreen(page)).toContainText(
		/There is no connection\. Connect within .* for this Result to count\./
	);
	await home(page);
	await expect(card(page, 4).getByRole('img')).toHaveAccessibleName('4 of 4 Stars');
	await expect(accountButton(page)).toContainText('1 game waiting');

	await page.context().setOffline(false);
	await page.reload();
	await expect(accountButton(page)).toContainText('Synced');
	await expect(section(page)).toContainText('1-day streak. Safe for today.');
});

/** Later than any board that the backend made by chance, and later than all tests */
const LATER = 3 * 24 * HOUR;

test('days go on without a connection, with the same boards for everyone', async ({
	page,
	browser
}) => {
	const day = dayOf(Date.now() + LATER);
	// It is a different day there by the calendar, and the same one in the game
	const contexts = await Promise.all(
		['Pacific/Kiritimati', 'Pacific/Pago_Pago'].map((timezoneId) =>
			browser.newContext({ timezoneId })
		)
	);
	const others = await Promise.all(contexts.map((context) => context.newPage()));
	for (const other of others) {
		await knowsTutorial(other);
		await other.clock.install();
	}
	const boards = await Promise.all(
		[page, ...others].map(async (page) => {
			await page.goto('/');
			await takeOffline(page);
			await page.clock.setSystemTime(Date.now() + LATER);
			await page.reload();
			await expect(section(page)).toContainText(' left');
			await card(page, 9).click();
			await expect(page).toHaveURL(dailyPath(day, 9));
			await press(page, 'Numbers');
			await start(page).click();
			await expect(cells(page)).toHaveCount(81);
			return cells(page).allTextContents();
		})
	);
	const givens = dailyGivens(day, 9)!.map((number) => (number ? String(number) : ''));
	for (const board of boards) expect(board.map((text) => text.trim())).toEqual(givens);
	for (const context of contexts) await context.close();
});

test('a new day also begins while the page is open without a connection', async ({ page }) => {
	await page.goto('/');
	await takeOffline(page);
	await page.clock.setSystemTime(Date.now() + LATER);
	await page.clock.fastForward(20_000);
	await card(page, 4).click();
	await expect(page).toHaveURL(dailyPath(dayOf(Date.now() + LATER), 4));
	await finish(page);
	await expect(finishScreen(page)).toContainText('Daily Level completed!');
	await home(page);
	await expect(card(page, 4)).toContainText('0:');

	// Somebody puts the clock right
	await page.clock.setSystemTime(Date.now() + LATER - 24 * HOUR);
	await page.clock.fastForward(20_000);
	await expect(card(page, 4)).toContainText('Play');

	// The backend knows better which day it is
	await page.clock.setSystemTime(Date.now());
	await page.context().setOffline(false);
	await page.reload();
	await expect(card(page, 4)).toContainText('Play');
	await card(page, 4).click();
	await expect(page).toHaveURL(dailyPath(dayOf(Date.now()), 4));
});

test('a tap does not wait for a backend that does not answer', async ({ page }) => {
	await page.goto('/');
	await expect(card(page, 4)).toBeEnabled();
	await page.clock.setSystemTime(Date.now() + LATER);
	await page.addInitScript((backend) => {
		const { fetch } = window;
		window.fetch = (...args) =>
			String(args[0]).startsWith(backend) ? new Promise(() => {}) : fetch(...args);
	}, BACKEND);
	await page.reload();
	await card(page, 9).click();
	// The game stops waiting for an answer after 5 seconds
	await expect(page).toHaveURL(dailyPath(dayOf(Date.now() + LATER), 9), { timeout: 2000 });
	await start(page).click();
	await expect(cells(page)).toHaveCount(81);
});

test('without a connection, a Level of a later day does not open', async ({ page }) => {
	await page.goto('/');
	await expect(card(page, 4)).toBeEnabled();
	await takeOffline(page);
	await page.goto(dailyPath(dayOf(Date.now() + LATER), 4));
	await expect(page.getByText('This Level needs a connection.')).toBeVisible();
});

test('a Result from a day that has not begun waits for it', async ({ page }) => {
	await signUpAs(page);
	await takeOffline(page);
	await page.clock.setSystemTime(Date.now() + LATER);
	await page.clock.fastForward(20_000);
	await card(page, 4).click();
	const path = dailyPath(dayOf(Date.now() + LATER), 4);
	await expect(page).toHaveURL(path);
	await finish(page);

	await page.clock.setSystemTime(Date.now());
	await page.context().setOffline(false);
	await page.goto('/');
	await expect(accountButton(page)).toContainText('1 game waiting');
	// The one of today still counts
	await card(page, 4).click();
	await expect(page).toHaveURL(dailyPath(dayOf(Date.now()), 4));
	await finish(page);
	await expect(ownRow(page)).toBeVisible();
	await home(page);
	await expect(accountButton(page)).toContainText('1 game waiting');
});

test('the backend has the boards that a device makes', async () => {
	const now = Date.now();
	for (const size of [4, 6, 8, 9] as const) {
		const path = dailyPath(dayOf(now), size);
		const own = dailyGivens(dayOf(now), size);
		const answer = await new ConvexHttpClient(BACKEND).query(api.daily.level, { level: path });
		// The boards of the last days before this were made by chance
		if (own) expect(answer!.givens).toEqual(own);
		else expect(answer!.givens).toHaveLength(size * size);
	}
});

test('the Levels of yesterday are over and can be played for fun', async ({ page }) => {
	await new ConvexHttpClient(BACKEND).mutation(api.testPlayers.makeYesterday, {});
	await signUpAs(page);
	await yesterday(page, 4).click();
	await expect(page.getByText('This day has ended, and its Leaderboard is final.')).toBeVisible();
	// Tests from yesterday may have left players behind
	await expect(leaderboard(page)).toContainText(/Nobody finished in time|finished this Level/);

	await press(page, 'Play for fun');
	await expect(cells(page)).toHaveCount(16);
	await expect(page.getByText('Just for fun', { exact: true })).toBeVisible();
	await solve(page, { solution: await solutionOf(page) });
	await expect(finishScreen(page)).toContainText('Just for fun');
	await expect(ownRow(page)).toBeHidden();

	await home(page);
	await expect(section(page)).toContainText('Finish any one to start a streak.');
	await press(page, 'Statistics');
	await expect(statistics(page, 'Total Games')).toHaveText('0');
});

test('a Result that comes after the day has no place', async ({ page }) => {
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await finish(page);
	await expect(ownRow(page)).toContainText('You');
	await expect(leaderboard(page)).toContainText(/Sign in within .* to take your place/);

	await page.clock.setSystemTime(Date.now() + 24 * HOUR);
	await page.reload();
	await expect(result(page)).toBeVisible();
	await expect(
		page.getByText('This Result does not count, because its day has ended.')
	).toBeVisible();
	await expect(ownRow(page)).toBeHidden();
	await expect(leaderboard(page)).not.toContainText('Sign in');
});

test('nobody can open a Level before its day', async ({ page }) => {
	await page.goto(dailyPath(addDays(dayOf(Date.now()), 1), 4));
	await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
	await expect(start(page)).toBeHidden();
});

test('nothing moves for players who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const moved = await watchMovement(page);
	await page.goto('/');
	await card(page, 4).click();
	await finish(page);
	await home(page);
	await expect(card(page, 4)).toContainText('0:');
	expect(await moved()).toEqual([]);
});

/** Returns the name for signing in on another device */
async function signUpAs(page: Page): Promise<string> {
	const name = `Ada ${crypto.randomUUID()}`;
	await signUp(page, name);
	return name;
}

/** Opens the page again the way it is saved on the device */
async function takeOffline(page: Page) {
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await expect(card(page, 4)).toBeEnabled();
	await page.context().setOffline(true);
	await page.reload();
}

test('a Daily Level shows the Symbols that the server gave it', async ({ page }) => {
	await page.goto('/');
	await expect(card(page, 4)).toBeEnabled();
	await takeOffline(page);
	const path = dailyPath(dayOf(Date.now()), 4);
	// As if this version of the game would pick others by itself
	await page.evaluate(
		(path) =>
			new Promise<void>((resolve) => {
				indexedDB.open('sudokusuDB').onsuccess = ({ target }) => {
					const { result } = target as IDBOpenDBRequest;
					const saving = result.transaction('gameState', 'readwrite');
					saving.objectStore('gameState').put('halloween', `symbols:${path}`);
					saving.oncomplete = () => resolve();
				};
			}),
		path
	);
	await page.reload();
	await expect(card(page, 4)).toHaveAccessibleName(/^4×4 with Halloween pictures/);
	await card(page, 4).click();
	await expect(page.getByText('Symbols of the day: Halloween')).toBeVisible();
	await startLevel(page);
	await expect(page.getByRole('gridcell', { name: /: (pumpkin|bat|hat|candy)$/ })).not.toHaveCount(
		0
	);
});

test('a Daily Level has Symbols, and gives half the XP with numbers', async ({ page, browser }) => {
	const name = await signUpAs(page);
	const day = dayOf(Date.now());
	const { name: set, text } = SYMBOLS[setOf(dailySymbols(day, 4))];
	for (const size of [4, 6, 8, 9]) await expect(card(page, size)).toContainText(`with ${text}`);
	await card(page, 4).click();
	await expect(page.getByText(`Symbols of the day: ${set}`)).toBeVisible();
	await expect(choice(page, `${set} Full XP`)).toHaveAttribute('aria-pressed', 'true');
	await choice(page, 'Numbers Half the XP').click();
	await expect(page.getByText('You play it with numbers.')).toBeVisible();
	await finish(page);
	await expect(cells(page).first()).toHaveText(/^\s*[1-4]\s*$/);
	// 9 XP for the Level and 5 for the first day of a streak
	await expect(finishScreen(page)).toContainText('+10 XP');

	// The game remembers the choice for the next one
	await press(page, "Next: today's 6×6");
	await expect(choice(page, 'Numbers')).toHaveAttribute('aria-pressed', 'true');
	await choice(page, set).click();
	await expect(page.getByText(`Symbols of the day: ${set}`)).toBeVisible();
	await start(page).click();
	await expect(cells(page)).toHaveCount(36);
	await expect(cells(page).filter({ hasText: /\d/ })).toHaveCount(0);

	const other = await (await browser.newContext()).newPage();
	await signIn(other, name);
	await expect(accountButton(other)).toContainText('Synced');
	await other.goto(dailyPath(day, 4));
	await expect(result(other)).toContainText('0 Mistakes, with numbers');
});

test('numbers can take the place of the Symbols during a Daily Level, and then they stay', async ({
	page
}) => {
	await signUpAs(page);
	const { name: set } = SYMBOLS[setOf(dailySymbols(dayOf(Date.now()), 4))];
	const window = page.getByRole('dialog', { name: 'Game Paused' });
	const pause = () => page.getByRole('button', { name: 'Pause', exact: true }).click();
	const resume = () => window.getByRole('button', { name: 'Resume' }).click();
	await card(page, 4).click();
	await startLevel(page);
	await page.clock.fastForward(5000);

	// Changing it back before going on costs nothing
	await pause();
	await window.getByRole('button', { name: 'Use numbers for half the XP' }).click();
	await window.getByRole('button', { name: `Back to ${set} for full XP` }).click();
	await resume();
	await expect(cells(page).filter({ hasText: /\d/ })).toHaveCount(0);

	await pause();
	await window.getByRole('button', { name: 'Use numbers for half the XP' }).click();
	await resume();
	await expect(cells(page).filter({ hasText: /\d/ })).not.toHaveCount(0);
	await page.reload();
	await expect(window).toBeVisible();
	await expect(window.getByRole('button', { name: /XP/ })).toHaveCount(0);
	await resume();
	await solve(page, { solution: await solutionOf(page) });
	await expect(finishScreen(page)).toContainText('+10 XP');
	await expect(ownRow(page)).toBeVisible();
});
