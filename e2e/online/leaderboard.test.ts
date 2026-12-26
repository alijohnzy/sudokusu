import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type WebSocketRoute
} from '@playwright/test';
import { makeBoard } from '../../src/lib/rules/board.ts';
import { levelPath } from '../../src/lib/rules/level.ts';
import {
	accountButton,
	cells,
	finishScreen,
	holdConnection,
	knowsTutorial,
	leaderboard,
	newNickname,
	nicknameField,
	ownRow,
	pick,
	press,
	signIn,
	signUp,
	solve,
	start,
	startLevel,
	watchMovement
} from '../player';

const rows = (page: Page) => leaderboard(page).getByRole('listitem');

/** One that nobody has played */
function newLevel() {
	const { givens, solution } = makeBoard(4);
	return { path: levelPath(4, givens), solution: solution.join('') };
}
type Level = ReturnType<typeof newLevel>;

/** The clock of the page can be moved on, because nobody finishes a Level in less than 3.3 seconds */
async function prepare(page: Page) {
	await knowsTutorial(page);
	await page.clock.install();
	return page;
}

const newPlayer = async (browser: Browser) => prepare(await (await browser.newContext()).newPage());

async function finish(page: Page, { path, solution }: Level, { seconds = 5, mistakes = 0 } = {}) {
	await page.goto(path);
	await startLevel(page);
	await page.clock.fastForward(seconds * 1000);
	await solve(page, { mistakes, solution });
}

/** Somebody with a Nickname has finished the Level */
async function friend(browser: Browser, level: Level, how?: Parameters<typeof finish>[2]) {
	const page = await newPlayer(browser);
	const nickname = newNickname();
	await signIn(page);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	await finish(page, level, how);
	await expect(ownRow(page)).toContainText(nickname);
	return { page, nickname };
}

test.beforeEach(async ({ page }) => {
	await prepare(page);
});

test('visitors see who is best before the board, and new Results arrive by themselves', async ({
	page,
	browser
}) => {
	const level = newLevel();
	await page.goto(level.path);
	await expect(leaderboard(page)).toContainText('Be the first!');
	await expect(start(page)).toBeVisible();

	const slow = await friend(browser, level, { mistakes: 1 });
	await expect(rows(page)).toHaveText([/^1 Ada .* 0:\d\d\.\d\s*$/]);
	await expect(leaderboard(page)).toContainText('1 player finished this Level.');
	await expect(slow.page.getByText('You are 1st of 1 player.')).toBeVisible();

	const perfect = await friend(browser, level);
	await expect(rows(page)).toContainText([perfect.nickname, slow.nickname]);
	await expect(rows(page).first().getByRole('img').last()).toHaveAccessibleName('4 of 4 Stars');
	await expect(leaderboard(page)).toContainText('2 players finished this Level.');
	await expect(ownRow(page)).toHaveCount(0);
	await expect(cells(page)).toHaveCount(0);
	// The one who was first sees it too, on their finish screen
	await expect(slow.page.getByText('You are 2nd of 2 players.')).toBeVisible();
	await expect(ownRow(slow.page)).toHaveText(new RegExp(`^2 ${slow.nickname}`));
	await expect(rows(slow.page)).toHaveCount(2);
});

/** Where these buttons are, inside a part of the page or on all of it */
const placesOf = (within: Page | Locator, ...names: string[]) =>
	Promise.all(names.map((name) => within.getByRole('button', { name }).boundingBox()));

test('the buttons of a Level stay where they are when the Leaderboard arrives, so no tap gets lost', async ({
	page,
	browser
}) => {
	const level = newLevel();
	await friend(browser, level);
	const connection = await holdConnection(page);
	await connection.cut();
	await page.goto(level.path);
	const places = () => placesOf(page, 'Share this board', 'Home', 'Start');
	await expect(start(page)).toBeVisible();
	const before = await places();
	await expect(rows(page)).toHaveCount(0);
	connection.restore();
	await expect(rows(page)).toHaveCount(1, { timeout: 15_000 });
	expect(await places()).toEqual(before);
});

