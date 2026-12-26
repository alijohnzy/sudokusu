import { expect, test } from '@playwright/test';
import {
	accountButton,
	BACKEND,
	knowsTutorial,
	LINK,
	ownRow,
	press,
	signInButton,
	signUp,
	solve,
	startLevel
} from '../player';

test('About and Privacy say what an account means, without running the game', async ({
	browser
}) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/about');
	await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Matches' })).toBeVisible();

	// The address that shops for apps ask for
	await page.goto('/privacy#delete');
	await expect(page.getByRole('heading', { name: 'Deleting your account' })).toBeInViewport();
	await expect(page.getByRole('heading', { name: 'What an account keeps' })).toBeVisible();
	await expect(page.getByText('deleted 30 days after the end')).toBeVisible();
	await expect(page.getByText('anyone with its link sees the Nicknames')).toBeVisible();
	await expect(page.getByText('“Deleted player”')).toBeVisible();
	await expect(page.getByText('we save an address for that device')).toBeVisible();
	await expect(page.getByText(/no accounts|are planned/)).toBeHidden();
});

test('a returning player reads that there is more to do online', async ({ page }) => {
	const news = page.getByRole('dialog', { name: "What's new" });
	await page.goto('/robots.txt');
	await page.evaluate(() => localStorage.setItem('whats-new', '2'));
	await page.goto('/');
	await expect(news).toContainText('Leaderboards');
	await expect(news).toContainText('Send a link');
	await expect(news).toContainText('tell you when it is your Turn');
	await expect(news).not.toContainText('Share a board');
	await press(page, 'Got it');
	await page.reload();
	await expect(accountButton(page).or(page.getByText("Today's Levels"))).toBeVisible();
	await expect(news).toBeHidden();
});

test('signing in says what an account is for', async ({ page }) => {
	await knowsTutorial(page);
	await page.goto('/');
	await signInButton(page).click();
	const signIn = page.getByRole('dialog', { name: 'Sign in' });
	await expect(signIn).toContainText('You can play alone without an account. Matches need one');
});

test('the game only talks to the site and its backend', async ({ page, context, baseURL }) => {
	const addresses = new Set<string>();
	context.on('request', (request) => addresses.add(new URL(request.url()).origin));
	page.on('websocket', (socket) => addresses.add(new URL(socket.url()).origin));
	await knowsTutorial(page);
	await page.clock.install();
	await page.goto(LINK);
	await startLevel(page);
	await page.clock.fastForward(5000);
	await solve(page);
	await expect(ownRow(page)).toBeVisible();
	await signUp(page);
	await expect(accountButton(page)).toContainText('Synced');
	await press(page, 'See all');
	await expect(page.getByRole('heading', { name: 'Monthly Ranking' })).toBeVisible();
	await page.goto(LINK);
	await expect(ownRow(page)).toBeVisible();

	expect([...addresses].sort()).toEqual([baseURL, BACKEND, BACKEND.replace('http', 'ws')].sort());
	expect(await context.cookies()).toEqual([]);
});
