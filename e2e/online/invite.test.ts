import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
	BACKEND,
	board,
	createMatch,
	heading,
	join,
	joinMatch,
	newName,
	newNickname,
	newPage,
	newPlayer,
	nicknameField,
	pick,
	players,
	press,
	signInOnTheWay,
	signUp,
	startPage,
	watchMovement
} from '../player';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const line = (page: Page, name: string) => button(page, new RegExp(`^${name}`));

/** The board of a Match that has started */
const running = (page: Page) => page.getByRole('grid', { name: 'Board' });

test('a Match takes two taps, and a friend is in with one link', async ({ page, browser }) => {
	const [ada, friend] = [newNickname(), newNickname()];
	await page.goto('/');
	await page.goto('/match/new');
	await press(page, 'Create');
	await signInOnTheWay(page, newName(), ada);
	await expect(heading(page)).toHaveText('Your Match');
	await expect(page).toHaveURL(/\/match\/[2-9A-Z]{6}$/);
	await expect(page.getByText('9×9 Score Match')).toBeVisible();
	await expect(page.getByText('Numbers · Secret Pencil Marks · 1 day per Turn')).toBeVisible();
	await expect(players(page)).toHaveText([new RegExp(`${ada}.*You`)]);

	const guest = await newPage(browser);
	await guest.goto(page.url());
	await expect(heading(guest)).toHaveText(`${ada} invites you`);
	await expect(players(guest)).toHaveText([/Starts the Match/]);
	await join(guest).click();
	await signInOnTheWay(guest, newName(), friend);
	await expect(heading(guest)).toHaveText('You are in');
	await expect(guest.getByRole('status')).toContainText(`Waiting for ${ada} to start`);
	await expect(players(page)).toHaveText([new RegExp(ada), new RegExp(friend)]);
	await expect(players(page).last().getByRole('img', { name: 'Player Level 1' })).toBeVisible();

	await press(page, 'Start with 2 players');
	await expect(running(page)).toBeVisible();
	await expect(running(guest)).toBeVisible();
	// Going back from the Invite never leads to a second Match
	await page.goBack();
	await expect(startPage(page)).toBeVisible();
});

test('"Join" stays under the finger while others join', async ({ page, browser }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const [guest, ...others] = await Promise.all([
		newPlayer(browser, page),
		...Array.from({ length: 4 }, () => newPlayer(browser))
	]);
	const path = await createMatch(others[0]);
	await guest.page.goto(path);
	await expect(players(page)).toHaveCount(1);
	const place = await join(page).boundingBox();
	for (const [i, other] of others.slice(1).entries()) {
		await joinMatch(other, path);
		await expect(players(page)).toHaveCount(i + 2);
		expect(await join(page).boundingBox()).toEqual(place);
	}
});

test('the Creator can send the link or say the code', async ({ page, context, browser }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const path = await createMatch(await newPlayer(browser, page));
	const copied = () => page.evaluate(() => navigator.clipboard.readText());
	await press(page, 'Send the link');
	await expect(page.getByText('Link copied.')).toBeVisible();
	expect(await copied()).toBe(page.url());
	const code = path.split('/').at(-1)!;
	await press(page, `Copy ${code}`);
	await expect(button(page, `Copy ${code}`)).toHaveText('Copied');
	expect(await copied()).toBe(code);
});

test('the settings of the last Match are chosen already', async ({ page, browser }) => {
	const player = await newPlayer(browser, page);
	await createMatch(player, {
		Kind: 'Survival',
		Lives: '3 Lives',
		Size: '6×6',
		'Time per Turn': '3 days',
		'Pencil Marks': 'Open',
		Hints: 'On',
		Symbols: 'Greek'
	});
	const facts = '3 Lives · Greek · Open Pencil Marks · Hints · 3 days per Turn';
	await expect(page.getByText('6×6 Survival')).toBeVisible();
	await expect(page.getByText(facts)).toBeVisible();
	await expect(page.getByText('1 of 4')).toBeVisible();

	await page.goto('/match/new');
	await expect(line(page, 'Lives')).toContainText('3 Lives');
	await expect(line(page, 'Symbols')).toContainText('Greek');
	// A Score Match has no Lives
	await line(page, 'Kind').click();
	await button(page, /^Score Match/).click();
	await expect(line(page, 'Lives')).toBeHidden();
	await press(page, 'Create');
	await expect(page.getByText('6×6 Score Match')).toBeVisible();
	await expect(page.getByText(facts.replace('3 Lives · ', ''))).toBeVisible();

	// Older versions of the game had no Hints to choose
	await page.evaluate(() => {
		const { hasHints, ...older } = JSON.parse(localStorage.getItem('match-settings')!);
		if (hasHints) localStorage.setItem('match-settings', JSON.stringify(older));
	});
	await page.goto('/match/new');
	await expect(line(page, 'Hints')).toContainText('Off');
	await expect(line(page, 'Symbols')).toContainText('Greek');
	await line(page, 'Hints').click();
	await expect(button(page, /^Off/)).toHaveAttribute('aria-pressed', 'true');
});

