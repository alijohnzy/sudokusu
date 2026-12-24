import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	board,
	emptyCells,
	finishGame,
	finishScreen,
	hideTab,
	knowsTutorial,
	paused,
	showTab,
	startGame,
	startPage,
	unfinishedGame
} from './player';

/** A Level that somebody once shared. 4231 1324 3412 2143 is its solution. */
const LINK = '/classic/4x4/10439xb0';
const GIVENS = [...'0030100034000003'].map((number) => number.replace('0', '')).join('|');
const SOLUTION = '4231132434122143';

const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true });
const cells = (page: Page) => page.locator('[data-cell]');
const time = (page: Page, text: string) => page.getByText(`Time: ${text}`, { exact: true });
const result = (page: Page) => page.getByRole('region', { name: 'Your Result' });
/** The cards of started Levels on the start page */
const startedLevels = (page: Page) => page.getByRole('button', { name: /^\d×\d Level/ });
const statistics = (page: Page, name: string) =>
	page.getByRole('heading', { name }).locator('xpath=following-sibling::p');

/** Clicks on "Share this board" and returns the link that was copied. */
async function share(page: Page) {
	await page.getByRole('button', { name: 'Share this board' }).click();
	await expect(page.getByRole('status')).toContainText('Link copied');
	return page.evaluate(() => navigator.clipboard.readText());
}

/** Someone else, with a browser of their own */
async function friend(browser: Browser) {
	const page = await (await browser.newContext()).newPage();
	await knowsTutorial(page);
	return page;
}

async function startLevel(page: Page) {
	await start(page).click();
	await expect(cells(page)).toHaveCount(16);
	await cells(page).first().click({ trial: true });
}

/** Enters the solution of the Level, after as many Mistakes as asked for. */
async function solve(page: Page, { mistakes = 0 } = {}) {
	for (const position of await emptyCells(page).evaluateAll((cells) =>
		cells.map((cell) => (cell as HTMLElement).dataset.cell!)
	)) {
		const [x, y] = position.split('-').map(Number);
		const right = Number(SOLUTION[4 * (y - 1) + x - 1]);
		await page.locator(`[data-cell="${position}"]`).click();
		for (; mistakes > 0; mistakes--)
			await page.keyboard.press(String(((right + mistakes) % 4) + 1));
		await page.keyboard.press(String(right));
	}
	await expect(finishScreen(page)).toBeVisible();
}

test.beforeEach(async ({ page, context, browserName }) => {
	if (browserName === 'chromium') {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	}
	await knowsTutorial(page);
});

test('a friend gets the original board, also when it was shared halfway', async ({
	page,
	browser
}) => {
	await page.goto('/');
	await startGame(page);
	const original = await board(page);
	const cell = page.locator(
		`[data-cell="${await emptyCells(page).first().getAttribute('data-cell')}"]`
	);
	await cell.click();
	for (const number of ['1', '2', '3', '4']) await page.keyboard.press(number);
	await expect(cell).not.toHaveAttribute('data-empty');
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	const link = await share(page);

	const other = await friend(browser);
	await other.goto(link);
	await expect(other.getByRole('heading', { name: '4×4 Level' })).toBeVisible();
	await expect(cells(other)).toHaveCount(0);
	await startLevel(other);
	await expect.poll(() => board(other)).toBe(original);
});

test('a shared game goes on under its link, and nobody can start it over', async ({ page }) => {
	await page.goto('/');
	await startGame(page);
	await expect(time(page, '0:01')).toBeVisible();
	const before = await board(page);
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(paused(page).getByRole('button', { name: 'Reset Game' })).toBeVisible();

	const link = await share(page);
	await expect(page).toHaveURL(link);
	await expect(paused(page)).toBeVisible();
	await expect(paused(page).getByRole('button', { name: 'Reset Game' })).toBeHidden();

	// A new game takes the place of the normal game only
	await paused(page).getByRole('button', { name: 'Home' }).click();
	await startGame(page, 6);
	await expect(time(page, '0:01')).toBeVisible();
	await page.goBack();
	await expect(unfinishedGame(page)).toContainText('6×6');
	await expect(startedLevels(page)).toContainText('4×4');

	await page.goto(link);
	await paused(page).getByRole('button', { name: 'Resume' }).click();
	await expect.poll(() => board(page)).toBe(before);
	await expect(time(page, '0:02')).toBeVisible();
});

