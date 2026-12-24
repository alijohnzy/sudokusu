import { expect, test, type Page } from '@playwright/test';
import {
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

const NOON = new Date('2026-12-23T12:00:00Z');
const LATER = new Date('2026-12-23T13:00:00Z');

const clock = (page: Page) => page.getByText(/^Time: /);

/** What the browser tells the page when the player switches to another tab or app. */
async function switchToAnotherApp(page: Page) {
	await page.evaluate(() => {
		Object.defineProperty(document, 'hidden', { value: true });
		Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
		document.dispatchEvent(new Event('visibilitychange'));
	});
}

/** Starts a game. From here on, time only passes when a test moves it. */
async function startTimedGame(page: Page) {
	await knowsTutorial(page);
	await page.clock.install({ time: NOON });
	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
	await page.clock.pauseAt(LATER);
	await startGame(page);
}

const resume = (page: Page) => paused(page).getByRole('button', { name: 'Resume' }).click();

/** An empty board */
const HIDDEN = /^\|+$/;

test('the clock shows real time, also when the page is slow', async ({ page }) => {
	await startTimedGame(page);
	await expect(clock(page)).toHaveText('Time: 0:00');

	// Fires every timer once, as if the page was busy for 5 seconds
	await page.clock.fastForward(5000);
	await expect(clock(page)).toHaveText('Time: 0:05');

	await page.clock.runFor(3000);
	await expect(clock(page)).toHaveText('Time: 0:08');
});

test('a long game loses no time to rounding', async ({ page }) => {
	await startTimedGame(page);
	// Real timers are never exactly on time: here every 100 ms takes 100.45
	await page.evaluate(() => {
		const now = performance.now.bind(performance);
		const start = now();
		performance.now = () => start + (now() - start) * 1.0045;
	});

	for (let i = 0; i < 5; i++) {
		await page.clock.runFor(50_000);
		await page.locator('[data-cell]').first().click();
	}
	await expect(clock(page)).toHaveText('Time: 4:11');
});

test('the game pauses after a minute without input', async ({ page }) => {
	await startTimedGame(page);

	await page.clock.runFor(50_000);
	await page.locator('[data-cell]').first().click();
	await page.clock.runFor(50_000);
	await expect(clock(page)).toHaveText('Time: 1:40');
	await expect(paused(page)).toBeHidden();

	await page.clock.runFor(20_000);
	await expect(paused(page)).toBeVisible();
	await expect(clock(page)).toHaveText('Time: 1:50');
});

test('changing the date of the device changes nothing', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(3000);

	await page.clock.setSystemTime(new Date('2027-01-01T12:00:00Z'));
	await page.clock.runFor(3000);
	await expect(clock(page)).toHaveText('Time: 0:06');

	await page.clock.setSystemTime(new Date('2020-01-01T12:00:00Z'));
	await page.clock.runFor(3000);
	await expect(clock(page)).toHaveText('Time: 0:09');
	await expect(paused(page)).toBeHidden();
});

test('the time a computer sleeps does not count', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(3000);

	await page.clock.fastForward('08:00:00');
	await expect(paused(page)).toBeVisible();
	await expect(clock(page)).toHaveText('Time: 0:03');
});

test('switching to another app pauses the game and saves the time at once', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(3900);

	await switchToAnotherApp(page);
	await expect(paused(page)).toBeVisible();
	await page.clock.runFor(30_000);
	await expect(clock(page)).toHaveText('Time: 0:03');

	await page.reload();
	await resume(page);
	await page.clock.runFor(100);
	await expect(clock(page)).toHaveText('Time: 0:04');
});

test('closing the game while playing loses no time', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(3900);

	await page.reload();
	await resume(page);
	await page.clock.runFor(100);
	await expect(clock(page)).toHaveText('Time: 0:04');
});

test('the board is hidden whenever the clock is stopped', async ({ page }) => {
	await startTimedGame(page);
	await page.getByRole('button', { name: '﹖' }).click();
	await emptyCells(page).first().click();
	await page.keyboard.press('1');
	const before = await board(page);
	expect(before.replaceAll('|', '')).toMatch(/^[1-4]{6,}$/);
	await page.clock.runFor(3000);

	await page.getByRole('button', { name: 'Pause' }).click();
	await expect(paused(page)).toBeVisible();
	expect(await board(page)).toMatch(HIDDEN);

	await page.reload();
	await expect(paused(page)).toBeVisible();
	expect(await board(page)).toMatch(HIDDEN);

	await resume(page);
	await expect.poll(() => board(page)).toBe(before);
});

async function winGame(page: Page) {
	await finishGame(page);
	await page.clock.runFor(2000);
	await expect(finishScreen(page)).toBeVisible();
}

const finishedTime = (page: Page) => page.getByText('Your Time').locator('+ p');

test('the clock stops with the last number and shows tenths', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(42_370);
	await winGame(page);
	await expect(finishedTime(page)).toHaveText(/^0:42\.3 New Record!$/);

	// The board still has the focus, but the clock must not start again
	await page.keyboard.press(' ');
	await page.clock.runFor(5000);
	await expect(finishedTime(page)).toHaveText(/^0:42\.3 /);

	await page.getByRole('button', { name: 'Home' }).click();
	await page.getByRole('button', { name: 'Statistics' }).click();
	const statistics = page.getByRole('dialog', { name: 'Statistics' });
	await statistics.getByRole('button', { name: '4×4' }).click();
	await expect(page.getByText('Best Time').locator('+ p')).toHaveText('0:42.3');
	await expect(page.getByText('Total Time').locator('+ p')).toHaveText('0:42');
});

test('a finished game cannot be continued', async ({ page }) => {
	await startTimedGame(page);
	await page.clock.runFor(3000);
	await winGame(page);

	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
	await expect(unfinishedGame(page)).toBeHidden();
});
