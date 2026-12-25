/**
 * Numbers from 0 up to 1 that look random, but are always the same for the same text. It only uses
 * whole numbers of 32 bits, which are exact in every browser and on the server.
 */
export function randomFrom(text: string): () => number {
	// FNV-1a turns the text into a number
	let state = 0x811c9dc5;
	for (const character of text) state = Math.imul(state ^ character.codePointAt(0)!, 0x01000193);
	// Mulberry32 makes the next ones out of it
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let number = Math.imul(state ^ (state >>> 15), state | 1);
		number ^= number + Math.imul(number ^ (number >>> 7), number | 61);
		return ((number ^ (number >>> 14)) >>> 0) / 2 ** 32;
	};
}
