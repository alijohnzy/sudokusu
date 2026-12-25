import { expect, test, type Page } from '@playwright/test';
import {
	enter,
	extraMove,
	goOn,
	line,
	marksKey,
	mistakeIn,
	news,
	play,
	prepare,
	quietCells,
	readBoard,
	startMatch
} from '../match';
import { cells, createMatch, heading, newPlayer, press, watchMovement } from '../player';

const tip = (page: Page) => news(page).getByRole('button');
const rules = (page: Page) => page.getByRole('dialog', { name: 'How a Match works' });

const SMALL = { width: 360, height: 640 };
test.use({ viewport: SMALL });

const boardTop = (page: Page) =>
	cells(page)
		.first()
		.evaluate((cell) => Math.round(cell.getBoundingClientRect().top + scrollY));

test('a tip explains each rule once, when it matters for the first time', async ({
	page,
	browser
}) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', hasTips: true });
	const [ada, ben] = players;
	await ben.page.setViewportSize(SMALL);
	await expect(tip(ada.page)).toHaveText(
		'Your Turn. One number in any empty cell. Right is +1, wrong is −1.'
	);
	await expect(tip(ben.page)).toContainText('Turns. Whoever is in front plays.');

	// While others play, the news come back after a while. In the own Turn the tip waits.
	const top = await boardTop(ben.page);
	await expect(tip(ben.page)).toBeHidden({ timeout: 9000 });
	await expect(news(ben.page)).toContainText(`${ada.nickname} has until`);
	expect(await boardTop(ben.page)).toBe(top);
	await expect(tip(ada.page)).toContainText('Your Turn.');

	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(tip(ada.page)).toHaveText(
		'Mistake. It costs 1 point. The number stays crossed out, so nobody tries it again.'
	);
	expect(await boardTop(ada.page)).toBe(top);
	await expect(tip(ben.page)).toContainText('Your Turn.');

	// Nobody reads the same twice
	await goOn([ben]);
	await expect(news(ada.page)).toContainText('+1. Your Turn.');
	await expect(tip(ada.page)).toHaveCount(0);
	await goOn([ada]);
	await expect(news(ben.page)).toContainText('+1. Your Turn.');
	await expect(tip(ben.page)).toHaveCount(0);
});

test('a tip that nobody has followed yet comes again', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', hasTips: true });
	const [ada] = players;
	await expect(tip(ada.page)).toContainText('Your Turn.');
	await ada.page.reload();
	await expect(tip(ada.page)).toContainText('Your Turn.');
	await goOn([ada]);
	await ada.page.reload();
	await expect(line(ada.page)).toHaveCount(2);
	await expect(news(ada.page)).toBeVisible();
	await expect(news(ada.page)).not.toContainText('One number in any empty cell');
});

test('the tip about the Extra Move goes along through all steps', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', hasTips: true });
	const [ada] = players;
	await goOn(players, 4);
	await expect(tip(ada.page)).toHaveText(
		'Extra Move. You can fill 2 cells in this Turn. Tap its button first.'
	);
	const shown = await readBoard(ada.page);
	const [first, second] = quietCells(shown);
	await extraMove(ada.page).click();
	await expect(tip(ada.page)).toHaveText('Extra Move. Tap the cell for your second number.');
	await cells(ada.page).nth(second).click();
	await expect(tip(ada.page)).toContainText('Now your first number, in any other cell.');
	await play(ada.page, first, shown.solution[first]);
	await expect(tip(ada.page)).toHaveText('Right! Now the number for the dashed cell.');
	await prepare(ada.page, second, shown.solution[second]);
	await enter(ada.page).click();
	await expect(news(ada.page)).not.toContainText('Right!');
});

test('no tip gets in the way of the Recap', async ({ page, browser }) => {
	const { players, path } = await startMatch(browser, { page, Size: '6×6', hasTips: true });
	const [ada, ben] = players;
	await goOn(players, 3);
	await press(ada.page, 'Back to your Matches');
	await expect(heading(ada.page)).toHaveText('Matches');
	await goOn([ben]);

	const recap = ada.page.getByRole('region', { name: 'Recap' });
	await ada.page.goto(path);
	await expect(recap).toContainText('+1');
	expect(await tip(ada.page).count()).toBe(0);
	await expect(recap).toBeHidden();
	await expect(tip(ada.page)).toContainText('Extra Move. You can fill 2 cells');
});

