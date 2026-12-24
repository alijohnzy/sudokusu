import { expect, test, type Page } from '@playwright/test';
import { startPage } from './player';

const news = (page: Page) => page.getByRole('dialog', { name: "What's new" });

/** Leaves behind what every earlier version saved on a first visit. */
async function visitedEarlierVersion(page: Page) {
	await page.goto('/robots.txt');
	await page.evaluate(() => localStorage.setItem('gamemode-size', '4'));
}

test('a returning player reads once what changed', async ({ page }) => {
	await visitedEarlierVersion(page);
	await page.goto('/');
	await expect(news(page)).toBeVisible();

	// Closing the game is not the same as having read it
	await page.reload();
	await news(page).getByRole('button', { name: 'Got it' }).click();
	await expect(news(page)).toBeHidden();

	await page.reload();
	await expect(startPage(page)).toBeVisible();
	await expect(news(page)).toBeHidden();
});

test('someone new only sees the start page, also the next time', async ({ page }) => {
	for (const path of ['/', '/']) {
		await page.goto(path);
		await expect(startPage(page)).toBeVisible();
		await expect(news(page)).toBeHidden();
	}
});
