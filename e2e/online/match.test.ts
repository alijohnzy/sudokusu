import { expect, test, type Browser, type Page, type WebSocketRoute } from '@playwright/test';
import { findSolution, type Cells } from '../../src/lib/rules/board.ts';
import { comboAfter, groupsOf } from '../../src/lib/rules/combo.ts';
import type { MatchSize } from '../../src/lib/rules/match.ts';
import {
	BACKEND,
	cells,
	createMatch,
	heading,
	joinMatch,
	newPage,
	newPlayer,
	players as invited,
	press,
	signIn,
	startPage,
	watchMovement
} from '../player';

/** The players in the order of their Turns, whoever plays first */
const line = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('button');
const news = (page: Page) => page.getByRole('main').getByRole('status');
const key = (page: Page, number: number) => page.locator(`[data-numpad="${number}"]`);
const marksKey = (page: Page) => page.getByRole('button', { name: /^Marks/ });
const extraMove = (page: Page) => page.getByRole('button', { name: /^Extra Move/ });
/** The big one, which says what is missing for as long as it does nothing */
const enter = (page: Page) => page.locator('[data-area="keys"] button').last();

/** Starts a Match. The players come back in the order of the first Round. */
async function startMatch(
	browser: Browser,
	{ count = 2, page, ...choices }: { count?: number; page?: Page; [name: string]: unknown } = {}
) {
	const players = await Promise.all(
		Array.from({ length: count }, (_, i) => newPlayer(browser, i ? undefined : page))
	);
	const [creator, ...others] = players;
	const path = await createMatch(creator, choices as Record<string, string>);
	await Promise.all(others.map((player) => joinMatch(player, path)));
	await expect(invited(creator.page)).toHaveCount(count);
	await press(creator.page, `Start with ${count} players`);
	await Promise.all(players.map(({ page }) => expect(line(page)).toHaveCount(count)));
	const names = await line(creator.page).evaluateAll((all) =>
		all.map((player) => player.getAttribute('aria-label')!.split(',')[0])
	);
	const inOrder = names.map((name) => players.find(({ nickname }) => nickname === name) ?? creator);
	return { players: inOrder, path, code: path.split('/').at(-1)! };
}

const askBackend = (page: Page, path: string, args: object) =>
	page.request.post(`${BACKEND}/api/mutation`, { data: { path, args: [args], format: 'json' } });

/** What is on the board, without what a player has only prepared */
async function readBoard(page: Page): Promise<{ size: MatchSize; now: Cells; solution: Cells }> {
	const now = await cells(page).evaluateAll((all) =>
		all.map((cell) => ('empty' in (cell as HTMLElement).dataset ? 0 : Number(cell.textContent)))
	);
	const size = Math.sqrt(now.length) as MatchSize;
	return { size, now, solution: findSolution(size, now)! };
}
type Shown = Awaited<ReturnType<typeof readBoard>>;

const emptyIn = ({ now }: Shown) => [...now.keys()].filter((i) => !now[i]);
const comboIn = ({ size, now, solution }: Shown, cell: number) =>
	comboAfter(size, now.with(cell, solution[cell]), cell);
/** Without a Combo */
const quietCells = (shown: Shown) => emptyIn(shown).filter((cell) => !comboIn(shown, cell).length);
/** Numbers that can go into this cell as far as everybody can see */
const possibleIn = ({ size, now }: Shown, cell: number) => {
	const near = groupsOf(size, cell).flatMap((group) => group.map((i) => now[i]));
	return Array.from({ length: size }, (_, i) => i + 1).filter((number) => !near.includes(number));
};
/** An empty cell, but not the one of the last Mistake, with a wrong number that is possible there */
function mistakeIn(shown: Shown, last = -1): { cell: number; number: number } {
	for (const cell of emptyIn(shown).filter((cell) => cell !== last)) {
		const number = possibleIn(shown, cell).find((number) => number !== shown.solution[cell]);
		if (number) return { cell, number };
	}
	throw new Error('Every empty cell is certain');
}

async function prepare(page: Page, cell: number, number: number) {
	await cells(page).nth(cell).click();
	await key(page, number).click();
}
async function play(page: Page, cell: number, number: number) {
	await prepare(page, cell, number);
	await expect(enter(page)).toHaveText(new RegExp(`^Enter ${number}`));
	await enter(page).click();
}
const colourOf = (page: Page, cell: number) =>
	cells(page)
		.nth(cell)
		.locator('.number')
		.evaluate((number) => getComputedStyle(number).color);

