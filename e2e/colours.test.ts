import { expect, test, type Locator, type Page } from '@playwright/test';
import { background, barColour, knowsTutorial, paused, startGame, startPage } from './player';

/** Looks at the colours behind these texts. */
async function expectColours(colours: 'light' | 'dark', ...texts: Locator[]) {
	for (const text of texts) {
		await expect
			.poll(async () => ((await background(text))[0] < 128 ? 'dark' : 'light'))
			.toBe(colours);
	}
}

const clock = (page: Page) => page.getByText(/^Time: /);
const heading = (page: Page) => paused(page).getByRole('heading');

test.beforeEach(({ page }) => knowsTutorial(page));

test('the dark mode button changes the colours, also after reopening', async ({ page }) => {
	await page.goto('/');
	await startGame(page);
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expectColours('light', clock(page), heading(page));

	await page.getByRole('button', { name: 'Light' }).click();
	await expectColours('dark', clock(page), heading(page));

	await page.reload();
	await expectColours('dark', clock(page), heading(page));
	await page.goto('/');
	await expectColours('dark', startPage(page));
});

test('without a choice the game follows the device', async ({ page }) => {
	// Saved by older versions, whose button never changed the colours
	await page.addInitScript(() => localStorage.setItem('sudoku-dark-mode', 'false'));
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/');
	await expectColours('dark', startPage(page));

	await page.emulateMedia({ colorScheme: 'light' });
	await expectColours('light', startPage(page));
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`the bar above an installed game is like the page in ${colorScheme} mode`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme });
		const isLike = (locator: Locator) =>
			expect
				.poll(async () => [await barColour(page), await background(locator)].join(' = '))
				.toMatch(/^(.+) = \1$/);

		// Already before the game has loaded
		await page.route('**/_app/**', (route) => route.abort());
		await page.goto('/');
		await expectColours(colorScheme, page.locator('html'));
		await isLike(page.locator('html'));

		await page.unroute('**/_app/**');
		await page.goto('/');
		await isLike(startPage(page));
		await startGame(page);
		await page.getByRole('button', { name: 'Pencil Marks' }).click();
		const yellowOrBlue = await background(page.locator('html'));
		await expect.poll(() => barColour(page)).not.toEqual(yellowOrBlue);
		await isLike(clock(page));

		await page.getByRole('button', { name: 'Pause', exact: true }).click();
		await page.getByRole('button', { name: colorScheme === 'light' ? 'Light' : 'Dark' }).click();
		await expectColours(colorScheme === 'light' ? 'dark' : 'light', clock(page));
		await isLike(clock(page));

		await page.goBack();
		await expect(startPage(page)).toBeVisible();
		await isLike(startPage(page));
	});

	test(`selecting a cell tints its box in ${colorScheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		await page.goto('/');
		await startGame(page);
		const colours = async () => {
			const cells = await page.locator('[data-cell]').all();
			return Promise.all(
				cells.map(async (cell) => ({
					cell: (await cell.getAttribute('data-cell'))!,
					colour: (await background(cell)).join()
				}))
			);
		};

		const before = await colours();
		const selected = page.locator('[data-cell][data-empty]').last();
		const [x, y] = (await selected.getAttribute('data-cell'))!.split('-').map(Number);
		await selected.click();
		const box = before
			.map(({ cell }) => cell)
			.filter((cell) => {
				const [cellX, cellY] = cell.split('-').map(Number);
				return cellX > 2 === x > 2 && cellY > 2 === y > 2;
			});
		await expect
			.poll(async () => {
				const after = await colours();
				return after.filter(({ colour }, i) => colour !== before[i].colour).map(({ cell }) => cell);
			})
			.toEqual(box);
	});
}

test('the installed game names no colour for the bar below it', async ({ page }) => {
	// Chrome would use it in light and in dark mode, and cannot change it while the game is open
	const manifest = await (await page.request.get('/manifest.json')).json();
	expect(manifest).toHaveProperty('name', 'SudokuSu');
	expect(manifest).not.toHaveProperty('theme_color');
});
