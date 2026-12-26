import { expect, type Browser, type Page } from '@playwright/test';
import { findSolution, type Cells } from '../src/lib/rules/board.ts';
import { comboAfter, groupsOf } from '../src/lib/rules/combo.ts';
import type { MatchSize } from '../src/lib/rules/match.ts';
import {
	BACKEND,
	cells,
	createMatch,
	joinMatch,
	newPage,
	newPlayer,
	players as invited,
	press,
	type Player
} from './player';

// What players do in a running Match, shared by its tests

/** The players. The one who is looking is always in front, and nobody ever moves. */
export const line = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('button');
/** Whoever has the Turn, or only this player while they have it */
export const current = (page: Page, name = '') =>
	page
		.getByRole('list', { name: 'Players' })
		.getByRole('button', { name: new RegExp(`^${name}.*, plays now`) });
/** The final ranking, and who won */
export const ranking = (page: Page) => page.getByRole('region', { name: 'Final ranking' });
export const headline = (page: Page) => ranking(page).getByRole('heading');
/** What just happened. The other status at the end of a Match has what a player has reached. */
export const news = (page: Page) =>
	page.getByRole('main').getByRole('status').and(page.locator('p'));
export const key = (page: Page, number: number) => page.locator(`[data-numpad="${number}"]`);
export const marksKey = (page: Page) => page.getByRole('button', { name: /^Marks/ });
export const extraMove = (page: Page) =>
	page.locator('[data-area="keys"]').getByRole('button', { name: /^Extra Move/ });
/** The big one, which says what is missing for as long as it does nothing */
export const enter = (page: Page) => page.locator('[data-area="keys"] button').last();

/** Tips take the place of the news, so only their own tests want them. Call this before the page opens. */
const knowsTips = (page: Page, except: string[]) =>
	page.addInitScript((except) => {
		const all = 'turn extra open secret hints combo mistake symbols order'.split(' ');
		localStorage.setItem('match-tips', JSON.stringify(all.filter((tip) => !except.includes(tip))));
	}, except);

interface Start {
	count?: number;
	page?: Page;
	/** Or only these tips */
	hasTips?: boolean | string[];
	/** Somebody who is signed in already, and creates the Match */
	as?: Player;
	/** Whether the test wants to move the clocks of the players on */
	hasClocks?: boolean;
	/** What the Creator chooses, by the name of the line */
	[name: string]: unknown;
}

/** Starts a Match. The players come back in the order of the first Round. */
export async function startMatch(
	browser: Browser,
	{ count = 2, page, as, hasTips = false, hasClocks = false, ...choices }: Start = {}
) {
	const players = await Promise.all(
		Array.from({ length: count }, async (_, i) => {
			const own = (i === 0 && (as?.page ?? page)) || (await newPage(browser));
			if (hasTips !== true) await knowsTips(own, hasTips || []);
			if (hasClocks) await own.clock.install();
			return i === 0 && as ? as : newPlayer(browser, own);
		})
	);
	const [creator, ...others] = players;
	const path = await createMatch(creator, choices as Record<string, string>);
	await Promise.all(others.map((player) => joinMatch(player, path)));
	await expect(invited(creator.page)).toHaveCount(count);
	await press(creator.page, `Start with ${count} players`);
	await Promise.all(players.map(({ page }) => expect(line(page)).toHaveCount(count)));
	const labels = await line(creator.page).evaluateAll((all) =>
		all.map((player) => player.getAttribute('aria-label')!)
	);
	const turnsUntil = (label: string) =>
		label.includes('plays now') ? 0 : Number(/plays in (\d+) Turns/.exec(label)?.[1] ?? 1);
	const inOrder = labels
		.sort((a, b) => turnsUntil(a) - turnsUntil(b))
		.map((label) => players.find(({ nickname }) => label.startsWith(`${nickname},`)) ?? creator);
	return { players: inOrder, path, code: path.split('/').at(-1)! };
}

export const askBackend = (page: Page, path: string, args: object) =>
	page.request.post(`${BACKEND}/api/mutation`, { data: { path, args: [args], format: 'json' } });