test('players take turns, and everyone sees what the others enter', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const [first, second] = quietCells(shown);
	await expect(news(ada.page)).toContainText('Your Turn.');
	await expect(line(ada.page).first()).toHaveAccessibleName(/^You, plays now, Score 0/);
	await expect(line(ben.page).first()).toHaveAccessibleName(`${ada.nickname}, plays now, Score 0`);
	await expect(news(ben.page)).toContainText(`${ada.nickname} has until`);

	// Nothing happens before the player confirms it
	await prepare(ada.page, first, shown.solution[first]);
	await expect(cells(ada.page).nth(first)).toHaveAccessibleName(/not entered yet/);
	await expect(cells(ben.page).nth(first)).toHaveAttribute('data-empty');
	await enter(ada.page).click();
	for (const { page } of players) {
		await expect(cells(page).nth(first)).not.toHaveAttribute('data-empty');
		await expect(cells(page).nth(first)).toHaveText(String(shown.solution[first]));
	}
	await expect(news(ben.page)).toContainText(
		`${ada.nickname} entered ${shown.solution[first]}, +1. Your Turn.`
	);
	await expect(news(ada.page)).toContainText(`You entered ${shown.solution[first]}, +1.`);
	await expect(line(ben.page).first()).toHaveAccessibleName(/^You, plays now, Score 0/);
	await expect(line(ben.page).last()).toHaveAccessibleName(`${ada.nickname}, Score 1`);

	// Ben prepared nothing, and Ada has to wait
	await prepare(ada.page, second, shown.solution[second]);
	await expect(enter(ada.page)).toHaveText(
		`${shown.solution[second]} is ready. Wait for your Turn`
	);
	await expect(enter(ada.page)).toBeDisabled();
	await ada.page.keyboard.press('Enter');
	await expect(cells(ada.page).nth(second)).toHaveAttribute('data-empty');

	// Every number has the colour of its player, and a tap says the name
	await play(ben.page, second, shown.solution[second]);
	await expect(cells(ada.page).nth(second)).not.toHaveAttribute('data-empty');
	const colours = await Promise.all([first, second].map((cell) => colourOf(ada.page, cell)));
	expect(new Set(colours).size).toBe(2);
	expect(await colourOf(ben.page, first)).toBe(colours[0]);
	await cells(ada.page).nth(second).click();
	await expect(news(ada.page)).toHaveText(`${ben.nickname} entered this`);
	await expect(cells(ada.page).nth(second)).toHaveAccessibleName(
		new RegExp(`: ${shown.solution[second]}, by ${ben.nickname}$`)
	);
});

test('what a player prepared stays, until somebody else makes it impossible', async ({
	browser
}) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const [first, second] = quietCells(shown);
	await prepare(ben.page, second, shown.solution[second]);
	await expect(enter(ben.page)).toHaveText(/is ready/);
	await play(ada.page, first, shown.solution[first]);
	// Ben only has to confirm it. The keyboard can do that too.
	await expect(enter(ben.page)).toHaveText(new RegExp(`^Enter ${shown.solution[second]}`));
	await ben.page.keyboard.press('Enter');
	await expect(cells(ada.page).nth(second)).not.toHaveAttribute('data-empty');

	const [third] = quietCells(await readBoard(ada.page));
	await prepare(ben.page, third, shown.solution[third]);
	await play(ada.page, third, shown.solution[third]);
	await expect(enter(ben.page)).toHaveText('Pick a cell');
	await expect(enter(ben.page)).toBeDisabled();
});

