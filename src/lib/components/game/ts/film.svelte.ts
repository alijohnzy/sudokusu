import { momentsOf, type Match, type Step } from '#lib/rules/match.ts';

/** A Match after some of its Steps, and what the last one did */
export interface Moment {
	game: Match;
	steps: number;
	last: Step | null;
}

// All in milliseconds
/** How long the player sees the old board before something happens */
const BEGINNING = 450;
/** How long each Step stays */
const PACE = 900;
/** With very many of them */
const QUICKEST = 140;
/** The last one stays longer, because the film is over then */
const END = 700;

/** What has happened in a Match. The page can play it, or show one moment of it. */
export class Film {
	/** All of them from the start on, or none until the page needs them */
	moments: readonly Moment[] = $state.raw([]);
	/** The one that the page shows, or null while it shows the Match as it stands */
	at: number | null = $state(null);
	/** The one where it began to play, or null while nothing moves */
	from: number | null = $state(null);
	/** How long each Step stays now */
	pace = $state(PACE);
	#until = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;

	moment = $derived(this.at === null ? null : this.moments[this.at]);
	/** The number of the newest one, or -1 */
	end = $derived(this.moments.length - 1);
	isPlaying = $derived(this.from !== null);

	/** Any board of the Match will do, because it only needs the Givens. */
	fill(game: Match, { order, steps }: { order: number[]; steps: Step[] }): void {
		this.moments = momentsOf(game, order, steps).map((game, i) => ({
			game,
			steps: i,
			last: steps[i - 1] ?? null
		}));
	}

	add(moment: Moment): void {
		this.moments = [...this.moments, moment];
	}

	/** Plays from this moment to the newest one, also when more happens meanwhile. */
	play(from: number, longest: number): void {
		clearTimeout(this.#timer);
		this.at = this.from = from;
		this.#until = performance.now() + longest;
		this.#timer = setTimeout(this.#next, BEGINNING);
	}

	#next = (): void => {
		if (this.at === null || this.at >= this.end) return this.stop();
		this.at++;
		const left = this.end - this.at + 1;
		const each = (this.#until - performance.now()) / left;
		this.pace = Math.max(QUICKEST, Math.min(PACE, each));
		const isLast = this.at === this.end;
		this.#timer = setTimeout(this.#next, isLast ? Math.max(this.pace, END) : this.pace);
	};

	/** Stands still at this moment. */
	show(at: number): void {
		clearTimeout(this.#timer);
		this.from = null;
		this.at = Math.max(0, Math.min(this.end, at));
	}

	/** Back to the Match as it stands */
	stop = (): void => {
		clearTimeout(this.#timer);
		this.at = this.from = null;
	};

	/** The Turn in which this Step happened. The first Step is 1. */
	turnOf = (step: number): number => this.moments[step - 1].game.turn;

	/** An Extra Move belongs to the same Turn, and somebody can leave in between. */
	turnsBetween(from: number, to: number): number {
		const turns = this.moments.slice(from + 1, to + 1).map(({ steps }) => this.turnOf(steps));
		return turns.filter((turn, i) => turn !== turns[i - 1]).length;
	}

	/** The Turn in which a cell got its number, or null while that is not known */
	turnOfCell(cell: number): number | null {
		const step = this.moments.findIndex(({ game }) => game.cells[cell] !== 0);
		return step > 0 ? this.turnOf(step) : null;
	}
}
