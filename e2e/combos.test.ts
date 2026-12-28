import { expect, test, type Page } from '@playwright/test';
import {
	board,
	cells,
	clickNow,
	emptyCells,
	finishScreen,
	knowsTutorial,
	paused,
	result,
	start,
	watchMovement
} from './player';

/** A 6×6 that three numbers finish: one with a Combo, one without, and one with a longer Combo */
const LINK = '/classic/6x6/18S3RM8S5akRJBv9rh';
const FIRST = { cell: '4-2', number: 1, opens: ['6-2', '4-1', '2-1', '4-6'] };
const SECOND = { cell: '1-4', number: 5, opens: [] };
const THIRD = {
	cell: '6-5',
	number: 5,
	opens: ['6-6', '5-6', '1-6', '1-3', '2-3', '2-4', '3-4']
};
const SOLUTION = '123456456123231564564231312645645312';

test.beforeEach(({ page }) => knowsTutorial(page));

async function startLevel(page: Page) {
	await page.goto(LINK);
	await start(page).click();
	await expect(cells(page)).toHaveCount(36);
	await cells(page).first().click({ trial: true });
}

const at = (cell: string) => `[data-cell="${cell}"]`;

async function enter(page: Page, { cell, number }: { cell: string; number: number }) {
	await clickNow(page, at(cell));
	await page.keyboard.press(String(number));
}

/** Enters a number and returns the cells that still wait for theirs, the next one first. */
async function waitingAfter(page: Page, { cell, number }: { cell: string; number: number }) {
	await clickNow(page, at(cell));
	return page.evaluate(async (key) => {
		document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
		await new Promise(requestAnimationFrame);
		return document
			.getAnimations()
			.map(({ effect }) => ({
				cell: (effect as KeyframeEffect).target!.closest<HTMLElement>('.number')?.parentElement,
				delay: effect!.getTiming().delay!
			}))
			.filter(({ cell, delay }) => cell && delay > 0)
			.sort((a, b) => a.delay - b.delay)
			.map(({ cell }) => cell!.dataset.cell);
	}, String(number));
}

/** When a cell lights up */
const lightOf = (page: Page, cell: string) => page.locator(`${at(cell)} .glow`);

const left = (page: Page) =>
	emptyCells(page).evaluateAll((cells) => cells.map((cell) => (cell as HTMLElement).dataset.cell));

test('a correct number opens the cells that follow, one after the other', async ({ page }) => {
	await startLevel(page);
	await expect(emptyCells(page)).toHaveCount(14);

	expect(await waitingAfter(page, FIRST)).toEqual(FIRST.opens);
	// Its row is finished two cells further, and its box and column only after that
	await expect(lightOf(page, FIRST.cell)).toHaveCSS('animation-delay', '0.21s');
	await expect(emptyCells(page)).toHaveCount(9);

	expect(await waitingAfter(page, SECOND)).toEqual([]);
	await expect(emptyCells(page)).toHaveCount(8);

	expect(await waitingAfter(page, THIRD)).toEqual(THIRD.opens);
	// The celebration starts at the last cell
	await expect(lightOf(page, THIRD.opens.at(-1)!)).toHaveCSS('animation-delay', '0.77s');
	await expect(lightOf(page, THIRD.opens.at(-2)!)).toHaveCSS('animation-delay', '0.82s');
	expect((await board(page)).replaceAll('|', '')).toBe(SOLUTION);
	await expect(finishScreen(page)).toBeHidden();
	await expect(finishScreen(page)).toBeVisible();
	await expect(finishScreen(page).getByRole('img', { name: '4 of 4 Stars' })).toBeVisible();
});

test('a tap counts while cells are opening, and shows the rest at once', async ({ page }) => {
	await startLevel(page);
	await clickNow(page, at(FIRST.cell));
	const [x, y] = await page.locator(at(SECOND.cell)).evaluate((cell) => {
		const { x, y, width, height } = cell.getBoundingClientRect();
		return [x + width / 2, y + height / 2];
	});
	const lastOfCombo = page.locator(`${at(FIRST.opens.at(-1)!)} .number`);

	await page.keyboard.press(String(FIRST.number));
	await expect(lastOfCombo).toHaveCSS('animation-delay', '0.44s');
	await page.mouse.click(x, y);
	await expect(lastOfCombo).toHaveCSS('animation-delay', '0s');
	await page.keyboard.press(String(SECOND.number));
	await expect(emptyCells(page)).toHaveCount(8);

	// Also the celebration
	await enter(page, THIRD);
	await clickNow(page, at(FIRST.cell));
	await expect(finishScreen(page)).toBeVisible({ timeout: 100 });
});

test('a Mistake opens nothing, and a Combo counts none', async ({ page }) => {
	await startLevel(page);
	await enter(page, { ...FIRST, number: 3 });
	await expect(emptyCells(page)).toHaveCount(13);
	await expect(page.locator(at(FIRST.cell))).toHaveAttribute('aria-invalid', 'true');
	// One that the next Combo opens
	await enter(page, { cell: FIRST.opens[3], number: 1 });
	await expect(page.locator('[aria-invalid]')).toHaveCount(2);

	await enter(page, FIRST);
	await expect(page.locator('[aria-invalid]')).toHaveCount(0);
	await expect(emptyCells(page)).toHaveCount(9);
	await enter(page, SECOND);
	await enter(page, THIRD);
	await expect(finishScreen(page).getByRole('img', { name: '3 of 4 Stars' })).toBeVisible();
});

test('what a Combo opened is still there after closing the game', async ({ page }) => {
	await startLevel(page);
	await enter(page, FIRST);
	const after = await board(page);
	const empty = await left(page);
	await page.reload();
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	expect(await board(page)).toBe(after);
	expect(await left(page)).toEqual(empty);

	await enter(page, SECOND);
	await enter(page, THIRD);
	await expect(finishScreen(page)).toBeVisible();
	await page.goto(LINK);
	await expect(result(page).getByRole('img', { name: '4 of 4 Stars' })).toBeVisible();
});

test('with reduced motion, a Combo only fades in', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const moved = await watchMovement(page);
	await startLevel(page);
	expect(await waitingAfter(page, FIRST)).toEqual([]);
	await expect(emptyCells(page)).toHaveCount(9);
	await enter(page, SECOND);
	await enter(page, THIRD);
	await expect(finishScreen(page)).toBeVisible();
	expect(await moved()).toEqual([]);
});
