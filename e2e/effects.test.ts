import { expect, test, type Page } from '@playwright/test';
import {
	cells,
	finishGame,
	finishScreen,
	knowsTutorial,
	paused,
	press,
	startGame,
	startPage,
	watchMovement
} from './player';

const flakes = (page: Page) => page.locator('[data-weather] > span');
const heap = (page: Page, place: 'board' | 'screen') => page.locator(`[data-heap="${place}"]`);
const isFalling = (page: Page) =>
	flakes(page)
		.first()
		.evaluate((flake) => flake.getAnimations().every(({ playState }) => playState === 'running'));
/** How much of the snow is still out of sight, in pixels */
const hidden = (page: Page, place: 'board' | 'screen') =>
	heap(page, place)
		.locator('svg')
		.evaluate((snow) => new DOMMatrix(getComputedStyle(snow).transform).f);

const openOn = async (page: Page, day: string) => {
	await page.clock.install({ time: `${day}T12:00:00` });
	await page.goto('/');
	await expect(startPage(page)).toBeVisible();
};
const picks = (page: Page, symbols: string) =>
	page.addInitScript((symbols) => localStorage.setItem('symbols', symbols), symbols);

test.beforeEach(({ page }) => knowsTutorial(page));

test('it snows behind the menus and every board in winter', async ({ page }) => {
	await openOn(page, '2027-01-31');
	await expect(flakes(page)).not.toHaveCount(0);
	expect(await isFalling(page)).toBe(true);
	await expect(heap(page, 'screen')).toBeAttached();

	await startGame(page);
	await expect(cells(page)).toHaveCount(16);
	await expect.poll(() => isFalling(page)).toBe(true);
	await expect(heap(page, 'screen')).toBeAttached();
	await expect(heap(page, 'board')).toBeAttached();
});

test('leaves fall behind Halloween pictures in winter too', async ({ page }) => {
	await openOn(page, '2026-12-01');
	const snowflake = await flakes(page).first().innerHTML();
	await picks(page, 'halloween');
	await page.reload();
	await startGame(page);
	await expect(flakes(page)).not.toHaveCount(0);
	expect(await flakes(page).first().innerHTML()).not.toBe(snowflake);
});

test('it does not snow in summer, except behind Christmas pictures', async ({ page }) => {
	await picks(page, 'christmas');
	await openOn(page, '2027-02-01');
	await expect(page.locator('[data-weather]')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Stop the snow' })).toBeHidden();
	await startGame(page);
	await expect(flakes(page)).not.toHaveCount(0);
});

test('nothing falls behind numbers in summer', async ({ page }) => {
	await openOn(page, '2027-02-01');
	await startGame(page);
	await expect(cells(page)).toHaveCount(16);
	await expect(page.locator('[data-weather], [data-heap]')).toHaveCount(0);
});

test('snow gathers while the board gets fuller, and stops with the clock', async ({ page }) => {
	await picks(page, 'christmas');
	await page.goto('/');
	await startGame(page);
	await expect.poll(() => isFalling(page)).toBe(true);
	expect(await hidden(page, 'board')).toBeGreaterThan(5);
	expect(await hidden(page, 'screen')).toBeGreaterThan(10);

	await press(page, 'Pause');
	await expect.poll(() => isFalling(page)).toBe(false);
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	await expect.poll(() => isFalling(page)).toBe(true);

	await finishGame(page);
	await expect.poll(() => hidden(page, 'board')).toBe(0);
	await expect.poll(() => hidden(page, 'screen')).toBe(0);
});

test('a player can turn the effects off, on the start page and in a game', async ({ page }) => {
	await picks(page, 'halloween');
	await openOn(page, '2026-12-01');
	await press(page, 'Stop the snow');
	await expect(page.locator('[data-weather]')).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('button', { name: 'Let it snow' })).toBeVisible();
	await expect(page.locator('[data-weather]')).toHaveCount(0);

	await startGame(page);
	await expect(cells(page)).toHaveCount(16);
	await expect(heap(page, 'board')).toHaveCount(0);
	await press(page, 'Pause');
	await paused(page).getByRole('button', { name: 'Effects off' }).click();
	await expect(flakes(page)).not.toHaveCount(0);
	await expect(heap(page, 'board')).toBeAttached();
	await paused(page).getByRole('button', { name: 'Effects on' }).click();
	await expect(page.locator('[data-weather], [data-heap]')).toHaveCount(0);
});

test('snow lies still for players who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const moved = await watchMovement(page);
	await picks(page, 'christmas');
	await openOn(page, '2026-12-24');
	await expect(heap(page, 'screen')).toBeAttached();
	await expect(flakes(page).first()).toBeHidden();
	await startGame(page);
	await expect(heap(page, 'board')).toBeAttached();
	await expect(flakes(page).first()).toBeHidden();
	await finishGame(page);
	await expect(finishScreen(page)).toBeVisible();
	expect(await moved()).toEqual([]);
});
