import { expect, test, type Page } from '@playwright/test';
import {
	askBackend,
	goOn,
	headline,
	line,
	mistakeIn,
	news,
	play,
	readBoard,
	startMatch
} from '../match';
import {
	accountButton,
	cells,
	createMatch,
	endSignIn,
	heading,
	hideTab,
	holdConnection,
	join,
	joinMatch,
	newName,
	newNickname,
	newPlayer,
	pick,
	players as invited,
	press,
	showTab,
	signIn,
	signInButton,
	signInOnTheWay,
	startPage
} from '../player';

const card = (page: Page) => page.getByRole('button', { name: /(Match|Your Turn)/ }).first();
const group = (page: Page, name: string) =>
	page.getByRole('region', { name, exact: true }).getByRole('listitem');
const codeField = (page: Page) => page.getByRole('textbox', { name: 'Code' });

/** Opens the Matches page the way players do */
async function openMatches(page: Page) {
	await page.goto('/');
	await card(page).click();
	await expect(heading(page)).toHaveText('Matches');
}

test('the card on the start page and the Matches page say whose Turn it is', async ({
	page,
	browser
}) => {
	const { players, path } = await startMatch(browser, { page, Size: '6×6' });
	const [ada, ben] = players;
	await openMatches(ada.page);
	await expect(group(ada.page, 'Your Turn')).toHaveCount(1);
	await expect(group(ada.page, 'Your Turn')).toContainText(ben.nickname);
	await expect(group(ada.page, 'Your Turn')).toContainText('6×6 Score Match, 1 day per Turn');
	await expect(group(ada.page, 'Your Turn')).toContainText('23 h left');
	await expect(ada.page).toHaveTitle('(1) Sudokusu');

	await ada.page.goto('/');
	await expect(card(ada.page)).toContainText(`Your Turn ${ben.nickname}`);
	await expect(card(ada.page)).toContainText(': 23 h left');
	await ben.page.goto('/');
	await expect(card(ben.page)).toContainText('1 Match Waiting for others');
	await expect(ben.page).toHaveTitle('Sudokusu');

	// Ada plays, and the page of Ben follows
	await card(ada.page).click();
	await group(ada.page, 'Your Turn').getByRole('button').click();
	await expect(ada.page).toHaveURL(path);
	await goOn([ada]);
	await expect(card(ben.page)).toContainText('Your Turn');
	await expect(ben.page).toHaveTitle('(1) Sudokusu');
	await card(ben.page).click();
	await expect(group(ben.page, 'Your Turn')).toContainText('1 new Turn');
	await press(ada.page, 'Back to your Matches');
	await expect(group(ada.page, 'Waiting for others')).toContainText(`${ben.nickname} has the Turn`);
	await press(ada.page, 'Back to the start page');
	await expect(card(ada.page)).toContainText('Waiting for others');
	await expect(ada.page).toHaveTitle('Sudokusu');
});

test('a player sees a new Turn in the title of the tab, whatever they do', async ({
	page,
	browser
}) => {
	const { players } = await startMatch(browser, { page, Size: '6×6' });
	const [ada, ben] = players;
	await ben.page.goto('/');
	await ben.page.getByRole('button', { name: '2×2' }).click();
	await expect(cells(ben.page).first()).toBeVisible();
	await hideTab(ben.page);
	await expect(ben.page).toHaveTitle('Sudokusu');
	await goOn([ada]);
	await expect(ben.page).toHaveTitle('(1) Sudokusu');
	await showTab(ben.page);
});

