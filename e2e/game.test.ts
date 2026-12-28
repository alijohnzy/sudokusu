import { expect, test, type Locator } from '@playwright/test';
import { cells, emptyCells, knowsTutorial, LINK, offered, startGame, startLevel } from './player';

test('clicking a cell focuses the grid and keeps keyboard input working', async ({ page }) => {
	await knowsTutorial(page);
	await page.goto('/');
	await startGame(page);
	const position = await emptyCells(page).first().getAttribute('data-cell');
	const cell = page.locator(`[data-cell="${position}"]`);

	await cell.click();
	await expect(page.getByRole('grid')).toBeFocused();

	const [number] = await offered(page);
	await page.keyboard.press(number);
	await expect(cell).toHaveText(number);
});

test('the keys and a keyboard enter only what fits in the row, column and box', async ({
	page
}) => {
	await knowsTutorial(page);
	await page.goto(LINK);
	await startLevel(page);
	const key = (number: number) => page.locator(`[data-numpad="${number}"]`);
	const guessMode = page.getByRole('button', { name: 'Pencil Marks' });
	const select = (position: string) => page.locator(`[data-cell="${position}"]`).click();

	// Its row has a 3, its column a 1 and a 3, and its box a 1
	await select('1-1');
	await expect.poll(() => offered(page)).toEqual(['2', '4']);
	for (const number of ['1', '3']) await page.keyboard.press(number);
	await expect(page.locator('[data-cell="1-1"]')).toHaveAttribute('data-empty');
	await expect(page.getByText('Mistakes: 0')).toBeVisible();

	// A Mistake in the same row takes nothing away
	await page.keyboard.press('2');
	await expect(page.getByText('Mistakes: 1')).toBeVisible();
	await select('2-1');
	await expect.poll(() => offered(page)).toEqual(['2']);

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
	await expect.poll(() => offered(page)).toEqual(['1', '4']);
});

test('the keys show the Pencil Marks of the selected cell', async ({ page }) => {
	await knowsTutorial(page);
	await page.goto(LINK);
	await startLevel(page);
	const noted = () =>
		page
			.locator('[data-numpad][data-marked]')
			.evaluateAll((keys) => keys.map((key) => (key as HTMLElement).dataset.numpad));
	const select = (position: string) => page.locator(`[data-cell="${position}"]`).click();

	await select('4-1');
	await page.keyboard.press('c');
	for (const number of ['1', '2', '3', '4']) await page.keyboard.press(number);
	await expect.poll(noted).toEqual(['1', '2', '4']);
	await page.keyboard.press('1');
	await expect.poll(noted).toEqual(['2', '4']);
	await select('1-1');
	await expect.poll(noted).toEqual([]);

	// Also while the player enters numbers, and never while the clock stands still
	await page.keyboard.press('c');
	await select('4-1');
	await expect.poll(noted).toEqual(['2', '4']);
	await page.keyboard.press(' ');
	await expect.poll(noted).toEqual([]);
	await page.keyboard.press(' ');
	await page.keyboard.press('4');
	await expect.poll(noted).toEqual([]);
});

test('a keyboard goes on after a click on a key or a window, and shortcuts enter nothing', async ({
	page
}) => {
	await knowsTutorial(page);
	await page.goto(LINK);
	await startLevel(page);
	const cell = page.locator('[data-cell="4-1"]');
	const pencil = page.getByRole('button', { name: 'Pencil Marks' });
	const marks = cell.locator('.guess');

	await cell.click();
	for (const shortcut of ['Control+2', 'Control+c', 'Alt+4', 'Meta+1'])
		await page.keyboard.press(shortcut);
	await expect(cell).toHaveAttribute('data-empty');
	await expect(page.getByText('Mistakes: 0')).toBeVisible();
	await expect(pencil).toHaveAttribute('aria-pressed', 'false');

	await pencil.click();
	await page.keyboard.press('1');
	await page.locator('[data-numpad="2"]').click();
	await page.keyboard.press('4');
	await expect(marks).toHaveText(['1', '2', '4']);

	// The space bar pauses, and does not press the last key again
	const paused = page.getByRole('dialog', { name: 'Game Paused' });
	await page.keyboard.press(' ');
	await expect(paused).toBeVisible();
	await paused.getByRole('button', { name: 'Resume' }).click();
	await expect(marks).toHaveText(['1', '2', '4']);
	await page.keyboard.press('1');
	await expect(marks).toHaveText(['2', '4']);

	// Somebody without a mouse can still press a button
	await page.getByRole('button', { name: 'Pause', exact: true }).focus();
	await page.keyboard.press(' ');
	await expect(paused).toBeVisible();
});

test.describe('with a finger', () => {
	test.use({ hasTouch: true });

	test('only two quick taps on the same cell change to Pencil Marks and back', async ({ page }) => {
		await knowsTutorial(page);
		await page.goto(LINK);
		await startLevel(page);
		const pencil = page.getByRole('button', { name: 'Pencil Marks' });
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
	const phones = [360, 375, 390, 393, 412].map((width) => ({ width, height: 844 }));
	const computers = [
		{ width: 1229, height: 1347 },
		{ width: 1366, height: 653 }
	];
	for (const viewport of [...phones, ...computers]) {
		await page.setViewportSize(viewport);
		const gaps = await cells(page).evaluateAll((all) => {
			const places = all.map((cell) => cell.getBoundingClientRect());
			// The next row begins exactly where a cell ends. Browsers count in 1/64 of a pixel.
			return places.slice(9).filter(({ top }, i) => top - places[i].bottom > 0.01).length;
		});
		expect(gaps, `${viewport.width} px wide`).toBe(0);
	}
});

test('the board and the keys grow with the window, and nobody has to scroll', async ({ page }) => {
	await page.goto('/');
	await startGame(page, 9);
	const key = page.locator('[data-numpad="1"]');
	const widthOf = async (part: Locator) => (await part.boundingBox())!.width;
	for (const [width, height, board, isBeside] of [
		[412, 860, 380, false],
		[1229, 1347, 690, false],
		[820, 1180, 600, false],
		[1920, 950, 900, true],
		[1280, 680, 630, true]
	] as const) {
		await page.setViewportSize({ width, height });
		const name = `${width}×${height}`;
		expect(await widthOf(page.getByRole('grid')), name).toBeGreaterThanOrEqual(board);
		expect(await widthOf(key), name).toBeGreaterThan(board / 7);
		const [grid, first] = [await page.getByRole('grid').boundingBox(), await key.boundingBox()];
		expect(first!.x > grid!.x + grid!.width, name).toBe(isBeside);
		const over = await page.evaluate(() => {
			const { scrollWidth, scrollHeight } = document.documentElement;
			return [scrollWidth - innerWidth, scrollHeight - innerHeight];
		});
		expect(Math.max(...over), name).toBeLessThanOrEqual(0);
	}
});
