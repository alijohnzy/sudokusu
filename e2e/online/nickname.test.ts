import { expect, test, type Page } from '@playwright/test';
import { accountButton, newName, press, signIn, signInButton, signUp } from '../player';

const nicknameWindow = (page: Page) => page.getByRole('dialog', { name: 'Nickname' });
const nicknameField = (page: Page) => page.getByRole('textbox', { name: 'Nickname' });

/** Only these letters, because others could make a blocked word by chance */
const newNickname = () =>
	`Ada ${Array.from({ length: 12 }, () => 'lmrvwxyz'[Math.floor(Math.random() * 8)]).join('')}`;

async function pick(page: Page, nickname: string) {
	await nicknameField(page).fill(nickname);
	await press(page, 'Use this name');
}

test('a new player picks a Nickname, and has it on every device', async ({ page, browser }) => {
	const name = newName();
	const [nickname, another] = [newNickname(), newNickname()];
	await signIn(page, name);

	const suggestion = await nicknameField(page).inputValue();
	expect(suggestion).toMatch(/^\w+ \w+ \d\d$/);
	await press(page, 'Suggest another');
	await expect(nicknameField(page)).not.toHaveValue(suggestion);
	await pick(page, nickname);
	await expect(nicknameWindow(page)).toBeHidden();
	await expect(accountButton(page)).toContainText(nickname);

	const otherDevice = await (await browser.newContext()).newPage();
	await signIn(otherDevice, name);
	await expect(accountButton(otherDevice)).toContainText(nickname);
	await expect(otherDevice.getByRole('dialog')).toBeHidden();

	await accountButton(page).click();
	await press(page, 'Change');
	await expect(nicknameField(page)).toHaveValue(nickname);
	await pick(page, another);
	await expect(page.getByRole('dialog')).toContainText(another);
	await expect(accountButton(otherDevice)).toContainText(another);
});

test('a player stays hidden, and changes their mind later', async ({ page }) => {
	const nickname = newNickname();
	await signUp(page);
	await page.reload();
	await expect(accountButton(page)).toContainText('Hidden');
	await expect(page.getByRole('dialog')).toBeHidden();

	await accountButton(page).click();
	await press(page, 'Pick a Nickname');
	await pick(page, nickname);
	await press(page, 'Close');
	await expect(accountButton(page)).toContainText(nickname);

	await accountButton(page).click();
	await press(page, 'Change');
	await press(page, 'Hide my name');
	await press(page, 'Close');
	await expect(accountButton(page)).toContainText('Hidden');
});

test('a Nickname that cannot be used says why', async ({ page, browser }) => {
	const taken = newNickname();
	const somebodyElse = await (await browser.newContext()).newPage();
	await Promise.all([signIn(somebodyElse), signIn(page)]);
	await pick(somebodyElse, taken);
	await expect(accountButton(somebodyElse)).toContainText(taken);

	const problem = page.getByRole('alert');
	await pick(page, taken.toUpperCase());
	await expect(problem).toHaveText('Someone already has this Nickname.');
	await pick(page, 'Ada!');
	await expect(problem).toContainText('Only letters');
	await pick(page, 'Al');
	await expect(problem).toContainText('3 to 20');
	await pick(page, 'Shithead');
	await expect(problem).toContainText('not allowed');

	await pick(page, newNickname());
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(accountButton(page)).toContainText('Ada ');
});

test('losing the connection never keeps a new player from the game', async ({ page, context }) => {
	await signIn(page);
	await expect(nicknameWindow(page)).toBeVisible();
	await context.setOffline(true);
	await press(page, 'Use this name');
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await press(page, 'Stay hidden');
	await press(page, 'Close');
	await expect(page.getByRole('dialog')).toBeHidden();

	// Nobody knows the choice yet, so the game asks again
	await context.setOffline(false);
	await page.reload();
	await press(page, 'Stay hidden');
	await expect(accountButton(page)).toContainText('Hidden');
});

test('the Nickname is there without a connection', async ({ page, context }) => {
	const nickname = newNickname();
	await signIn(page);
	await pick(page, nickname);
	await expect(accountButton(page)).toContainText(nickname);
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));

	await context.setOffline(true);
	await page.reload();
	await expect(accountButton(page)).toContainText(nickname);
	await context.setOffline(false);

	// Signing out leaves nothing of the player on this device
	await accountButton(page).click();
	await press(page, 'Sign out');
	await expect(signInButton(page)).toBeVisible();
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(nickname);
});
