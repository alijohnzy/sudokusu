import { expect, test, type Page } from '@playwright/test';
import {
	current,
	enter,
	goOn,
	headline,
	line,
	mistakeIn,
	news,
	play,
	quietCells,
	ranking,
	readBoard,
	startMatch
} from '../match';
import {
	cells,
	heading,
	hideTab,
	holdConnection,
	join,
	press,
	showTab,
	watchMovement,
	type Player
} from '../player';

const recap = (page: Page) => page.getByRole('region', { name: 'Recap' });
const earlierTurns = (page: Page) => page.getByRole('region', { name: 'Earlier Turns' });
const slider = (page: Page) => page.getByRole('slider', { name: 'Turn' });
const isEmpty = (page: Page, cell: number) =>
	cells(page)
		.nth(cell)
		.evaluate((cell) => 'empty' in (cell as HTMLElement).dataset);

async function goAway(page: Page) {
	await press(page, 'Back to your Matches');
	await expect(heading(page)).toHaveText('Matches');
}

/** Ada is out and watches, so the others can take as many Turns as they like. */
async function startWithoutAda(...[browser, page]: [Parameters<typeof startMatch>[0], Page]) {
	const { players, path } = await startMatch(browser, { count: 3, page, Size: '6×6' });
	const others = players.filter((player) => player.page !== page);
	await press(page, 'Menu');
	await press(page, 'Leave the Match');
	await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
	await expect(enter(page)).toHaveText('You are out, but you can watch');
	for (const other of others)
		await expect(line(other.page).filter({ hasText: 'Left' })).toHaveCount(1);
	return { others, path };
}

test('a player sees what the others did while they were away, once', async ({ page, browser }) => {
	const { players, path } = await startMatch(browser, { page, Size: '6×6' });
	const [ada, ben] = players;
	await goOn(players);
	await goAway(ada.page);
	const [cell] = await goOn([ben]);

	await ada.page.goto(path);
	await expect(recap(ada.page)).toContainText('While you were away: 1 Turn');
	await expect(recap(ada.page)).toContainText('Your Turn is running: 23 h');
	await expect(recap(ada.page)).toContainText('+1');
	await expect(recap(ada.page)).toBeHidden();
	await expect(news(ada.page)).toContainText(`${ben.nickname} entered`);
	await expect(news(ada.page)).toContainText('Your Turn.');

	// The new number stands out until the player goes on
	await expect(cells(ada.page).nth(cell)).toHaveClass(/theirs/);
	await press(ada.page, 'Show again');
	await expect(recap(ada.page)).toContainText('1 Turn');
	await expect(recap(ada.page)).toBeHidden();
	await cells(ada.page).nth(cell).click();
	await expect(cells(ada.page).nth(cell)).not.toHaveClass(/theirs/);
	await expect(news(ada.page)).toContainText(`${ben.nickname} entered this in Turn 2`);

	await ada.page.reload();
	await expect(news(ada.page)).toContainText('Your Turn.');
	await expect(recap(ada.page)).toBeHidden();
	// Whoever plays has seen everything before it
	await goOn([ada]);
	await ada.page.reload();
	await expect(news(ada.page)).toContainText('You entered');
	await expect(recap(ada.page)).toBeHidden();
});

test('the first tap or key ends the Recap, and still counts', async ({ page, browser }) => {
	const { others, path } = await startWithoutAda(browser, page);
	await goAway(page);
	const filled = await goOn(others, 4);

	await page.goto(path);
	await expect(recap(page)).toContainText('While you were away: 4 Turns');
	// It begins with the board as the player left it
	expect(await isEmpty(page, filled[3])).toBe(true);
	await cells(page).nth(filled[0]).click();
	await expect(recap(page)).toBeHidden();
	await expect(cells(page).nth(filled[0])).toHaveAttribute('aria-selected', 'true');
	for (const cell of filled) expect(await isEmpty(page, cell)).toBe(false);

	await press(page, 'Show again');
	await expect(recap(page)).toBeVisible();
	expect(await isEmpty(page, filled[3])).toBe(true);
	await page.keyboard.press('ArrowRight');
	await expect(recap(page)).toBeHidden();
	await expect(cells(page).nth(filled[0])).toHaveAttribute('aria-selected', 'false');

	await press(page, 'Show again');
	await press(page, 'Skip');
	await expect(recap(page)).toBeHidden();
	await expect(enter(page)).toHaveText('You are out, but you can watch');
});

