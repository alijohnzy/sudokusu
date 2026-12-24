import { expect, test, type Page } from '@playwright/test';

const news = (page: Page) => page.getByRole('dialog', { name: "What's new" });
const menu = (page: Page) => page.getByRole('dialog', { name: 'Menu' });

/** Leaves behind what every earlier version saved on a first visit. */
async function visitedEarlierVersion(page: Page) {
	await page.goto('/robots.txt');
	await page.evaluate(() => localStorage.setItem('gamemode-size', '4'));
}

test('a returning player reads once what changed', async ({ page }) => {
	await visitedEarlierVersion(page);
	await page.goto('/');
	await expect(news(page)).toBeVisible();
	await expect(menu(page)).toBeHidden();

	// Closing the game is not the same as having read it
	await page.reload();
	await news(page).getByRole('button', { name: 'Got it' }).click();
	await expect(menu(page)).toBeVisible();
	await expect(news(page)).toBeHidden();

	await page.reload();
	await expect(menu(page)).toBeVisible();
	await expect(news(page)).toBeHidden();
});

test('someone new only sees the menu, also the next time', async ({ page }) => {
	for (const path of ['/', '/']) {
		await page.goto(path);
		await expect(menu(page)).toBeVisible();
		await expect(news(page)).toBeHidden();
	}
});