test('a Mistake costs a point, and nobody can repeat it', async ({ browser }) => {
	const { players } = await startMatch(browser, { Kind: 'Survival', Lives: '2 Lives' });
	const [ada, ben] = players;
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await expect(line(ben.page).first()).toHaveAccessibleName(
		`${ada.nickname}, plays now, Score 0, 2 Lives`
	);
	await play(ada.page, cell, number);
	for (const { page } of players) {
		await expect(news(page)).toContainText(`tried a wrong ${number}, −1.`);
		await expect(cells(page).nth(cell)).toHaveAttribute('data-empty');
		// Big for a moment, and small for the rest of the Match
		await expect(cells(page).nth(cell).locator('.wrong')).toHaveText(String(number));
	}
	await expect(line(ben.page).last()).toHaveAccessibleName(`${ada.nickname}, Score -1, 1 Life`);

	await cells(ben.page).nth(cell).click();
	await expect(key(ben.page, number)).toBeDisabled();
	await ben.page.keyboard.press(String(number));
	await expect(enter(ben.page)).toHaveText('Pick a number');
	// The same goes for what the row, column or box has already
	const { now, size } = await readBoard(ben.page);
	const near = groupsOf(size, cell).flatMap((group) => group.map((i) => now[i]));
	const used = near.find(Boolean)!;
	await expect(key(ben.page, used)).toBeDisabled();
	await ben.page.keyboard.press(String(used));
	await expect(enter(ben.page)).toHaveText('Pick a number');

	// A reload shows the same, and the last Life ends the Match
	await ada.page.reload();
	await expect(cells(ada.page).nth(cell).locator('.wrong')).toHaveText(String(number));
	const [quiet] = quietCells(await readBoard(ben.page));
	await play(ben.page, quiet, (await readBoard(ben.page)).solution[quiet]);
	const mistake = mistakeIn(await readBoard(ada.page), cell);
	await play(ada.page, mistake.cell, mistake.number);
	await expect(news(ben.page)).toContainText('and is out');
	await expect(ben.page.getByText('You won')).toBeVisible();
	await expect(line(ben.page).last()).toHaveAccessibleName(`${ada.nickname}, Score -2, No Lives`);
});

test('a whole Match: Combos, Extra Moves and the end', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const score = [0, 0];
	const correct = [0, 0];
	let [hasCombo, hasExtraMove] = [false, false];
	for (let turn = 0; ; turn++) {
		const i = turn % 2;
		const { page } = players[i];
		const other = players[1 - i];
		await expect(line(page).first()).toHaveAccessibleName(/^You, plays now/);
		const shown = await readBoard(page);
		const enterCell = async (shown: Shown, cell: number) => {
			const opened = comboIn(shown, cell);
			await prepare(page, cell, shown.solution[cell]);
			const points = 1 + opened.length;
			const worth = points > 1 ? ` for ${points}` : '';
			await expect(enter(page)).toHaveText(`Enter ${shown.solution[cell]}${worth}`);
			await enter(page).click();
			score[i] += points;
			hasCombo ||= points > 1;
			await expect(news(other.page)).toContainText(
				`${players[i].nickname} entered ${shown.solution[cell]}, ${points > 1 ? 'Combo ' : ''}+${points}`
			);
			for (const open of opened)
				await expect(cells(other.page).nth(open)).toHaveText(String(shown.solution[open]));
			return opened;
		};

		const [first, second] = quietCells(shown);
		if (correct[i] === 2 && second !== undefined) {
			// The cell of the second number comes first, and nobody else sees it before it counts
			await expect(extraMove(page)).toContainText('ready');
			await extraMove(page).click();
			await expect(enter(page)).toHaveText('Tap the cell for your second number');
			await cells(page).nth(second).click();
			await prepare(page, second, shown.solution[second]);
			await expect(enter(page)).toHaveText('This cell is for your second number');
			await expect(cells(other.page).nth(second).locator('.second')).toHaveCount(0);
			await enterCell(shown, first);
			await expect(cells(other.page).nth(second).locator('.second')).toBeVisible();
			await expect(line(page).first()).toHaveAccessibleName(/^You, plays now/);
			// The page has picked that cell already
			await key(page, shown.solution[second]).click();
			await enter(page).click();
			score[i] +=
				1 + comboIn({ ...shown, now: shown.now.with(first, shown.solution[first]) }, second).length;
			correct[i] = 0;
			hasExtraMove = true;
		} else {
			const best = emptyIn(shown).sort(
				(a, b) => comboIn(shown, b).length - comboIn(shown, a).length
			);
			const opened = await enterCell(shown, turn < 4 && first !== undefined ? first : best[0]);
			correct[i] = Math.min(2, correct[i] + 1);
			if (opened.length + 1 === emptyIn(shown).length) break;
		}
		if ((await readBoard(page)).now.every(Boolean)) break;
	}
	expect(hasCombo).toBe(true);
	expect(hasExtraMove).toBe(true);
	const best = score[0] === score[1] ? null : Number(score[1] > score[0]);
	for (const [i, { page, nickname }] of players.entries()) {
		await expect(page.getByText(/ won$/)).toBeVisible();
		if (best !== null)
			await expect(
				page.getByText(best === i ? 'You won' : `${players[best].nickname} won`)
			).toBeVisible();
		await expect(line(page).filter({ hasText: 'You' }).first()).toBeVisible();
		await expect(
			line(players[1 - i].page)
				.filter({ hasText: String(score[i]) })
				.first()
		).toHaveAccessibleName(new RegExp(`(${nickname}|You), Score ${score[i]}`));
	}
});