test('a started Level keeps its time and Mistakes', async ({ page }) => {
	await page.goto(LINK);
	await startLevel(page);
	expect(await board(page)).toBe(GIVENS);
	await page.locator('[data-cell="1-1"]').click();
	await page.keyboard.press('2');
	await expect(page.getByText('Mistakes: 1')).toBeVisible();
	await expect(time(page, '0:01')).toBeVisible();

	await page.goto(LINK);
	await expect(paused(page)).toBeVisible();
	await expect(page.getByText('Mistakes: 1', { exact: true })).toBeVisible();
	await expect(time(page, '0:01')).toBeVisible();
	expect(await board(page)).toMatch(/^\|+$/);

	// From the start page it goes on at once, like the normal game
	await paused(page).getByRole('button', { name: 'Home' }).click();
	await expect(startedLevels(page)).toContainText('0:01');
	await startedLevels(page).click();
	await expect(page).toHaveURL(LINK);
	await expect(time(page, '0:02')).toBeVisible();
	await expect(paused(page)).toBeHidden();
});

test('a Level is started as soon as Start is pressed', async ({ page }) => {
	await page.goto(LINK);
	await startLevel(page);
	await page.goto('/');
	await startedLevels(page).click();
	await expect(cells(page)).toHaveCount(16);
});

test('only the first finish counts, and a Replay changes nothing', async ({ page }) => {
	await page.goto(LINK);
	await startLevel(page);
	await solve(page, { mistakes: 1 });
	await finishScreen(page).getByRole('button', { name: 'Home' }).click();
	await expect(startPage(page)).toBeVisible();
	await expect(startedLevels(page)).toHaveCount(0);

	await page.goto(LINK);
	await expect(result(page)).toContainText('1 Mistake');
	const first = await result(page).textContent();
	await expect(start(page)).toBeHidden();

	await page.getByRole('button', { name: 'Replay' }).click();
	await expect(page.getByText('Replay', { exact: true })).toBeVisible();
	await expect(time(page, '0:01')).toBeVisible();
	await solve(page);
	await expect(finishScreen(page)).toContainText('Replay, just for fun');
	await expect(finishScreen(page)).toContainText('Your Result stays');

	await finishScreen(page).getByRole('button', { name: 'Home' }).click();
	await page.getByRole('button', { name: 'Statistics' }).click();
	await expect(statistics(page, 'Total Games')).toHaveText('1');
	await expect(statistics(page, 'Total Mistakes')).toHaveText('1');
	await page.goto(LINK);
	await expect(result(page)).toHaveText(first!);
});

test('a Replay from the finish screen starts with an empty board', async ({ page }) => {
	await page.goto(LINK);
	await startLevel(page);
	await solve(page);
	await finishScreen(page).getByRole('button', { name: 'Replay' }).click();
	await expect(finishScreen(page)).toBeHidden();
	await expect.poll(() => board(page)).toBe(GIVENS);
});

test('a Result from before sharing counts', async ({ page }) => {
	await page.goto('/');
	await startGame(page);
	await finishGame(page);
	await expect(finishScreen(page)).toBeVisible();
	const link = await share(page);
	await expect(finishScreen(page)).toBeVisible();

	await page.goto(link);
	await expect(result(page)).toBeVisible();
	await expect(start(page)).toBeHidden();
});

test('the first Result stays when a Level is finished in two tabs', async ({ page, context }) => {
	const other = await context.newPage();
	for (const tab of [page, other]) await tab.goto(LINK);
	await startLevel(page);
	// The other tab knows at once that it was started
	await paused(other).getByRole('button', { name: 'Resume' }).click();
	await solve(page, { mistakes: 2 });
	await solve(other);

	await page.goto(LINK);
	await expect(result(page)).toContainText('2 Mistakes');
	await page.getByRole('button', { name: 'Home' }).click();
	await expect(startedLevels(page)).toHaveCount(0);
});

