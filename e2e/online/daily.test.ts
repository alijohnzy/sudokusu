import { expect, test, type Page } from '@playwright/test';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../src/convex/_generated/api.js';
import { addDays, dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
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

test("without a connection and without today's boards, a new game still works", async ({
	page
}) => {
	await page.goto('/');
	await takeOffline(page);
	await expect(card(page, 4)).toBeEnabled();
	// Also while the page is open
	await page.clock.setSystemTime(Date.now() + 24 * HOUR);
	await page.clock.fastForward(20_000);
	const note = "Today's Levels need a connection. A new game always works.";
	await expect(section(page)).toContainText(note);
	await page.reload();
	await expect(section(page)).toContainText(note);
	await expect(card(page, 4)).toBeHidden();

	await page.context().setOffline(false);
	await page.clock.fastForward(20_000);
	await expect(card(page, 4)).toBeEnabled();
});

test('a Daily Level that is not on the device says that it needs a connection', async ({
	page
}) => {
	await page.goto('/');
	await expect(card(page, 4)).toBeEnabled();
	await takeOffline(page);
	await page.goto(dailyPath(addDays(dayOf(Date.now()), -1), 4));
	await expect(page.getByText('This Level needs a connection.')).toBeVisible();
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
	const path = dailyPath(dayOf(Date.now()), 4);
	// The server does this for a holiday, and a device keeps it next to the board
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
	await takeOffline(page);
	await expect(card(page, 4)).toHaveAccessibleName(/^4×4 with Halloween pictures/);
	await card(page, 4).click();
	await expect(page.getByText('It has Halloween pictures in place of numbers.')).toBeVisible();
	await startLevel(page);
	await expect(page.getByRole('gridcell', { name: /: (pumpkin|bat|hat|candy)$/ })).not.toHaveCount(
		0
	);
});
