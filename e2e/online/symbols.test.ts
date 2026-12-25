import { expect, test, type Page } from '@playwright/test';
import { makeBoard } from '../../src/lib/rules/board.ts';
import { levelPath } from '../../src/lib/rules/level.ts';
import {
	accountButton,
	cells,
	knowsTutorial,
	leaderboard,
	newName,
	newNickname,
	ownRow,
	pick,
	result,
	signIn,
	solve,
	start,
	startLevel
} from '../player';

const savedStatistics = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<Record<string, { gamesWon: number }>>((resolve) => {
				const open = indexedDB.open('sudokusuDB');
				open.onsuccess = () => {
					const get = open.result
						.transaction('gameState')
						.objectStore('gameState')
						.get('statistics');
					get.onsuccess = () => resolve(get.result.modes);
				};
			})
	);

test('the same board with Symbols has a link, a Leaderboard and statistics of its own', async ({
	page,
	browser,
	request
}) => {
	await knowsTutorial(page);
	await page.clock.install();
	const { givens, solution } = makeBoard(4);
	const numbers = levelPath(4, givens);
	const christmas = levelPath(4, givens, 'christmas');
	expect(await (await request.get(christmas)).text()).toContain(
		'content="SudokuSu: a 4×4 Level with Christmas pictures"'
	);
	expect((await request.get(christmas.replace('christmas', 'klingon'))).status()).toBe(404);

	const player = newName();
	const nickname = newNickname();
	await signIn(page, player);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	await page.goto(christmas);
	await startLevel(page);
	await expect(cells(page).locator('svg')).toHaveCount(givens.filter(Boolean).length);
	const first = givens.findIndex(Boolean);
	const names = ['tree', 'candy cane', 'gift', 'snowflake'];
	await expect(cells(page).nth(first)).toHaveAccessibleName(
		new RegExp(`: ${names[givens[first] - 1]}$`)
	);

	await page.clock.fastForward(3000);
	await page.reload();
	await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).click();
	await expect(cells(page).locator('svg')).toHaveCount(givens.filter(Boolean).length);
	await page.clock.fastForward(5000);
	await solve(page, { mistakes: 1, solution: solution.join('') });
	await expect(ownRow(page)).toContainText(nickname);
	expect(await savedStatistics(page)).toMatchObject({
		4: { gamesWon: 0 },
		'christmas-4': { gamesWon: 1, mistakes: 1 }
	});

	// In numbers it is another Level, which nobody has finished
	await page.goto(numbers);
	await expect(leaderboard(page)).toContainText('Be the first!');
	await expect(start(page)).toBeVisible();

	// The account takes the statistics, and gives the Result to another device
	const phone = await (await browser.newContext()).newPage();
	await signIn(phone, player);
	await expect(accountButton(phone)).toContainText('Synced');
	await phone.getByRole('button', { name: 'Statistics' }).click();
	await expect(
		phone.getByRole('heading', { name: 'Total Games' }).locator('xpath=following-sibling::p')
	).toHaveText('1');
	await phone.goto(christmas);
	await expect(result(phone)).toContainText('1 Mistake');
});
