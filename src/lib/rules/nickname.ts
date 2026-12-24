// The public name of a player

const LENGTH = { min: 3, max: 20 };

/** Letters of any language with their accents, numbers, spaces, hyphens and underscores */
const ALLOWED = /^(?:(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}]\p{M}{0,3}|[ _-])*$/u;

const words = (list: string) => list.split(' ');
const FIRST_WORDS = words(
	'Brave Breezy Bright Calm Clever Cosmic Cozy Curious Fuzzy Gentle Golden Happy Honey Jolly Lemon Lucky Maple Mellow Merry Minty Misty Nimble Polar Quiet Rosy Silver Snowy Sunny Swift Velvet Witty'
);
const ANIMALS = words(
	'Badger Bison Dolphin Falcon Fox Gecko Hamster Hedgehog Heron Kiwi Koala Lemur Llama Lynx Magpie Marmot Moose Narwhal Newt Otter Owl Panda Panther Penguin Puffin Rabbit Robin Seal Sparrow Squirrel Tiger Turtle Walrus Wombat Yak'
);

export type NicknameProblem = 'LENGTH' | 'CHARACTERS';

/** The Nickname as it is saved: without extra spaces, and with fancy versions of letters made plain */
export const tidyNickname = (nickname: string) =>
	nickname.normalize('NFKC').replace(/\s+/g, ' ').trim();

/** What is wrong with a tidy Nickname, or null */
export function nicknameProblem(nickname: string): NicknameProblem | null {
	const { length } = [...nickname];
	if (length < LENGTH.min || length > LENGTH.max) return 'LENGTH';
	return ALLOWED.test(nickname) ? null : 'CHARACTERS';
}

/** The same for Nicknames that only differ in capital letters. Capitals first, because ß becomes SS. */
export const nicknameKey = (nickname: string) =>
	tidyNickname(nickname).toUpperCase().toLowerCase().replaceAll('i\u0307', 'i');

/** A random Nickname, such as Lemon Otter 42 */
export function suggestNickname(random = Math.random): string {
	const pick = (list: string[]) => list[Math.floor(random() * list.length)];
	return `${pick(FIRST_WORDS)} ${pick(ANIMALS)} ${10 + Math.floor(random() * 90)}`;
}
