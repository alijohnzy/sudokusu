import { expect, test, type Locator, type Page } from '@playwright/test';
import { emptyCells, knowsTutorial, LINK, startGame, startLevel } from './player';

async function expectHighlighted(page: Page, target: Locator) {
	const highlight = page.locator('[data-highlight]');
	// The highlight animates to its target, so wait for it to settle
	await expect(async () => {
		const [actual, expected] = [await highlight.boundingBox(), await target.boundingBox()];
		for (const key of ['x', 'y', 'width', 'height'] as const) {
			expect(actual![key]).toBeCloseTo(expected![key], 0);
		}
	}).toPass({ timeout: 3000 });
}

test('tutorial highlights an empty cell, the number pad and the guess button', async ({ page }) => {
	await page.goto('/');
	await startGame(page);
	const next = page.getByRole('button', { name: 'Next' });

	await next.click();
	await next.click();
	await expect(page.getByRole('heading', { name: 'Select a Cell' })).toBeVisible();
	await expectHighlighted(page, emptyCells(page).first());

	await next.click();
	await expect(page.getByRole('heading', { name: 'Enter Numbers' })).toBeVisible();
	await expectHighlighted(page, page.locator('[data-area="number-pad"]'));

	await next.click();
	await expect(page.getByRole('heading', { name: 'Taking Notes' })).toBeVisible();
	await expectHighlighted(page, page.locator('[data-tutorial="guess-mode"]'));
});

test('clicking a cell focuses the grid and keeps keyboard input working', async ({ page }) => {
	await knowsTutorial(page);
	await page.goto('/');
	await startGame(page);
	const position = await emptyCells(page).first().getAttribute('data-cell');
	const cell = page.locator(`[data-cell="${position}"]`);

	await cell.click();
	await expect(page.getByRole('grid')).toBeFocused();

	await page.keyboard.press('1');
	await expect(cell).toHaveText('1');
});

test('the number pad offers only what fits in the row, column and box', async ({ page }) => {
	await knowsTutorial(page);
	await page.goto(LINK);
	await startLevel(page);
	const key = (number: number) => page.locator(`[data-numpad="${number}"]`);
	const guessMode = page.locator('[data-tutorial="guess-mode"]');
	const offered = () =>
		page
			.locator('[data-numpad]:enabled')
			.evaluateAll((keys) => keys.map((key) => Number((key as HTMLElement).dataset.numpad)));
	const select = (position: string) => page.locator(`[data-cell="${position}"]`).click();

	// Its row has a 3, its column a 1 and a 3, and its box a 1
	await select('1-1');
	await expect.poll(offered).toEqual([2, 4]);

	// A Mistake in the same row takes nothing away
	await select('2-1');
	await expect.poll(offered).toEqual([2]);
	await page.keyboard.press('4');
	await select('1-1');
	await expect.poll(offered).toEqual([2, 4]);

	// A Pencil Mark can still be removed after its number was used in the row
	await select('4-1');
	await guessMode.click();
	await key(2).click();
	await guessMode.click();
	await select('2-1');
	await key(2).click();
	await select('4-1');
	await expect.poll(offered).toEqual([1, 4]);
	await guessMode.click();
	await expect.poll(offered).toEqual([1, 2, 4]);
	await key(2).click();
	await expect.poll(offered).toEqual([1, 4]);
});
