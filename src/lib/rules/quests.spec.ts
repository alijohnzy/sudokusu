import { describe, expect, it, test } from 'vitest';
import { addDays } from './daily.ts';
import { LEVEL_SIZES } from './level.ts';
import { countGames, NOTHING, questsOf, weekOf, type Quest, type Week } from './quests.ts';

const MONDAY = '2026-12-28';
const weeks = Array.from({ length: 60 }, (_, i) => addDays(MONDAY, 7 * i));
const kindOf = ({ id }: Quest) => id.split('-')[0];

it('begins a week on Monday, also over New Year', () => {
	expect(
		['2026-12-27', '2026-12-28', '2027-01-01', '2027-01-03', '2027-01-04'].map(weekOf)
	).toEqual(['2026-12-21', MONDAY, MONDAY, MONDAY, '2027-01-04']);
});

describe('the quests of a week', () => {
	it('always gives the same ones for the same week', () => {
		const ids = (week: string) => {
			const { main, extra } = questsOf(week);
			return [...main, extra].map(({ id }) => id);
		};
		expect(ids(MONDAY)).toEqual(ids(MONDAY));
		// Changing these changes what players are in the middle of
		expect([0, 1, 2, 3].map((i) => ids(weeks[i]))).toMatchInlineSnapshot(`
			[
			  [
			    "levels-5",
			    "stars-30",
			    "signs-300",
			    "matches-1",
			  ],
			  [
			    "stars-12",
			    "signs-120",
			    "all-3",
			    "matches-2",
			  ],
			  [
			    "signs-40",
			    "all-1",
			    "perfect-10",
			    "matches-3",
			  ],
			  [
			    "days-3",
			    "perfect-8x8",
			    "nines-4",
			    "matches-1",
			  ],
			]
		`);
	});

	it('gives three of another kind, and none again for six weeks', () => {
		for (const [i, week] of weeks.entries()) {
			const { main } = questsOf(week);
			expect(new Set(main.map(kindOf)).size).toBe(3);
			const soon = weeks.slice(i + 1, i + 6).flatMap((week) => questsOf(week).main);
			for (const { id } of main) expect(soon.map(({ id }) => id)).not.toContain(id);
		}
	});

	it('gives every quest its turn', () => {
		const all = weeks.flatMap((week) => questsOf(week).main);
		expect(new Set(all.map(({ id }) => id)).size).toBe(21);
		expect(new Set(weeks.map((week) => questsOf(week).extra.id)).size).toBe(3);
	});
});

describe('progress', () => {
	const all = weeks.flatMap((week) => Object.values(questsOf(week)).flat());
	const progress = (id: string, week: Partial<Week>) => {
		const { count, goal } = all.find((quest) => quest.id === id)!;
		return `${count({ results: [], counts: NOTHING, ...week })} of ${goal}`;
	};
	const on = (days: number, sizes = LEVEL_SIZES, mistakes = 0) =>
		Array.from({ length: days }, (_, i) => addDays(MONDAY, i)).flatMap((day) =>
			sizes.map((size) => ({ day, size, mistakes }))
		);

	test('of Daily Levels', () => {
		expect(progress('days-3', { results: on(2) })).toBe('2 of 3');
		expect(progress('levels-10', { results: on(2) })).toBe('8 of 10');
		expect(progress('all-1', { results: on(3, [4, 6, 8]) })).toBe('0 of 1');
		expect(progress('all-3', { results: [...on(2), ...on(5, [4]).slice(2)] })).toBe('2 of 3');
	});

	test('of playing them well', () => {
		const results = [...on(1, [4, 6]), ...on(2, [8], 1), ...on(1, [9], 12)];
		expect(progress('perfect-5', { results })).toBe('2 of 5');
		expect(progress('stars-12', { results })).toBe('15 of 12');
		expect(progress('perfect-8x8', { results })).toBe('0 of 1');
		expect(progress('perfect-9x9', { results: on(1, [9]) })).toBe('1 of 1');
	});

	test('of everything else', () => {
		const counts = { bigGames: 5, nines: 1, symbolGames: 2, signs: 90, matches: 1 };
		expect(
			['big-8', 'nines-4', 'symbols-2', 'signs-120', 'matches-2'].map((id) =>
				progress(id, { counts })
			)
		).toEqual(['5 of 8', '1 of 4', '2 of 2', '90 of 120', '1 of 2']);
	});
});

it('finds out what somebody did from their statistics', () => {
	const before = { modes: { 9: { gamesWon: 3 } }, collection: { 'greek-1': 4 } };
	const now = {
		modes: {
			2: { gamesWon: 9 },
			9: { gamesWon: 4 },
			'greek-6': { gamesWon: 2 },
			'christmas-9': { gamesWon: 1 }
		},
		collection: { 'greek-1': 6, 'greek-2': 1, 'greek-3': 0 }
	};
	expect(countGames(before, now)).toEqual({ bigGames: 4, nines: 2, symbolGames: 3, signs: 3 });
	expect(countGames(now, before)).toEqual({ bigGames: 0, nines: 0, symbolGames: 0, signs: 0 });
	expect(countGames(now, { modes: { 9: { gamesWon: NaN } } }).nines).toBe(0);
});
