/** Where players can write to. It is public. */
export const CONTACT = 'caygin@duck.com';

/** What comes after `mailto:` for an email about this Nickname. Nothing about it is saved in the game. */
export function reportTo(nickname: string): string {
	const subject = `Nickname in SudokuSu: ${nickname}`;
	const body = `Please have a look at the Nickname "${nickname}".\n\nWhat is wrong with it:\n`;
	return `${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