for (const [marks, text] of [
	['Secret', 'Pencil Marks. Only you see them, and they are free at any time.'],
	[
		'Open',
		'Open Pencil Marks take your Turn, and everyone sees them. Next time, you have to enter a number.'
	]
]) {
	test(`${marks} Pencil Marks are explained at the first tap`, async ({ page, browser }) => {
		const { players } = await startMatch(browser, {
			page,
			Size: '6×6',
			'Pencil Marks': marks,
			hasTips: true
		});
		const [ada] = players;
		await ada.page.setViewportSize(SMALL);
		await expect(tip(ada.page)).toContainText('Your Turn.');
		const top = await boardTop(ada.page);
		await marksKey(ada.page).click();
		await expect(tip(ada.page)).toHaveText(text);
		expect(await boardTop(ada.page)).toBe(top);
		await marksKey(ada.page).click();
		await expect(tip(ada.page)).toHaveCount(0);
	});
}

test('"How a Match works" has only the rules of this Match', async ({ page, browser }) => {
	const names = rules(page).getByRole('heading', { level: 3 });
	const ada = await newPlayer(browser);
	const link = 'How a Match works';
	await page.goto(await createMatch(ada));
	await expect(heading(page)).toHaveText(`${ada.nickname} invites you`);
	await press(page, link);
	const all = ['Turns', 'Score', 'Combo', 'Extra Move', 'Pencil Marks', 'Time'];
	await expect(names).toHaveText(all);
	await expect(rules(page)).toContainText('1 day per Turn');
	await press(page, 'Close');
	await expect(rules(page)).toBeHidden();

	const choices = { Kind: 'Survival', 'Pencil Marks': 'Open', Symbols: 'Greek', Time: '5 minutes' };
	await page.goto(await createMatch(ada, choices));
	await press(page, link);
	await expect(names).toHaveText([
		'Turns',
		'Score',
		'Lives',
		'Combo',
		'Extra Move',
		'Open Pencil Marks',
		'Greek letters',
		'Time'
	]);
	await expect(rules(page)).toContainText('5 minutes per Turn');
});

test('a tap on a tip and the menu lead to all rules', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', hasTips: true });
	const [ada] = players;
	await tip(ada.page).click();
	await expect(rules(ada.page)).toBeVisible();
	await press(ada.page, 'Close');
	await press(ada.page, 'Menu');
	await press(ada.page, 'How a Match works');
	await expect(rules(ada.page)).toBeVisible();
	await press(ada.page, 'Close');
	await expect(tip(ada.page)).toContainText('Your Turn.');
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`the pictures of the rules with "${reducedMotion}"`, async ({ page, browser }) => {
		const path = await createMatch(await newPlayer(browser));
		await page.emulateMedia({ reducedMotion });
		const moved = await watchMovement(page);
		await page.goto(path);
		await press(page, 'How a Match works');
		await expect(rules(page)).toBeVisible();
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);
		else await expect.poll(moved).toContain('transform');
	});
}

test('a Nickname can be reported by email', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', count: 3 });
	const [ada, ben, cem] = players;
	await press(ada.page, 'Menu');
	await press(ada.page, 'Report a Nickname');
	const links = ada.page.getByRole('dialog').getByRole('link');
	await expect(links).toHaveCount(2);
	for (const { nickname } of [ben, cem]) {
		const link = ada.page.getByRole('link', { name: nickname });
		await expect(link).toHaveAttribute('href', /^mailto:caygin@duck\.com\?subject=/);
		const { searchParams } = new URL((await link.getAttribute('href'))!);
		expect(searchParams.get('subject')).toContain(nickname);
		expect(searchParams.get('body')).toContain(`"${nickname}"`);
	}
});
