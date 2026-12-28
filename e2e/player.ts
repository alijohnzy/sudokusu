import {
	expect,
	type Browser,
	type Locator,
	type Page,
	type WebSocketRoute
} from '@playwright/test';
import { findSolution } from '../src/lib/rules/board.ts';
import { dailyGivens, readDaily } from '../src/lib/rules/daily.ts';

// What a player does, shared by all tests

/** The one on this computer, see scripts/backend.ts */
export const BACKEND = 'http://127.0.0.1:3210';

/** Players who know the tutorial do not see it again. */
export const knowsTutorial = (page: Page) =>
	page.addInitScript(() => localStorage.setItem('tutorial-completed', 'true'));

export const startPage = (page: Page) => page.getByRole('heading', { name: 'SudokuSu' });
export const emptyCells = (page: Page) => page.locator('[data-cell][data-empty]');
export const paused = (page: Page) => page.getByRole('dialog', { name: 'Game Paused' });
export const finishScreen = (page: Page) => page.getByRole('dialog', { name: 'Congratulations!' });
/** The card on the start page that leads back to the unfinished game */
export const unfinishedGame = (page: Page) => page.getByRole('button', { name: /^Your .* game/ });

/** Starts a new game from the start page, without the tutorial. */
export async function startGame(page: Page, size = 4) {
	const isNew = await page.evaluate(() => !localStorage.getItem('tutorial-completed'));
	await page.getByRole('button', { name: `${size}×${size}`, exact: true }).click();
	if (isNew) {
		await page.getByRole('button', { name: 'Skip' }).click();
		// Its board has cells too
		await expect(page.getByRole('dialog')).toHaveCount(0);
	}
	await expect(cells(page)).toHaveCount(size * size);
	// Waits until the page has finished changing. A tap before that is tested in motion.test.ts.
	await cells(page).first().click({ trial: true });
}

/** Everything written on the board with its pencil marks, so only | when it is hidden */
export const board = (page: Page) =>
	page
		.locator('[data-cell]')
		.evaluateAll((cells) => cells.map((cell) => cell.textContent!.replace(/\s+/g, '')).join('|'));

/** Paints these colours over each other, and says what comes out as [red, green, blue] */
const mix = (page: Page, colours: string[]) =>
	page.evaluate((colours) => {
		const canvas = document.createElement('canvas').getContext('2d')!;
		for (const colour of colours) {
			canvas.fillStyle = colour;
			canvas.fillRect(0, 0, 1, 1);
		}
		return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)];
	}, colours);
/** The colour behind an element */
export const background = async (locator: Locator) =>
	mix(
		locator.page(),
		await locator.evaluate((element) => {
			const colours: string[] = [];
			for (let e: Element | null = element; e; e = e.parentElement) {
				colours.unshift(getComputedStyle(e).backgroundColor);
			}
			return colours;
		})
	);
/** The colour that a phone gives to its own bar above an installed game */
export const barColour = async (page: Page) =>
	mix(page, [(await page.locator('meta[name="theme-color"]').getAttribute('content'))!]);

/** Clicks what is at that place right now. Playwright's own click waits until nothing moves. */
export async function clickNow(page: Page, selector: string) {
	const { x, y } = await page.locator(selector).evaluate((element) => {
		element.scrollIntoView({ block: 'nearest' });
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x: x + width / 2, y: y + height / 2 };
	});
	await page.mouse.click(x, y);
}

/** The numbers that can go in the selected cell. The keys and a keyboard enter no others. */
export const offered = (page: Page) =>
	page
		.locator('[data-numpad]:enabled')
		.evaluateAll((keys) => keys.map((key) => (key as HTMLElement).dataset.numpad!));

/** Tries every number in every empty cell, until the board is finished. */
export async function finishGame(page: Page) {
	const positions = await emptyCells(page).evaluateAll((cells) =>
		cells.map((cell) => (cell as HTMLElement).dataset.cell)
	);
	for (const position of positions) {
		const cell = `[data-cell="${position}"]`;
		await clickNow(page, cell);
		for (const number of await offered(page)) {
			await page.keyboard.press(number);
			if (!(await page.locator(cell).getAttribute('aria-invalid'))) break;
		}
	}
	await expect(emptyCells(page)).toHaveCount(0);
}

