/** Of the middle of something, in pixels and radians. To the outside and down, from the corner of the board. */
interface Place {
	x: number;
	y: number;
	turn: number;
	/** No longer part of the slab */
	isFree?: boolean;
}

/** Between two moments, in seconds */
export const STEP = 1 / 60;
/** In pixels per second, per second. A phone is about 14 centimetres high, so this is slower than in nature. */
const GRAVITY = 2000;

/**
 * How a slab of snow leaves the edge of a board, worked out moment by moment: it slides until its
 * middle is over the corner, tips, and slips off. Says for each moment how far the middle is over the
 * corner, and how far the slab has turned.
 */
export function tipOver(length: number, gap: number): { over: number; turn: number }[] {
	const moments = [];
	let [over, speed, turn, turning] = [-length / 2 - gap, 0, 0, 0];
	while (over < length / 2 && moments.length < 120) {
		moments.push({ over, turn });
		speed += (GRAVITY * Math.sin(turn) + 350) * STEP;
		over += speed * STEP;
		if (over > 0) {
			const inertia = length ** 2 / 12 + over ** 2;
			turning += ((GRAVITY * over * Math.cos(turn)) / inertia) * STEP;
		}
		turn = Math.min(1.5, turn + turning * STEP);
	}
	return moments;
}

/**
 * The way of one piece of that slab, `along` pixels from its middle and `above` the board: first with
 * the slab, and by itself from the moment when it breaks. Then it falls faster and faster, until it is
 * `drop` pixels below the corner. `aside` is where it ends up, because there may be little room.
 */
export function wayDown(
	slab: { over: number; turn: number }[],
	piece: {
		along: number;
		above: number;
		breaks: number;
		aside: number;
		spin: number;
		drop: number;
		/** For something light, which the air holds back, in pixels per second */
		fastest?: number;
	}
): Place[] {
	const { along, above, aside, spin, drop, fastest = Infinity } = piece;
	const way: Place[] = slab
		.slice(0, Math.max(2, Math.round(piece.breaks * slab.length)))
		.map(({ over, turn }) => ({
			x: (over + along) * Math.cos(turn) + above * Math.sin(turn),
			y: (over + along) * Math.sin(turn) - above * Math.cos(turn),
			turn
		}));
	const [before, last] = way.slice(-2);
	let { x, y, turn } = last;
	let [fast, down] = [(x - before.x) / STEP, (y - before.y) / STEP];
	while (y < drop && way.length < 240) {
		down = Math.min(fastest, down + GRAVITY * STEP);
		// Slows down on its way to the side, as if by the air
		fast += ((aside - x) * 90 - fast * 16) * STEP;
		x += fast * STEP;
		y += down * STEP;
		turn += spin * STEP;
		way.push({ x, y, turn, isFree: true });
	}
	return way;
}
