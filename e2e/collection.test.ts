import { expect, test, type Page } from '@playwright/test';
import {
	collection,
	emptyCells,
	foundIn,
	hiddenIn,
	knowsTutorial,
	openCollection,
	press,
	solve,
	startGame,
	startLevel,
	watchMovement
} from './player';

/** 4231 1324 3412 2143 is its solution, in alpha, beta, gamma and delta. */
const LEVEL = '/classic/4x4/greek-0123/10439xb0';
const names = (page: Page) =>
	page
		.locator('[data-numpad]')
		.evaluateAll((keys) => keys.map((key) => key.getAttribute('aria-label')!));

test.beforeEach(({ page }) => knowsTutorial(page));

test('letters stay hidden until they have been on a board', async ({ page }) => {
	await page.goto('/');
	await press(page, 'Statistics');
	await expect(page.getByRole('dialog')).toContainText('0 of 250 letters and pictures found');
	await press(page, 'Close');
	await openCollection(page, 'Korean');
	await expect(hiddenIn(page)).toHaveCount(24);
	// Nothing on the page gives them away
	await expect(collection(page).locator('svg')).toHaveCount(0);
	await expect(collection(page)).not.toContainText('(');

	// The page is longer than the screen
	await expect(page.getByRole('button', { name: 'Home' })).toBeInViewport({ ratio: 1 });
	await press(page, 'Home');
	await press(page, 'Symbols:');
	await page.getByRole('dialog').getByRole('button', { name: 'Korean' }).click();
	await press(page, 'Done');
	await startGame(page);
	const letters = await names(page);
	await page.goBack();
	// It opens at the set that the player plays with
	await openCollection(page);
	await expect(foundIn(page)).toHaveText(letters.map((name) => new RegExp(`\\(${name}\\)\\s*0×`)));
	await expect(hiddenIn(page)).toHaveCount(20);
	await expect(page.getByRole('button', { name: 'Korean 4 of 24' })).toBeVisible();
});

test('every number that the player places counts, also after closing the game', async ({
	page
}) => {
	await page.goto(LEVEL);
	await startLevel(page);
	const placed = [0, 0, 0, 0];
	for (const cell of await emptyCells(page).evaluateAll((all) =>
		all.map((cell) => (cell as HTMLElement).dataset.cell!)
	)) {
		const [x, y] = cell.split('-').map(Number);
		placed[Number('4231132434122143'[4 * (y - 1) + x - 1]) - 1]++;
	}
	const letters = ['alpha', 'beta', 'gamma', 'delta'];
	const rows = letters
		.map((name, i) => ({ name, times: placed[i] }))
		.sort((a, b) => b.times - a.times)
		.map(({ name, times }) => new RegExp(`\\(${name}\\)\\s*${times}×`));

	await solve(page, { mistakes: 2 });
	await press(page, 'Replay');
	await solve(page);
	await page.goto('/');
	await openCollection(page);
	await expect(foundIn(page)).toHaveText(rows);
	await page.reload();
	await expect(foundIn(page)).toHaveText(rows);
});

test('a bar is full once the player knows the letter, and pictures have one too', async ({
	page
}) => {
	const collected = {
		'greek-0': 20,
		'greek-1': 19,
		'greek-2': 31,
		'christmas-1': 40,
		'klingon-0': 9
	};
	const data = {
		id: 'old',
		statistics: { modes: {}, totalMistakes: 0, totalGamesWon: 9, collection: collected },
		time: { totalTime: 60 }
	};
	await page.goto(`/#move=${btoa(JSON.stringify(data))}`);
	await press(page, 'Got it');
	await openCollection(page, 'Greek');
	await expect(page.getByText('2 learned.')).toBeVisible();
	await expect(foundIn(page)).toHaveText([/gamma.*31×/, /alpha.*20×/, /beta.*19×/]);
	await press(page, 'Christmas');
	await expect(foundIn(page)).toHaveText([/candy cane.*40×/]);
	await expect(page.getByText('learned')).toHaveCount(0);
	await expect(hiddenIn(page)).toHaveCount(19);
});

test('the player decides on the order, and whether the unknown ones are there', async ({
	page
}) => {
	const all = collection(page).getByRole('listitem');
	const times = async () =>
		(await foundIn(page).allTextContents()).map((text) => Number(/(\d+)×/.exec(text)![1]));
	const isPressed = (name: string) =>
		expect(page.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');

	await page.goto(LEVEL);
	await startLevel(page);
	await solve(page);
	await page.goto('/');
	await openCollection(page, 'Greek');
	await isPressed('Most first');
	await expect(foundIn(page)).toHaveCount(4);
	const most = await times();
	expect(most).toEqual([...most].sort((a, b) => b - a));
	expect(new Set(most).size).toBeGreaterThan(1);
	// The fog begins after them
	await expect(all.nth(4)).toContainText('Not found yet');

	await press(page, 'Least first');
	await expect.poll(times).toEqual([...most].reverse());
	await expect(all.last()).toContainText('Not found yet');
	await press(page, 'Hide unknown');
	await expect(all).toHaveCount(4);

	// It stays like that, also for the other sets
	await page.reload();
	await page.getByRole('button', { name: 'Greek' }).click();
	await isPressed('Least first');
	await expect(all).toHaveCount(4);
	await press(page, 'Korean');
	await expect(page.getByText('You have not found any of these yet.')).toBeVisible();
	await press(page, 'Show unknown');
	await expect(all).toHaveCount(24);
});

test('devices set to reduce motion see new letters at once', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const movement = await watchMovement(page);
	await page.goto(LEVEL);
	await startLevel(page);
	await page.goto('/');
	await openCollection(page, 'Greek');
	await expect(foundIn(page)).toHaveCount(4);
	await press(page, 'Least first');
	await press(page, 'Hide unknown');
	expect(await movement()).toEqual([]);
});
