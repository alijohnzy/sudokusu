import { expect, it } from 'vitest';
import { starsFor } from './stars.ts';

it.each([
	[0, 4],
	[1, 3],
	[2, 3],
	[3, 2],
	[4, 2],
	[5, 1],
	[50, 1]
])('gives %i Mistakes %i Stars', (mistakes, stars) => {
	expect(starsFor(mistakes)).toBe(stars);
});
