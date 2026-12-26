import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import {
	board,
	emptyCells,
	finishGame,
	finishScreen,
	startGame,
	startPage,
	unfinishedGame
} from './player';

const OLD = 'https://sudokusu.vercel.app';
const NEW = 'https://sudokusu.app';

test.use({ serviceWorkers: 'block' });

// Both addresses show the game under test, but each keeps its own data, as on a real device
test.beforeEach(async ({ context, baseURL }) => {
	for (const address of [OLD, NEW]) {
		await context.route(`${address}/**`, async (route) => {
			const url = route.request().url().replace(address, baseURL!);
			await route.fulfill({ response: await route.fetch({ url }) });
		});
	}
});

const outOfReach = (route: Route) => route.abort();

/** Plays at the old address, which only works while the new one is out of reach. */
async function playAtOldAddress(context: BrowserContext, play: (page: Page) => Promise<void>) {
	await context.route(`${NEW}/**`, outOfReach);
	const page = await context.newPage();
	await page.goto(OLD);
	await play(page);
	await page.close();
	await context.unroute(`${NEW}/**`, outOfReach);
}

async function start(page: Page, size: number) {
	const isFirstGame = await page.evaluate(() => !localStorage.getItem('tutorial-completed'));
	await startGame(page, size);
	if (isFirstGame) await page.getByRole('button', { name: 'Skip' }).click();
}

/** Plays until something is saved that is worth moving. */
async function startAndPause(page: Page, size: number) {
	await start(page, size);
	await expect(page.getByText('Time: 0:01')).toBeVisible();
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
}

async function goHome(page: Page) {
	await page.getByRole('button', { name: 'Home' }).click();
	await expect(startPage(page)).toBeVisible();
}

async function winGame(page: Page) {
	await start(page, 2);
	await finishGame(page);
	await expect(finishScreen(page)).toBeVisible();
	await goHome(page);
}

async function gamesWon(page: Page) {
	await page.getByRole('button', { name: 'Statistics' }).click();
	const statistics = page.getByRole('dialog', { name: 'Statistics' });
	const total = await statistics.getByText('Total Games').locator('+ p').textContent();
	await statistics.getByRole('button', { name: 'Close' }).click();
	return Number(total);
}

/** Players who arrive for the first time read what changed before anything else. */
async function readNews(page: Page) {
	const news = page.getByRole('dialog', { name: "What's new" });
	await news.getByRole('button', { name: 'Got it' }).click();
	await expect(news).toBeHidden();
}

const arrived = (page: Page) => page.getByText('Your games from the old address are here.');

test('a player of the old address arrives at the new one with everything', async ({
	context,
	page
}) => {
	let before = '';
	await playAtOldAddress(context, async (page) => {
		await winGame(page);
		await start(page, 6);
		const cell = emptyCells(page).first();
		await cell.click();
		await page.keyboard.press('c');
		await page.keyboard.press('3');
		await expect(cell).toHaveText('3');
		before = await board(page);
		await expect(page.getByText('Time: 0:01')).toBeVisible();
		await page.getByRole('button', { name: 'Pause', exact: true }).click();
		await page.getByRole('button', { name: 'Light' }).click();
	});

	await page.goto(OLD);
	await expect(page).toHaveURL(`${NEW}/`);
	await readNews(page);
	await expect(arrived(page)).toBeVisible();
	await expect(page.locator('html')).toHaveClass(/dark/);
	expect(await gamesWon(page)).toBe(1);

	await expect(unfinishedGame(page)).toContainText('6×6');
	await expect(unfinishedGame(page)).toContainText('0:01');
	await unfinishedGame(page).click();
	await expect.poll(() => board(page)).toBe(before);

	await page.goto(NEW);
	await expect(unfinishedGame(page)).toBeVisible();
	await expect(arrived(page)).toBeHidden();
});

