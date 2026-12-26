import { expect, test, type Page } from '@playwright/test';
import {
	cells,
	emptyCells,
	finishGame,
	finishScreen,
	hideTab,
	knowsTutorial,
	paused,
	press,
	showTab,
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
		.locator('> div')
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

test('snow builds up on a board from nothing, with every number of the player', async ({
	page
}) => {
	await picks(page, 'christmas');
	await page.goto('/');
	await startGame(page);
	const nothing = await hidden(page, 'board');
	expect(nothing).toBeGreaterThan(15);
	await emptyCells(page).first().click();
	const left = await emptyCells(page).count();
	for (const number of ['1', '2', '3', '4']) await page.keyboard.press(number);
	// A wrong number adds nothing, and the last one stays when it is wrong
	await expect(emptyCells(page)).toHaveCount(left - 1);
	await expect.poll(() => hidden(page, 'board')).toBeLessThan(nothing - 1);
	await finishGame(page);
	await expect.poll(() => hidden(page, 'board')).toBe(0);
});

test('snow builds up at the bottom for as long as it falls, on every page', async ({ page }) => {
	await openOn(page, '2026-12-24');
	const nothing = await hidden(page, 'screen');
	expect(nothing).toBeGreaterThan(30);
	await expect.poll(() => hidden(page, 'screen')).toBeLessThan(nothing - 0.5);

	await page.clock.fastForward(60_000);
	await startGame(page);
	await expect.poll(() => isFalling(page)).toBe(true);
	const half = await hidden(page, 'screen');
	expect(half).toBeLessThan(20);
	expect(half).toBeGreaterThan(5);

	await press(page, 'Pause');
	await expect.poll(() => isFalling(page)).toBe(false);
	const before = await hidden(page, 'screen');
	await page.waitForTimeout(500);
	expect(await hidden(page, 'screen')).toBeCloseTo(before, 1);
});

test('nothing lies there when a player comes back to the game', async ({ page }) => {
	await openOn(page, '2026-12-24');
	await page.clock.fastForward(60_000);
	await startGame(page);
	await expect.poll(() => hidden(page, 'screen')).toBeLessThan(20);
	await hideTab(page);
	await showTab(page);
	await expect.poll(() => hidden(page, 'screen')).toBeGreaterThan(30);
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