test('Secret Pencil Marks are free, stay secret and are saved', async ({ browser }) => {
	const { players, path } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const shown = await readBoard(ben.page);
	const cell = emptyIn(shown).find((cell) => possibleIn(shown, cell).length > 1)!;
	const [first, second] = possibleIn(shown, cell);
	const marks = (page: Page) => cells(page).nth(cell).locator('.guess');

	// It is not the Turn of Ben
	await cells(ben.page).nth(cell).click();
	await marksKey(ben.page).click();
	await key(ben.page, first).click();
	await key(ben.page, second).click();
	await expect(marks(ben.page)).toHaveText([String(first), String(second)]);
	await expect(enter(ben.page)).toHaveText('Marks are free');
	await expect(marks(ada.page)).toHaveCount(0);

	// Going to another page saves them, and they are on every device of this player
	await press(ben.page, 'Back to the start page');
	await expect(startPage(ben.page)).toBeVisible();
	const other = await newPage(browser);
	await signIn(other, ben.name);
	await other.goto(path);
	await expect(marks(other)).toHaveText([String(first), String(second)]);

	// A number that is used now goes away by itself
	const used = [first, second].find((number) =>
		groupsOf(shown.size, cell).some((group) =>
			group.some((i) => !shown.now[i] && i !== cell && shown.solution[i] === number)
		)
	)!;
	const place = groupsOf(shown.size, cell)
		.flat()
		.find((i) => !shown.now[i] && i !== cell && shown.solution[i] === used)!;
	await play(ada.page, place, used);
	await expect(cells(other).nth(place)).not.toHaveAttribute('data-empty');
	await expect(marks(other).filter({ hasText: String(used) })).toHaveCount(0);
});

test('Open Pencil Marks take a Turn, and the next one has to be a number', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', 'Pencil Marks': 'Open' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const open = emptyIn(shown).filter((cell) => possibleIn(shown, cell).length > 1);
	const [first, second] = possibleIn(shown, open[0]);
	const marks = (page: Page, cell: number) => cells(page).nth(cell).locator('.guess');

	await marksKey(ada.page).click();
	await prepare(ada.page, open[0], first);
	await expect(marks(ben.page, open[0])).toHaveCount(0);
	await expect(enter(ada.page)).toHaveText('Write marks, uses your Turn');
	await enter(ada.page).click();
	await expect(news(ben.page)).toContainText(`${ada.nickname} wrote Pencil Marks. Your Turn.`);
	await expect(marks(ben.page, open[0])).toHaveText([String(first)]);

	// Ben adds one, and the other keeps the colour of Ada
	await marksKey(ben.page).click();
	await prepare(ben.page, open[0], second);
	await enter(ben.page).click();
	await expect(marks(ada.page, open[0])).toHaveCount(2);
	const colours = await marks(ada.page, open[0]).evaluateAll((all) =>
		all.map((mark) => getComputedStyle(mark).color)
	);
	expect(new Set(colours).size).toBe(2);

	await expect(news(ada.page)).toHaveText('Your Turn. After Pencil Marks, it has to be a number.');
	await expect(marksKey(ada.page)).toBeDisabled();
	await ada.page.keyboard.press('c');
	await expect(marksKey(ada.page)).toHaveAttribute('aria-pressed', 'false');
	await cells(ben.page).nth(open[0]).click();
	await expect(news(ben.page)).toContainText(`${ada.nickname}: ${first}`);
	await expect(news(ben.page)).toContainText(`You: ${second}`);
	const [quiet] = quietCells(shown);
	await play(ada.page, quiet, shown.solution[quiet]);
	await expect(news(ben.page)).toContainText('it has to be a number');
	await expect(marksKey(ada.page)).toBeEnabled();
});

