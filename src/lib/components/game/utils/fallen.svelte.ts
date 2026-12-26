/** What falls, or undefined for nothing */
type Kind = object | undefined;

/**
 * For how long the same thing has been falling, so that every page goes on with what already lies
 * there. The game begins with nothing on the ground, also when the player comes back to it later.
 */
class Fallen {
	/** Another number each time that everything is gone */
	round = $state(0);
	private kind: Kind;
	/** In milliseconds, without the time since it last began */
	private before = 0;
	private since: number | null = null;

	/** In seconds */
	timeOf(kind: Kind): number {
		if (kind !== this.kind) return 0;
		return (this.before + (this.since === null ? 0 : performance.now() - this.since)) / 1000;
	}

	/** Goes on, or stands still */
	go(kind: Kind, isFalling: boolean): void {
		this.before = 1000 * this.timeOf(kind);
		this.kind = kind;
		this.since = isFalling ? performance.now() : null;
	}

	clear(): void {
		this.before = 0;
		if (this.since !== null) this.since = performance.now();
		this.round++;
	}
}

export const fallen = new Fallen();