/** Stands in for Google and the backend's part of it, see sign-in.test.ts */
async function pretendGoogle(context: BrowserContext, back: string) {
	await context.route('https://accounts.google.com/**', (route) =>
		route.fulfill({ status: 302, headers: { location: back } })
	);
	await context.route('**/api/mutation', async (route) => {
		const question = route.request().postDataJSON();
		if (question.path !== 'auth:completeSignInWithGoogle') return route.continue();
		const postData = { ...question, path: 'testPlayers:signIn', args: [{ name: newName() }] };
		const response = await route.fetch({ postData });
		const { value, ...rest } = await response.json();
		return route.fulfill({
			response,
			json: { ...rest, value: { status: 'complete', tokens: value } }
		});
	});
}

test('the wish to join survives the way to Google', async ({ page, browser, baseURL }) => {
	const creator = await newPlayer(browser);
	const path = await createMatch(creator);
	await pretendGoogle(page.context(), `${baseURL}${path}?convexAuthCode=1`);
	await page.goto(path);
	await join(page).click();
	await press(page, 'Sign in with Google');
	const nickname = newNickname();
	await expect(page.getByText('The others in the Match see your Nickname')).toBeVisible();
	await expect(button(page, 'Stay hidden')).toBeHidden();
	await pick(page, nickname);
	await expect(heading(page)).toHaveText('You are in');
	await expect(players(creator.page).last()).toContainText(nickname);
	await expect(page).toHaveURL(path);
});

test('nobody joins who has changed their mind', async ({ page, browser, baseURL }) => {
	const path = await createMatch(await newPlayer(browser));
	await pretendGoogle(page.context(), `${baseURL}${path}?convexAuthError=access_denied`);
	await page.goto(path);
	await join(page).click();
	await press(page, 'Not now');
	await expect(page.getByRole('dialog')).toBeHidden();

	// Cancelling at Google
	await join(page).click();
	await press(page, 'Sign in with Google');
	// The page may just be loading, and then nobody can ask it anything
	const wish = () => page.evaluate(() => sessionStorage.getItem('wish')).catch(() => 'loading');
	await expect.poll(wish).toBeNull();
	await expect(join(page)).toBeVisible();
	await expect(page.getByRole('dialog')).toBeHidden();

	// Signing in for something else afterwards
	await signUp(page);
	await page.goto(path);
	await expect(join(page)).toBeVisible();
	await expect(players(page)).toHaveCount(1);
});

test('a hidden player picks a Nickname before joining', async ({ page, browser }) => {
	const path = await createMatch(await newPlayer(browser));
	await signUp(page);
	await page.goto(path);
	await join(page).click();
	await press(page, 'Not now');
	await expect(nicknameField(page)).toBeHidden();
	await expect(players(page)).toHaveCount(1);

	const nickname = newNickname();
	await join(page).click();
	await pick(page, nickname);
	await expect(heading(page)).toHaveText('You are in');
	await expect(players(page).last()).toContainText(nickname);
});

test('everyone has another colour, and keeps their last one', async ({ page, browser }) => {
	const [ada, ben] = [await newPlayer(browser, page), await newPlayer(browser)];
	const path = await createMatch(ada);
	await joinMatch(ben, path);
	const colour = (page: Page, number: number) => button(page, new RegExp(`^Colour ${number}`));
	await expect(colour(page, 1)).toHaveAttribute('aria-pressed', 'true');
	await expect(colour(page, 2)).toHaveAccessibleName(`Colour 2, ${ben.nickname}`);
	await expect(colour(page, 2)).toBeDisabled();

	await colour(ben.page, 5).click();
	await expect(colour(ben.page, 5)).toHaveAttribute('aria-pressed', 'true');
	await expect(colour(page, 5)).toBeDisabled();
	await expect(colour(page, 2)).toBeEnabled();

	await joinMatch(ben, await createMatch(ada));
	await expect(colour(ben.page, 5)).toHaveAttribute('aria-pressed', 'true');
});

