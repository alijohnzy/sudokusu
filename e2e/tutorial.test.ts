import { expect, test, type Page } from '@playwright/test';
import {
	board,
	emptyCells,
	knowsTutorial,
	paused,
	press,
	startGame,
	startPage,
	watchMovement
} from './player';

const tutorial = (page: Page) => page.getByRole('dialog', { name: 'How to play' });
const lesson = (page: Page) => tutorial(page).getByRole('heading');
const cell = (page: Page, place: string) => tutorial(page).locator(`[data-cell="${place}"]`);
const key = (page: Page, number: number) => tutorial(page).locator(`[data-numpad="${number}"]`);
const pencil = (page: Page) => tutorial(page).getByRole('button', { name: 'Pencil Marks' });
/** What it says about the task, which is green once the player has done it */
const said = (page: Page) => tutorial(page).getByRole('status');
const next = (page: Page) => tutorial(page).getByRole('button', { name: 'Next' }).click();
const statistics = (page: Page) =>
	page.evaluate(
		() =>
			new Promise((resolve) => {
				const opening = indexedDB.open('sudokusuDB');
				opening.onsuccess = () => {
					const store = opening.result.transaction('gameState').objectStore('gameState');
					const all = store.get('statistics');
					all.onsuccess = () => resolve(JSON.stringify(all.result ?? null));
				};
			})
	);

test('somebody new tries everything once, and then their first game starts', async ({ page }) => {
	await page.goto('/');
	await press(page, '4×4');
	await expect(lesson(page)).toHaveText('Each number once');

	await next(page);
	await expect(lesson(page)).toHaveText('Enter a number');
	await cell(page, '3-1').click();
	await expect(key(page, 4)).toBeDisabled();
	await key(page, 3).click();
	await expect(said(page)).toContainText('A correct number stays for good.');

	await next(page);
	await expect(cell(page, '4-1')).toHaveAttribute('aria-invalid', 'true');
	await cell(page, '4-1').click();
	await key(page, 4).click();
	await expect(said(page)).toContainText('the Mistake still counts');

	await next(page);
	await cell(page, '2-1').dblclick();
	await expect(pencil(page)).toHaveAttribute('aria-pressed', 'true');
	await key(page, 2).click();
	await expect(said(page)).toContainText('Note both.');
	await key(page, 3).click();
	await expect(said(page)).toContainText('They are never a Mistake.');

	await next(page);
	const marks = (place: string) => cell(page, place).locator('.guess');
	await expect(pencil(page)).toHaveAttribute('aria-pressed', 'false');
	await key(page, 3).click();
	await expect(marks('2-1')).toHaveText(['2']);
	await expect(marks('3-2')).toHaveText(['1']);
	await expect(marks('1-4')).toHaveText(['4']);
	await expect(marks('4-1')).toHaveText(['3', '4']);

	await next(page);
	await expect(tutorial(page).getByRole('gridcell', { name: /only one number fits/ })).toHaveCount(
		1
	);
	await cell(page, '3-1').click();
	await expect(tutorial(page).locator('[data-numpad]:enabled')).toHaveText('3');
	await key(page, 3).click();
	await expect(said(page)).toContainText('That is a Hint.');

	await next(page);
	await expect(emptyCells(page)).not.toHaveCount(0);
	await key(page, 2).click();
	await expect(said(page)).toContainText('five more for free');
	await expect(tutorial(page).locator('[data-empty]')).toHaveCount(0);

	await press(page, 'Done');
	await expect(tutorial(page)).toBeHidden();
	await expect(page.getByText('Time: 0:01')).toBeVisible();
	await expect(page.getByText('Mistakes: 0')).toBeVisible();
	await page.goto('/');
	await startGame(page);
	await expect(emptyCells(page)).not.toHaveCount(0);
	await expect(tutorial(page)).toBeHidden();
});

test('a running game waits behind it for as long as somebody reads, and nothing in it changes', async ({
	page
}) => {
	await knowsTutorial(page);
	await page.clock.install();
	await page.goto('/');
	await startGame(page);
	await page.clock.runFor(3000);
	const before = await board(page);
	await press(page, 'Pause');
	const time = await paused(page).getByText('Current Game:').textContent();
	const counted = await statistics(page);

	await press(page, 'Show Tutorial');
	await expect(paused(page)).toBeHidden();
	await next(page);
	await cell(page, '3-1').click();
	await key(page, 3).click();
	// Longer than a game waits for a tap
	await page.clock.runFor(120_000);
	await expect(lesson(page)).toHaveText('Enter a number');
	await expect(said(page)).toContainText('Right!');

	await press(page, 'Skip');
	await expect(paused(page).getByText('Current Game:')).toHaveText(time!);
	expect(await statistics(page)).toBe(counted);
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	await expect.poll(() => board(page)).toBe(before);
});

test('it also opens from the start page, and the buttons stay in the same place', async ({
	page
}) => {
	await page.setViewportSize({ width: 412, height: 840 });
	await knowsTutorial(page);
	await page.goto('/');
	await press(page, 'How to play');
	const button = tutorial(page).getByRole('button', { name: /^(Next|Done)$/ });
	const places = new Set<number>();
	for (let i = 0; i < 7; i++) {
		if (i) await next(page);
		await page.waitForTimeout(400);
		await expect(button).toBeInViewport({ ratio: 1 });
		places.add(Math.round((await button.boundingBox())!.y));
	}
	expect([...places]).toHaveLength(1);
	await press(page, 'Done');
	await expect(startPage(page)).toBeVisible();
});

test('nothing moves in it when the device reduces motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await knowsTutorial(page);
	const moved = await watchMovement(page);
	await page.goto('/');
	await press(page, 'How to play');
	await expect(lesson(page)).toBeVisible();
	await page.waitForTimeout(1500);
	for (let i = 0; i < 6; i++) await next(page);
	await key(page, 2).click();
	await expect(said(page)).toContainText('five more for free');
	expect(await moved()).toEqual([]);
});