test('a Turn that somebody takes during the Recap joins its end', async ({ page, browser }) => {
	const { others, path } = await startWithoutAda(browser, page);
	await goAway(page);
	const filled = await goOn(others, 3);
	await page.goto(path);
	await expect(recap(page)).toContainText('While you were away: 3 Turns');
	filled.push(...(await goOn(others)));
	await expect(recap(page)).toContainText('While you were away: 4 Turns');
	await expect(recap(page)).toBeHidden({ timeout: 8000 });
	for (const cell of filled) expect(await isEmpty(page, cell)).toBe(false);
	await expect(news(page)).toContainText('entered');
});

test('looking at another tab or losing the connection is being away too', async ({
	page,
	browser
}) => {
	const { cut, restore } = await holdConnection(page);
	const { others } = await startWithoutAda(browser, page);
	const [first] = await goOn(others);
	await expect.poll(() => isEmpty(page, first)).toBe(false);
	await expect(recap(page)).toBeHidden();

	await hideTab(page);
	const [second] = await goOn(others);
	await showTab(page);
	await expect(recap(page)).toContainText('While you were away: 1 Turn');
	await expect(recap(page)).toBeHidden();
	expect(await isEmpty(page, second)).toBe(false);

	await cut();
	await expect(news(page)).toContainText('There is no connection');
	await goOn(others, 2);
	restore();
	await expect(recap(page)).toContainText('While you were away: 2 Turns', { timeout: 10_000 });
	await expect(recap(page)).toBeHidden({ timeout: 6000 });
});

test('the Recap leads to the end, and nothing gives it away before', async ({ page, browser }) => {
	const { players, path } = await startMatch(browser, { page, Size: '6×6' });
	const ben = players.find((player) => player.page !== page)!;
	await goAway(page);
	await press(ben.page, 'Menu');
	await press(ben.page, 'Leave the Match');
	await ben.page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
	await expect(headline(ben.page)).toContainText('won');

	await page.addInitScript(() => {
		const seen: string[] = [];
		new MutationObserver(() => {
			const all = document.querySelectorAll('section[aria-label]');
			for (const { ariaLabel } of all) if (seen.at(-1) !== ariaLabel) seen.push(ariaLabel!);
		}).observe(document, { childList: true, subtree: true });
		Object.assign(window, { seen });
	});
	await page.goto(path);
	await expect(headline(page)).toHaveText('You won!');
	await expect(ranking(page)).toContainText('Everyone else is out.');
	expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
		'Recap',
		'Final ranking'
	]);

	await page.goto(path);
	await expect(headline(page)).toHaveText('You won!');
	expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
		'Final ranking'
	]);
});

test('earlier Turns can be looked at one by one', async ({ page, browser }) => {
	const { others } = await startWithoutAda(browser, page);
	const filled = await goOn(others, 3);
	await expect.poll(() => isEmpty(page, filled[2])).toBe(false);
	await press(page, 'Menu');
	await press(page, 'Earlier Turns');
	await expect(earlierTurns(page).getByRole('heading')).toHaveText(/^Turn (\d) of \1$/);
	await press(page, 'One back');
	expect(await isEmpty(page, filled[2])).toBe(true);
	expect(await isEmpty(page, filled[1])).toBe(false);
	await page.keyboard.press('ArrowLeft');
	expect(await isEmpty(page, filled[1])).toBe(true);
	await slider(page).fill('0');
	await expect(earlierTurns(page).getByRole('heading')).toHaveText('The start');
	expect(await isEmpty(page, filled[0])).toBe(true);
	await expect(page.getByRole('button', { name: 'One back' })).toBeDisabled();

	// Nothing that happens meanwhile disturbs them
	const [last] = await goOn(others);
	await expect(earlierTurns(page).getByRole('heading')).toHaveText('The start');
	await page.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(earlierTurns(page)).toBeHidden({ timeout: 8000 });
	expect(await isEmpty(page, last)).toBe(false);

	await press(page, 'Menu');
	await press(page, 'Earlier Turns');
	await page.keyboard.press('Escape');
	await expect(earlierTurns(page)).toBeHidden();
});

