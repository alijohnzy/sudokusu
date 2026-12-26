import { expect, test } from '@playwright/test';
import {
	accountButton,
	foundIn,
	hiddenIn,
	newPage,
	openCollection,
	press,
	signIn
} from '../player';
import {
	current,
	enter,
	mistakeIn,
	namesOf,
	prepare,
	quietCells,
	readBoard,
	startMatch
} from '../match';

test('letters that a player places in a Match are in the Collection, on every device', async ({
	browser
}) => {
	const { players } = await startMatch(browser, { Size: '6×6', Symbols: 'Korean' });
	const [ada, ben] = players;
	const shown = await readBoard(ada.page);
	const [cell] = quietCells(shown);
	const number = shown.solution[cell];
	const name = (await namesOf(ada.page))[number - 1];

	await prepare(ada.page, cell, number);
	await enter(ada.page).click();
	await expect(current(ben.page, 'You')).toBeVisible();
	const mistake = mistakeIn(await readBoard(ben.page));
	await prepare(ben.page, mistake.cell, mistake.number);
	await enter(ben.page).click();
	await expect(current(ada.page, 'You')).toBeVisible();

	for (const { page } of players) {
		await press(page, 'Back to your Matches');
		await press(page, 'Back to the start page');
		// The account has it without another game, and without opening the page again
		await expect(accountButton(page)).toContainText('Synced');
	}
	await openCollection(ben.page, 'Korean');
	await expect(foundIn(ben.page)).toHaveText(Array(6).fill(/0×/));

	const phone = await newPage(browser);
	await signIn(phone, ada.name);
	await openCollection(phone, 'Korean');
	await expect(foundIn(phone)).toHaveCount(6);
	await expect(foundIn(phone).filter({ hasText: '1×' })).toHaveText(new RegExp(`\\(${name}\\)`));
	await expect(hiddenIn(phone)).toHaveCount(18);
});