test('the title counts for somebody who has only ever opened an Invite', async ({
	page,
	browser
}) => {
	const ada = await newPlayer(browser);
	const path = await createMatch(ada, { Size: '6×6' });
	const friend = { page, name: newName(), nickname: newNickname() };
	await page.goto(path);
	await join(page).click();
	await signInOnTheWay(page, friend.name, friend.nickname);
	await expect(heading(page)).toHaveText('You are in');
	await press(ada.page, 'Start with 2 players');
	await expect(line(page)).toHaveCount(2);
	const startsHere = (await line(page).first().getAttribute('aria-label'))!.startsWith('You,');
	if (!startsHere) await goOn([ada, friend]);
	await expect(page).toHaveTitle(/^\(1\) /);
	await goOn([friend, ada]);
	await expect(page).not.toHaveTitle(/^\(/);
});

test('an Invite is on the page until it starts, and warns before the last chance', async ({
	page,
	browser
}) => {
	const [ada, ben] = await Promise.all([newPlayer(browser, page), newPlayer(browser)]);
	const path = await createMatch(ada, { Size: '6×6' });
	await press(page, 'Your Matches');
	await expect(group(page, 'Not started')).toContainText('Nobody has joined yet');
	await joinMatch(ben, path);
	await expect(group(page, 'Not started')).toContainText(ben.nickname);
	await expect(group(page, 'Not started')).toContainText('You can start');
	await press(ben.page, 'Your Matches');
	await expect(group(ben.page, 'Not started')).toContainText(`${ada.nickname} starts it`);

	await group(page, 'Not started').getByRole('button').click();
	await press(page, 'Start with 2 players');
	await expect(cells(page)).toHaveCount(36);
	await expect(group(ben.page, 'Not started')).toHaveCount(0);
	// Both miss a Turn, and the next Missed Turn of either is their last
	const code = path.split('/').at(-1);
	for (let turn = 0; turn < 2; turn++) {
		const before = await news(page).textContent();
		await askBackend(page, 'testPlayers:endTurnIn', { code, seconds: 0 });
		await expect(news(page)).not.toHaveText(before!);
	}
	await press(page, 'Back to your Matches');
	const warning = 'Miss this one too and you are out';
	const warnings = [page, ben.page].map((page) => page.getByText(warning));
	await expect.poll(async () => (await warnings[0].count()) + (await warnings[1].count())).toBe(1);
});

test('the end stays secret until the player looks at it', async ({ page, browser }) => {
	const { players, path } = await startMatch(browser, {
		page,
		Size: '6×6',
		Kind: 'Survival'
	});
	const [ada, ben] = players;
	await openMatches(ben.page);
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(headline(ada.page)).toHaveText(`${ben.nickname} won`);

	await expect(group(ben.page, 'New')).toContainText('See the end');
	await expect(ben.page.getByRole('main')).not.toContainText(/won|out|Score \d/);
	await press(ben.page, 'Back to the start page');
	await expect(card(ben.page)).toContainText('Something is new');

	// Ada wants to play again. Ben reads that after the end, and also on the Matches page.
	await press(ada.page, 'Play again');
	await expect(heading(ada.page)).toHaveText('Your Match');
	await card(ben.page).click();
	await group(ben.page, 'New').getByRole('button').click();
	await expect(headline(ben.page)).toHaveText('You won!');
	await expect(ben.page).toHaveURL(path);
	await press(ben.page, 'Back to your Matches');
	await expect(group(ben.page, 'New')).toContainText(`${ada.nickname} wants to play again`);
	await press(ben.page, 'No thanks');
	await expect(group(ben.page, 'New')).toHaveCount(0);
	await expect(ben.page.getByRole('main')).toContainText('Take turns with 1 to 7 others');

	// They change their mind, with the button at the end
	await ben.page.goto(path);
	await press(ben.page, 'Play again');
	await expect(heading(ben.page)).toHaveText('You are in');
});

test('"Join" on the Matches page leads to the next Match', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', Kind: 'Survival' });
	const [ada, ben] = players;
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(headline(ben.page)).toHaveText('You won!');
	await press(ben.page, 'Back to your Matches');
	await expect(group(ben.page, 'New')).toHaveCount(0);
	await press(ada.page, 'Play again');
	await join(ben.page).click();
	await expect(heading(ben.page)).toHaveText('You are in');
});

test('a hidden player picks a name to play again', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { page, Size: '6×6', Kind: 'Survival' });
	const [ada, ben] = players;
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(headline(ben.page)).toHaveText('You won!');
	// The backend has to know that he has seen it
	await press(ben.page, 'Back to your Matches');
	await expect(heading(ben.page)).toHaveText('Matches');
	await expect(ben.page.getByText('See the end')).toHaveCount(0);
	await ben.page.goto('/');
	await accountButton(ben.page).click();
	await press(ben.page, 'Change');
	await press(ben.page, 'Hide my name');
	await press(ben.page, 'Close');
	await expect(accountButton(ben.page)).toContainText('Hidden');
	await press(ada.page, 'Play again');
	await expect(card(ben.page)).toContainText('Something is new');
	await card(ben.page).click();
	await join(ben.page).click();
	const nickname = newNickname();
	await pick(ben.page, nickname);
	await expect(heading(ben.page)).toHaveText('You are in');
	await expect(invited(ada.page).last()).toContainText(nickname);
});

test('a code opens its Match, and so does a pasted link', async ({ page, browser }) => {
	const ada = await newPlayer(browser);
	const path = await createMatch(ada);
	const code = path.split('/').at(-1)!;
	await openMatches(page);
	await press(page, 'Enter a code');
	await expect(codeField(page)).toBeFocused();
	await codeField(page).pressSequentially('AAAAAA');
	await expect(page.getByRole('dialog')).toContainText('There is no Match with this code');
	await codeField(page).fill('');
	await expect(page.getByRole('dialog')).not.toContainText('There is no Match');
	await codeField(page).pressSequentially(code.toLowerCase());
	await expect(heading(page)).toHaveText(`${ada.nickname} invites you`);

	await page.goBack();
	await press(page, 'Enter a code');
	await codeField(page).fill(`Join my 9×9 Score Match on SudokuSu https://sudokusu.app${path}`);
	await expect(page).toHaveURL(path);
	await expect(heading(page)).toHaveText(`${ada.nickname} invites you`);
});

