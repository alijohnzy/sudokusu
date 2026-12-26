import { expect, test, type Page } from '@playwright/test';
import {
	cells,
	emptyCells,
	finishGame,
	finishScreen,
	foundIn,
	knowsTutorial,
	LINK,
	openCollection,
	paused,
	press,
	solve,
	startedLevels,
	startGame,
	startLevel,
	statistics,
	unfinishedGame
} from './player';

const row = (page: Page) => page.getByRole('button', { name: /^Symbols:/ });
const symbolsWindow = (page: Page) => page.getByRole('dialog', { name: 'Symbols' });
const suggestion = (page: Page) => page.getByRole('button', { name: /^Try [A-Z]/ });
/** The pictures of the board. Pencil Marks have some too. */
const pictures = (page: Page) => cells(page).locator('.number svg');

const keys = (page: Page) => page.locator('[data-numpad]');
/** What the keys stand for */
const names = (page: Page) =>
	keys(page).evaluateAll((all) => all.map((key) => key.getAttribute('aria-label')!));

async function choose(page: Page, name: string) {
	await row(page).click();
	await symbolsWindow(page).getByRole('button', { name, exact: true }).click();
	await press(page, 'Done');
	await expect(row(page)).toHaveText(new RegExp(`Symbols: ${name}`));
}

test.beforeEach(({ page }) => knowsTutorial(page));

test('new games have the Symbols that the player picked', async ({ page }) => {
	await page.goto('/');
	await expect(row(page)).toContainText('Numbers');
	await row(page).click();
	await expect(symbolsWindow(page).getByRole('button', { name: 'Numbers' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(symbolsWindow(page).locator('svg')).toHaveCount(9 * 9);
	await press(page, 'Done');
	await choose(page, 'Greek');

	await startGame(page);
	const givens = 16 - (await emptyCells(page).count());
	await expect(pictures(page)).toHaveCount(givens);
	const letters = await names(page);
	const onBoard = new RegExp(`^Row \\d, column \\d: (${letters.join('|')})$`);
	await expect(page.getByRole('gridcell', { name: onBoard })).toHaveCount(givens);
	// How to read it, and its key on a computer
	await expect(keys(page).nth(3)).toHaveText(`(${letters[3].toLowerCase()}) 4`);

	await page.reload();
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	await expect(pictures(page)).toHaveCount(givens);
	expect(await names(page)).toEqual(letters);

	// The keys are the same as with numbers
	await finishGame(page);
	await press(page, 'Play Again');
	await expect(emptyCells(page)).not.toHaveCount(0);
	await expect(pictures(page)).toHaveCount(16 - (await emptyCells(page).count()));
	expect(await names(page)).not.toEqual(letters);

	await page.goBack();
	await expect(unfinishedGame(page)).toHaveAccessibleName(/^Your 4×4 game with Greek letters/);
	await expect(row(page)).toContainText('Greek');
});

test('everyone gets the letters that a shared board has drawn', async ({
	page,
	browser,
	browserName
}) => {
	if (browserName === 'chromium')
		await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/');
	await choose(page, 'Hiragana');
	await startGame(page);
	const letters = await names(page);
	await press(page, 'Pause');
	await paused(page).getByRole('button', { name: 'Share this board' }).click();
	await expect(page).toHaveURL(/\/classic\/4x4\/japanese-\w{4}\/\w+$/);

	const friend = await (await browser.newContext()).newPage();
	await friend.goto(page.url());
	await expect(
		friend.getByText('It has Japanese letters (hiragana) in place of numbers.')
	).toBeVisible();
	await startLevel(friend);
	expect(await names(friend)).toEqual(letters);
	await finishGame(friend);
	await press(friend, 'Replay');
	await expect(cells(friend)).toHaveCount(16);
	expect(await names(friend)).toEqual(letters);
});

test('the keys say what a Chinese word means', async ({ page }) => {
	await page.goto('/');
	await choose(page, 'Chinese');
	await startGame(page, 9);
	const words = (await names(page)).map((name) => name.split(', '));
	expect(words).toHaveLength(9);
	await expect(keys(page)).toHaveText(
		words.map(([word, meaning]) => new RegExp(`^\\(${word}\\)\\s*${meaning}\\s*\\d`))
	);

	await page.goBack();
	await openCollection(page);
	const [[word, meaning]] = words;
	await expect(foundIn(page).filter({ hasText: `(${word}) ${meaning}` })).toHaveCount(1);
});

test('a saved game with Symbols that only a newer version knows opens in numbers', async ({
	page
}) => {
	await page.goto('/');
	await choose(page, 'Korean');
	await startGame(page);
	await expect(pictures(page)).not.toHaveCount(0);
	expect(await names(page)).toHaveLength(4);
	await press(page, 'Pause');
	await page.goto('about:blank');
	await page.goto('/about');
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				const open = indexedDB.open('sudokusuDB');
				open.onsuccess = () => {
					const store = open.result.transaction('gameState', 'readwrite').objectStore('gameState');
					const get = store.get('gameState');
					get.onsuccess = () => {
						const put = store.put({ ...get.result, symbols: 'klingon' }, 'gameState');
						put.onsuccess = () => (open.result.close(), resolve());
					};
				};
			})
	);
	await page.goto('/');
	await unfinishedGame(page).click();
	await expect(cells(page)).toHaveCount(16);
	await expect(pictures(page)).toHaveCount(0);
});

test('a link from before keeps its letters, and pictures say nothing about how to read them', async ({
	page
}) => {
	await page.goto(LINK.replace('4x4/', '4x4/greek/'));
	await startLevel(page);
	expect(await names(page)).toEqual(['Gamma', 'Delta', 'Theta', 'Xi']);
	await expect(keys(page)).toHaveText(['(gamma) 1', '(delta) 2', '(theta) 3', '(xi) 4']);

	await page.goto(LINK.replace('4x4/', '4x4/christmas/'));
	await startLevel(page);
	await expect(keys(page)).toHaveText(['1', '2', '3', '4']);
});

