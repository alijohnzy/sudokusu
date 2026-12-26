import { expect, test, type Page } from '@playwright/test';
import { findSolution } from '../../src/lib/rules/board.ts';
import { groupsOf } from '../../src/lib/rules/combo.ts';
import {
	askBackend,
	certainIn,
	comboIn,
	current,
	emptyIn,
	enter,
	extraMove,
	findCertain,
	goOn,
	headline,
	hints,
	key,
	line,
	marksKey,
	mistakeIn,
	news,
	play,
	possibleIn,
	prepare,
	quietCells,
	readBoard,
	type Shown,
	startMatch
} from '../match';
import {
	barColour,
	cells,
	heading,
	holdConnection,
	newPage,
	press,
	signIn,
	watchMovement
} from '../player';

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
	await expect(line(ada.page).first()).toHaveAccessibleName(/^You, plays now, 23 h left, Score 0/);
	await expect(line(ben.page).last()).toHaveAccessibleName(
		`${ada.nickname}, plays now, 23 h left, Score 0`
	);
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
	await expect(line(ben.page).first()).toHaveAccessibleName(/^You, plays now, 23 h left, Score 0/);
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
	await expect(line(ben.page).last()).toHaveAccessibleName(
		`${ada.nickname}, plays now, 23 h left, Score 0, 2 Lives`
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
	await expect(cells(ada.page).nth(quiet)).not.toHaveAttribute('data-empty');
	const mistake = mistakeIn(await readBoard(ada.page), cell);
	await play(ada.page, mistake.cell, mistake.number);
	await expect(news(ben.page)).toContainText('and is out');
	await expect(headline(ben.page)).toHaveText('You won!');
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
		const winner = best === i ? 'You won!' : `${players[best ?? 0].nickname} won`;
		await expect(headline(page)).toHaveText(best === null ? /share the win$/ : winner);
		await expect(line(page).filter({ hasText: 'You' }).first()).toBeVisible();
		await expect(
			line(players[1 - i].page)
				.filter({ hasText: String(score[i]) })
				.first()
		).toHaveAccessibleName(new RegExp(`(${nickname}|You), Score ${score[i]}`));
	}
});