test('opening the old address again only adds what is new', async ({ context, page }) => {
	await playAtOldAddress(context, winGame);
	for (const times of ['once', 'twice']) {
		await page.goto(OLD);
		await expect(page).toHaveURL(`${NEW}/`);
		if (times === 'once') await readNews(page);
		expect(await gamesWon(page), times).toBe(1);
	}

	await playAtOldAddress(context, winGame);
	await page.goto(OLD);
	await expect(page).toHaveURL(`${NEW}/`);
	expect(await gamesWon(page)).toBe(2);
});

test('statistics are added up, and an unfinished game at the new address stays', async ({
	context,
	page
}) => {
	await page.goto(NEW);
	await winGame(page);
	await startAndPause(page, 4);
	await playAtOldAddress(context, async (page) => {
		await winGame(page);
		await startAndPause(page, 9);
	});

	await page.goto(OLD);
	await expect(page).toHaveURL(`${NEW}/`);
	expect(await gamesWon(page)).toBe(2);
	await expect(unfinishedGame(page)).toContainText('4×4');
});

test('a game that is open at the new address keeps what arrives', async ({ context, page }) => {
	await playAtOldAddress(context, winGame);
	await page.goto(NEW);
	await expect(startPage(page)).toBeVisible();

	const other = await context.newPage();
	await other.goto(OLD);
	await expect(other).toHaveURL(`${NEW}/`);
	await other.close();

	await readNews(page);
	await winGame(page);
	await page.reload();
	expect(await gamesWon(page)).toBe(2);
});

test('a damaged link changes nothing', async ({ page }) => {
	await page.goto(NEW);
	await startAndPause(page, 4);
	for (const data of ['', 'nonsense', btoa('{"id":"1","statistics":{"modes":5},"game":{}}')]) {
		await page.goto('about:blank');
		await page.goto(`${NEW}/#move=${data}`);
		await expect(unfinishedGame(page)).toContainText('4×4');
		await expect(page).toHaveURL(`${NEW}/`);
		expect(await gamesWon(page)).toBe(0);
	}
});

const statistics = { modes: { 4: { gamesWon: 3 } }, totalGamesWon: 3 };
const time = { timeElapsed: 60, totalTime: 60 };
const linkWith = (game: unknown) =>
	`${NEW}/#move=${btoa(JSON.stringify({ id: '1', statistics, time, game }))}`;

for (const game of [null, { size: 9 }, { size: 9, sudoku: [[1, {}]] }]) {
	test(`statistics arrive with this in the place of a game: ${JSON.stringify(game)}`, async ({
		page
	}) => {
		await page.goto(linkWith(game));
		await readNews(page);
		await expect(arrived(page)).toBeVisible();
		expect(await gamesWon(page)).toBe(3);
	});
}

test('a game from a very old version arrives', async ({ page }) => {
	const cells = [1, 2, 2, 1].map((solution, i) => {
		const isFixed = i > 0;
		const val = isFixed ? solution : 0;
		return [i + 1, { x: (i % 2) + 1, y: i < 2 ? 1 : 2, val, solution, isFixed, isValid: true }];
	});
	const remainingNumbers = [
		[1, 1],
		[2, 0]
	];
	const mistakes = { current: 1, total: 1 };
	await page.goto(linkWith({ size: 2, sudoku: cells, remainingNumbers, mistakes }));
	await readNews(page);
	await unfinishedGame(page).click();
	await expect(page.getByText('Mistakes: 1')).toBeVisible();
	await emptyCells(page).click();
	await page.keyboard.press('1');
	await expect(finishScreen(page)).toBeVisible();
});