test('a Symbol can be a Pencil Mark, and a wrong one is crossed out', async ({ page }) => {
	await page.goto(LINK.replace('4x4/', '4x4/halloween/'));
	await startLevel(page);
	const cell = cells(page).first();
	await cell.click();
	await page.keyboard.press('c');
	for (const key of ['1', '2', '3', '4']) await page.keyboard.press(key);
	await expect(cell.locator('.guess svg')).toHaveCount(4);

	await page.keyboard.press('c');
	await page.keyboard.press('1');
	await expect(cell).toHaveAccessibleName('Row 1, column 1: pumpkin');
	await expect(cell.locator('.crossed svg')).toBeVisible();
	await page.keyboard.press('4');
	await expect(cell).toHaveAccessibleName('Row 1, column 1: candy');
	await expect(cell.locator('.crossed')).toHaveCount(0);
});

test('the smallest board has numbers, and the next one the Symbols again', async ({ page }) => {
	await page.goto('/');
	await choose(page, 'Shapes');
	await startGame(page, 2);
	await expect(cells(page).locator('svg')).toHaveCount(0);
	await finishGame(page);
	await press(page, 'Try 4×4');
	await expect(cells(page)).toHaveCount(16);
	await expect(pictures(page).first()).toBeVisible();
});

test('statistics are separate for each set, once there is a finished game with it', async ({
	page
}) => {
	const sets = page.getByRole('dialog').getByRole('group', { name: 'Symbols' });
	const won = async (size: string) => {
		await press(page, 'Statistics');
		await page.getByRole('dialog').getByRole('button', { name: size }).click();
	};
	await page.goto('/');
	await startGame(page, 2);
	await finishGame(page);
	await press(page, 'Home');
	await won('4×4');
	await expect(sets).toBeHidden();
	await press(page, 'Close');

	await choose(page, 'Hiragana');
	await startGame(page);
	await finishGame(page);
	await expect(finishScreen(page)).toContainText(/Games Won ?1/);
	await press(page, 'Home');
	await won('4×4');
	await expect(statistics(page, 'Games Won')).toHaveText('0');
	await expect(sets.getByRole('button')).toHaveText(['Numbers', 'Hiragana']);
	await sets.getByRole('button', { name: 'Hiragana' }).click();
	await expect(statistics(page, 'Games Won')).toHaveText('1');
	await page.getByRole('dialog').getByRole('button', { name: '2×2' }).click();
	await expect(sets).toBeHidden();
	await expect(statistics(page, 'Games Won')).toHaveText('1');
	await press(page, 'Close');
	await press(page, 'Statistics');
	await expect(statistics(page, 'Total Games')).toHaveText('2');
});

test('everyone plays a shared board in its Symbols', async ({ page, context, browserName }) => {
	if (browserName === 'chromium')
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/');
	await choose(page, 'Christmas');
	await startGame(page);
	await press(page, 'Pause');
	await paused(page).getByRole('button', { name: 'Share this board' }).click();
	await expect(page).toHaveURL(/\/classic\/4x4\/christmas-\w{4}\/\w+$/);

	// A friend who has picked something else, with a link from before there were more pictures
	await page.goto('/');
	await expect(startedLevels(page)).toHaveAccessibleName(/^4×4 Level with Christmas pictures/);
	await choose(page, 'Greek');
	await page.goto(LINK.replace('4x4/', '4x4/christmas/'));
	await expect(page.getByText('It has Christmas pictures in place of numbers.')).toBeVisible();
	// In December the logo wears one too
	await expect(page.getByRole('main').locator('svg:not([data-hat] *)')).toHaveCount(4);
	await startLevel(page);
	await expect(page.getByRole('gridcell', { name: 'Row 1, column 3: gift' })).toBeVisible();
	await solve(page);
	await press(page, 'Replay');
	await expect(pictures(page)).toHaveCount(5);

	// The same board in numbers is another Level
	await page.goto(LINK);
	await startLevel(page);
	await expect(pictures(page)).toHaveCount(0);
});

test.describe('around a holiday', () => {
	const goTo = async (page: Page, day: string) => {
		await page.clock.setFixedTime(`${day}T12:00:00`);
		await page.goto('/');
		await expect(row(page)).toBeVisible();
	};

	test('the start page suggests its Symbols until the player has tried them', async ({ page }) => {
		await goTo(page, '2026-11-30');
		await expect(suggestion(page)).toBeHidden();
		await goTo(page, '2026-12-01');
		await expect(row(page)).toContainText('Numbers');
		await suggestion(page).click();
		await expect(row(page)).toContainText('Christmas');
		await expect(suggestion(page)).toBeHidden();

		await choose(page, 'Numbers');
		await goTo(page, '2027-01-03');
		await expect(suggestion(page)).toBeHidden();
		await goTo(page, '2027-10-17');
		await expect(suggestion(page)).toHaveText('Try Halloween');
		await goTo(page, '2027-12-24');
		await expect(suggestion(page)).toHaveText('Try Christmas');
	});

	test('they stay after it, until the player picks something else', async ({ page }) => {
		await goTo(page, '2026-10-31');
		// Picking them in the window counts too
		await choose(page, 'Halloween');
		await expect(suggestion(page)).toBeHidden();
		await goTo(page, '2026-11-01');
		await expect(row(page)).toContainText('Halloween');
		await goTo(page, '2027-10-20');
		await expect(row(page)).toContainText('Halloween');
		await expect(suggestion(page)).toBeHidden();
	});
});