for (const [screen, viewport] of Object.entries({
	phone: { width: 390, height: 780 },
	computer: { width: 1280, height: 1000 }
})) {
	test(`the buttons of the finish screen stay where they are on a ${screen}`, async ({
		page,
		browser
	}) => {
		const level = newLevel();
		await friend(browser, level);
		await page.setViewportSize(viewport);
		// Without the movement of the window itself
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const connection = await holdConnection(page);
		await connection.cut();
		await finish(page, level);

		const places = () => placesOf(finishScreen(page), 'Replay', 'Share this board', 'Home');
		await expect(finishScreen(page)).toBeVisible();
		await expect(rows(page)).toHaveCount(0);
		const before = await places();
		connection.restore();
		await expect(rows(page)).toHaveCount(2, { timeout: 15_000 });
		await expect(finishScreen(page)).toContainText('Sign in to take your place.');
		expect(await places()).toEqual(before);
	});
}

test('signing in after the finish takes the place that only the player saw', async ({
	page,
	browser
}) => {
	const level = newLevel();
	const { page: other } = await friend(browser, level, { mistakes: 1 });

	await finish(page, level);
	await expect(ownRow(page)).toContainText('Only visible to you');
	await expect(ownRow(page)).toHaveText(/^\(1\) You/);
	await expect(leaderboard(page)).toContainText('You would be 1st.');
	await expect(rows(other)).toHaveCount(1);

	const nickname = newNickname();
	await leaderboard(page).getByRole('button', { name: 'Sign in' }).click();
	await page.getByLabel('Test player').fill(nickname);
	await press(page, 'Test player');
	await pick(page, nickname);
	await expect(page.getByRole('dialog', { name: 'Nickname' })).toBeHidden();
	await expect(finishScreen(page)).toBeVisible();
	await expect(ownRow(page)).toHaveText(new RegExp(`^1 ${nickname}`));
	await expect(leaderboard(page)).toContainText('You are 1st of 2 players.');
	await expect(rows(other)).toContainText([nickname, 'Ada']);
});

test('hidden players only see themselves, until they pick a Nickname', async ({
	page,
	browser
}) => {
	const level = newLevel();
	const visitor = await newPlayer(browser);
	await visitor.goto(level.path);
	await signUp(page);
	await finish(page, level);
	await expect(ownRow(page)).toContainText('Only visible to you');
	await expect(leaderboard(visitor)).toContainText('Be the first!');

	const nickname = newNickname();
	await press(page, 'Pick a Nickname');
	await pick(page, nickname);
	await expect(nicknameField(page)).toBeHidden();
	await expect(ownRow(page)).toContainText(nickname);
	await expect(rows(visitor)).toContainText([nickname]);
	await expect(leaderboard(page).getByRole('button')).toHaveCount(0);
});

test('without a connection the Leaderboard does not look empty', async ({ page, context }) => {
	// Playwright keeps the connections that are open already, so this one can be cut
	let isCut = false;
	const connections: WebSocketRoute[] = [];
	await page.routeWebSocket(/./, (connection) => {
		if (isCut) return void connection.close();
		connection.connectToServer();
		connections.push(connection);
	});
	await page.goto(newLevel().path);
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
	await page.reload();
	await expect(leaderboard(page)).toContainText('Be the first!');

	isCut = true;
	for (const connection of connections) await connection.close();
	await expect(leaderboard(page)).toContainText('may be out of date');
	await expect(leaderboard(page)).toContainText('Be the first!');
	isCut = false;
	await expect(leaderboard(page).getByRole('note')).toBeHidden({ timeout: 10_000 });

	await context.setOffline(true);
	await page.reload();
	await expect(leaderboard(page)).toContainText('cannot be reached right now');
	await expect(leaderboard(page)).not.toContainText('Be the first!');
	await expect(start(page)).toBeVisible();

	await context.setOffline(false);
	await expect(leaderboard(page)).toContainText('Be the first!', { timeout: 10_000 });
	await expect(leaderboard(page).getByRole('note')).toBeHidden();
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`the own row arrives on the finish screen with "${reducedMotion}"`, async ({
		page,
		browser
	}) => {
		const level = newLevel();
		await friend(browser, level, { mistakes: 1 });
		await page.emulateMedia({ reducedMotion });
		const moved = await watchMovement(page);
		await finish(page, level);
		await expect(ownRow(page)).toBeVisible();
		await page.waitForTimeout(500);
		expect((await moved()).includes('transform')).toBe(reducedMotion !== 'reduce');
	});
}
