import { expect, test, type Page } from '@playwright/test';
import {
	board,
	emptyCells,
	knowsTutorial,
	LINK,
	paused,
	start,
	startGame,
	startPage
} from './player';

const hints = (page: Page) => page.getByRole('gridcell', { name: 'only one number fits' });
const placesOf = (cells: ReturnType<typeof hints>) =>
	cells.evaluateAll((cells) => cells.map((cell) => (cell as HTMLElement).dataset.cell));

/** From here on, time only passes when a test moves it. */
async function stopTime(page: Page) {
	await page.clock.install({ time: new Date('2026-12-23T12:00:00Z') });
	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
	await page.clock.pauseAt(new Date('2026-12-23T13:00:00Z'));
}

/** The cells for which the number pad offers a single number */
async function withOneKey(page: Page) {
	const places: string[] = [];
	for (const place of await placesOf(emptyCells(page))) {
		await page.locator(`[data-cell="${place}"]`).click();
		if ((await page.locator('[data-numpad]:enabled').count()) === 1) places.push(place!);
	}
	return places;
}

test('after 10 seconds without a move, the first cell where only one number fits blinks', async ({
	page
}) => {
	await knowsTutorial(page);
	await stopTime(page);
	await page.goto(LINK);
	await start(page).click();
	await expect(emptyCells(page)).not.toHaveCount(0);
	const expected = await withOneKey(page);
	expect(expected.length).toBeGreaterThan(1);
	expect(expected.length).toBeLessThan(await emptyCells(page).count());

	await page.clock.runFor(9000);
	await expect(hints(page)).toHaveCount(0);
	await page.clock.runFor(1200);
	expect(await placesOf(hints(page))).toEqual([expected[0]]);
	await expect(page.locator('.hint')).toHaveCount(1);

	// The next tap or key ends it, and the time starts again
	await page.locator('[data-cell]').first().click();
	await expect(hints(page)).toHaveCount(0);
	await page.clock.runFor(9000);
	await page.keyboard.press('ArrowRight');
	await page.clock.runFor(9000);
	await expect(hints(page)).toHaveCount(0);
	await page.clock.runFor(1200);
	expect(await placesOf(hints(page))).toEqual([expected[0]]);

	await page.getByRole('button', { name: 'Pencil Marks' }).click();
	await expect(hints(page)).toHaveCount(0);
	await page.clock.runFor(10_200);
	await expect(hints(page)).toHaveCount(1);

	// Once it is filled, it is the turn of another one
	await page.getByRole('button', { name: 'Pencil Marks' }).click();
	await page.locator(`[data-cell="${expected[0]}"]`).click();
	await page.locator('[data-numpad]:enabled').click();
	const [next] = await withOneKey(page);
	await page.clock.runFor(10_200);
	expect(await placesOf(hints(page))).toEqual([next]);
	expect(next).not.toBe(expected[0]);

	// Nobody gets help while the clock is stopped
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(paused(page)).toBeVisible();
	await expect(hints(page)).toHaveCount(0);
	await expect(page.locator('.hint')).toHaveCount(0);
	expect(await board(page)).toMatch(/^\|+$/);
});

test('nothing blinks behind the tutorial', async ({ page }) => {
	await stopTime(page);
	await startGame(page);
	await expect(page.getByRole('heading', { name: 'Welcome to Sudoku!' })).toBeVisible();
	await page.clock.runFor(15_000);
	await expect(hints(page)).toHaveCount(0);

	await page.getByRole('button', { name: 'Skip' }).click();
	await page.clock.runFor(9000);
	await expect(hints(page)).toHaveCount(0);
	await page.clock.runFor(1200);
	await expect(hints(page)).not.toHaveCount(0);
});
