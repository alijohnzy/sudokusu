import type { Glow, ShownCell } from '../ts/types';

/** Between two cells of a Combo, in milliseconds. A long Combo is quicker, to be over in time. */
const STEP = 110;
const LONGEST_COMBO = 900;
/** From one cell to the next */
const SPREAD = 50;

/**
 * The cells of a Combo open one after the other, and what each of them finishes lights up from there.
 */
export function glowAfter(
	solved: { cell: ShownCell; finished: ShownCell[] }[],
	longest = LONGEST_COMBO
): Glow {
	const step = Math.min(STEP, longest / solved.length);
	const lit = solved.flatMap(({ cell, finished }, i) =>
		finished.map((other): [ShownCell, number] => [
			other,
			i * step + SPREAD * Math.hypot(other.x - cell.x, other.y - cell.y)
		])
	);
	return {
		opened: new Map(solved.map(({ cell }, i) => [cell, i * step])),
		// A cell lights up once, for the first of its lines
		lit: new Map(lit.sort(([, a], [, b]) => b - a))
	};
}
