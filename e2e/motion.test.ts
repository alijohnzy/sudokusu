import { expect, test, type Page } from '@playwright/test';
import {
	clickNow,
	emptyCells,
	finishGame,
	finishScreen,
	knowsTutorial,
	paused,
	startGame,
	startPage,
	unfinishedGame
} from './player';

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	await page.goto('/');
});

const pauseButton = 'button:text-is("Pause")';
const firstEmptyCell = async (page: Page) =>
	`[data-cell="${await emptyCells(page).first().getAttribute('data-cell')}"]`;

test('a tap on the board counts while the start page is still changing into it', async ({
	page
}) => {
	await startGame(page);
	const cell = await firstEmptyCell(page);
	await page.goBack();
	await expect(startPage(page)).toBeVisible();

	// Both taps in one go, as fast as a page can get them
	await unfinishedGame(page).click();
	await page.waitForFunction((cell) => document.querySelector(cell), cell);
	expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
	await clickNow(page, cell);
	await expect(page.locator(cell)).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('1');
	await expect(page.locator(cell)).not.toHaveAttribute('data-empty');
});

test('a tap on the board counts while a window is still closing', async ({ page }) => {
	await startGame(page);
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	const cell = await firstEmptyCell(page);
	await paused(page).getByRole('button', { name: 'Resume' }).hover();

	await clickNow(page, '[role="dialog"] button:text-is("Resume")');
	await clickNow(page, cell);
	await page.keyboard.press('1');
	await expect(page.locator(cell)).not.toHaveAttribute('data-empty');
});

test('pausing hides the numbers at once, without fading them out', async ({ page }) => {
	await startGame(page);
	const text = await page.getByRole('button', { name: 'Pause', exact: true }).evaluate((pause) => {
		(pause as HTMLElement).click();
		return new Promise<string>((resolve) =>
			setTimeout(() => {
				const cells = [...document.querySelectorAll('[data-cell]')];
				resolve(cells.map((cell) => cell.textContent!.trim()).join(''));
			})
		);
	});
	expect(text).toBe('');
});

test('the board celebrates before the finish screen, and a tap skips that', async ({ page }) => {
	await startGame(page);
	await finishGame(page);
	await expect(finishScreen(page)).toBeHidden();
	// Also a tap on the button that pauses, which must not start the clock again
	await clickNow(page, pauseButton);
	await expect(finishScreen(page)).toBeVisible({ timeout: 100 });
	const time = await page.getByText(/^Time: /).textContent();
	await page.waitForTimeout(1100);
	await expect(page.getByText(/^Time: /)).toHaveText(time!);

	await page.getByRole('button', { name: 'Play Again' }).click();
	await finishGame(page);
	await expect(finishScreen(page)).toBeHidden();
	await expect(finishScreen(page)).toBeVisible();
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`what moves with "${reducedMotion}"`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion });
		await page.addInitScript(() => {
			const moving = new Set<string>();
			const look = () => {
				for (const animation of document.getAnimations()) {
					const frames = (animation.effect as KeyframeEffect).getKeyframes();
					for (const property of frames.flatMap((frame) => Object.keys(frame))) {
						if (/transform|scale|height|width|top|left/.test(property)) moving.add(property);
					}
				}
				requestAnimationFrame(look);
			};
			look();
			Object.assign(window, { moving });
		});
		// The setting has to be there before the first window opens
		await page.reload();

		await startGame(page);
		await page.getByRole('button', { name: 'Pause', exact: true }).click();
		await page.getByRole('button', { name: 'Statistics' }).click();
		await page.getByRole('button', { name: 'Back to Game' }).click();
		await paused(page).getByRole('button', { name: 'Resume' }).click();
		await finishGame(page);
		await expect(finishScreen(page)).toBeVisible();
		await finishScreen(page).getByRole('button', { name: 'Home' }).click();
		await expect(startPage(page)).toBeVisible();

		const moving = await page.evaluate(() => [
			...(window as unknown as { moving: Set<string> }).moving
		]);
		expect(moving.sort()).toEqual(
			reducedMotion === 'reduce' ? [] : ['height', 'transform', 'width']
		);
	});
}
