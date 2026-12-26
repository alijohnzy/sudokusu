import { describe, expect, it } from 'vitest';
import { addStatistics } from './statistics.ts';
import { DEFAULT_MODE_STATS, DEFAULT_STATISTICS, type Statistics } from './types.ts';

const mode = { ...DEFAULT_MODE_STATS, gamesWon: 1, fastestWin: 20, longestWin: 20 };
const withModes = (modes: object): Statistics => ({
	...DEFAULT_STATISTICS,
	modes: { ...DEFAULT_STATISTICS.modes, ...modes }
});

it('adds up every set of Symbols on its own, always in the same order', () => {
	const here = withModes({ 9: mode, 'japanese-9': mode, 'greek-9': mode });
	const there = withModes({ 'greek-9': { ...mode, fastestWin: 10 }, 'shapes-4': mode });
	const { modes } = addStatistics(here, there);
	expect(modes['9'].gamesWon).toBe(1);
	expect(modes['greek-9']).toMatchObject({ gamesWon: 2, fastestWin: 10, longestWin: 20 });
	expect(Object.keys(modes)).toEqual([
		...['2', '4', '6', '8', '9'],
		...['greek-9', 'japanese-9', 'shapes-4']
	]);
	expect(Object.keys(addStatistics(there, here).modes)).toEqual(Object.keys(modes));
});

it('leaves out what this version does not know, because the backend would refuse all of it', () => {
	const { modes } = addStatistics(undefined, withModes({ 'klingon-9': mode, 'greek-5': mode }));
	expect(Object.keys(modes)).toEqual(['2', '4', '6', '8', '9']);
});

describe('the Collection', () => {
	const found = (collection: Record<string, number>): Statistics => ({
		...DEFAULT_STATISTICS,
		collection
	});

	it('adds up what every device has found, also what nobody has placed yet', () => {
		const sum = addStatistics(
			found({ 'korean-2': 1, 'greek-3': 2 }),
			found({ 'greek-3': 3, 'greek-0': 0 })
		);
		expect(Object.entries(sum.collection!)).toEqual([
			['greek-0', 0],
			['greek-3', 5],
			['korean-2', 1]
		]);
		expect(addStatistics(sum, found({ 'greek-3': 4 }), found({ 'greek-3': 3 })).collection).toEqual(
			{
				...sum.collection,
				'greek-3': 6
			}
		);
	});

	it('is not there before the first Symbol, so that nothing has to be sent again', () => {
		expect(addStatistics(undefined, DEFAULT_STATISTICS)).not.toHaveProperty('collection');
		expect(addStatistics(undefined, found({}))).not.toHaveProperty('collection');
	});

	it('leaves out what this version does not know', () => {
		const { collection } = addStatistics(undefined, found({ 'klingon-0': 1, 'greek-z': 1 }));
		expect(collection).toBeUndefined();
	});
});