test('a game with Symbols arrives, and nothing that the game does not know', async ({ page }) => {
	const cell = { x: 1, y: 1, val: 0, solution: 1, isFixed: false, isValid: true };
	const cells = Array.from({ length: 16 }, (_, i) => {
		const solution = Number('1234341221434321'[i]);
		const place = { x: (i % 4) + 1, y: Math.floor(i / 4) + 1, solution };
		return [i + 1, { ...cell, ...place, ...(i && { val: solution, isFixed: true }) }];
	});
	const game = {
		size: 4,
		symbols: 'greek',
		sudoku: cells,
		remainingNumbers: [1, 2, 3, 4].map((number) => [number, number === 1 ? 1 : 0]),
		mistakes: { current: 0, total: 0 }
	};
	await page.goto(linkWith({ ...game, symbols: 'klingon' }));
	await readNews(page);
	await expect(unfinishedGame(page)).toBeHidden();

	await page.goto('about:blank');
	await page.goto(linkWith({ ...game, letters: '3210' }));
	await expect(startPage(page)).toBeVisible();
	await expect(unfinishedGame(page)).toBeHidden();

	await page.goto('about:blank');
	await page.goto(linkWith({ ...game, letters: '0123' }));
	await expect(unfinishedGame(page)).toHaveAccessibleName(/^Your 4×4 game with Greek letters/);
	await unfinishedGame(page).click();
	await expect(page.getByRole('button', { name: 'Alpha' })).toBeVisible();
	await emptyCells(page).click();
	await page.keyboard.press('1');
	await expect(finishScreen(page)).toBeVisible();
});

test('someone new is sent on from the old address', async ({ page }) => {
	await page.goto(OLD);
	await expect(page).toHaveURL(`${NEW}/`);
	await expect(startPage(page)).toBeVisible();
	await expect(arrived(page)).toBeHidden();
});

/** Makes the page believe that it was opened from an icon on the home screen. */
async function install(page: Page, { on }: { on: 'Android' | 'iPhone' }) {
	await page.addInitScript(
		(vendor) => {
			const matchMedia = window.matchMedia.bind(window);
			window.matchMedia = (query) =>
				matchMedia(query.includes('display-mode: standalone') ? 'all' : query);
			Object.defineProperty(navigator, 'vendor', { value: vendor });
		},
		on === 'iPhone' ? 'Apple Computer, Inc.' : 'Google Inc.'
	);
}

const movedWindow = (page: Page) => page.getByRole('dialog', { name: 'SudokuSu has moved' });

test('an installed game shows how to move', async ({ context, page }) => {
	await playAtOldAddress(context, winGame);
	await install(page, { on: 'Android' });
	await page.goto(OLD);
	await expect(movedWindow(page)).toBeVisible();

	const opening = page.waitForEvent('popup');
	await movedWindow(page).getByRole('link', { name: 'Open sudokusu.app' }).click();
	const newGame = await opening;
	await readNews(newGame);
	expect(await gamesWon(newGame)).toBe(1);

	await movedWindow(page).getByRole('button', { name: 'Not now' }).click();
	await expect(movedWindow(page)).toBeHidden();
	await start(page, 4);
	await expect(page).toHaveURL(`${OLD}/play`);

	// Levels do not move along, so nobody can start one here
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Resume' }).last()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Share this board' })).toBeHidden();
});

test('an installed game on an iPhone moves with copy and paste', async ({ context, page }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await playAtOldAddress(context, winGame);
	const oldGame = page;
	const newGame = await context.newPage();
	await install(oldGame, { on: 'iPhone' });
	await install(newGame, { on: 'iPhone' });

	await newGame.goto(NEW);
	await newGame.evaluate(() => navigator.clipboard.writeText('a shopping list'));
	const paste = newGame.getByRole('button', { name: 'Paste my data' });
	await paste.click();
	await expect(newGame.getByText('Tap "Copy my data" in the old game first.')).toBeVisible();

	await oldGame.goto(OLD);
	await movedWindow(oldGame).getByRole('button', { name: 'Copy my data' }).click();
	await expect(movedWindow(oldGame).getByRole('button', { name: 'Copied' })).toBeVisible();

	await newGame.bringToFront();
	await paste.click();
	await readNews(newGame);
	await expect(arrived(newGame)).toBeVisible();
	expect(await gamesWon(newGame)).toBe(1);
	await expect(paste).toBeHidden();
});