test('a removed player cannot come back', async ({ page, browser }) => {
	const [ada, ben] = [await newPlayer(browser, page), await newPlayer(browser)];
	const path = await createMatch(ada);
	await joinMatch(ben, path);
	await press(page, `Remove ${ben.nickname}`);
	await press(page, 'Cancel');
	await expect(players(page)).toHaveCount(2);
	await press(page, `Remove ${ben.nickname}`);
	await button(page, 'Remove').last().click();

	await expect(heading(ben.page)).toHaveText('You cannot join this Match');
	await expect(players(page)).toHaveCount(1);
	await ben.page.reload();
	await expect(heading(ben.page)).toHaveText('You cannot join this Match');
});

test('players can leave and come back, but without its Creator an Invite closes', async ({
	page,
	browser
}) => {
	const [ada, ben] = [await newPlayer(browser, page), await newPlayer(browser)];
	const path = await createMatch(ada);
	await joinMatch(ben, path);
	await press(ben.page, 'Leave the Match');
	await expect(heading(ben.page)).toHaveText(`${ada.nickname} invites you`);
	await expect(players(page)).toHaveCount(1);
	await join(ben.page).click();
	await expect(players(page)).toHaveCount(2);

	await press(page, 'Leave the Match');
	await press(page, 'Stay');
	await press(page, 'Leave the Match');
	await press(page, 'Leave and close it');
	await expect(heading(page)).toHaveText('Matches');
	await expect(heading(ben.page)).toHaveText('This Match is closed');
	await press(ben.page, 'New Match');
	await expect(heading(ben.page)).toHaveText('New Match');
});

test('who comes too late reads why', async ({ page, browser }) => {
	const [ada, ben, cem, dan] = await Promise.all([1, 2, 3, 4].map(() => newPlayer(browser)));
	const path = await createMatch(ada, { Size: '6×6' });
	for (const player of [ben, cem, dan]) await joinMatch(player, path);
	await page.goto(path);
	await expect(heading(page)).toHaveText('This Match is full');
	await press(dan.page, 'Leave the Match');
	await expect(heading(page)).toHaveText(`${ada.nickname} invites you`);

	await press(ada.page, 'Start with 3 players');
	await expect(heading(page)).toHaveText('This Match has started');
	await expect(page.locator('main')).not.toContainText(ada.nickname);
	await expect(running(cem.page)).toBeVisible();
});

test('the game says when somebody is in too many Matches', async ({ page, browser }) => {
	const player = await newPlayer(browser, page);
	for (let i = 0; i < 10; i++) await createMatch(player);
	await page.goto('/match/new');
	await press(page, 'Create');
	await expect(page.getByRole('alert')).toContainText('You are in 10 Matches');
	await expect(heading(page)).toHaveText('New Match');
	// The Matches page knows it before the player has chosen anything
	await press(page, 'Back to your Matches');
	await expect(page.getByRole('region', { name: 'Not started' }).getByRole('listitem')).toHaveCount(
		10
	);
	await press(page, 'New Match');
	await expect(page.getByRole('dialog')).toContainText('You are in 10 Matches');
});

test('a link that never was a Match leads nowhere', async ({ page }) => {
	for (const path of ['/match/AAAAAA', '/match/oops', '/match/K7RM4PX']) {
		await page.goto(path);
		await expect(heading(page)).toHaveText('This page does not exist');
	}
	await page.getByRole('link', { name: 'Home' }).click();
	await expect(startPage(page)).toBeVisible();
});

test('nobody finds Matches before the owner opens them', async ({ page }) => {
	await page.route('**/api/query', async (route) => {
		if (route.request().postDataJSON().path !== 'matches:exist') return route.continue();
		const response = await route.fetch();
		return route.fulfill({ response, json: { ...(await response.json()), value: false } });
	});
	await page.goto('/match/new');
	await expect(heading(page)).toHaveText('This page does not exist');
});

