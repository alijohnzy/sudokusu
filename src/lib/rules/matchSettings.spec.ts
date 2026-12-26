import { describe, expect, it } from 'vitest';
import {
	areSettings,
	FIRST_SETTINGS,
	freeColour,
	isQuick,
	makeCode,
	matchName,
	matchPath,
	readCode
} from './matchSettings.ts';

describe('the settings of a Match', () => {
	const isPossible = (change: object) => areSettings({ ...FIRST_SETTINGS, ...change });

	it('are only those that the game offers', () => {
		expect(isPossible({})).toBe(true);
		expect(isPossible({ size: 6, seconds: 60, hasOpenMarks: true, symbols: 'greek' })).toBe(true);
		expect(isPossible({ size: 4 })).toBe(false);
		expect(isPossible({ seconds: 30 })).toBe(false);
		expect(isPossible({ symbols: 'klingon' })).toBe(false);
		expect(isPossible({ symbols: 'greek', letters: '012345678' })).toBe(true);
		expect(isPossible({ symbols: 'greek', letters: '0123' })).toBe(false);
		expect(isPossible({ symbols: 'greek-012345678' })).toBe(false);
		expect(isPossible({ hasHints: true })).toBe(true);
		expect(isPossible({ hasHints: 'yes' })).toBe(false);
		expect(isPossible({ kind: 'toString' })).toBe(false);
	});

	it('have Lives in Survival, and nowhere else', () => {
		expect(isPossible({ kind: 'survival', lives: 1 })).toBe(true);
		expect(isPossible({ kind: 'survival', lives: 3 })).toBe(true);
		expect(isPossible({ kind: 'survival', lives: 4 })).toBe(false);
		expect(isPossible({ kind: 'survival' })).toBe(false);
		expect(isPossible({ lives: 1 })).toBe(false);
	});

	it('have no Hints in a Match from before there was that choice', () => {
		const { hasHints, ...before } = FIRST_SETTINGS;
		expect(hasHints).toBe(false);
		expect(areSettings(before)).toBe(true);
	});

	it('make a quick Match with a few minutes per Turn, and a slow one with days', () => {
		expect([60, 300, 86_400, 259_200].map((seconds) => isQuick({ seconds }))).toEqual([
			true,
			true,
			false,
			false
		]);
	});
});

describe('the name of a Match', () => {
	it('says what is played', () => {
		expect(matchName(FIRST_SETTINGS)).toBe('9×9 Score Match');
		expect(matchName({ ...FIRST_SETTINGS, kind: 'survival', size: 6 })).toBe('6×6 Survival');
	});
});

describe('the colour of a player', () => {
	it('is the one they want when it is free, or else the first free one', () => {
		expect(freeColour([])).toBe(0);
		expect(freeColour([0, 1], 5)).toBe(5);
		expect(freeColour([0, 1, 5], 5)).toBe(2);
		expect(freeColour([0, 2], 99)).toBe(1);
		expect(freeColour([0, 1, 2, 3, 4, 5, 6])).toBe(7);
	});
});

describe('the code of a Match', () => {
	it('has 6 characters, and none that look alike', () => {
		const codes = Array.from({ length: 500 }, makeCode);
		expect(codes.every((code) => /^[2-9A-Z]{6}$/.test(code))).toBe(true);
		expect(codes.join('')).not.toMatch(/[01ILO]/);
		expect(new Set(codes).size).toBeGreaterThan(495);
	});

	it('can be typed in any way, or pasted with the whole message', () => {
		const link = `https://sudokusu.app${matchPath('K7RM4P')}`;
		expect(link).toBe('https://sudokusu.app/match/K7RM4P');
		for (const text of ['K7RM4P', ' k7rm4p\n', 'K7R M4P', 'k7r-m4p', link, `${link}?utm=1`])
			expect(readCode(text)).toBe('K7RM4P');
		expect(readCode(`Join my 9×9 Score Match on SudokuSu ${link.toLowerCase()} now`)).toBe(
			'K7RM4P'
		);
	});

	it('is refused when it cannot be one', () => {
		for (const text of [
			'',
			'K7RM4',
			'K7RM4PX',
			'K7RM4O',
			'new',
			'https://sudokusu.app/match/K7RM4PX'
		])
			expect(readCode(text)).toBeNull();
	});
});
