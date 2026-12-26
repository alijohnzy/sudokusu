import { expect, test, type Page } from '@playwright/test';
import { dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
import { seasonOn } from '../../src/lib/rules/holidays.ts';
import { SYMBOLS } from '../../src/lib/rules/symbols.ts';
import { askBackend, line, startMatch } from '../match';
import {
	finishScreen,
	foundIn,
	hiddenIn,
	knowsTutorial,
	newName,
	newPlayer,
	openCollection,
	press,
	progressNews,
	signUp,
	solutionOf,
	solve,
	startGame,
	startLevel
} from '../player';

/** 4231 1324 3412 2143 is its solution, in rabbits, pigs, frogs and elephants. */
const LEVEL = '/classic/4x4/animals-0123/10439xb0';
/** What it takes to reach Player Level 3 */
const ENOUGH = 175;

const setXp = (page: Page, name: string, xp: number) =>
	askBackend(page, 'testPlayers:setXp', { name, xp });
const symbolsWindow = (page: Page) => page.getByRole('dialog', { name: 'Symbols' });
const pictures = (page: Page) => page.getByRole('region', { name: 'Pictures to unlock' });
const names = (page: Page) =>
	page
		.locator('[data-numpad]')
		.evaluateAll((keys) => keys.map((key) => key.getAttribute('aria-label')!));

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	// The start page suggests the Symbols of a holiday first
	await page.addInitScript(
		(season) => season && localStorage.setItem('symbols-tried', season),
		seasonOn(dayOf(Date.now()))?.name
	);
});

test('pictures stay in the fog until the player has reached their Player Level', async ({
	page
}) => {
	const name = newName();
	await signUp(page, name);
	await press(page, 'Symbols:');
	await expect(symbolsWindow(page).getByRole('button', { name: 'Animals' })).toHaveText(
		/Animals\s+at Player Level 3/
	);
	await symbolsWindow(page).getByRole('button', { name: 'Animals' }).click();
	await expect(page).toHaveURL('/player-level');
	await expect(pictures(page).getByRole('listitem')).toHaveText([
		/Animals\s+Player Level 3/,
		/Food\s+Player Level 6/,
		/Space\s+Player Level 10/,
		/Sea\s+Player Level 15/
	]);
	await expect(pictures(page).locator('svg')).toHaveCount(0);

	await setXp(page, name, ENOUGH);
	await expect(pictures(page).getByRole('listitem').first()).toContainText('Unlocked');
	await expect(pictures(page).locator('svg')).toHaveCount(7);
	await press(page, 'Home');

	// The start page offers them until the player has tried them
	await press(page, 'Try Animals');
	await expect(page.getByRole('button', { name: /^Symbols:/ })).toContainText('Animals');
	await expect(page.getByRole('button', { name: /^Try / })).toBeHidden();
	await startGame(page);
	for (const animal of await names(page)) expect(SYMBOLS.animals.alphabet).toContain(animal);
	await page.goBack();
	await openCollection(page);
	await expect(page.getByRole('button', { name: 'Animals 4 of 20' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Food Player Level 6' })).toBeVisible();

	// They belong to the player, not to the device
	await press(page, 'Home');
	await page.getByRole('button', { name: /^Account/ }).click();
	await press(page, 'Sign out');
	await press(page, 'Sign out anyway');
	await expect(page.getByRole('button', { name: /^Symbols:/ })).toContainText('Numbers');
});

test('the finish screen says which pictures the player has unlocked', async ({ page }) => {
	await page.clock.install();
	const name = newName();
	await signUp(page, name);
	await setXp(page, name, ENOUGH - 1);
	await expect(page.getByRole('button', { name: /^Player Level/ })).toContainText('99 of 100 XP');
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await startLevel(page);
	await page.clock.fastForward(5000);
	await solve(page, { solution: await solutionOf(page) });
	await expect(finishScreen(page)).toContainText('New Player Level!');
	await expect(progressNews(page)).toContainText('New pictures: Animals');
	await expect(progressNews(page)).toContainText('Player Level 3');
});

test('a board from a friend opens in pictures that are not unlocked, and lifts their fog', async ({
	page
}) => {
	await page.goto(LEVEL);
	await startLevel(page);
	expect(await names(page)).toEqual(['rabbit', 'pig', 'frog', 'elephant']);
	await solve(page);

	await press(page, 'Home');
	await expect(page.getByRole('button', { name: /^Symbols:/ })).toContainText('Numbers');
	await openCollection(page, 'Animals');
	await expect(page.getByRole('main')).toContainText('begin games with these from Player Level 3.');
	await expect(foundIn(page)).toHaveCount(4);
	await expect(hiddenIn(page)).toHaveCount(16);
});

test('a Match can have the pictures that its Creator has unlocked', async ({ browser }) => {
	const creator = await newPlayer(browser);
	await creator.page.goto('/match/new');
	await press(creator.page, 'Symbols');
	await expect(creator.page.getByRole('button', { name: /^Halloween/ })).toBeVisible();
	await expect(creator.page.getByRole('button', { name: /^Animals/ })).toBeHidden();
	await setXp(creator.page, creator.name, ENOUGH);
	await expect(creator.page.getByRole('button', { name: /^Animals/ })).toBeVisible();

	const { players } = await startMatch(browser, {
		as: creator,
		Size: '6×6',
		Symbols: 'Animals'
	});
	for (const { page } of players) {
		await expect(line(page)).toHaveCount(2);
		for (const animal of await names(page))
			expect(SYMBOLS.animals.alphabet.some((known) => animal.startsWith(known))).toBe(true);
	}
});
