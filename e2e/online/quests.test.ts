import { expect, test, type Page } from '@playwright/test';
import { dailyPath, dayOf } from '../../src/lib/rules/daily.ts';
import { questsOf, weekOf } from '../../src/lib/rules/quests.ts';
import { askBackend, headline, mistakeIn, play, readBoard, startMatch } from '../match';
import {
	BACKEND,
	finishGame,
	finishScreen,
	knowsTutorial,
	newName,
	newPlayer,
	ownRow,
	press,
	signUp,
	solutionOf,
	solve,
	startGame,
	startLevel,
	watchMovement
} from '../player';

const { main, extra } = questsOf(weekOf(dayOf(Date.now())));
/** The one of this week that is about any game, so `almostFinishQuests` leaves only it to do */
const counted = main.find(({ count }) =>
	count({
		results: [],
		counts: { bigGames: 1000, nines: 1000, symbolGames: 1000, signs: 1000, matches: 0 }
	})
)!;
const others = main.filter((quest) => quest !== counted).map(({ id }) => id);

const card = (page: Page) => page.getByRole('button', { name: /^Player Level/ });
const quests = (page: Page) => page.getByRole('region', { name: 'Quests of this week' });
const row = (page: Page, text: string) =>
	quests(page).getByRole('listitem').filter({ hasText: text });
const news = (page: Page) => page.getByRole('status', { name: 'Finished quests' });
const almostFinish = (page: Page, name: string, done: string[] = []) =>
	askBackend(page, 'testPlayers:almostFinishQuests', { name, done });

/** Today's 4×4 without a Mistake, which gives 14 XP on the first day */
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

test('three quests and one for Matches wait on the page of the Player Level', async ({ page }) => {
	await page.goto('/player-level');
	await expect(quests(page)).toContainText('Three new ones every Monday, for 100 XP each.');
	await expect(quests(page).getByRole('listitem')).toHaveCount(0);

	await signUp(page);
	await expect(card(page)).toContainText('0 of 3 quests');
	await card(page).click();
	await expect(quests(page).getByRole('listitem')).toHaveCount(4);
	for (const { text, goal } of [...main, extra]) {
		await expect(row(page, text)).toContainText(`0 of ${goal}`);
		await expect(row(page, text)).toContainText('+100 XP');
	}
	await expect(quests(page)).toContainText(/\d+ (days|h|min).* left/);
	await expect(quests(page)).toContainText('With others');

	await page.route(`${BACKEND}/**`, (route) => route.abort());
	await page.routeWebSocket(/./, (connection) => void connection.close());
	await page.reload();
	await page.clock.fastForward(20_000);
	await expect(quests(page)).toContainText('They need a connection.');
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`the finish screen says which quest is done, once, with "${reducedMotion}"`, async ({
		page
	}) => {
		await page.emulateMedia({ reducedMotion });
		const name = newName();
		await signUp(page, name);
		// Too far from the next Player Level to reach it here
		await askBackend(page, 'testPlayers:setXp', { name, xp: 460 });
		await almostFinish(page, name);
		const moved = await watchMovement(page);
		await finishToday(page);
		const home = page.getByRole('button', { name: 'Home' });
		await expect(news(page)).toContainText(counted.text);
		await expect(news(page)).toContainText('+100 XP');
		await expect(news(page)).not.toContainText('All three');
		await expect(finishScreen(page)).toContainText('+114 XP');
		await expect(finishScreen(page)).toContainText('100 for quests');
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);

		// It lies over the finish screen for a while, and a tap goes through it
		const { x, y, width, height } = (await news(page).boundingBox())!;
		const isInTheWay = ([x, y]: number[]) =>
			!!document.elementFromPoint(x, y)?.closest('[role="status"]');
		expect(await page.evaluate(isInTheWay, [x + width / 2, y + height / 2])).toBe(false);
		await expect(ownRow(page)).toBeVisible();
		await home.click({ trial: true });
		const before = await home.boundingBox();
		await page.clock.fastForward(7000);
		await expect(news(page)).toBeEmpty();
		expect(await home.boundingBox()).toEqual(before);

		await home.click();
		await expect(card(page)).toContainText('1 of 3 quests');
		await card(page).click();
		await expect(row(page, counted.text)).toContainText('Done');

		// The next game has nothing to tell
		await press(page, 'Home');
		await startGame(page);
		await finishGame(page);
		await expect(finishScreen(page)).toBeVisible();
		await expect(news(page)).toBeEmpty();
	});
}

test('any game can finish a quest, and all three give more', async ({ page }) => {
	const name = newName();
	await signUp(page, name);
	await almostFinish(page, name, others);
	await expect(card(page)).toContainText('2 of 3 quests');
	await page.getByRole('button', { name: /^Symbols:/ }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Shapes' }).click();
	await press(page, 'Done');
	await startGame(page);
	await finishGame(page);
	await expect(news(page)).toContainText(counted.text);
	await expect(news(page)).toContainText('All three quests');
	await expect(news(page)).toContainText('+50 XP');
	await press(page, 'Home');
	await expect(card(page)).toContainText('3 of 3 quests');
	await expect(card(page)).toContainText('75 of 100 XP');
});

test('a Match counts for its players once they have seen the end', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', Kind: 'Survival' });
	const [ada, ben] = players;
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(headline(ada.page)).toBeVisible();
	const isDone = extra.goal === 1;
	if (isDone) await expect(news(ada.page)).toContainText(extra.text);
	await ben.page.goto('/player-level');
	await expect(row(ben.page, extra.text)).toContainText(isDone ? 'Done' : `1 of ${extra.goal}`);
});

test('the quests of another player on the same device are not shown', async ({ page, browser }) => {
	const { name } = await newPlayer(browser, page);
	await almostFinish(page, name, others);
	await expect(card(page)).toContainText('2 of 3 quests');
	await page.getByRole('button', { name: /^Account/ }).click();
	await press(page, 'Sign out');
	await expect(card(page)).not.toContainText('of 3 quests');
	await signUp(page);
	await expect(card(page)).toContainText('0 of 3 quests');
});