test('an Extra Move works with the keyboard alone', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	await goOn(players, 4);
	const [{ page }, other] = players;
	await expect(extraMove(page)).toContainText('ready');
	const shown = await readBoard(page);
	const [first, second] = quietCells(shown);
	const picked = page.locator('[data-cell][aria-selected="true"]');
	await expect(key(page, 5)).toContainText('Q');
	await expect(key(page, 6)).toContainText('W');
	const moveTo = async (cell: number, at: number) => {
		const [across, down] = [(cell % 6) - (at % 6), Math.floor(cell / 6) - Math.floor(at / 6)];
		for (let i = 0; i < Math.abs(across); i++)
			await page.keyboard.press(across > 0 ? 'ArrowRight' : 'ArrowLeft');
		for (let i = 0; i < Math.abs(down); i++)
			await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
		await expect(cells(page).nth(cell)).toHaveAttribute('aria-selected', 'true');
		await expect(picked).toHaveCount(1);
	};

	await cells(page).nth(first).click();
	await page.keyboard.press('x');
	await expect(enter(page)).toHaveText('Tap the cell for your second number');
	await moveTo(second, first);
	await page.keyboard.press('Enter');
	await expect(cells(page).nth(second).locator('.second')).toBeVisible();
	// Nothing is selected now, so the arrow keys go on from there
	await moveTo(first, second);
	await page.keyboard.press(String(shown.solution[first]));
	await page.keyboard.press('Enter');
	await expect(cells(other.page).nth(first)).toHaveText(String(shown.solution[first]));
	await expect(cells(page).nth(second)).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press(String(shown.solution[second]));
	await page.keyboard.press('Enter');
	await expect(cells(other.page).nth(second)).toHaveText(String(shown.solution[second]));
	await expect(line(other.page).first()).toHaveAccessibleName(/^You, plays now/);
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
	const usual = await barColour(ben.page);
	await marksKey(ben.page).click();
	await expect.poll(() => barColour(ben.page)).not.toEqual(usual);
	await key(ben.page, first).click();
	await key(ben.page, second).click();
	await expect(marks(ben.page)).toHaveText([String(first), String(second)]);
	await expect(enter(ben.page)).toHaveText('Marks are free');
	await expect(marks(ada.page)).toHaveCount(0);

	// Going to another page saves them, and they are on every device of this player
	await press(ben.page, 'Back to your Matches');
	await expect(heading(ben.page)).toHaveText('Matches');
	expect(await barColour(ben.page)).toEqual(usual);
	const other = await newPage(browser);
	await signIn(other, ben.name);
	await other.goto(path);
	await expect(marks(other)).toHaveText([String(first), String(second)]);

	// What one device saves does not undo what another has saved
	await ben.page.goto(path);
	await expect(marks(ben.page)).toHaveCount(2);
	const next = emptyIn(shown).find((other) => other !== cell && possibleIn(shown, other).length)!;
	const [third] = possibleIn(shown, next);
	await cells(other).nth(next).click();
	await marksKey(other).click();
	await key(other, third).click();
	await press(other, 'Back to your Matches');
	await cells(ben.page).nth(cell).click();
	await marksKey(ben.page).click();
	const isRight = first === shown.solution[cell];
	const [right, wrong] = isRight ? [first, second] : [second, first];
	await key(ben.page, right).click();
	await press(ben.page, 'Back to your Matches');
	await expect(heading(ben.page)).toHaveText('Matches');
	await other.goto(path);
	await expect(marks(other)).toHaveText([String(wrong)]);
	await expect(cells(other).nth(next).locator('.guess')).toHaveText([String(third)]);

	// A number that is used now goes away by itself
	const place = groupsOf(shown.size, cell)
		.flat()
		.find((i) => !shown.now[i] && i !== cell && shown.solution[i] === wrong)!;
	await play(ada.page, place, wrong);
	await expect(cells(other).nth(place)).not.toHaveAttribute('data-empty');
	await expect(marks(other)).toHaveCount(0);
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

test('with Hints, a certain cell blinks for a stuck player in their own Turn', async ({
	browser
}) => {
	const { players } = await startMatch(browser, { Size: '6×6', Hints: 'On', hasClocks: true });
	const [ada, ben] = players;
	await findCertain(players);
	const wait = (milliseconds: number) =>
		Promise.all(players.map(({ page }) => page.clock.fastForward(milliseconds)));
	const shown = await readBoard(ada.page);
	const certain = certainIn(shown);

	await cells(ada.page).nth(certain[0]).click();
	await wait(8000);
	expect(await hints(ada.page)).toEqual([]);
	await wait(2500);
	expect(await hints(ada.page)).toEqual([certain[0]]);
	await expect(cells(ada.page).nth(certain[0])).toHaveAccessibleName(/, only one number fits$/);
	expect(await hints(ben.page)).toEqual([]);

	// The next tap ends it, and nothing blinks behind a window
	await press(ada.page, 'Menu');
	expect(await hints(ada.page)).toEqual([]);
	await wait(11_000);
	expect(await hints(ada.page)).toEqual([]);
	await press(ada.page, 'Close');
	await wait(11_000);
	expect(await hints(ada.page)).toEqual([certain[0]]);

	// Ben did nothing all the time, but his Turn has only just begun
	const other = quietCells(shown).find((cell) => !certain.includes(cell))!;
	await play(ada.page, other, shown.solution[other]);
	await expect(news(ben.page)).toContainText('Your Turn.');
	expect(await hints(ben.page)).toEqual([]);
	const next = certainIn(await readBoard(ben.page));
	expect(next).toEqual(expect.arrayContaining(certain));
	await wait(10_500);
	expect(await hints(ben.page)).toEqual([next[0]]);
	expect(await hints(ada.page)).toEqual([]);
});

test('during an Extra Move, only a cell that can be next blinks', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', Hints: 'On', hasClocks: true });
	const [ada] = players;
	await goOn(players, 4);
	await findCertain(players, 2);
	const shown = await readBoard(ada.page);
	const [second, other, ...others] = certainIn(shown);
	const first = quietCells(shown).find((cell) => ![second, other, ...others].includes(cell))!;
	await extraMove(ada.page).click();
	await cells(ada.page).nth(second).click();
	await ada.page.clock.fastForward(10_500);
	expect(await hints(ada.page)).toEqual([other]);
	await play(ada.page, first, shown.solution[first]);
	await expect(enter(ada.page)).toHaveText('Pick a number');
	await ada.page.clock.fastForward(10_500);
	expect(await hints(ada.page)).toEqual([second]);
});

test('without Hints, nothing blinks', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', hasClocks: true });
	const [{ page }] = players;
	await findCertain(players);
	await page.clock.fastForward(11_000);
	expect(await hints(page)).toEqual([]);
});

test('two missed Turns in a row put a player out', async ({ browser }) => {
	const { players, code } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const endTurn = () => askBackend(ada.page, 'testPlayers:endTurnIn', { code, seconds: 3.5 });
	await endTurn();
	const time = line(ben.page).last();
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
	await expect(headline(ben.page)).toHaveText('You won!', { timeout: 6000 });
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
	await expect(line(ada.page).filter({ hasText: 'Left' })).toHaveAccessibleName(
		`${ben.nickname}, Score 0, Left`
	);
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
	await expect(headline(ada.page)).toHaveText('You won!');
	await expect(headline(ben.page)).toHaveText(`${ada.nickname} won`);
});

test('a tap on a player shows only their numbers', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const [first] = quietCells(shown);
	await play(ada.page, first, shown.solution[first]);
	await expect(cells(ben.page).nth(first)).not.toHaveAttribute('data-empty');
	const theirs = line(ben.page).filter({ hasNotText: 'You' }).first();
	await expect(theirs).toHaveAccessibleName(new RegExp(ada.nickname));
	await theirs.click();
	await expect(news(ben.page)).toHaveText(`${ada.nickname}: Score 1, biggest Combo 0, no Mistakes`);
	await expect(cells(ben.page).nth(first)).toHaveClass(/theirs/);
	await expect(ben.page.locator('[data-cell].faint')).toHaveCount(35);
	await theirs.click();
	await expect(ben.page.locator('[data-cell].faint')).toHaveCount(0);
});