/** What the browser tells the page when the player leaves its tab for another tab or app. */
export const hideTab = (page: Page) => setVisibility(page, 'hidden');
export const showTab = (page: Page) => setVisibility(page, 'visible');

const setVisibility = (page: Page, state: DocumentVisibilityState) =>
	page.evaluate((state) => {
		const configurable = true;
		Object.defineProperty(document, 'hidden', { value: state === 'hidden', configurable });
		Object.defineProperty(document, 'visibilityState', { value: state, configurable });
		document.dispatchEvent(new Event('visibilitychange'));
	}, state);

/** A Level that somebody once shared. 4231 1324 3412 2143 is its solution. */
export const LINK = '/classic/4x4/10439xb0';
const SOLUTION = '4231132434122143';

export const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true });
export const cells = (page: Page) => page.locator('[data-cell]:not([role="dialog"] *)');
export const result = (page: Page) => page.getByRole('region', { name: 'Your Result' });
/** The cards of started Levels on the start page */
export const startedLevels = (page: Page) => page.getByRole('button', { name: /^\d×\d Level/ });
export const statistics = (page: Page, name: string) =>
	page.getByRole('heading', { name }).locator('xpath=following-sibling::p');

export async function startLevel(page: Page) {
	await start(page).click();
	await expect(cells(page)).toHaveCount(16);
	await cells(page).first().click({ trial: true });
}

export const leaderboard = (page: Page) => page.getByRole('region', { name: 'Leaderboard' });
/** The row of the player who is looking */
export const ownRow = (page: Page) => leaderboard(page).locator('[aria-current]');

/** Enters the solution of the Level, after as many Mistakes as asked for. */
export async function solve(page: Page, { mistakes = 0, solution = SOLUTION } = {}) {
	for (const position of await emptyCells(page).evaluateAll((cells) =>
		cells.map((cell) => (cell as HTMLElement).dataset.cell!)
	)) {
		const [x, y] = position.split('-').map(Number);
		const right = Number(solution[4 * (y - 1) + x - 1]);
		await page.locator(`[data-cell="${position}"]`).click();
		for (const wrong of (await offered(page)).filter((number) => Number(number) !== right)) {
			if (!mistakes) break;
			await page.keyboard.press(wrong);
			mistakes--;
		}
		await page.keyboard.press(String(right));
	}
	expect(mistakes).toBe(0);
	await expect(finishScreen(page)).toBeVisible();
}

/** Of the 4×4 on the screen. A Daily Level shows Symbols, but its board comes from the day. */
export async function solutionOf(page: Page): Promise<string> {
	const daily = readDaily(new URL(page.url()).pathname);
	const known = daily && dailyGivens(daily.day, 4);
	if (known) return findSolution(4, known)!.join('');
	const shown = await cells(page).evaluateAll((cells) =>
		cells.map((cell) => {
			const { dataset, textContent } = cell as HTMLElement;
			return { at: dataset.cell!, number: Number(textContent) || 0 };
		})
	);
	const givens = Array<number>(16).fill(0);
	for (const { at, number } of shown) {
		const [x, y] = at.split('-').map(Number);
		givens[4 * (y - 1) + x - 1] = number;
	}
	return findSolution(4, givens)!.join('');
}

/** Over the end of a game: finished quests and unlocked pictures */
export const progressNews = (page: Page) => page.getByRole('status', { name: 'Your progress' });

export const signInButton = (page: Page) =>
	page.getByRole('button', { name: 'Sign in', exact: true });
/** Shows the Nickname of the player who is signed in */
export const accountButton = (page: Page) => page.getByRole('button', { name: /^Account/ });
export const press = (page: Page, name: string) => page.getByRole('button', { name }).click();

export const collection = (page: Page) => page.getByRole('list', { name: 'Collection' });
export const foundIn = (page: Page) =>
	collection(page).getByRole('listitem').filter({ hasText: '×' });
export const hiddenIn = (page: Page) =>
	collection(page).getByRole('listitem').filter({ hasText: 'Not found yet' });
/** From the start page. Without a set, it opens at the one that the player has picked. */
export async function openCollection(page: Page, set?: string) {
	await press(page, 'Statistics');
	await press(page, 'Collection');
	await expect(page.getByRole('heading', { name: 'Collection' })).toBeVisible();
	if (set) await page.getByRole('button', { name: new RegExp(`^${set}`) }).click();
}