test('earlier Turns stay open when the own Turn begins', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6' });
	const me = players.find((player) => player.page === page)!;
	if (players[0] !== me) await goOn(players);
	await goOn([me, ...players.filter((player) => player !== me)]);
	await press(page, 'Menu');
	await press(page, 'Earlier Turns');
	await slider(page).fill('0');

	const other = players.find((player) => player !== me)!;
	const board = await readBoard(other.page);
	const [cell] = quietCells(board);
	await play(other.page, cell, board.solution[cell]);
	await expect(earlierTurns(page)).toContainText('Your Turn is running');
	await page.waitForTimeout(500);
	await expect(earlierTurns(page).getByRole('heading')).toHaveText('The start');
});

/** Survival with 1 Life. Everyone but the last one makes a Mistake. */
async function finishMatch(...[browser, page]: [Parameters<typeof startMatch>[0], Page]) {
	const match = await startMatch(browser, { count: 3, page, Size: '6×6', Kind: 'Survival' });
	const { players } = match;
	const lost: Player[] = [];
	let last = -1;
	for (const player of players.slice(0, 2)) {
		const mistake = mistakeIn(await readBoard(player.page), last);
		last = mistake.cell;
		await expect(news(player.page)).toContainText('Your Turn.');
		await play(player.page, mistake.cell, mistake.number);
		lost.push(player);
	}
	return { ...match, lost, winner: players[2] };
}

test('after the end, everyone sees the ranking and can play again', async ({ page, browser }) => {
	const { lost, winner, path } = await finishMatch(browser, page);
	await expect(headline(winner.page)).toHaveText('You won!');
	const [third, second] = lost;
	await expect(headline(third.page)).toHaveText(`${winner.nickname} won`);
	const rows = ranking(third.page).getByRole('listitem');
	await expect(rows.nth(0)).toContainText(winner.nickname);
	// In some weeks, a Quest for one Match gives a Player Level at once
	await expect(rows.nth(1)).toContainText(
		new RegExp(`${second.nickname} [12] No Lives left, Turn 2`)
	);
	await expect(rows.nth(2)).toContainText(/You [12] No Lives left, Turn 1/);

	await press(winner.page, 'Play again');
	await expect(heading(winner.page)).toHaveText('Your Match');
	const next = new URL(winner.page.url()).pathname;
	expect(next).not.toBe(path);
	await expect(ranking(third.page)).toContainText(`${winner.nickname} wants to play again`);
	await join(third.page).click();
	await expect(heading(third.page)).toHaveText('You are in');
	await expect(third.page).toHaveURL(next);

	// Nobody is asked twice, but they can change their mind
	await press(second.page, 'No thanks');
	await expect(ranking(second.page)).not.toContainText('wants to play again');
	await second.page.reload();
	await expect(headline(second.page)).toHaveText(`${winner.nickname} won`);
	await expect(ranking(second.page)).not.toContainText('wants to play again');
	await press(second.page, 'Play again');
	await expect(heading(second.page)).toHaveText('You are in');
	await expect(second.page).toHaveURL(next);

	await third.page.goto(path);
	await press(third.page, 'Go to the next Match');
	await expect(third.page).toHaveURL(next);
});

test('the whole Match can be watched again', async ({ page, browser }) => {
	const { players } = await finishMatch(browser, page);
	await expect(ranking(page)).toBeVisible();
	await press(page, 'Watch the whole Match');
	await expect(ranking(page)).toBeHidden();
	await expect(earlierTurns(page).getByRole('heading')).toHaveText('Turn 1 of 2');
	await expect(current(page)).toHaveCount(1);
	await expect(ranking(page)).toBeVisible();
	await expect(line(page)).toHaveCount(players.length);

	// A tap on a player shows only their numbers here too
	await ranking(page).getByRole('listitem').first().getByRole('button').click();
	await expect(news(page)).toContainText('Score 0, biggest Combo 0, no Mistakes');
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`what moves in a Recap with "${reducedMotion}"`, async ({ page, browser }) => {
		await page.emulateMedia({ reducedMotion });
		const moved = await watchMovement(page);
		const { others, path } = await startWithoutAda(browser, page);
		await goAway(page);
		await goOn(others, 2);
		const shown = await readBoard(others[0].page);
		expect(quietCells(shown).length).toBeGreaterThan(0);
		await others[0].page.close();
		await page.goto(path);
		await expect(recap(page)).toBeVisible();
		await expect(recap(page)).toBeHidden({ timeout: 6000 });
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);
		else expect(await moved()).toContain('transform');
	});
}
