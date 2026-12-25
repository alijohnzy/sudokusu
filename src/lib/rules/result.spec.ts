import { expect, it } from 'vitest';
import { shortestTime } from './result.ts';

const withEmpty = (cells: number, empty: number) =>
	new Array(cells).fill(1).map((value, i) => (i < empty ? 0 : value));

it.each([
	[4, 11, 3.3],
	// From here on, Combos open some of the cells
	[6, 25, 3.6],
	[8, 38, 6],
	[9, 49, 8.4],
	// At least one number has to be entered
	[9, 3, 0.3]
] as const)('Size %i with %i empty cells takes at least %d seconds', (size, empty, seconds) => {
	expect(shortestTime(size, withEmpty(size * size, empty))).toBeCloseTo(seconds);
});