test('two missed Turns in a row put a player out', async ({ browser }) => {
	const { players, code } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const endTurn = () => askBackend(ada.page, 'testPlayers:endTurnIn', { code, seconds: 3.5 });
	await endTurn();
	const time = line(ben.page).first();
	// The page shows the end 2 seconds early
	await expect(time).toContainText('0:01');
	await expect(time).toContainText('0:00');
	await expect(news(ben.page)).toContainText(`${ada.nickname} missed a Turn. Your Turn.`);
	await expect(line(ben.page).last()).toHaveAccessibleName(
		`${ada.nickname}, Score 0, missed the last Turn`
	);

	const shown = await readBoard(ben.page);
	const [first] = quietCells(shown);
	await play(ben.page, first, shown.solution[first]);
	await expect(news(ada.page)).toHaveText(
		'You missed your last Turn. Miss this one too and you are out.'
	);
	await endTurn();
	await expect(ben.page.getByText('You won')).toBeVisible({ timeout: 6000 });
	await expect(line(ben.page).last()).toHaveAccessibleName(`${ada.nickname}, Score 0, Away`);
	await expect(news(ada.page)).toContainText('You missed 2 Turns and are out.');
});

test('leaving asks first and is final', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { count: 3, page, Size: '6×6' });
	const [ada, ben, cem] = players;
	await press(ben.page, 'Menu');
	await expect(ben.page.getByRole('dialog')).toContainText('The highest Score wins');
	await press(ben.page, 'Leave the Match');
	await press(ben.page, 'Stay');
	await expect(line(ada.page).filter({ hasText: 'Left' })).toHaveCount(0);

	await press(ben.page, 'Menu');
	await press(ben.page, 'Leave the Match');
	await ben.page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
	await expect(news(ada.page)).toContainText(`${ben.nickname} left the Match.`);
	await expect(line(ada.page).last()).toHaveAccessibleName(`${ben.nickname}, Score 0, Left`);
	// Ben can still watch
	await expect(enter(ben.page)).toHaveText('You are out, but you can watch');
	const shown = await readBoard(ada.page);
	const [first] = quietCells(shown);
	await play(ada.page, first, shown.solution[first]);
	await expect(cells(ben.page).nth(first)).not.toHaveAttribute('data-empty');
	await press(ben.page, 'Menu');
	await expect(ben.page.getByRole('button', { name: 'Leave the Match' })).toHaveCount(0);
	await press(ben.page, 'Close');

	// The last one left wins at once
	await press(cem.page, 'Menu');
	await press(cem.page, 'Leave the Match');
	await cem.page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
	await expect(ada.page.getByText('You won')).toBeVisible();
	await expect(ben.page.getByText(`${ada.nickname} won`)).toBeVisible();
});

test('a tap on a player shows only their numbers', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const [first] = quietCells(shown);
	await play(ada.page, first, shown.solution[first]);
	const theirs = line(ben.page).filter({ hasNotText: 'You' }).first();
	await expect(theirs).toHaveAccessibleName(new RegExp(ada.nickname));
	await theirs.click();
	await expect(news(ben.page)).toHaveText(`${ada.nickname}: Score 1, biggest Combo 0, no Mistakes`);
	await expect(cells(ben.page).nth(first)).toHaveClass(/theirs/);
	await expect(ben.page.locator('[data-cell].faint')).toHaveCount(35);
	await theirs.click();
	await expect(ben.page.locator('[data-cell].faint')).toHaveCount(0);
});

test('with Symbols, everything says and shows them', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', Symbols: 'Greek' });
	const [ada, ben] = players;
	const names = await key(ada.page, 1)
		.locator('xpath=..')
		.locator('[data-numpad]')
		.evaluateAll((keys) => keys.map((key) => key.getAttribute('aria-label')!));
	expect(names).toHaveLength(6);
	const labels = await cells(ada.page).evaluateAll((all) =>
		all.map((cell) => cell.getAttribute('aria-label')!.split(': ')[1])
	);
	const now = labels.map((label) => names.indexOf(label) + 1);
	const shown = { size: 6 as const, now, solution: findSolution(6, now)! };
	const [first] = quietCells(shown);
	await cells(ada.page).nth(first).click();
	await key(ada.page, shown.solution[first]).click();
	await expect(enter(ada.page).locator('svg')).toBeVisible();
	await enter(ada.page).click();
	await expect(cells(ben.page).nth(first)).toHaveAccessibleName(
		new RegExp(`: ${names[shown.solution[first] - 1]}, by ${ada.nickname}`)
	);
	await expect(news(ben.page).locator('svg')).toBeVisible();
});