test('"Cancel" also counts while the code is being looked up', async ({ page, browser }) => {
	const ada = await newPlayer(browser);
	const path = await createMatch(ada);
	await openMatches(page);
	let answer = () => {};
	const isTime = new Promise<void>((resolve) => (answer = resolve));
	await page.route('**/api/query', async (route) => {
		if (route.request().postDataJSON().path === 'matches:show') await isTime;
		await route.continue();
	});
	await press(page, 'Enter a code');
	const asked = page.waitForRequest('**/api/query');
	await codeField(page).fill(path);
	await asked;
	await press(page, 'Cancel');
	await expect(page.getByRole('dialog')).toBeHidden();
	const answered = page.waitForResponse('**/api/query');
	answer();
	await answered;
	await press(page, 'Enter a code');
	await expect(codeField(page)).toHaveValue('');
	await expect(page).toHaveURL('/match');
});

test('whoever signs in next sees their own Matches', async ({ browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	const [ada, ben] = players;
	await openMatches(ben.page);
	await expect(group(ben.page, 'Waiting for others')).toHaveCount(1);
	await ben.page.goto('/');
	await expect(accountButton(ben.page)).toContainText('Synced');
	await endSignIn(ben.page);
	await signIn(ben.page, ada.name);
	await expect(accountButton(ben.page)).toContainText('Synced');
	await expect(card(ben.page)).toContainText(`Your Turn ${ben.nickname}`);
	await expect(ben.page).toHaveTitle('(1) Sudokusu');
	await card(ben.page).click();
	await expect(group(ben.page, 'Your Turn')).toHaveCount(1);
});

test('visitors read what a Match is, and can sign in', async ({ page, browser }) => {
	const { players } = await startMatch(browser, { Size: '6×6' });
	await page.goto('/');
	await expect(card(page)).toContainText('Take turns on one board with 1 to 7 others.');
	await card(page).click();
	await expect(page.getByRole('main')).toContainText('Take turns with 1 to 7 others');
	await signInButton(page).click();
	await page.getByLabel('Test player').fill(players[0].name);
	await press(page, 'Test player');
	await expect(group(page, 'Your Turn')).toHaveCount(1);

	// Whoever signs out takes their Matches along
	await press(page, 'Back to the start page');
	await expect(card(page)).toContainText('Your Turn');
	await accountButton(page).click();
	await press(page, 'Sign out');
	await expect(card(page)).toContainText('Take turns on one board');
	await expect(page).toHaveTitle('Sudokusu');
});

test('without a connection the card says so', async ({ page, context }) => {
	await page.goto('/');
	await expect(card(page)).toContainText('Take turns on one board');
	await context.setOffline(true);
	await hideTab(page);
	await showTab(page);
	await expect(card(page)).toContainText('Matches need a connection.');
	await expect(card(page)).toBeDisabled();
	await context.setOffline(false);
	await hideTab(page);
	await showTab(page);
	await expect(card(page)).toBeEnabled();
});

test('a signed-in player without a connection reads why there is nothing', async ({ page }) => {
	const { cut, restore } = await holdConnection(page);
	await newPlayer(page.context().browser()!, page);
	await expect(card(page)).toContainText('Take turns on one board');
	await cut();
	await expect(card(page)).toContainText('Matches need a connection.');
	await expect(card(page)).toBeDisabled();
	restore();
	await expect(card(page)).toBeEnabled({ timeout: 10_000 });
});

test.describe('while Matches are closed', () => {
	// Safari's requests would pass by the answers in here
	test.use({ serviceWorkers: 'block' });

	test('nothing leads to them', async ({ page }) => {
		await page.route('**/api/query', async (route) => {
			const { path } = route.request().postDataJSON();
			const answer = await route.fetch();
			const json = await answer.json();
			if (path === 'daily:today') json.value.hasMatches = false;
			if (path === 'matches:exist') json.value = false;
			await route.fulfill({ json });
		});
		await page.goto('/');
		await expect(
			page.getByText('Be the first').or(page.getByText('Fastest')).first()
		).toBeVisible();
		await expect(page.getByRole('button', { name: /Matches/ })).toHaveCount(0);
		await expect(startPage(page)).toBeVisible();
		for (const address of ['/match', '/match/new']) {
			await page.goto(address);
			await expect(page.getByText('This page does not exist')).toBeVisible();
			await expect(page.getByRole('button', { name: 'New Match' })).toHaveCount(0);
		}
	});
});
