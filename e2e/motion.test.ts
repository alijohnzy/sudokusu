import { expect, test, type Locator, type Page } from '@playwright/test';

const emptyCells = (page: Page) => page.locator('[data-cell][data-empty]');

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('tutorial-completed', 'true'));
	await page.goto('/');
});

async function startGame(page: Page, size = '4×4 - Easy') {
	await page.getByRole('button', { name: size }).click();
	await expect(page.locator('h1')).toBeHidden();
}

/** Clicks what is at that place right now. Playwright's own click waits until nothing moves. */
async function clickNow(page: Page, target: Locator) {
	const { x, y, width, height } = (await target.boundingBox())!;
	await page.mouse.click(x + width / 2, y + height / 2);
}

test('a tap on the board counts while a window is still closing', async ({ page }) => {
	await startGame(page);
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	const resume = page.getByRole('button', { name: 'Resume' }).last();
	const cell = page.locator(
		`[data-cell="${await emptyCells(page).first().getAttribute('data-cell')}"]`
	);
	await resume.hover();

	await clickNow(page, resume);
	await clickNow(page, cell);
	await page.keyboard.press('1');
	await expect(cell).not.toHaveAttribute('data-empty');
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

/** Tries every number in every empty cell, until the board is finished. */
async function finishGame(page: Page) {
	for (const position of await emptyCells(page).evaluateAll((all) =>
		all.map((cell) => (cell as HTMLElement).dataset.cell)
	)) {
		const cell = page.locator(`[data-cell="${position}"]`);
		await clickNow(page, cell);
		for (const number of ['1', '2', '3', '4']) {
			await page.keyboard.press(number);
			if (!(await cell.getAttribute('aria-invalid'))) break;
		}
	}
	await expect(emptyCells(page)).toHaveCount(0);
}

const finishScreen = (page: Page) => page.getByRole('heading', { name: 'Congratulations!' });

test('the board celebrates before the finish screen, and a tap skips that', async ({ page }) => {
	await startGame(page);
	await finishGame(page);
	await expect(finishScreen(page)).toBeHidden();
	// Also a tap on the button that pauses, which must not start the clock again
	await clickNow(page, page.getByRole('button', { name: 'Pause', exact: true }));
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
		await page.getByRole('button', { name: 'Resume' }).last().click();
		await finishGame(page);
		await expect(finishScreen(page)).toBeVisible();

		const moving = await page.evaluate(() => [
			...(window as unknown as { moving: Set<string> }).moving
		]);
		expect(moving.sort()).toEqual(reducedMotion === 'reduce' ? [] : ['height', 'transform']);
	});
}