test('a Turn counts once, whichever device of a player is quicker', async ({ browser }) => {
	const { players, path } = await startMatch(browser, { Size: '6×6' });
	const [ada] = players;
	const other = await newPage(browser);
	await signIn(other, ada.name);
	await other.goto(path);
	await expect(cells(other)).toHaveCount(36);
	const shown = await readBoard(ada.page);
	const [first, second] = quietCells(shown);
	await prepare(other, first, shown.solution[first]);
	await play(ada.page, second, shown.solution[second]);
	await expect(cells(other).nth(second)).not.toHaveAttribute('data-empty');
	await expect(enter(other)).toHaveText(/Wait for your Turn/);
});

test('without a connection a Match says so, and goes on afterwards', async ({ page, browser }) => {
	let isCut = false;
	const connections: WebSocketRoute[] = [];
	await page.routeWebSocket(/./, (connection) => {
		if (isCut) return void connection.close();
		connection.connectToServer();
		connections.push(connection);
	});
	const { players } = await startMatch(browser, { page, Size: '6×6' });
	isCut = true;
	for (const connection of connections) await connection.close();
	await expect(news(page)).toContainText('There is no connection');
	await expect(enter(page)).toHaveText('No connection');

	// The others go on without this player
	const shown = await readBoard(page);
	const [first] = quietCells(shown);
	const [ada] = players;
	if (ada.page !== page) await play(ada.page, first, shown.solution[first]);
	isCut = false;
	await expect(news(page)).toContainText(ada.page === page ? 'Your Turn.' : ada.nickname, {
		timeout: 10_000
	});
	await expect(enter(page)).toHaveText('Pick a cell');
});

test('8 players fit on a small phone', async ({ browser }) => {
	test.slow();
	const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
	const page = await context.newPage();
	const { players } = await startMatch(browser, {
		count: 8,
		page,
		Kind: 'Survival',
		Lives: '3 Lives'
	});
	await expect(line(page)).toHaveCount(8);
	const isWide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	expect(await isWide()).toBe(false);
	const shown = await readBoard(page);
	const [first] = quietCells(shown);
	await play(players[0].page, first, shown.solution[first]);
	await expect(cells(page).nth(first)).not.toHaveAttribute('data-empty');
	expect(await isWide()).toBe(false);
	const [box, last] = await Promise.all([
		page.locator('main').boundingBox(),
		line(page).last().boundingBox()
	]);
	expect(last!.x + last!.width).toBeLessThanOrEqual(box!.x + box!.width);
});

test('during a break of all Matches nobody can play', async ({ browser }) => {
	const { players, path } = await startMatch(browser, { Size: '6×6' });
	const [{ page }] = players;
	// Pausing the backend would pause the other tests as well
	await page.routeWebSocket(/./, (socket) => {
		const server = socket.connectToServer();
		server.onMessage((message) =>
			socket.send(String(message).replaceAll('"isPaused":false', '"isPaused":true'))
		);
	});
	await page.goto(path);
	await expect(news(page)).toContainText('Matches are having a short break');
	await expect(enter(page)).toBeDisabled();
	await expect(heading(page)).toHaveText('6×6 Score Match');
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`what moves in a Match with "${reducedMotion}"`, async ({ page, browser }) => {
		await page.emulateMedia({ reducedMotion });
		const moved = await watchMovement(page);
		const { players } = await startMatch(browser, { page, 'Time per Turn': '1 minute' });
		const [ada, ben] = players;
		await expect(page.getByRole('timer')).toBeHidden({ timeout: 6000 });
		const shown = await readBoard(ada.page);
		const { cell, number } = mistakeIn(shown);
		await play(ada.page, cell, number);
		const [first] = quietCells(shown).filter((i) => i !== cell);
		await play(ben.page, first, shown.solution[first]);
		await expect(cells(page).nth(first)).not.toHaveAttribute('data-empty');
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);
		else expect(await moved()).toContain('transform');
	});
}
