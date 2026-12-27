import { shuffle, SIZES, type Size } from './board.ts';

/**
 * What a board can show in place of the numbers. Links and saved games hold the word and the board as
 * numbers, so never remove a set, and never change its word or the order of its signs. The signs are
 * for screen readers, `text` is for sentences, and the pictures are in symbols/drawings.ts.
 *
 * Every game draws its own from the `alphabet` of the set. Links hold their places in it, and the
 * Collection counts each one under its place, so new ones go at the end. The nine signs are the ones that
 * every game had before, that a holiday has, and an example.
 * `twins` look almost the same, so a board has only one of them. Pictures lose their colours when they are
 * a Mistake or a Pencil Mark in a Match, so there it is the shape that counts.
 */
export const SYMBOLS = {
	greek: {
		name: 'Greek',
		text: 'Greek letters',
		areLetters: true,
		signs: ['Gamma', 'Delta', 'Theta', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega'],
		// prettier-ignore
		alphabet: [
			'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Mu',
			'Nu', 'Xi', 'Omicron', 'Pi', 'Rho', 'Sigma', 'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Omega'
		],
		twins: [
			['Alpha', 'Delta', 'Lambda'],
			['Theta', 'Omicron']
		]
	},
	japanese: {
		name: 'Hiragana',
		text: 'Japanese letters (hiragana)',
		areLetters: true,
		signs: ['a', 'i', 'ke', 'ko', 'te', 'he', 'mu', 'ya', 'yo'],
		// prettier-ignore
		alphabet: [
			'a', 'i', 'u', 'e', 'o', 'ka', 'ki', 'ku', 'ke', 'ko', 'sa', 'shi', 'su', 'se', 'so',
			'ta', 'chi', 'tsu', 'te', 'to', 'na', 'ni', 'nu', 'ne', 'no', 'ha', 'hi', 'fu', 'he', 'ho',
			'ma', 'mi', 'mu', 'me', 'mo', 'ya', 'yu', 'yo', 'ra', 'ri', 'ru', 're', 'ro', 'wa', 'wo', 'n'
		],
		twins: [
			['a', 'o'],
			['i', 'ri'],
			['ki', 'sa', 'chi', 'ra'],
			['ke', 'ha', 'ho'],
			['nu', 'me', 'no'],
			['ne', 're', 'wa'],
			['ru', 'ro']
		]
	},
	katakana: {
		name: 'Katakana',
		text: 'Japanese letters (katakana)',
		areLetters: true,
		signs: ['a', 'i', 'ka', 'ki', 'sa', 'to', 'ne', 'mi', 'mo'],
		// The same sounds as in hiragana, in the same order
		// prettier-ignore
		alphabet: [
			'a', 'i', 'u', 'e', 'o', 'ka', 'ki', 'ku', 'ke', 'ko', 'sa', 'shi', 'su', 'se', 'so',
			'ta', 'chi', 'tsu', 'te', 'to', 'na', 'ni', 'nu', 'ne', 'no', 'ha', 'hi', 'fu', 'he', 'ho',
			'ma', 'mi', 'mu', 'me', 'mo', 'ya', 'yu', 'yo', 'ra', 'ri', 'ru', 're', 'ro', 'wa', 'wo', 'n'
		],
		twins: [
			['shi', 'tsu', 'so', 'n', 'no'],
			['so', 'ri'],
			['u', 'wa', 'fu', 'wo', 'ra'],
			['ku', 'ke', 'ta'],
			['ko', 'yu', 'yo', 'ro'],
			['e', 'ni', 'yu'],
			['chi', 'te', 'na'],
			['su', 'nu', 'me'],
			['ru', 're'],
			['a', 'ma'],
			['o', 'ho'],
			['se', 'ya']
		]
	},
	/**
	 * Chinese has no alphabet, so these are 30 simple words that are written the same in China, Taiwan and
	 * Hong Kong. The names are in pinyin. There are no numbers, because they would stand for others.
	 */
	chinese: {
		name: 'Chinese',
		text: 'Chinese characters',
		areLetters: true,
		signs: ['rén', 'shān', 'shuǐ', 'rì', 'xīn', 'nǚ', 'zhōng', 'huā', 'zhú'],
		// prettier-ignore
		alphabet: [
			'rén', 'dà', 'xiǎo', 'shān', 'shuǐ', 'huǒ', 'mù', 'tǔ', 'rì', 'yuè',
			'tiān', 'tián', 'yǔ', 'shí', 'kǒu', 'shǒu', 'xīn', 'nǚ', 'zǐ', 'niú',
			'yáng', 'mǐ', 'zhú', 'huā', 'chá', 'zhōng', 'wáng', 'hǎo', 'shàng', 'xià'
		],
		// prettier-ignore
		meanings: [
			'person', 'big', 'small', 'mountain', 'water', 'fire', 'tree', 'earth', 'sun', 'moon',
			'sky', 'field', 'rain', 'stone', 'mouth', 'hand', 'heart', 'woman', 'child', 'cow',
			'sheep', 'rice', 'bamboo', 'flower', 'tea', 'middle', 'king', 'good', 'up', 'down'
		],
		twins: [
			['rén', 'dà', 'huǒ', 'tiān'],
			['tiān', 'tián'],
			['mù', 'mǐ', 'shuǐ'],
			['xiǎo', 'shuǐ'],
			['tǔ', 'wáng', 'shàng'],
			['shàng', 'xià'],
			['rì', 'tián', 'kǒu', 'yuè'],
			['rì', 'shí'],
			['tián', 'yǔ'],
			['niú', 'shǒu', 'yáng', 'zhōng', 'zǐ'],
			['nǚ', 'hǎo'],
			['huā', 'chá']
		]
	},
	korean: {
		name: 'Korean',
		text: 'Korean letters',
		areLetters: true,
		signs: ['g', 'n', 'd', 'm', 'b', 's', 'h', 'a', 'o'],
		// prettier-ignore
		alphabet: [
			'g', 'n', 'd', 'r', 'm', 'b', 's', 'ng', 'j', 'ch', 'k', 't', 'p', 'h',
			'a', 'ya', 'eo', 'yeo', 'o', 'yo', 'u', 'yu', 'eu', 'i'
		],
		twins: [
			['g', 'k'],
			['d', 'r', 't'],
			['m', 'ng'],
			['s', 'j', 'ch'],
			['a', 'ya', 'i'],
			['eo', 'yeo', 'i'],
			['o', 'yo'],
			['u', 'yu']
		]
	},
	shapes: {
		name: 'Shapes',
		text: 'shapes',
		signs: ['ring', 'triangle', 'plus', 'heart', 'bolt', 'square', 'star', 'moon', 'hourglass'],
		// prettier-ignore
		alphabet: [
			'ring', 'triangle', 'plus', 'heart', 'bolt', 'square', 'star', 'moon', 'hourglass', 'diamond',
			'drop', 'cloud', 'sun', 'crown', 'key', 'arrow', 'clover', 'leaf', 'fish', 'mushroom'
		],
		twins: [
			['star', 'sun'],
			['diamond', 'drop'],
			['plus', 'clover'],
			['cloud', 'clover']
		]
	},
	christmas: {
		name: 'Christmas',
		text: 'Christmas pictures',
		signs: [
			'tree',
			'candy cane',
			'gift',
			'snowflake',
			'star',
			'stocking',
			'candle',
			'bauble',
			'gingerbread'
		],
		// prettier-ignore
		alphabet: [
			'tree', 'candy cane', 'gift', 'snowflake', 'star', 'stocking', 'candle', 'bauble', 'gingerbread', 'bell',
			'snowman', 'reindeer', 'santa hat', 'mitten', 'holly', 'wreath', 'light', 'cup', 'penguin', 'house'
		],
		twins: [
			['tree', 'bell'],
			['stocking', 'mitten'],
			['gift', 'house'],
			['snowman', 'penguin']
		]
	},
	halloween: {
		name: 'Halloween',
		text: 'Halloween pictures',
		signs: ['pumpkin', 'bat', 'hat', 'candy', 'moon', 'spider', 'ghost', 'cat', 'skull'],
		// prettier-ignore
		alphabet: [
			'pumpkin', 'bat', 'hat', 'candy', 'moon', 'spider', 'ghost', 'cat', 'skull', 'broom',
			'cauldron', 'web', 'owl', 'eye', 'bone', 'coffin', 'grave', 'potion', 'mummy', 'candy corn'
		],
		twins: [
			['cat', 'owl'],
			['ghost', 'grave'],
			['candy', 'bone'],
			['potion', 'candy corn']
		]
	},
	lunar: {
		name: 'Chinese New Year',
		text: 'pictures of Chinese New Year',
		signs: [
			'lantern',
			'dragon',
			'envelope',
			'firecracker',
			'fan',
			'tangerine',
			'dumpling',
			'blossom',
			'drum'
		],
		// prettier-ignore
		alphabet: [
			'lantern', 'dragon', 'envelope', 'firecracker', 'fan', 'tangerine', 'dumpling', 'blossom', 'drum', 'goat',
			'fish', 'coin', 'ingot', 'teapot', 'gong', 'knot', 'bamboo', 'firework', 'bowl', 'pagoda'
		],
		twins: [
			['tangerine', 'bowl'],
			['lantern', 'knot'],
			['coin', 'gong'],
			['firecracker', 'pagoda']
		]
	},
	animals: {
		name: 'Animals',
		text: 'animals',
		playerLevel: 3,
		signs: ['rabbit', 'pig', 'frog', 'elephant', 'chick', 'snail', 'bee', 'turtle', 'butterfly'],
		// prettier-ignore
		alphabet: [
			'rabbit', 'pig', 'frog', 'elephant', 'chick', 'snail', 'bee', 'turtle', 'butterfly', 'fox',
			'cat', 'dog', 'bear', 'lion', 'mouse', 'snake', 'ladybird', 'sheep', 'panda', 'hedgehog'
		],
		twins: [
			['bear', 'panda', 'mouse', 'dog'],
			['cat', 'fox'],
			['lion', 'sheep']
		]
	},
	food: {
		name: 'Food',
		text: 'food',
		playerLevel: 6,
		signs: [
			'apple',
			'banana',
			'cherries',
			'carrot',
			'pizza',
			'ice cream',
			'egg',
			'watermelon',
			'burger'
		],
		// prettier-ignore
		alphabet: [
			'apple', 'banana', 'cherries', 'carrot', 'pizza', 'ice cream', 'egg', 'watermelon', 'burger', 'strawberry',
			'grapes', 'pear', 'lemon', 'doughnut', 'cupcake', 'cheese', 'corn', 'bread', 'avocado', 'pineapple'
		],
		twins: [
			['pear', 'avocado'],
			['strawberry', 'pineapple'],
			['egg', 'doughnut'],
			['apple', 'lemon']
		]
	},
	space: {
		name: 'Space',
		text: 'pictures of space',
		playerLevel: 10,
		signs: ['rocket', 'planet', 'moon', 'sun', 'star', 'ufo', 'alien', 'astronaut', 'telescope'],
		// prettier-ignore
		alphabet: [
			'rocket', 'planet', 'moon', 'sun', 'star', 'ufo', 'alien', 'astronaut', 'telescope', 'comet',
			'earth', 'satellite', 'galaxy', 'asteroid', 'constellation', 'dish', 'rover', 'robot', 'flag', 'capsule'
		],
		twins: [
			['earth', 'asteroid', 'moon'],
			['planet', 'galaxy'],
			['alien', 'astronaut', 'robot']
		]
	},
	sea: {
		name: 'Sea',
		text: 'pictures of the sea',
		playerLevel: 15,
		signs: [
			'fish',
			'whale',
			'octopus',
			'crab',
			'shell',
			'starfish',
			'anchor',
			'seahorse',
			'jellyfish'
		],
		// prettier-ignore
		alphabet: [
			'fish', 'whale', 'octopus', 'crab', 'shell', 'starfish', 'anchor', 'seahorse', 'jellyfish', 'dolphin',
			'shark', 'boat', 'lighthouse', 'lifebuoy', 'wheel', 'submarine', 'coral', 'bottle', 'island', 'treasure'
		],
		twins: [
			['octopus', 'jellyfish'],
			['whale', 'dolphin'],
			['lifebuoy', 'wheel'],
			['boat', 'shark']
		]
	}
} as const satisfies Record<string, SetOfSymbols>;

interface SetOfSymbols {
	name: string;
	text: string;
	/** The keys say how to read them */
	areLetters?: true;
	signs: readonly string[];
	alphabet: readonly string[];
	/** For letters that are words: what they mean, in the order of the alphabet */
	meanings?: readonly string[];
	twins: readonly (readonly string[])[];
	/** The one that a player needs to begin games with these. Missing when everyone can. */
	playerLevel?: number;
}

export type SymbolSet = keyof typeof SYMBOLS;

/**
 * What one board shows: a set, or a set with the letters or pictures that this board has drawn, such as
 * greek-0369. Each stands for a place in the alphabet, and they are in its order.
 */
export type Symbols = SymbolSet | `${SymbolSet}-${string}`;

/** What links count with */
export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export const SYMBOL_SETS = Object.keys(SYMBOLS) as SymbolSet[];

/** The Player Level that somebody needs to begin games with this set, or null when everyone can */
export const playerLevelFor = (set: SymbolSet): number | null =>
	(SYMBOLS[set] as SetOfSymbols).playerLevel ?? null;

/** Those that somebody gets when they reach a new Player Level */
export const unlockedBetween = (before: number, now: number): SymbolSet[] =>
	SYMBOL_SETS.filter((set) => {
		const needed = playerLevelFor(set) ?? 0;
		return needed > before && needed <= now;
	});

export const isSymbolSet = (word: unknown): word is SymbolSet =>
	typeof word === 'string' && Object.hasOwn(SYMBOLS, word);

/**
 * What is saved for a board. The letters are apart from the set, because older versions of the game
 * read it too. They show the signs of the set.
 */
interface SavedSymbols {
	/** Missing or null for numbers */
	symbols?: SymbolSet | null;
	letters?: string;
}

export const joinSymbols = ({ symbols, letters }: SavedSymbols): Symbols | null =>
	symbols && letters ? `${symbols}-${letters}` : (symbols ?? null);

export function splitSymbols(symbols: Symbols): { symbols: SymbolSet; letters?: string } {
	const [set, letters] = symbols.split('-') as [SymbolSet, string?];
	return { symbols: set, ...(letters && { letters }) };
}

export function setOf(symbols: Symbols): SymbolSet;
export function setOf(symbols: Symbols | null): SymbolSet | null;
export function setOf(symbols: Symbols | null) {
	return symbols && splitSymbols(symbols).symbols;
}

/** Whether a board can show this. With a `size`, the drawn letters have to be as many. */
export function isSymbols(word: unknown, size?: number): word is Symbols {
	if (typeof word !== 'string') return false;
	const [set, letters, ...rest] = word.split('-');
	if (!isSymbolSet(set) || rest.length) return false;
	if (letters === undefined) return true;

	const { alphabet } = SYMBOLS[set];
	const places = [...letters].map((digit) => DIGITS.indexOf(digit));
	return (
		letters.length > 0 &&
		letters.length === (size ?? letters.length) &&
		places.every((place, i) => place > (places[i - 1] ?? -1) && place < alphabet.length)
	);
}

/** What a new board shows: others each time, unless `random` always gives the same numbers */
export function drawSymbols(set: SymbolSet, size: Size, random?: () => number): Symbols;
export function drawSymbols(
	set: SymbolSet | null,
	size: Size,
	random?: () => number
): Symbols | null;
export function drawSymbols(set: SymbolSet | null, size: Size, random?: () => number) {
	if (!set) return null;
	const { alphabet, twins }: SetOfSymbols = SYMBOLS[set];

	const drawn: string[] = [];
	for (const letter of shuffle([...alphabet], random)) {
		const others = twins.filter((group) => group.includes(letter)).flat();
		if (drawn.length < size && !others.some((other) => drawn.includes(other))) drawn.push(letter);
	}
	return `${set}-${[...alphabet.keys()]
		.filter((place) => drawn.includes(alphabet[place]))
		.map((place) => DIGITS[place])
		.join('')}`;
}

/** What a screen reader says. Null stands for numbers. */
export function nameOf(symbols: Symbols | null, number: number): string {
	if (!symbols) return String(number);
	const { symbols: set, letters } = splitSymbols(symbols);
	const { signs, alphabet }: SetOfSymbols = SYMBOLS[set];
	return letters ? alphabet[DIGITS.indexOf(letters[number - 1])] : signs[number - 1];
}

/** How to read a letter, for players who do not know it. Null for everything else. */
export const readingOf = (symbols: Symbols | null, number: number): string | null =>
	symbols && 'areLetters' in SYMBOLS[setOf(symbols)] ? nameOf(symbols, number).toLowerCase() : null;

/** What a letter means that is a word of its own, or null */
export function meaningOf(symbols: Symbols | null, number: number): string | null {
	if (!symbols) return null;
	const { alphabet, meanings }: SetOfSymbols = SYMBOLS[setOf(symbols)];
	return meanings?.[alphabet.indexOf(nameOf(symbols, number))] ?? null;
}

/** For the end of a sentence about a board, such as " with Greek letters" */
export const inSymbols = (symbols: Symbols | null) =>
	symbols ? ` with ${SYMBOLS[setOf(symbols)].text}` : '';

/** Where the statistics of these games are. Numbers have only the Size, as always. */
export const statisticsKey = (size: Size, symbols: Symbols | null) =>
	symbols ? `${setOf(symbols)}-${size}` : `${size}`;

/** All there are, in the order in which they are saved */
export const STATISTICS_KEYS = [null, ...SYMBOL_SETS].flatMap((symbols) =>
	SIZES.map((size) => statisticsKey(size, symbols))
);

/** Every letter or picture of a set on its own, such as greek-3 */
export const signsOf = (set: SymbolSet): Symbols[] =>
	SYMBOLS[set].alphabet.map((_, place) => `${set}-${DIGITS[place]}` as const);

/** The one that stands for a number on a board */
export function signOf(symbols: Symbols, number: number): Symbols {
	const name = nameOf(symbols, number);
	return signsOf(setOf(symbols)).find((sign) => nameOf(sign, 1) === name)!;
}

/** All there are, in the order in which they are saved */
export const SIGNS = SYMBOL_SETS.flatMap(signsOf);

/** How often a player has to place a letter until the game says that they know it */
export const LEARNED = 20;
