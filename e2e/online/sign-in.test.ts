import { expect, test, type BrowserContext } from '@playwright/test';
import { accountButton, newName, press, signIn, signInButton, signUp, startGame } from '../player';

test('a player signs in, stays signed in, and signs out', async ({ page }) => {
	await signUp(page);
	await page.reload();
	await accountButton(page).click();

	await press(page, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
	await page.reload();
	await expect(signInButton(page)).toBeVisible();
});

test('signing in and out reaches every tab', async ({ page, context }) => {
	const otherTab = await context.newPage();
	await otherTab.goto('/');
	await signUp(page);
	await expect(accountButton(otherTab)).toBeVisible();

	await accountButton(otherTab).click();
	await press(otherTab, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
});

test('a player stays signed in without a connection', async ({ page, context }) => {
	await signUp(page);
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));

	await context.setOffline(true);
	await page.reload();
	await expect(accountButton(page)).toBeVisible();

	// Deleting needs the backend, and says so
	await accountButton(page).click();
	await press(page, 'Delete account');
	await press(page, 'Delete my account');
	await expect(page.getByRole('alert')).toContainText('You are offline');

	await context.setOffline(false);
	await page.reload();
	await expect(accountButton(page)).toBeVisible();
});

test('deleting the account signs out every device', async ({ page, browser }) => {
	const name = newName();
	const otherDevice = await (await browser.newContext()).newPage();
	await signUp(page, name);
	await signIn(otherDevice, name);

	await accountButton(page).click();
	await press(page, 'Delete account');
	await press(page, 'Keep it');
	await press(page, 'Delete account');
	await press(page, 'Delete my account');
	await expect(signInButton(page)).toBeVisible();
	await expect(signInButton(otherDevice)).toBeVisible();
});

/**
 * Stands in for Google, and sends every player back with this answer. The live backend asks Google to
 * send them to the address of the game, which the one on this computer cannot do.
 */
async function pretendGoogle(context: BrowserContext, answer: Record<string, string>) {
	const asked: URLSearchParams[] = [];
	await context.route('https://accounts.google.com/**', (route) => {
		const question = new URL(route.request().url()).searchParams;
		asked.push(question);
		const { pathname } = new URL(question.get('redirect_uri')!);
		const back = new URL(pathname, route.request().headers().referer);
		back.search = String(new URLSearchParams({ state: question.get('state')!, ...answer }));
		return route.fulfill({ status: 302, headers: { location: back.href } });
	});
	return asked;
}

test('Google is asked for nothing but the account number', async ({ page, context }) => {
	const asked = await pretendGoogle(context, { error: 'access_denied' });
	await page.goto('/');
	await signInButton(page).click();
	await press(page, 'Sign in with Google');

	// The player pressed Cancel at Google, so there is nothing to explain
	await page.waitForURL('/');
	await expect(signInButton(page)).toBeVisible();
	await expect(page.getByRole('dialog')).toBeHidden();
	expect(asked.map((question) => question.get('scope'))).toEqual(['openid']);
	expect(asked[0].get('prompt')).toBe('select_account');
});

test('a player who comes back from Google is signed in', async ({ page, context, baseURL }) => {
	const states: (string | null)[] = [];
	await context.route('https://accounts.google.com/**', (route) => {
		states.push(new URL(route.request().url()).searchParams.get('state'));
		return route.fulfill({ status: 302, headers: { location: `${baseURL}/?convexAuthCode=1` } });
	});
	// Google itself cannot take part in a test, so the backend answers as if it was a test player
	await context.route('**/api/mutation', async (route) => {
		const question = route.request().postDataJSON();
		if (question.path !== 'auth:completeSignInWithGoogle') return route.continue();
		states.push(question.args[0].state);
		const postData = { ...question, path: 'testPlayers:signIn', args: [{ name: newName() }] };
		const response = await route.fetch({ postData });
		const answer = await response.json();
		const json = { ...answer, value: { status: 'complete', tokens: answer.value } };
		return route.fulfill({ response, json });
	});

	await page.goto('/');
	await signInButton(page).click();
	await press(page, 'Sign in with Google');
	await press(page, 'Stay hidden');
	await expect(accountButton(page)).toBeVisible();
	await expect(page).toHaveURL('/');
	// Only the browser that started this sign-in can finish it
	expect(states).toEqual([states[0], states[0]]);
	expect(states[0]).toBeTruthy();
	await page.reload();
	await expect(accountButton(page)).toBeVisible();
});

test('a sign-in that fails at Google says so', async ({ page, context }) => {
	await pretendGoogle(context, { error: 'server_error' });
	await page.goto('/');
	// From the second visit on, the service worker answers for the game
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
	await page.reload();
	await signInButton(page).click();
	await press(page, 'Sign in with Google');

	await expect(page.getByRole('alert')).toContainText('Please try again');
	await expect(page).toHaveURL('/');
	await press(page, 'Not now');
	await expect(page.getByRole('dialog')).toBeHidden();
});

test('a player who comes when everybody signs in is asked to wait', async ({ page, context }) => {
	await context.route('**/api/mutation', (route) =>
		route.fulfill({ json: { status: 'error', errorMessage: 'Error', errorData: 'TOO_BUSY' } })
	);
	await page.goto('/');
	await signInButton(page).click();
	await press(page, 'Sign in with Google');
	await expect(page.getByRole('alert')).toContainText('try again in a minute');
});

test('an answer of Google that was not asked for signs nobody in', async ({ page }) => {
	await page.goto('/?convexAuthCode=somebody-else');
	await expect(page.getByRole('alert')).toContainText('Please try again');
	await expect(page).toHaveURL('/');
	await press(page, 'Not now');
	await expect(signInButton(page)).toBeVisible();
});

test('the game goes on while the backend does not answer', async ({ page, context }) => {
	await context.route(/127\.0\.0\.1/, (route) => route.abort());
	await page.goto('/');
	await signInButton(page).click();
	await press(page, 'Sign in with Google');
	await expect(page.getByRole('alert')).toContainText('Please try again');
	await press(page, 'Not now');
	await startGame(page);
});
