import { expect, test, type Browser, type Page } from '@playwright/test';
import { headline, line, mistakeIn, news, play, ranking, readBoard, startMatch } from '../match';
import { cells, heading, holdConnection, join, newPlayer, press, signInButton } from '../player';

const rows = (page: Page) => page.getByRole('main').getByRole('listitem');

/** Ada makes a Mistake and loses. Both are still on the page of the Match. */
async function finishMatch(browser: Browser, page?: Page) {
	const { players, path } = await startMatch(browser, { page, Size: '6×6', Kind: 'Survival' });
	const [ada, ben] = players;
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);
	await expect(headline(ada.page)).toHaveText(`${ben.nickname} won`);
	return { ada, ben, path };
}

test('a finished Match can be watched again, and says who won only after its end', async ({
	browser
}) => {
	const { players, path } = await startMatch(browser, { Size: '6×6', Kind: 'Survival' });
	const [ada, ben] = players;
	await press(ben.page, 'Back to your Matches');
	await press(ben.page, 'Finished Matches');
	await expect(heading(ben.page)).toHaveText('Finished Matches');
	await expect(ben.page.getByRole('main')).toContainText('There are none so far');
	const { cell, number } = mistakeIn(await readBoard(ada.page));
	await play(ada.page, cell, number);

	await press(ben.page, 'Back to your Matches');
	await press(ben.page, 'Finished Matches');
	await expect(rows(ben.page)).toHaveCount(1);
	await expect(rows(ben.page)).toContainText(`${ada.nickname} today`);
	await expect(rows(ben.page)).toContainText('6×6 Survival, 1 day per Turn');
	await expect(rows(ben.page)).toContainText('See the end');
	await expect(rows(ben.page)).not.toContainText('won');

	await rows(ben.page).getByRole('button').click();
	await expect(ben.page).toHaveURL(path);
	await expect(headline(ben.page)).toHaveText('You won!');
	await press(ben.page, 'Back to finished Matches');
	await expect(heading(ben.page)).toHaveText('Finished Matches');
	await expect(rows(ben.page)).toContainText('You won!');
	await rows(ben.page).getByRole('button').click();
	await press(ben.page, 'Watch the whole Match');
	await expect(ranking(ben.page)).toBeHidden();
	await expect(ranking(ben.page)).toBeVisible();
});

test('two players see who is ahead more often, in a Match and on a page of its own', async ({
	page,
	browser
}) => {
	const { ada, ben, path } = await finishMatch(browser, page);
	await expect(ranking(ada.page)).toContainText(`You were never ahead, ${ben.nickname} once`);
	await expect(ranking(ben.page)).toContainText(`You were ahead once, ${ada.nickname} never`);

	await press(ben.page, 'Back to your Matches');
	await press(ben.page, 'Played with');
	await expect(heading(ben.page)).toHaveText('Played with');
	await expect(ben.page.getByRole('main')).toContainText('1 Match, 1 won');
	// In some weeks, a Quest for one Match gives a Player Level at once
	await expect(rows(ben.page)).toContainText(new RegExp(`${ada.nickname} [12] Last Match today`));
	await expect(rows(ben.page)).toContainText('You were ahead once, they never');

	// The next Match shows it after a tap on the other one, but not on oneself
	await press(ada.page, 'Play again');
	await expect(ada.page).not.toHaveURL(path);
	await ben.page.goto(new URL(ada.page.url()).pathname);
	await join(ben.page).click();
	await press(ada.page, 'Start with 2 players');
	await ada.page.setViewportSize({ width: 360, height: 740 });
	const top = async () => (await cells(ada.page).first().boundingBox())!.y;
	const before = await top();
	await line(ada.page).filter({ hasText: ben.nickname }).click();
	await expect(news(ada.page)).toContainText('Score 0');
	await expect(news(ada.page)).toContainText(`You were never ahead, ${ben.nickname} once`);
	expect(await top()).toBe(before);
	await line(ada.page).filter({ hasText: 'You' }).last().click();
	await expect(news(ada.page)).toContainText('You: Score 0');
	await expect(news(ada.page)).not.toContainText('ahead');
});

test('visitors can sign in, and an answer that does not come is asked for again', async ({
	page,
	browser
}) => {
	const { ben } = await finishMatch(browser);
	await page.goto('/match/players');
	await expect(page.getByRole('main')).toContainText('Sign in to see your Matches.');
	await signInButton(page).last().click();
	await page.getByLabel('Test player').fill(ben.name);
	await press(page, 'Test player');
	await expect(rows(page)).toHaveCount(1);
});

test('without a connection, the pages open once it is back', async ({ page, browser }) => {
	const { cut, restore } = await holdConnection(page);
	await newPlayer(browser, page);
	await page.getByRole('button', { name: /^Matches/ }).click();
	await expect(heading(page)).toHaveText('Matches');
	await cut();
	await press(page, 'Played with');
	await expect(page.getByRole('main')).toContainText('This page needs a connection.');
	restore();
	await expect(page.getByRole('main')).toContainText('Nobody so far.', { timeout: 10_000 });
});

test.describe('until the owner opens them', () => {
	// Safari's requests would pass by the answers in here
	test.use({ serviceWorkers: 'block' });

	test('the pages do not exist', async ({ page }) => {
		await page.route('**/api/query', async (route) => {
			const { path } = route.request().postDataJSON();
			if (path.startsWith('finishedMatches:'))
				return route.fulfill({ json: { status: 'success', value: null } });
			return route.continue();
		});
		for (const address of ['/match/finished', '/match/players']) {
			await page.goto(address);
			await expect(page.getByText('This page does not exist')).toBeVisible();
		}
	});
});
