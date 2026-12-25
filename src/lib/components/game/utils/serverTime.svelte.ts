/** What the clock of the page has to be moved by. Null until the backend has said its time. */
let difference: number | null = $state(null);

/** Takes the time from an answer of the backend. It was right about halfway between asking and hearing. */
export async function learnTime(ask: () => Promise<number>): Promise<void> {
	const asked = performance.now();
	const time = await ask();
	difference = time - (asked + performance.now()) / 2;
}

/** The clock of the backend in milliseconds, because the one of a device can be wrong. Null when unknown. */
export const serverTime = () => (difference === null ? null : performance.now() + difference);
