import { expect, test, type Page } from '@playwright/test';
import { dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
import {
	accountButton,
	emptyCells,
	finishScreen,
	knowsTutorial,
	newName,
	newNickname,
	pick,
	press,
	signIn,
	signUp,
	solutionOf,
	solve,
	start,
	startLevel,
	watchMovement
} from '../player';

const HOUR = 3_600_000;
const month = (page: Page) => page.getByRole('region', { name: /^[A-Z][a-z]+ 20\d\d$/ });
/** The first three, on the start page */
const card = (page: Page) => page.getByRole('region', { name: 'Monthly Ranking' });
const ownRow = (list: ReturnType<typeof month>) => list.locator('[aria-current]');

/** Today's 4×4, where each Star is one Point */
async function finishToday(page: Page, { mistakes = 0 } = {}) {
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await startLevel(page);
	await page.clock.fastForward(5000);
	await solve(page, { mistakes, solution: await solutionOf(page) });
}

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	await page.clock.install();
});

test('a Daily Level earns Points, and the ranking shows them with what they come from', async ({
	page
}) => {
	const nickname = newNickname();
	await signIn(page);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	await expect(ownRow(card(page))).toBeHidden();

	await finishToday(page, { mistakes: 1 });
	await expect(finishScreen(page)).toContainText('3 Points for the Monthly Ranking');
	await press(page, 'Home');
	await expect(ownRow(card(page))).toHaveText(
		new RegExp(`^\\d+ ${nickname}\\s+1\\s+3 Points\\s*$`)
	);
	await expect(card(page)).toContainText(/You are \d+(st|nd|rd|th) of \d+ players?\./);
	expect(await card(page).getByRole('listitem').count()).toBeLessThanOrEqual(4);

	await press(page, 'See all');
	await expect(page).toHaveURL(/\/ranking$/);
	await expect(ownRow(month(page))).toHaveText(
		new RegExp(`^\\d+ ${nickname}\\s+1\\s+3 Points\\s*1 game, 100% won, 1-day streak\\s*$`)
	);
	await expect(month(page)).toContainText(/Ends in (\d+ days|([0-4]?\d h )?\d+ min)/);
	await expect(page.getByRole('button', { name: 'Home' })).toBeInViewport({ ratio: 1 });
	await press(page, 'Home');
	await expect(card(page)).toBeVisible();
});

test('the ranking of last month is final', async ({ page }) => {
	await page.goto('/ranking');
	const now = await month(page).getByRole('heading').textContent();
	await press(page, 'Last month');
	await expect(month(page)).toContainText('This one is final');
	await expect(month(page).getByRole('heading')).not.toHaveText(now!);
	await press(page, 'This month');
	await expect(month(page).getByRole('heading')).toHaveText(now!);
});

test('visitors can look, and what they played counts after signing in', async ({
	page,
	browser
}) => {
	// Somebody who has played on another device before
	const [name, nickname] = [newName(), newNickname()];
	const other = await (await browser.newContext()).newPage();
	await signIn(other, name);
	await pick(other, nickname);
	await expect(accountButton(other)).toContainText(nickname);

	await finishToday(page);
	await expect(finishScreen(page)).not.toContainText('for the Monthly Ranking');
	await page.goto('/ranking');
	await expect(month(page)).toContainText(/\d+ players?|Nobody has Points/);
	await expect(ownRow(month(page))).toBeHidden();
	await expect(month(page)).toContainText('Sign in to earn Points with Daily Levels.');

	await press(page, 'Sign in');
	await page.getByLabel('Test player').fill(name);
	await press(page, 'Test player');
	await expect(ownRow(month(page))).toContainText(new RegExp(`${nickname}\\s+1\\s+4 Points`));
	await expect(month(page)).not.toContainText('Sign in');
});

test('a Result that does not count earns no Points', async ({ page }) => {
	await signUp(page);
	await page.clock.pauseAt(Date.now() + 60_000);
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await start(page).click();
	await page.clock.runFor(1000);
	await expect(emptyCells(page)).not.toHaveCount(0);
	// Too fast
	await solve(page, { solution: await solutionOf(page) }).catch(() => {});
	await page.clock.resume();
	await expect(finishScreen(page)).toContainText('nobody can be that fast');
	await expect(finishScreen(page)).not.toContainText('for the Monthly Ranking');
	await press(page, 'Home');
	await expect(card(page)).toContainText(/\d+ players?|Nobody has Points/);
	await expect(ownRow(card(page))).toBeHidden();
});

test('hidden players see their own row, which nobody else does', async ({ page }) => {
	await signUp(page);
	await finishToday(page);
	await expect(finishScreen(page)).toContainText('4 Points for the Monthly Ranking');
	await page.goto('/ranking');
	await expect(ownRow(month(page))).toContainText('Only visible to you');
	await expect(month(page)).toContainText(/You would be \d+(st|nd|rd|th)\./);

	const nickname = newNickname();
	await press(page, 'Pick a Nickname');
	await pick(page, nickname);
	await expect(ownRow(month(page))).toContainText(nickname);
	await expect(month(page)).toContainText(/You are \d+(st|nd|rd|th) of/);
});

test('without a connection the ranking says so, and comes back by itself', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await page.context().setOffline(true);
	await page.goto('/ranking');
	const note = page.getByRole('note');
	await expect(note).toContainText('The Monthly Ranking cannot be reached right now.');
	await page.goto('/');
	await expect(page.getByRole('heading', { name: "Today's Levels" })).toBeVisible();
	await expect(card(page)).toBeHidden();
	await page.goto('/ranking');
	await expect(note).toBeVisible();

	await page.context().setOffline(false);
	await page.clock.fastForward(20_000);
	await expect(month(page)).toBeVisible();
	await expect(note).toBeHidden();
});

test('the page keeps what it has when the connection goes away', async ({ page }) => {
	await page.goto('/ranking');
	await expect(month(page)).toBeVisible();
	await page.context().setOffline(true);
	await page.clock.fastForward(HOUR);
	// Coming back to the page asks again
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(page.getByRole('note')).toContainText('this may be out of date');
	await expect(month(page)).toBeVisible();
});

test('nothing moves for players who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const moved = await watchMovement(page);
	await page.goto('/');
	await press(page, 'See all');
	await expect(month(page)).toBeVisible();
	await press(page, 'Last month');
	await press(page, 'Home');
	await expect(card(page)).toBeVisible();
	expect(await moved()).toEqual([]);
});
