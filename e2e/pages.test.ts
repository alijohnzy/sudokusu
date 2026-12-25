import { expect, test, type Page } from '@playwright/test';
import { finishGame, finishScreen, knowsTutorial, startGame, startPage } from './player';

const contact = (page: Page) => page.getByRole('link', { name: 'caygin@duck.com' });

test('About and Privacy are one tap away, and lead back to the game', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'About' }).click();
	await expect(page.getByRole('heading', { name: 'About SudokuSu' })).toBeVisible();
	await expect(page).toHaveTitle('About SudokuSu');

	await page.getByRole('link', { name: 'Privacy' }).first().click();
	await expect(page.getByRole('heading', { name: 'Privacy', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Play', exact: true }).click();
	await expect(startPage(page)).toBeVisible();
});

test('both pages can be read without running the game', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/about');
	await expect(page.getByText('small sudoku game')).toBeVisible();
	// There is nobody to play with
	await expect(page.getByRole('heading', { name: 'Matches' })).toBeHidden();
	await expect(page.getByRole('link', { name: 'Ko-fi' })).toHaveAttribute(
		'href',
		'https://ko-fi.com/alijohn'
	);
	await expect(contact(page)).toHaveAttribute('href', 'mailto:caygin@duck.com');
	await page.getByRole('link', { name: 'Privacy' }).first().click();
	await expect(page).toHaveURL(/\/privacy$/);
	await expect(page.getByText('Your games stay on your device')).toBeVisible();
	// Only a site with a backend has accounts, see online/pages.test.ts
	await expect(page.getByText('SudokuSu has no accounts')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'What an account keeps' })).toBeHidden();
	await expect(contact(page)).toHaveAttribute('href', 'mailto:caygin@duck.com');
});

test('the game keeps the promises of the privacy page', async ({ page, context, baseURL }) => {
	const requests: string[] = [];
	context.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));
	await knowsTutorial(page);
	await page.goto('/');
	await startGame(page);
	await finishGame(page);
	await expect(finishScreen(page)).toBeVisible();
	await finishScreen(page).getByRole('button', { name: 'Share this board' }).click();
	await expect(page.getByRole('status')).not.toBeEmpty();

	// It only loads its own files, and never sends anything
	expect(requests.length).toBeGreaterThan(5);
	expect(requests.filter((request) => !request.startsWith(`GET ${baseURL}/`))).toEqual([]);
	expect(requests.filter((request) => request.includes('?'))).toEqual([]);
	expect(await context.cookies()).toEqual([]);
});

test('without a backend nobody comes back from Google', async ({ request }) => {
	const answer = await request.get('/oauth/google/callback?state=1', { maxRedirects: 0 });
	expect(answer.status()).toBe(404);
});
