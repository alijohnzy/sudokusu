import { expect, test, type Locator, type Page } from '@playwright/test';

const cells = (page: Page) => page.locator('[data-cell]');
const emptyCell = (page: Page) => cells(page).filter({ has: page.locator('[data-fixed="false"]') });

async function startGame(page: Page, { tutorial = false } = {}) {
	if (!tutorial) {
		await page.addInitScript(() => localStorage.setItem('tutorial-completed', 'true'));
	}
	await page.goto('/');
	await page.getByRole('button', { name: '4×4 - Easy' }).click();
	await expect(page.locator('h1')).toBeHidden();
	await expect(cells(page)).toHaveCount(16);
}

async function expectHighlighted(page: Page, target: Locator) {
	const highlight = page.locator('.animate-pulse');
	// The highlight animates to its target, so wait for it to settle
	await expect(async () => {
		const [actual, expected] = [await highlight.boundingBox(), await target.boundingBox()];
		for (const key of ['x', 'y', 'width', 'height'] as const) {
			expect(actual![key]).toBeCloseTo(expected![key], 0);
		}
	}).toPass({ timeout: 3000 });
}

test('tutorial highlights an empty cell, the number pad and the guess button', async ({ page }) => {
	await startGame(page, { tutorial: true });
	const next = page.getByRole('button', { name: 'Next' });

	await next.click();
	await next.click();
	await expect(page.getByRole('heading', { name: 'Select a Cell' })).toBeVisible();
	await expectHighlighted(page, emptyCell(page).first());

	await next.click();
	await expect(page.getByRole('heading', { name: 'Enter Numbers' })).toBeVisible();
	await expectHighlighted(page, page.locator('[data-area="number-pad"]'));

	await next.click();
	await expect(page.getByRole('heading', { name: 'Taking Notes' })).toBeVisible();
	await expectHighlighted(page, page.locator('[data-tutorial="guess-mode"]'));
});

test('clicking a cell focuses the grid and keeps keyboard input working', async ({ page }) => {
	await startGame(page);
	const cell = emptyCell(page).first();
	const position = await cell.getAttribute('data-cell');
	const input = page.locator(`[data-cell="${position}"] input`);

	await input.click();
	await expect(page.locator('[role="button"]', { has: cells(page) })).toBeFocused();

	await page.keyboard.press('1');
	await expect(input).toHaveValue('1');
});