test.describe('a quick Match', () => {
	const goAway = (page: Page, path: string, name: string) =>
		page.request.post(`${BACKEND}/api/mutation`, {
			data: {
				path: 'testPlayers:goAway',
				args: [{ code: path.split('/').at(-1), name }],
				format: 'json'
			}
		});

	test('starts with those who are here, for everyone at the same time', async ({
		page,
		browser
	}) => {
		const [ben, cem] = [await newPlayer(browser), await newPlayer(browser)];
		await page.addInitScript(() => {
			const held: string[] = [];
			const request = async (type: string) => {
				held.push(type);
				return { release: async () => void held.pop() };
			};
			Object.defineProperty(navigator, 'wakeLock', { value: { request } });
			Object.assign(window, { held });
		});
		const ada = await newPlayer(browser, page);
		const path = await createMatch(ada, { 'Time per Turn': '1 minute' });
		await joinMatch(ben, path);
		await joinMatch(cem, path);
		await expect(ben.page.getByText('Only those who are here can play.')).toBeVisible();
		await expect(page.getByText('Not here')).toBeHidden();
		expect(await page.evaluate(() => (window as unknown as { held: string[] }).held)).toEqual([
			'screen'
		]);

		await cem.page.goto('/');
		await goAway(page, path, cem.name);
		await expect(players(page).last()).toContainText('Not here');
		await expect(players(ben.page).last()).toContainText('Not here');
		await press(page, 'Start with 3 players');
		await expect(page.getByRole('dialog')).toContainText(
			`${cem.nickname} is not here and will not play`
		);
		await press(page, 'Wait');
		await press(page, 'Start with 3 players');
		await press(page, 'Start with 2 players');

		const countdown = (page: Page) => page.getByRole('timer');
		await Promise.all(
			[page, ben.page].map(async (page) => {
				await expect(countdown(page)).toContainText(/3.*start/);
				// Everyone sees the order, but nobody thinks ahead
				await expect(page.getByRole('list', { name: 'Players' })).toBeVisible();
				expect(await board(page)).toMatch(/^\|*$/);
				await expect(countdown(page)).toContainText('1', { timeout: 5000 });
				await expect(countdown(page)).toBeHidden();
				expect(await board(page)).toMatch(/\d/);
			})
		);
		await cem.page.goto(path);
		await expect(heading(cem.page)).toHaveText('This Match has started');
	});

	test('counts nobody who is back', async ({ page, browser }) => {
		const [ada, ben] = [await newPlayer(browser, page), await newPlayer(browser)];
		const path = await createMatch(ada, { 'Time per Turn': '5 minutes' });
		await joinMatch(ben, path);
		// Hears of the player first, and then that they are gone
		await expect(players(page)).toHaveCount(2);
		await expect(players(page).last()).not.toContainText('Not here');
		await goAway(page, path, ben.name);
		await expect(players(page).last()).toContainText('Not here');
		await press(page, 'Start with 2 players');
		await expect(page.getByRole('dialog')).toContainText('You need at least one other player.');
		await ben.page.reload();
		await expect(page.getByRole('dialog')).toContainText('Everyone is here');
		await page.getByRole('dialog').getByRole('button', { name: 'Start with 2 players' }).click();
		await expect(running(ben.page)).toBeVisible({ timeout: 6000 });
	});
});

test('without a connection an Invite says so', async ({ page, context, browser }) => {
	const path = await createMatch(await newPlayer(browser));
	await page.goto(path);
	await expect(join(page)).toBeVisible();
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
	await context.setOffline(true);
	await page.reload();
	await expect(heading(page)).toHaveText('No connection');
	await context.setOffline(false);
	await expect(join(page)).toBeVisible({ timeout: 10_000 });
});

test('a break of all Matches stops the Invites too', async ({ page, browser }) => {
	const path = await createMatch(await newPlayer(browser));
	// Pausing the backend would pause the other tests as well
	await page.routeWebSocket(/./, (socket) => {
		const server = socket.connectToServer();
		server.onMessage((message) =>
			socket.send(String(message).replaceAll('"isPaused":false', '"isPaused":true'))
		);
	});
	await page.goto(path);
	await expect(page.getByRole('note')).toContainText('a short break');
	await expect(join(page)).toBeDisabled();
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
	test(`players and choices arrive with "${reducedMotion}"`, async ({ page, browser }) => {
		const [ada, ben] = [await newPlayer(browser, page), await newPlayer(browser)];
		await page.emulateMedia({ reducedMotion });
		const moved = await watchMovement(page);
		const path = await createMatch(ada, { Kind: 'Survival', 'Time per Turn': '1 minute' });
		await joinMatch(ben, path);
		await press(page, 'Start with 2 players');
		await expect(running(page)).toBeVisible();
		if (reducedMotion === 'reduce') expect(await moved()).toEqual([]);
		else expect(await moved()).toEqual(expect.arrayContaining(['height', 'transform']));
	});
}

test('a chat shows the same for every Match', async ({ request, baseURL }) => {
	const page = await (await request.get('/match/K7RM4P')).text();
	expect(page).toContain('content="Take turns on one board. Are you in?"');
	expect(page).toContain(`content="${baseURL}/preview/match.png"`);
	const picture = await request.get('/preview/match.png');
	expect((await picture.body()).length).toBeLessThan(300_000); // Chats leave out larger ones
	expect(await (await request.get('/match/new')).text()).not.toContain('og:image');
});
