import { serverTime } from '#lib/serverTime.svelte.ts';

const SECOND = 1000;

/** The end is shown this much too early, so that a number from the last moment still arrives in time. */
export const TURN_ENDS_EARLY = 2 * SECOND;

/** The time of the running Turn, by the clock of the server */
export class TurnClock {
	/** Null until the server has said its time, which takes a moment */
	now: number | null = $state(null);

	/** `until` is null once the Match is over. */
	constructor(private turn: () => { began: number; until: number | null }) {}

	/** False during the countdown of a quick Match */
	hasBegun = $derived.by(() => this.now !== null && this.now >= this.turn().began);
	/** Seconds until the Turn begins */
	startsIn = $derived.by(() =>
		this.now === null ? 0 : Math.max(0, Math.ceil((this.turn().began - this.now) / SECOND))
	);
	/** The end as players see it, or null at the end of the Match */
	end = $derived.by(() => {
		const { until } = this.turn();
		return until === null ? null : until - TURN_ENDS_EARLY;
	});
	/** In milliseconds, or null while it is not known */
	left = $derived.by(() => {
		if (this.end === null || this.now === null) return null;
		return Math.max(0, this.end - Math.max(this.turn().began, this.now));
	});
	/** How much of the time is left, from 1 to 0 */
	part = $derived.by(() =>
		this.left === null || this.end === null ? 1 : this.left / (this.end - this.turn().began)
	);

	/** For an effect. `onLost` runs when the time is not known any more. */
	run = (onLost: () => void): (() => void) => {
		const look = () => {
			const now = serverTime();
			if (now === null && this.now !== null) onLost();
			this.now = now;
		};
		look();
		const timer = setInterval(look, this.startsIn ? 50 : 250);
		return () => clearInterval(timer);
	};
}