/** What the keys stand for, or null for numbers */
export const namesOf = (page: Page) =>
	page
		.locator('[data-numpad]')
		.evaluateAll((keys) => keys.map((key) => key.getAttribute('aria-label')));

/** What is on the board, without what a player has only prepared */
export async function readBoard(
	page: Page
): Promise<{ size: MatchSize; now: Cells; solution: Cells }> {
	const names = await namesOf(page);
	const shown = await cells(page).evaluateAll((all) =>
		all.map((cell) => ({
			isEmpty: 'empty' in (cell as HTMLElement).dataset,
			number: Number(cell.textContent),
			name: cell.getAttribute('aria-label')!.replace(/^.*?: |, by .*/g, '')
		}))
	);
	const now = shown.map(({ isEmpty, number, name }) =>
		isEmpty ? 0 : names[0] ? names.indexOf(name) + 1 : number
	);
	const size = Math.sqrt(now.length) as MatchSize;
	return { size, now, solution: findSolution(size, now)! };
}
export type Shown = Awaited<ReturnType<typeof readBoard>>;

export const emptyIn = ({ now }: Shown) => [...now.keys()].filter((i) => !now[i]);
export const comboIn = ({ size, now, solution }: Shown, cell: number) =>
	comboAfter(size, now.with(cell, solution[cell]), cell);
/** Without a Combo */
export const quietCells = (shown: Shown) =>
	emptyIn(shown).filter((cell) => !comboIn(shown, cell).length);
/** Numbers that can go into this cell as far as everybody can see */
export const possibleIn = ({ size, now }: Shown, cell: number) => {
	const near = groupsOf(size, cell).flatMap((group) => group.map((i) => now[i]));
	return Array.from({ length: size }, (_, i) => i + 1).filter((number) => !near.includes(number));
};
export const certainIn = (shown: Shown) =>
	emptyIn(shown).filter((cell) => possibleIn(shown, cell).length === 1);
/** The cell that blinks, or none */
export const hints = (page: Page) =>
	cells(page).evaluateAll((all) =>
		all.flatMap((cell, i) => (cell.querySelector('.hint') ? [i] : []))
	);
/** An empty cell, but not the one of the last Mistake, with a wrong number that is possible there */
export function mistakeIn(shown: Shown, last = -1): { cell: number; number: number } {
	for (const cell of emptyIn(shown).filter((cell) => cell !== last)) {
		const number = possibleIn(shown, cell).find((number) => number !== shown.solution[cell]);
		if (number) return { cell, number };
	}
	throw new Error('Every empty cell is certain');
}

export async function prepare(page: Page, cell: number, number: number) {
	await cells(page).nth(cell).click();
	await key(page, number).click();
}
export async function play(page: Page, cell: number, number: number) {
	await prepare(page, cell, number);
	await expect(enter(page)).toHaveText(new RegExp(`^Enter ${number}`));
	await enter(page).click();
}

/** Enters a wrong number for whoever's Turn it is, or this many correct ones. Returns the cells. */
export async function goOn(players: Player[], turns = 1, isCorrect = true): Promise<number[]> {
	const filled: number[] = [];
	for (let turn = 0; turn < turns; turn++) {
		const [{ page }] = players;
		const name = await current(page).getAttribute('aria-label');
		const next = players.find(({ nickname }) => name!.startsWith(nickname)) ?? players[0];
		const shown = await readBoard(next.page);
		const mistake = mistakeIn(shown);
		const cell = isCorrect ? quietCells(shown)[0] : mistake.cell;
		await play(next.page, cell, isCorrect ? shown.solution[cell] : mistake.number);
		// Everyone sees it before the next one plays
		for (const { page } of players)
			await expect(current(page, page === next.page ? 'You' : next.nickname)).toHaveCount(0);
		filled.push(cell);
	}
	return filled;
}

/** Not every board starts with a certain cell. Everyone plays until there are this many of them. */
export async function findCertain(players: Player[], count = 1): Promise<void> {
	while (certainIn(await readBoard(players[0].page)).length < count)
		await goOn(players, players.length);
}
