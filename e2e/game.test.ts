import { expect, test, type Locator, type Page } from '@playwright/test';
import { cells, emptyCells, knowsTutorial, LINK, startGame, startLevel } from './player';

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

	// A correct number takes its Pencil Marks away in the whole row, also outside the box
	const marks = page.locator('[data-cell="4-1"] .guess');
	await select('4-1');
	await guessMode.click();
	await key(2).click();
	await key(4).click();
	await expect(marks).toHaveText(['2', '4']);
	await guessMode.click();
	await select('2-1');
	await key(2).click();
	await expect(marks).toHaveText(['4']);
	await select('4-1');
	await expect.poll(offered).toEqual([1, 4]);

	// One that a keyboard writes anyway can be removed here too
	await page.keyboard.press('c');
	await page.keyboard.press('2');
	await expect.poll(offered).toEqual([1, 2, 4]);
	await key(2).click();
	await expect.poll(offered).toEqual([1, 4]);
});

test.describe('with a finger', () => {
	test.use({ hasTouch: true });

	test('only two quick taps on the same cell change to Pencil Marks and back', async ({ page }) => {
		await knowsTutorial(page);
		await page.goto(LINK);
		await startLevel(page);
		const pencil = page.locator('[data-tutorial="guess-mode"]');
		const cell = (await page.locator('[data-cell="1-1"]').boundingBox())!;
		const border = cell.x + cell.width;
		const tap = (x: number) => page.touchscreen.tap(x, cell.y + cell.height / 2);

		// Close together, but on two cells. A phone calls this a double tap, even for cells far apart.
		await tap(border - 6);
		await tap(border + 6);
		await expect(page.locator('[data-cell="2-1"]')).toHaveAttribute('aria-selected', 'true');
		await expect(pencil).toHaveAttribute('aria-pressed', 'false');

		// The second of them can be the first tap on its cell
		await tap(border + 6);
		await expect(pencil).toHaveAttribute('aria-pressed', 'true');
		await tap(border - 6);
		await tap(border - 6);
		await expect(pencil).toHaveAttribute('aria-pressed', 'false');

		// A number in between also starts anew
		await tap(border + 6);
		await page.locator('[data-numpad="2"]').tap();
		await tap(border + 6);
		await expect(pencil).toHaveAttribute('aria-pressed', 'false');

		// Two slow taps are not a double tap
		await page.waitForTimeout(600);
		await tap(border + 6);
		await page.waitForTimeout(600);
		await tap(border + 6);
		await expect(pencil).toHaveAttribute('aria-pressed', 'false');
	});
});

test('no background shows between the cells', async ({ page }) => {
	await page.goto('/');
	await startGame(page, 9);
	for (const width of [360, 375, 390, 393, 412]) {
		await page.setViewportSize({ width, height: 844 });
		const gaps = await cells(page).evaluateAll((all) => {
			const places = all.map((cell) => cell.getBoundingClientRect());
			// The next row begins exactly where a cell ends. Browsers count in 1/64 of a pixel.
			return places.slice(9).filter(({ top }, i) => top - places[i].bottom > 0.01).length;
		});
		expect(gaps, `${width} px wide`).toBe(0);
	}
});
