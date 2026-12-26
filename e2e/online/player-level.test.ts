import { expect, test, type Page } from '@playwright/test';
import { dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
import { askBackend } from '../match';
import {
	BACKEND,
	finishScreen,
	heading,
	holdConnection,
	knowsTutorial,
	newName,
	newPlayer,
	ownRow,
	press,
	signIn,
	signUp,
	solutionOf,
	solve,
	startLevel,
	watchMovement
} from '../player';

/** On the start page */
const card = (page: Page) => page.getByRole('button', { name: /^Player Level/ });
const own = (page: Page) => page.getByRole('region', { name: 'Your Player Level' });
const badge = (level: number) => ({ name: `Player Level ${level}`, exact: true });
const setXp = (page: Page, name: string, xp: number) =>
	askBackend(page, 'testPlayers:setXp', { name, xp });

/** Today's 4×4 without a Mistake, which gives 9 XP */
async function finishToday(page: Page) {
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await startLevel(page);
	await page.clock.fastForward(5000);
	await solve(page, { solution: await solutionOf(page) });
}

test.beforeEach(async ({ page }) => {
	await knowsTutorial(page);
	await page.clock.install();
});

test('a Daily Level gives XP, which the page of the Player Level explains', async ({ page }) => {
	await signUp(page);
	await expect(card(page)).toContainText('0 of 75 XP');
	await finishToday(page);
	await expect(finishScreen(page)).toContainText('+14 XP');
	await expect(finishScreen(page)).toContainText('5 for your streak');
	await expect(finishScreen(page)).toContainText('14 of 75 XP');

	await press(page, 'Home');
	await expect(card(page)).toContainText('14 of 75 XP');
	await card(page).click();
	await expect(page).toHaveURL('/player-level');
	await expect(heading(page)).toHaveText('Player Level');
	await expect(own(page)).toContainText('14 XP in all');
	await expect(page.getByRole('region', { name: '1-day streak' })).toContainText(
		'Today gave you +5 XP extra. Tomorrow gives +10 XP.'
	);
	await expect(page.getByText('You are hidden, so nobody else sees it.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Home' })).toBeInViewport({ ratio: 1 });

	// The device knows it without a connection
	await page.route(`${BACKEND}/**`, (route) => route.abort());
	await page.routeWebSocket(/./, (connection) => void connection.close());
	await page.reload();
	await expect(own(page)).toContainText('14 XP in all');
	await press(page, 'Home');
	await expect(card(page)).toContainText('14 of 75 XP');
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`the bar fills up to a new Player Level with "${reducedMotion}"`, async ({
		page,
		browser
	}) => {
		await page.emulateMedia({ reducedMotion });
		const { name, nickname } = await newPlayer(browser, page);
		await setXp(page, name, 70);
		await expect(card(page)).toContainText('70 of 75 XP');
		const moved = await watchMovement(page);
		await finishToday(page);
		await expect(finishScreen(page)).toContainText('New Player Level!');
		await expect(finishScreen(page)).toContainText('9 of 100 XP');
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);
		// And on the Leaderboard, where everyone sees it
		await expect(ownRow(page)).toContainText(nickname);
		await expect(ownRow(page).getByRole('img', badge(2))).toBeVisible();
	});
}

test('XP needs an account, and what somebody played today counts after signing in', async ({
	page
}) => {
	await finishToday(page);
	await expect(ownRow(page)).toBeVisible();
	await expect(finishScreen(page)).not.toContainText('XP');
	await press(page, 'Home');
	await expect(card(page)).toContainText('Sign in for XP and weekly quests.');
	await card(page).click();
	await own(page).getByRole('button', { name: 'Sign in' }).click();
	await page.getByLabel('Test player').fill(newName());
	await press(page, 'Test player');
	await press(page, 'Stay hidden');
	await expect(own(page)).toContainText('14 of 75 XP');
	await expect(own(page)).not.toContainText('Sign in');
});

test('without a connection the XP comes later', async ({ page }) => {
	const connection = await holdConnection(page);
	await signUp(page);
	await page.goto(dailyPath(dayOf(Date.now()), 4));
	await startLevel(page);
	await page.clock.fastForward(5000);
	const solution = await solutionOf(page);
	await connection.cut();
	await solve(page, { solution });
	await expect(finishScreen(page)).toContainText('Your XP waits for a connection.');
	connection.restore();
	await page.clock.fastForward(60_000);
	await expect(finishScreen(page)).toContainText('+14 XP');
});

test('another player on the same device starts from nothing', async ({ page }) => {
	const name = newName();
	await signUp(page, name);
	await setXp(page, name, 500);
	await expect(card(page)).toContainText('Player Level 5');
	await page.getByRole('button', { name: /^Account/ }).click();
	await press(page, 'Sign out');
	await expect(card(page)).toContainText('Sign in for XP');
	await signIn(page);
	await press(page, 'Stay hidden');
	await expect(card(page)).toContainText('0 of 75 XP');
});
