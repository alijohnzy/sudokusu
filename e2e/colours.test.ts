import { expect, test, type Locator, type Page } from '@playwright/test';

/** The colour behind an element, as [red, green, blue]. */
const background = (locator: Locator) =>
	locator.evaluate((element) => {
		const canvas = document.createElement('canvas').getContext('2d')!;
		const behind: Element[] = [];
		for (let e: Element | null = element; e; e = e.parentElement) behind.unshift(e);
		for (const e of behind) {
			canvas.fillStyle = getComputedStyle(e).backgroundColor;
			canvas.fillRect(0, 0, 1, 1);
		}
		return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)];
	});

async function expectColours(page: Page, colours: 'light' | 'dark') {
	for (const text of [page.getByText(/^Time: /), page.getByRole('heading').first()]) {
		await expect
			.poll(async () => ((await background(text))[0] < 128 ? 'dark' : 'light'))
			.toBe(colours);
	}
}

async function openPauseMenu(page: Page) {
	await page.getByRole('button', { name: '4×4 - Easy' }).click();
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Game Paused' })).toBeVisible();
}

test.beforeEach(({ page }) =>
	page.addInitScript(() => localStorage.setItem('tutorial-completed', 'true'))
);

test('the dark mode button changes the colours, also after reopening', async ({ page }) => {
	await page.goto('/');
	await openPauseMenu(page);
	await expectColours(page, 'light');

	await page.getByRole('button', { name: 'Light' }).click();
	await expectColours(page, 'dark');

	await page.reload();
	await expectColours(page, 'dark');
});

test('without a choice the game follows the device', async ({ page }) => {
	// Saved by older versions, whose button never changed the colours
	await page.addInitScript(() => localStorage.setItem('sudoku-dark-mode', 'false'));
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/');
	await expectColours(page, 'dark');

	await page.emulateMedia({ colorScheme: 'light' });
	await expectColours(page, 'light');
});
