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
	// Only where they are, see online/pages.test.ts
	await expect(news(page)).not.toContainText('Leaderboards');

	// Closing the game is not the same as having read it
	await page.reload();
	await news(page).getByRole('button', { name: 'Got it' }).click();
	await expect(news(page)).toBeHidden();

	await page.reload();
	await expect(startPage(page)).toBeVisible();
	await expect(news(page)).toBeHidden();
});

test('a player only reads what they have not read yet', async ({ page }) => {
	await visitedEarlierVersion(page);
	await page.goto('/');
	await expect(news(page)).toContainText('Share a board');
	await expect(news(page)).toContainText('Fair boards');

	await page.evaluate(() => localStorage.setItem('whats-new', '1'));
	await page.reload();
	await expect(news(page)).toContainText('Share a board');
	await expect(news(page)).not.toContainText('Fair boards');

	// Who already read about playing online
	await page.evaluate(() => localStorage.setItem('whats-new', '3'));
	await page.reload();
	await expect(news(page)).toContainText('Combos');
	await expect(news(page)).not.toContainText('Share a board');
	await expect(news(page)).not.toContainText('Matches');
});

test('the button stays on the screen, however long the news are', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 600 });
	await visitedEarlierVersion(page);
	await page.goto('/');
	const button = news(page).getByRole('button', { name: 'Got it' });
	const [first, last] = [news(page).locator('dt').first(), news(page).locator('dd').last()];
	await expect(first).toBeInViewport();
	await expect(button).toBeInViewport({ ratio: 1 });

	await page.mouse.move(180, 200);
	await page.mouse.wheel(0, 20_000);
	await expect(first).not.toBeInViewport();
	await expect(button).toBeInViewport({ ratio: 1 });
	// Nothing ends up behind it
	await expect(last).toBeInViewport({ ratio: 1 });
	const bottom = (box: { y: number; height: number } | null) => box!.y + box!.height;
	expect(bottom(await last.boundingBox())).toBeLessThan((await button.boundingBox())!.y);
});

test('someone new only sees the start page, also the next time', async ({ page }) => {
	for (const path of ['/', '/']) {
		await page.goto(path);
		await expect(startPage(page)).toBeVisible();
		await expect(news(page)).toBeHidden();
	}
});
