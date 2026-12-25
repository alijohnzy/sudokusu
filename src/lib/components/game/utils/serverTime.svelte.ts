/** What the clock of the page has to be moved by. Null until the backend has said its time. */
let difference: number | null = $state(null);
/** How far the clock of the page was from the date of the device then */
let drift = 0;

/** An answer that takes this many milliseconds says little about the time. */
const SLOW = 1500;

const driftNow = () => Date.now() - performance.now();

/** Takes the time from an answer of the backend. It was right about halfway between asking and hearing. */
export async function learnTime(ask: () => Promise<number>, tries = 3): Promise<void> {
	const asked = performance.now();
	const time = await ask();
	const heard = performance.now();
	difference = time - (asked + heard) / 2;
	drift = driftNow();
	// It waited for the connection, and nobody knows how long
	if (heard - asked > SLOW && tries > 1) await learnTime(ask, tries - 1);
}

/**
 * The clock of the backend in milliseconds, because the one of a device can be wrong. Null when unknown,
 * also after the device slept: the clock of the page can stand still then.
 */
export const serverTime = () =>
	difference === null || Math.abs(driftNow() - drift) > 1000
		? null
		: performance.now() + difference;
