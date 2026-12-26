import { describe, expect, it } from 'vitest';
import { levelAt, levelPath, readLevel } from './level.ts';
import {
	drawSymbols,
	inSymbols,
	isSymbols,
	isSymbolSet,
	joinSymbols,
	meaningOf,
	nameOf,
	readingOf,
	setOf,
	signOf,
	SIGNS,
	signsOf,
	splitSymbols,
	STATISTICS_KEYS,
	statisticsKey,
	SYMBOL_SETS,
	SYMBOLS,
	unlockedBetween,
	playerLevelFor,
	type Symbols
} from './symbols.ts';

const LINK = '/classic/4x4/10439xb0';
const { givens } = levelAt(LINK)!;
const namesOn = (symbols: Symbols, size: number) =>
	Array.from({ length: size }, (_, i) => nameOf(symbols, i + 1));

describe('Symbols', () => {
	it('never change, because links hold the word and the board as numbers', () => {
		const names = Object.entries(SYMBOLS).map(
			([word, { signs }]) => `${word}: ${signs.join(', ')}`
		);
		expect(names).toEqual([
			'greek: Gamma, Delta, Theta, Xi, Pi, Sigma, Phi, Psi, Omega',
			'japanese: a, i, ke, ko, te, he, mu, ya, yo',
			'katakana: a, i, ka, ki, sa, to, ne, mi, mo',
			'chinese: rén, shān, shuǐ, rì, xīn, nǚ, zhōng, huā, zhú',
			'korean: g, n, d, m, b, s, h, a, o',
			'shapes: ring, triangle, plus, heart, bolt, square, star, moon, hourglass',
			'christmas: tree, candy cane, gift, snowflake, star, stocking, candle, bauble, gingerbread',
			'halloween: pumpkin, bat, hat, candy, moon, spider, ghost, cat, skull',
			'lunar: lantern, dragon, envelope, firecracker, fan, tangerine, dumpling, blossom, drum',
			'animals: rabbit, pig, frog, elephant, chick, snail, bee, turtle, butterfly',
			'food: apple, banana, cherries, carrot, pizza, ice cream, egg, watermelon, burger',
			'space: rocket, planet, moon, sun, star, ufo, alien, astronaut, telescope',
			'sea: fish, whale, octopus, crab, shell, starfish, anchor, seahorse, jellyfish'
		]);
	});

	it('never change the order of an alphabet either, because links hold the places in it', () => {
		expect(SYMBOLS.greek.alphabet.join(' ')).toBe(
			'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega'
		);
		expect(SYMBOLS.japanese.alphabet.join(' ')).toBe(
			'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa wo n'
		);
	});

	it('have the same sounds in katakana as in hiragana', () => {
		expect(SYMBOLS.katakana.alphabet).toEqual(SYMBOLS.japanese.alphabet);
	});

	it('have Chinese words, each with a meaning', () => {
		const { alphabet, meanings } = SYMBOLS.chinese;
		expect(alphabet.map((name, i) => `${name} ${meanings[i]}`).join(', ')).toBe(
			'rén person, dà big, xiǎo small, shān mountain, shuǐ water, huǒ fire, mù tree, tǔ earth, rì sun, yuè moon, tiān sky, tián field, yǔ rain, shí stone, kǒu mouth, shǒu hand, xīn heart, nǚ woman, zǐ child, niú cow, yáng sheep, mǐ rice, zhú bamboo, huā flower, chá tea, zhōng middle, wáng king, hǎo good, shàng up, xià down'
		);
		expect(meanings).toHaveLength(alphabet.length);
	});

	it('have a Korean alphabet with the consonants first', () => {
		expect(SYMBOLS.korean.alphabet.join(' ')).toBe(
			'g n d r m b s ng j ch k t p h a ya eo yeo o yo u yu eu i'
		);
	});

	it('begin the pictures with the nine of before, because the Collection counts them there', () => {
		for (const set of [
			'shapes',
			'christmas',
			'halloween',
			'lunar',
			'animals',
			'food',
			'space',
			'sea'
		] as const)
			expect(SYMBOLS[set].alphabet.slice(0, 9)).toEqual(SYMBOLS[set].signs);
		expect(SYMBOLS.shapes.alphabet.slice(9).join(', ')).toBe(
			'diamond, drop, cloud, sun, crown, key, arrow, clover, leaf, fish, mushroom'
		);
		expect(SYMBOLS.christmas.alphabet.slice(9).join(', ')).toBe(
			'bell, snowman, reindeer, santa hat, mitten, holly, wreath, light, cup, penguin, house'
		);
		expect(SYMBOLS.halloween.alphabet.slice(9).join(', ')).toBe(
			'broom, cauldron, web, owl, eye, bone, coffin, grave, potion, mummy, candy corn'
		);
		expect(SYMBOLS.lunar.alphabet.slice(9).join(', ')).toBe(
			'goat, fish, coin, ingot, teapot, gong, knot, bamboo, firework, bowl, pagoda'
		);
		expect(SYMBOLS.animals.alphabet.slice(9).join(', ')).toBe(
			'fox, cat, dog, bear, lion, mouse, snake, ladybird, sheep, panda, hedgehog'
		);
		expect(SYMBOLS.food.alphabet.slice(9).join(', ')).toBe(
			'strawberry, grapes, pear, lemon, doughnut, cupcake, cheese, corn, bread, avocado, pineapple'
		);
		expect(SYMBOLS.space.alphabet.slice(9).join(', ')).toBe(
			'comet, earth, satellite, galaxy, asteroid, constellation, dish, rover, robot, flag, capsule'
		);
		expect(SYMBOLS.sea.alphabet.slice(9).join(', ')).toBe(
			'dolphin, shark, boat, lighthouse, lifebuoy, wheel, submarine, coral, bottle, island, treasure'
		);
	});

	it('are there for everyone, except for the pictures that come with a Player Level', () => {
		const needed = SYMBOL_SETS.filter(playerLevelFor).map((set) => [set, playerLevelFor(set)]);
		expect(needed).toEqual([
			['animals', 3],
			['food', 6],
			['space', 10],
			['sea', 15]
		]);
		expect(unlockedBetween(2, 3)).toEqual(['animals']);
		expect(unlockedBetween(3, 5)).toEqual([]);
		expect(unlockedBetween(5, 10)).toEqual(['food', 'space']);
	});

	it('have nine different names each, and a word that no board can be', () => {
		for (const [word, { signs, alphabet, twins }] of Object.entries(SYMBOLS)) {
			expect(new Set(signs).size).toBe(9);
			expect(new Set(alphabet).size).toBe(alphabet.length);
			for (const name of [...signs, ...twins.flat()]) expect(alphabet).toContain(name);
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
		for (const word of ['constructor', 'Greek', '', undefined, null, 5, ['greek']])
			expect(isSymbolSet(word), String(word)).toBe(false);
	});

	it('have names, and statistics of their own', () => {
		expect([nameOf('greek', 1), nameOf(null, 1)]).toEqual(['Gamma', '1']);
		expect([statisticsKey(9, 'greek'), statisticsKey(9, null)]).toEqual(['greek-9', '9']);
		expect(STATISTICS_KEYS).toContain('greek-9');
		expect(STATISTICS_KEYS).toContain('2');
		expect([inSymbols('greek'), inSymbols(null)]).toEqual([' with Greek letters', '']);
	});
});

describe('drawn letters', () => {
	it('are others in every game, as many as the board needs, in the order of the alphabet', () => {
		for (const set of SYMBOL_SETS)
			for (const size of [4, 6, 8, 9] as const) {
				const games = Array.from({ length: 300 }, () => drawSymbols(set, size)!);
				expect(new Set(games).size).toBeGreaterThan(200);
				const alphabet: readonly string[] = SYMBOLS[set].alphabet;
				for (const symbols of games) {
					expect(isSymbols(symbols, size), symbols).toBe(true);
					expect(setOf(symbols)).toBe(set);
					const places = namesOn(symbols, size).map((name) => alphabet.indexOf(name));
					expect(places).toEqual([...new Set(places)].sort((a, b) => a - b));
					expect(places).not.toContain(-1);
				}
				// Every letter has its turn
				expect(new Set(games.flatMap((game) => namesOn(game, size))).size).toBe(alphabet.length);
			}
	});

	it('are never two that look almost the same', () => {
		for (let i = 0; i < 500; i++) {
			const letters = namesOn(drawSymbols('japanese', 9)!, 9);
			for (const twins of [
				['nu', 'me'],
				['ru', 'ro'],
				['ne', 're', 'wa'],
				['ha', 'ho']
			])
				expect(twins.filter((name) => letters.includes(name)).length).toBeLessThan(2);
			const greek = namesOn(drawSymbols('greek', 9)!, 9);
			expect(greek.includes('Theta') && greek.includes('Omicron')).toBe(false);
			// One of them looks like two others, which look different from each other
			const korean = namesOn(drawSymbols('korean', 9)!, 9);
			for (const twins of [
				['r', 't'],
				['i', 'a'],
				['i', 'eo'],
				['j', 'ch']
			])
				expect(twins.every((name) => korean.includes(name))).toBe(false);
			const katakana = namesOn(drawSymbols('katakana', 9)!, 9);
			for (const twins of [
				['shi', 'tsu', 'so', 'n'],
				['ku', 'ke', 'ta'],
				['u', 'wa', 'fu', 'ra']
			])
				expect(twins.filter((name) => katakana.includes(name)).length).toBeLessThan(2);
			const chinese = namesOn(drawSymbols('chinese', 9)!, 9);
			for (const twins of [
				['tǔ', 'wáng', 'shàng'],
				['rì', 'tián', 'kǒu'],
				// They sound almost the same
				['tiān', 'tián']
			])
				expect(twins.filter((name) => chinese.includes(name)).length).toBeLessThan(2);
			const shapes = namesOn(drawSymbols('shapes', 9)!, 9);
			expect(shapes.includes('diamond') && shapes.includes('drop')).toBe(false);
		}
	});

	it('are not there for numbers', () => {
		expect(drawSymbols(null, 9)).toBeNull();
	});

	it('are part of the address, and everyone reads the same ones from it', () => {
		const symbols = 'japanese-0AXj';
		const path = levelPath(4, givens, symbols);
		expect(path).toBe('/classic/4x4/japanese-0AXj/10439xb0');
		expect(levelAt(path)).toMatchObject({ path, symbols, givens });
		expect(namesOn(symbols, 4)).toEqual(['a', 'sa', 'me', 'n']);
	});

	it('are refused when nobody could have drawn them', () => {
		for (const word of [
			'japanese-',
			'japanese-0AX',
			'japanese-0AXjk',
			'japanese-00AX',
			'japanese-A0Xj',
			'japanese-0AXk',
			'japanese-0A!j',
			'japanese-0AXj-0AXj',
			'greek-0AXj',
			'christmas-012K',
			'klingon-0123',
			'-0123'
		]) {
			expect(isSymbols(word, 4), word).toBe(false);
			expect(levelAt(`/classic/4x4/${word}/10439xb0`), word).toBeNull();
		}
	});

	it('have the names and the statistics of their set', () => {
		expect(inSymbols('greek-0123')).toBe(' with Greek letters');
		expect(statisticsKey(4, 'greek-0123')).toBe('greek-4');
		expect([setOf('greek-0123'), setOf('greek'), setOf(null)]).toEqual(['greek', 'greek', null]);
	});

	it('are saved apart from their set', () => {
		expect(splitSymbols('greek-0123')).toEqual({ symbols: 'greek', letters: '0123' });
		expect(splitSymbols('greek')).toEqual({ symbols: 'greek' });
		expect(joinSymbols({ symbols: 'greek', letters: '0123' })).toBe('greek-0123');
		expect(joinSymbols({ symbols: 'greek' })).toBe('greek');
		expect(joinSymbols({})).toBeNull();
	});

	it('say how to read them, and pictures do not', () => {
		expect(readingOf('japanese-0AXj', 3)).toBe('me');
		expect(readingOf('greek-0123', 1)).toBe('alpha');
		// The ones that every game had before
		expect(readingOf('greek', 1)).toBe('gamma');
		expect([readingOf('christmas-012J', 1), readingOf(null, 1)]).toEqual([null, null]);
	});

	it('say what a word means, and other letters mean nothing', () => {
		expect([readingOf('chinese-03Bs', 2), meaningOf('chinese-03BS', 2)]).toEqual([
			'shān',
			'mountain'
		]);
		expect(meaningOf('chinese', 9)).toBe('bamboo');
		for (const symbols of ['japanese-0AXj', 'christmas', null] as const)
			expect(meaningOf(symbols, 1)).toBeNull();
	});
});

describe('the letters and pictures one by one', () => {
	const names = (signs: readonly Symbols[]) => signs.map((sign) => nameOf(sign, 1));

	it('are all there, in an order that never changes', () => {
		expect(signsOf('greek')).toHaveLength(24);
		expect(signsOf('japanese').slice(-2)).toEqual(['japanese-i', 'japanese-j']);
		expect(names(signsOf('korean')).slice(0, 3)).toEqual(['g', 'n', 'd']);
		expect(names(signsOf('christmas'))).toEqual([...SYMBOLS.christmas.alphabet]);
		expect(SIGNS).toHaveLength(24 + 2 * 46 + 30 + 24 + 8 * 20);
		expect(new Set(SIGNS).size).toBe(SIGNS.length);
	});

	it('are the same ones on every board', () => {
		expect(signOf('japanese-0AXj', 3)).toBe('japanese-X');
		expect(signOf('christmas-03FJ', 3)).toBe('christmas-F');
		// A holiday
		expect(signOf('christmas', 3)).toBe('christmas-2');
		// A board from before letters were drawn
		expect(signOf('greek', 1)).toBe('greek-2');
		for (const set of SYMBOL_SETS) {
			const symbols = drawSymbols(set, 9)!;
			const signs = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => signOf(symbols, number));
			expect(names(signs)).toEqual(namesOn(symbols, 9));
		}
	});
});
