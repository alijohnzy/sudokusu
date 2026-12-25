import { describe, expect, it } from 'vitest';
import { levelAt, levelPath, readLevel } from './level.ts';
import { isSymbolSet, nameOf, statisticsKey, SYMBOLS } from './symbols.ts';

const LINK = '/classic/4x4/10439xb0';
const { givens } = levelAt(LINK)!;

describe('Symbols', () => {
	it('have nine different names each, and a word that no board can be', () => {
		for (const [word, { signs }] of Object.entries(SYMBOLS)) {
			expect(new Set(signs).size).toBe(9);
			// A board starts with the number of its version
			expect(word).toMatch(/^[a-z]+$/);
		}
	});

	it('are part of the address, so the same board with others is another Level', () => {
		const greek = levelPath(4, givens, 'greek');
		expect(greek).toBe('/classic/4x4/greek/10439xb0');
		expect(levelAt(greek)).toMatchObject({ path: greek, symbols: 'greek', givens });
		expect(levelAt(LINK)).toMatchObject({ path: LINK, symbols: null });
	});

	it('that nobody knows have no Level, like a link that a chat cut off', () => {
		for (const path of [
			'/classic/4x4/klingon/10439xb0',
			'/classic/4x4/greek',
			'/classic/4x4/greek/',
			'/classic/4x4/greek/10439x',
			'/classic/4x4/numbers/10439xb0',
			'/classic/4x4/toString/10439xb0',
			'/classic/4x4/greek/greek/10439xb0'
		])
			expect(levelAt(path), path).toBeNull();
		expect(readLevel('4x4', '10439x', 'greek')).toBe('broken');
		expect(isSymbolSet('constructor')).toBe(false);
	});

	it('have names and statistics of their own', () => {
		expect([nameOf('greek', 1), nameOf(null, 1)]).toEqual(['Gamma', '1']);
		expect([statisticsKey(9, 'greek'), statisticsKey(9, null)]).toEqual(['greek-9', '9']);
	});
});