export const newName = () => `Ada ${crypto.randomUUID()}`;

/** Test players sign in without Google. The same name is the same player. */
export async function signIn(page: Page, name = newName()) {
	await page.goto('/');
	await signInButton(page).click();
	await page.getByLabel('Test player').fill(name);
	await press(page, 'Test player');
	await expect(accountButton(page)).toBeVisible();
}

/** As when the sign-in ran out, or the browser lost it */
export async function endSignIn(page: Page) {
	await page.evaluate(() => {
		for (const key of Object.keys(localStorage)) {
			if (key.includes('sudokusu')) localStorage.removeItem(key);
		}
	});
	await page.reload();
	await expect(signInButton(page)).toBeVisible();
}

/** Signs in for the first time, and stays hidden */
export async function signUp(page: Page, name?: string) {
	await signIn(page, name);
	await press(page, 'Stay hidden');
	await expect(accountButton(page)).toContainText('Hidden');
}

/** Only these letters, because others could make a blocked word by chance */
export const newNickname = () =>
	`Ada ${Array.from({ length: 12 }, () => 'lmrvwxyz'[Math.floor(Math.random() * 8)]).join('')}`;

export const nicknameField = (page: Page) => page.getByRole('textbox', { name: 'Nickname' });

export async function pick(page: Page, nickname: string) {
	await nicknameField(page).fill(nickname);
	await press(page, 'Use this name');
}

/** A Match, as its page shows it */
export const players = (page: Page) =>
	page.getByRole('region', { name: 'Players' }).getByRole('listitem');
export const heading = (page: Page) => page.getByRole('heading', { level: 1 });

/** The big blue button that a guest sees */
export const join = (page: Page) => page.getByRole('button', { name: 'Join', exact: true });

/** On a device of its own */
export const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** Somebody with a Nickname, on a device of their own */
export async function newPlayer(browser: Browser, page?: Page) {
	page ??= await newPage(browser);
	const [name, nickname] = [newName(), newNickname()];
	await signIn(page, name);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	return { page, name, nickname };
}
export type Player = Awaited<ReturnType<typeof newPlayer>>;

/** Creates a Match with these choices, and returns its address */
export async function createMatch(
	{ page }: Pick<Player, 'page'>,
	choices: Record<string, string> = {}
): Promise<string> {
	await page.goto('/match/new');
	for (const [name, choice] of Object.entries(choices)) {
		await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
		await page.getByRole('button', { name: new RegExp(`^${choice}`) }).click();
	}
	await press(page, 'Create');
	await expect(heading(page)).toHaveText('Your Match');
	return new URL(page.url()).pathname;
}

export async function joinMatch({ page }: Pick<Player, 'page'>, path: string): Promise<void> {
	await page.goto(path);
	await join(page).click();
	await expect(heading(page)).toHaveText('You are in');
}

/** Answers the two windows between a wish and an account. A returning player has a Nickname already. */
export async function signInOnTheWay(page: Page, name: string, nickname?: string) {
	await page.getByLabel('Test player').fill(name);
	await press(page, 'Test player');
	if (nickname) await pick(page, nickname);
}

/** Returns functions that cut the live connection and let it come back. Call this before the page opens. */
export async function holdConnection(page: Page) {
	let isCut = false;
	const connections: WebSocketRoute[] = [];
	await page.routeWebSocket(/./, (connection) => {
		if (isCut) return void connection.close();
		connection.connectToServer();
		connections.push(connection);
	});
	return {
		cut: async () => {
			isCut = true;
			for (const connection of connections.splice(0)) await connection.close();
		},
		restore: () => (isCut = false)
	};
}

/** Returns a function that says what has moved since then. Call this before the page opens. */
export async function watchMovement(page: Page) {
	await page.addInitScript(() => {
		const moving = new Set<string>();
		const look = () => {
			for (const animation of document.getAnimations()) {
				const frames = (animation.effect as KeyframeEffect).getKeyframes();
				for (const property of frames.flatMap((frame) => Object.keys(frame))) {
					if (/transform|scale|translate|height|width|top|left/.test(property))
						moving.add(property);
				}
			}
			requestAnimationFrame(look);
		};
		look();
		Object.assign(window, { moving });
	});
	return () =>
		page.evaluate(() => [...(window as unknown as { moving: Set<string> }).moving].sort());
}
