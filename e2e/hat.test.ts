import { expect, test } from '@playwright/test';
import { startPage } from './player';

for (const { day, hasHat } of [
	{ day: '2026-12-26', hasHat: true },
	{ day: '2027-01-15', hasHat: true },
	{ day: '2027-01-16', hasHat: false }
]) {
	test(`the logo has ${hasHat ? 'a' : 'no'} hat on ${day}`, async ({ page }) => {
		await page.clock.install({ time: `${day}T12:00:00` });
		await page.goto('/');
		await expect(startPage(page)).toBeVisible();
		await expect(page.getByRole('img', { name: 'SudokuSu' })).toBeVisible();
		await expect(page.locator('[data-hat]')).toHaveCount(hasHat ? 1 : 0);
	});
}

test('every icon that the installed game names is there', async ({ page }) => {
	const answer = await page.request.get('/manifest.json');
	expect(answer.headers()['content-type']).toContain('application/manifest+json');
	const { icons, id } = (await answer.json()) as { id: string; icons: { src: string }[] };
	// Without the same one, Android would think it is another game
	expect(id).toBe('SudokuSu2025');
	expect(icons.length).toBeGreaterThan(5);
	const missing = [];
	for (const { src } of icons) {
		const { ok } = await page.request.get(new URL(src, answer.url()).href).then((icon) => ({
			ok: icon.ok() && icon.headers()['content-type'] === 'image/png'
		}));
		if (!ok) missing.push(src);
	}
	expect(missing).toEqual([]);
});