test('a tab that was in the background knows what happened in another one', async ({
	page: normal,
	context
}) => {
	await normal.goto('/');
	await startGame(normal, 6);
	await normal.locator('[data-cell][data-empty]').first().click();
	await normal.keyboard.press('c');
	await normal.keyboard.press('2');
	await expect(time(normal, '0:01')).toBeVisible();
	const before = await board(normal);
	await hideTab(normal);
	const level = await context.newPage();
	await level.goto(LINK);
	await expect(start(level)).toBeVisible();
	await hideTab(level);

	// The tab with the Level only knows the normal game as it was when it opened
	await showTab(normal);
	await paused(normal).getByRole('button', { name: 'Resume' }).click();
	await expect(time(normal, '0:03')).toBeVisible();
	await hideTab(normal);
	await showTab(level);
	await startLevel(level);
	await solve(level, { mistakes: 1 });
	await hideTab(level);

	await showTab(normal);
	await expect(paused(normal)).toBeVisible();
	await expect(time(normal, '0:03')).toBeVisible();
	await paused(normal).getByRole('button', { name: 'Resume' }).click();
	await expect.poll(() => board(normal)).toBe(before);
	await normal.getByRole('button', { name: 'Pause', exact: true }).click();
	await paused(normal).getByRole('button', { name: 'Statistics' }).click();
	await expect(statistics(normal, 'Total Games')).toHaveText('1');
	await expect(statistics(normal, 'Total Mistakes')).toHaveText('1');
});

test('a phone opens its own share menu', async ({ browser }) => {
	const context = await browser.newContext({
		hasTouch: true,
		isMobile: browser.browserType().name() === 'chromium'
	});
	const page = await context.newPage();
	await page.addInitScript(() => {
		navigator.share = async (data) =>
			void ((window as unknown as { shared: unknown }).shared = data);
	});
	await page.goto(LINK);
	await page.getByRole('button', { name: 'Share this board' }).tap();
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { shared: unknown }).shared))
		.toEqual({
			text: 'SudokuSu: a 4×4 Level. Same board for everyone. Can you beat it?',
			url: new URL(LINK, page.url()).href
		});
	await expect(page.getByRole('status')).toBeEmpty();
	await context.close();
});

test('without access to the clipboard, the link is there to copy by hand', async ({ page }) => {
	await page.addInitScript(() => {
		navigator.clipboard.writeText = () => Promise.reject(new Error('not allowed'));
	});
	await page.goto(LINK);
	await page.getByRole('button', { name: 'Share this board' }).click();
	await expect(page.getByLabel('Link')).toHaveValue(new URL(LINK, page.url()).href);
});

test('a 2×2 cannot be shared', async ({ page }) => {
	await page.goto('/');
	await startGame(page, 2);
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(paused(page)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Share this board' })).toBeHidden();
});

for (const [what, link, message] of [
	['damaged', '/classic/4x4/10439x', 'This link is damaged'],
	['unfair', '/classic/4x4/105GfSty', 'This board is not fair']
]) {
	test(`a link that is ${what} is refused`, async ({ page }) => {
		await page.goto(link);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(message);
		await page.getByRole('link', { name: 'Home' }).click();
		await expect(startPage(page)).toBeVisible();
	});
}

test('a chat shows the Size of a Level, but never its board', async ({ request, baseURL }) => {
	const page = await (await request.get(LINK)).text();
	expect(page).toContain('content="SudokuSu: a 4×4 Level"');
	expect(page).toContain(`content="${baseURL}/preview/4x4.png"`);
	const picture = await request.get('/preview/4x4.png');
	expect(picture.headers()['content-type']).toBe('image/png');
	expect((await picture.body()).length).toBeLessThan(300_000); // Chats leave out larger ones

	expect(await (await request.get('/')).text()).not.toContain('og:image');
});
