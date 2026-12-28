import { expect, test, type Page } from '@playwright/test';
import {
	offered,
	board,
	emptyCells,
	finishGame,
	finishScreen,
	knowsTutorial,
	paused,
	startGame,
	startPage,
	unfinishedGame
} from './player';

const time = (page: Page, text: string) => page.getByText(`Time: ${text}`, { exact: true });

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	await page.goto('/');
});

test('someone new picks a Size and plays', async ({ page }) => {
	await expect(startPage(page)).toBeVisible();
	await expect(unfinishedGame(page)).toBeHidden();
	const sizes = page.getByRole('button', { name: /^\d×\d$/ });
	await expect(sizes).toHaveText(['2×2', '4×4', '6×6', '8×8', '9×9']);

	await startGame(page, 6);
	await expect(startPage(page)).toBeHidden();
	await expect(time(page, '0:01')).toBeVisible();
});

test('an unfinished game waits on the start page', async ({ page }) => {
	await startGame(page);
	await emptyCells(page).first().click();
	await page.keyboard.press('c');
	await page.keyboard.press((await offered(page))[0]);
	const before = await board(page);
	await expect(time(page, '0:01')).toBeVisible();
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await paused(page).getByRole('button', { name: 'Home' }).click();

	await expect(startPage(page)).toBeVisible();
	await expect(unfinishedGame(page)).toContainText('4×4');
	await expect(unfinishedGame(page)).toContainText('0:01');

	await unfinishedGame(page).click();
	await expect.poll(() => board(page)).toBe(before);
	await expect(paused(page)).toBeHidden();
	await expect(time(page, '0:02')).toBeVisible();
});

test('the Back button of the browser leads to the start page and pauses', async ({ page }) => {
	await startGame(page);
	await expect(time(page, '0:01')).toBeVisible();

	await page.goBack();
	await expect(unfinishedGame(page)).toContainText('0:01');
	await page.waitForTimeout(1200);

	await page.goForward();
	await expect(paused(page)).toBeVisible();
	await expect(time(page, '0:01')).toBeVisible();
	expect(await board(page)).toMatch(/^\|+$/);
});

test('reopening the game while playing shows the paused board', async ({ page }) => {
	await startGame(page);
	const before = await board(page);
	await expect(time(page, '0:01')).toBeVisible();

	await page.reload();
	await expect(paused(page)).toBeVisible();
	expect(await board(page)).toMatch(/^\|+$/);
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	await expect.poll(() => board(page)).toBe(before);
});

test('a finished game keeps its finish screen but does not wait on the start page', async ({
	page
}) => {
	await startGame(page, 2);
	await expect(time(page, '0:01')).toBeVisible();
	await finishGame(page);
	await expect(finishScreen(page)).toBeVisible();

	await page.reload();
	await expect(finishScreen(page)).toBeVisible();
	await finishScreen(page).getByRole('button', { name: 'Home' }).click();
	await expect(startPage(page)).toBeVisible();
	await expect(unfinishedGame(page)).toBeHidden();
});

test('without a game, the address of the board opens the start page', async ({ page }) => {
	await page.goto('/play');
	await expect(startPage(page)).toBeVisible();
	await expect(page).toHaveURL('/');
});

test('without a backend nothing online shows', async ({ page }) => {
	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Sign in' })).toBeHidden();
	await expect(page.getByText("Today's Levels")).toBeHidden();
	await expect(page.getByText('Monthly Ranking')).toBeHidden();
	for (const address of ['/daily/2026-12-24/4x4', '/ranking', '/player-level']) {
		await page.goto(address);
		await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
	}
});
