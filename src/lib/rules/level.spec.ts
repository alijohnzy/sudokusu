import { describe, expect, it } from 'vitest';
import { makeBoard } from './board.ts';
import { LEVEL_SIZES, levelPath, readLevel } from './level.ts';

const read = (path: string) => {
	const [, , size, board] = path.split('/');
	return readLevel(size, board);
};

describe('the link of a Level', () => {
	it.each(LEVEL_SIZES)('opens the same %i×%i board', (size) => {
		for (let i = 0; i < 20; i++) {
			const { givens, solution } = makeBoard(size);
			const path = levelPath(size, givens);
			expect(read(path)).toEqual({ path, size, symbols: null, givens, solution });
		}
	});

	// Links like these are in old messages and have to open forever, so never change them
	it.each([
		['/classic/4x4/10439xb0', '0030100034000003'],
		['/classic/6x6/1000XVwt8SEbgb2eJI', '000000204010045000100056420600000000'],
		[
			'/classic/8x8/10NlAujujBTF6R9uX0R8o3q0G8ty4NSAJMay',
			'2500087078342000037065000006740050000200608000000020860500400002'
		],
		[
			'/classic/9x9/106uWh5KZSY1MALZLB24fMgsUBtbGGA5RpcjvU0SvGAeh40',
			'050678200004000000207004560000000052040509003700040600068430005010200700070100036'
		]
	])('stays %s', (path, board) => {
		expect(read(path)).toMatchObject({ path, givens: [...board].map(Number) });
	});

	it.each([
		['a missing letter', '/classic/4x4/10439xb'],
		['a letter too many', '/classic/4x4/10439xb00'],
		['a sign that no link has', '/classic/4x4/10439xb-'],
		['a number above the largest board', '/classic/4x4/1zzzzzzz'],
		['a version that does not exist', '/classic/4x4/20439xb0'],
		['no board', '/classic/4x4/'],
		['the board of another Size', '/classic/6x6/10439xb0'],
		['a Size without Levels', '/classic/2x2/101'],
		['a Size that does not exist', '/classic/5x5/10439xb0'],
		['another word for a Size', '/classic/4×4/10439xb0']
	])('is broken with %s', (_, path) => {
		expect(read(path)).toBe('broken');
	});

	it.each([
		['two solutions', '/classic/4x4/105GfSty'],
		['no solution', '/classic/4x4/10e1gV3B'],
		['too many Givens', '/classic/4x4/10cZypmA'],
		['too few Givens', '/classic/4x4/10kdQ6cp']
	])('is unfair with %s', (_, path) => {
		expect(read(path)).toBe('unfair');
	});
});