test('pictures keep their colours, and a corner has the one of the player', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', Symbols: 'Christmas' });
	const [ada, ben] = players;
	const signs = await key(ada.page, 1)
		.locator('xpath=..')
		.locator('[data-numpad]')
		.evaluateAll((keys) => keys.map((key) => key.getAttribute('aria-label')!));
	const colours = (page: Page, sign: string) =>
		cells(page).evaluateAll(
			(all, sign) =>
				all
					.filter((cell) => cell.ariaLabel!.includes(`: ${sign}`))
					.map((cell) =>
						[...cell.querySelectorAll('path')].map((path) => getComputedStyle(path).fill)
					),
			sign
		);
	const numbers = await cells(ada.page).evaluateAll(
		(all, signs) => all.map((cell) => signs.indexOf(cell.ariaLabel!.split(': ')[1]) + 1),
		signs
	);
	const solution = findSolution(6, numbers)!;
	const cell = numbers.findIndex((number, i) => !number && numbers.includes(solution[i]));
	await expect(ben.page.locator('.corner')).toHaveCount(0);

	await cells(ada.page).nth(cell).click();
	await key(ada.page, solution[cell]).click();
	await enter(ada.page).click();
	await expect(cells(ben.page).nth(cell).locator('.corner')).toBeVisible();
	const all = await colours(ben.page, signs[solution[cell] - 1]);
	expect(all.length).toBeGreaterThan(1);
	for (const one of all) expect(one).toEqual(all[0]);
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
	const { cut, restore } = await holdConnection(page);
	const { players } = await startMatch(browser, { page, Size: '6×6' });
	await cut();
	await expect(news(page)).toContainText('There is no connection');
	await expect(enter(page)).toHaveText('No connection');

	// The others go on without this player
	const shown = await readBoard(page);
	const [first] = quietCells(shown);
	const [ada] = players;
	if (ada.page !== page) await play(ada.page, first, shown.solution[first]);
	restore();
	await expect(news(page)).toContainText(ada.page === page ? 'Your Turn.' : ada.nickname, {
		timeout: 10_000
	});
	await expect(enter(page)).toHaveText('Pick a cell');
});

test('8 players fit on a small phone, and nobody moves', async ({ browser }) => {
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
	const places = () =>
		line(page).evaluateAll((all) =>
			all.map((player) => {
				const { x, y, width, height } = player.getBoundingClientRect();
				return [x, y, width, height].map(Math.round);
			})
		);
	const before = await places();
	const shown = await readBoard(page);
	const [first] = quietCells(shown);
	await play(players[0].page, first, shown.solution[first]);
	await expect(cells(page).nth(first)).not.toHaveAttribute('data-empty');
	expect(await isWide()).toBe(false);
	await expect(current(page, players[1].page === page ? 'You' : players[1].nickname)).toBeVisible();
	expect(await places()).toEqual(before);
	const [box, last] = await Promise.all([
		page.locator('main').boundingBox(),
		line(page).last().boundingBox()
	]);
	expect(last!.x + last!.width).toBeLessThanOrEqual(box!.x + box!.width);
});

for (const [name, width, height] of [
	['an iPhone in Safari', 390, 664],
	['a small phone in Chrome', 360, 660],
	['a small laptop', 1280, 680]
] as const) {
	test(`a whole Turn needs no scrolling on ${name}`, async ({ page, browser }) => {
		await page.setViewportSize({ width, height });
		await startMatch(browser, { page, count: 3, Kind: 'Survival' });
		await expect(enter(page)).toBeInViewport({ ratio: 1 });
		const over = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
		expect(await over()).toBeLessThanOrEqual(0);
	});
}

test('everyone in a Match has the letters that it has drawn', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6', Symbols: 'Japanese' });
	const [names, others] = await Promise.all(
		players.map(({ page }) =>
			page
				.locator('[data-numpad]')
				.evaluateAll((all) => all.map((key) => key.getAttribute('aria-label')!))
		)
	);
	expect(others).toEqual(names);
	expect(new Set(names).size).toBe(6);
	const [{ page }] = players;
	const onBoard = new RegExp(`: (${names.join('|')})\\b`);
	const given = page.locator('[data-cell]:not([data-empty])').first();
	await expect(given).toHaveAccessibleName(onBoard);
	await expect(key(page, 1)).toContainText(`(${names[0]})`);
	await expect(key(page, 1)).toContainText(/\d left|done/);
});

test('during a break of all Matches nobody can play', async ({ browser }) => {
	const { players, path } = await startMatch(browser, {
		Size: '6×6',
		Hints: 'On',
		hasClocks: true
	});
	const [{ page }] = players;
	await findCertain(players);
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
	await page.clock.fastForward(11_000);
	expect(await hints(page)).toEqual([]);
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
