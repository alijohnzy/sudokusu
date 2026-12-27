import { untrack } from 'svelte';
import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { dayOf, readDaily } from '#lib/rules/daily.ts';
import type { LevelPath } from '#lib/rules/level.ts';
import { findLevel } from './daily.svelte';
import { claimAccount, saveForAccount, type Entry } from './indexedDB';
import type { Player } from './player.svelte';
import { addStatistics } from './statistics';
import type { SavedAccount, Statistics } from './types';

type Changes = NonNullable<FunctionReturnType<Connection['api']['sync']['changes']>>;
type Unsent = NonNullable<ReturnType<Sync['getUnsent']>>;

/** How many Results and started Levels are sent at once */
const BATCH = 20;
/** In seconds */
const MOST_PATIENCE = 300;
/** In seconds, for a Result that waits for its day, or until the account takes more of them */
const WAIT = 600;

/** Always the same fields in the same order, so that two can be compared */
const clean = (statistics?: Statistics) => statistics && addStatistics(undefined, statistics);

/**
 * Keeps this device and the account of the player the same. Everything is saved on the device first,
 * and what the account does not have yet is found by comparing, so nothing gets lost on the way.
 */
export class Sync {
	/** What this device last knew about the account. Stays when the sign-in ends by itself. */
	account: SavedAccount | null = $state.raw(null);
	/** What joined the account when the player signed in here */
	added: { games: number; levels: number } | null = $state.raw(null);
	/** What the other devices of the player counted */
	otherDevices = $derived(
		Object.entries(this.account?.statistics ?? {})
			.filter(([device]) => device !== this.account!.device)
			.map(([, statistics]) => statistics)
	);
	isSynced = $derived(!this.getUnsent());
	/** How many finished games the account does not have yet */
	waitingGames = $derived.by(() => {
		if (!this.account) return 0;
		const sent = this.account.statistics[this.account.device]?.totalGamesWon ?? 0;
		return Math.max(this.player.statistics.totalGamesWon - sent, this.unsentResults.length);
	});

	private connection: Connection | null = null;
	private signedIn: Account | null = null;
	/** What came from the account and is not on this device yet */
	private changes: Changes | null = null;
	/** Asks the account for everything new, from now on */
	private listen = () => {};
	private busyWith: Connection | null = null;
	/** How often in a row sending did not work */
	private failures = 0;
	private timer?: ReturnType<typeof setTimeout>;

	constructor(private player: Player) {}

	/** Goes along with the sign-in. For an effect, which calls it again when the sign-in changes. */
	follow(account: Account): (() => void) | void {
		const { connection, isSignedOut } = account;
		return untrack(() => {
			this.signedIn = account;
			if (connection) return this.connect(connection);
			if (isSignedOut) this.checkIfDeleted(account);
		});
	}

	private connect(connection: Connection): () => void {
		const { client, api } = connection;
		let stop = () => {};
		this.connection = connection;
		this.listen = () => {
			stop();
			const known = this.account
				? { player: this.account.player, resultsUntil: this.account.resultsUntil }
				: undefined;
			stop = client.onUpdate(api.sync.changes, { known }, (changes) => {
				this.changes = changes;
				this.update();
			});
		};
		this.listen();
		return () => {
			stop();
			this.connection = this.changes = null;
		};
	}

	/** A sign-in that ends by itself leaves everything here, but not when the account is gone. */
	private async checkIfDeleted(account: Account): Promise<void> {
		if (!this.account) return;
		// Without a connection it is found out the next time
		const state = await account.find(this.account.player).catch(() => null);
		if (state !== 'DELETED') return;
		await this.player.clear();
		location.reload();
	}

	/**
	 * Takes what is new in the account, and sends what is new here. Never while the clock runs: the
	 * player is busy, and the next pause does it.
	 */
	async update(): Promise<void> {
		const { connection, player } = this;
		if (!connection || this.busyWith === connection) return;
		this.busyWith = connection;
		let hasRoom = true;
		try {
			while (this.connection === connection && !player.runningGame && !player.isOutdated) {
				const { changes } = this;
				if (changes) {
					await this.take(changes);
					// Newer ones may have arrived meanwhile
					if (this.changes === changes) this.changes = null;
					continue;
				}
				const unsent = this.account && this.getUnsent({ hasRoom, until: dayOf(Date.now()) });
				if (!unsent) break;
				// Without a connection this waits until there is one
				hasRoom = await this.send(connection, unsent);
				this.failures = 0;
			}
			if (this.unsentResults.length) this.updateIn(WAIT);
		} catch (error) {
			console.error('Error syncing:', error);
			this.tryAgainLater();
		} finally {
			if (this.busyWith === connection) this.busyWith = null;
		}
	}

	/**
	 * The backend can be too busy when very many players finish a Level at once. Not everyone waits
	 * equally long, or they would all be back at the same time.
	 */
	private tryAgainLater(): void {
		const seconds = Math.min(2 ** ++this.failures, MOST_PATIENCE);
		this.updateIn(seconds * (0.5 + Math.random()));
	}

	private updateIn(seconds: number): void {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.update(), 1000 * seconds);
	}

	private async take(changes: Changes): Promise<void> {
		if (this.account?.player !== changes.player) await this.join(changes.player);
		const entries: Entry[] = [];
		for (const { level, time, mistakes, withNumbers } of changes.results) {
			const known = this.player.results.get(level as LevelPath);
			// One that still has to be sent gets an answer of its own
			if (known && !known.isSent) continue;
			if (known?.time === time && known.mistakes === mistakes) continue;
			const result = { time, mistakes, withNumbers, isSent: true };
			entries.push(...this.player.setResult(level as LevelPath, result));
		}
		for (const place of changes.startedLevels) {
			const level = await findLevel(place.level, this.signedIn).catch(() => null);
			if (level) entries.push(...this.player.takePlace(place, level));
		}
		const { statistics, resultsUntil, hasMore } = changes;
		await this.remember(
			{ statistics: statistics as Record<string, Statistics>, resultsUntil },
			entries
		);
		if (hasMore) this.listen();
	}

	/** Whatever was played signed out belongs to the first one who signs in. */
	private async join(id: string): Promise<void> {
		const { player } = this;
		let unsent: Entry[] = [];
		if (this.account) {
			// The games of an account that nobody used for years are only on this device any more
			const state = await this.signedIn!.find(this.account.player);
			if (state === 'GONE') unsent = player.forgetSent();
			else await player.clear();
		}
		const games = player.statistics.totalGamesWon;
		const levels = player.startedLevels.size;
		if (games || levels) this.added = { games, levels };
		// A new device every time, because signing out starts its statistics over
		const device = crypto.randomUUID();
		this.account = await claimAccount(
			{ player: id, device, statistics: {}, resultsUntil: 0 },
			unsent
		);
	}

	/** Daily Levels first, because they are the only ones that can be too late */
	private get unsentResults() {
		const unsent = [...this.player.results].filter(([, { isSent }]) => !isSent);
		return unsent.sort(([a], [b]) => Number(!!readDaily(b)) - Number(!!readDaily(a)));
	}

	/**
	 * Everything that is not in the account the way it is here, or null. With `until`, without the
	 * Daily Levels after that day: a player whose clock was ahead can have played them already.
	 */
	getUnsent({ hasRoom = true, until = '' } = {}) {
		const { account, player } = this;
		const statistics = clean(player.statistics)!;
		const known = clean(account?.statistics[account.device]);
		const isDue = (level: string) => !until || (readDaily(level)?.day ?? '') <= until;
		const results = hasRoom ? this.unsentResults.filter(([level]) => isDue(level)) : [];
		const places = [...player.startedLevels.values()].filter(
			(game) => game.timeElapsed !== game.sentTime && isDue(game.path!)
		);
		const isSame = JSON.stringify(statistics) === JSON.stringify(known);
		if (isSame && !results.length && !places.length) return null;
		return {
			statistics,
			// After the Results, which must not wait when the account takes no more started Levels for now
			startedLevels: results.length ? [] : places.slice(0, BATCH).map((game) => game.toPlace()),
			results: results
				.slice(0, BATCH)
				.map(([level, { time, mistakes, withNumbers }]) => ({ level, time, mistakes, withNumbers }))
		};
	}

	/** Returns false when the account takes no more Results for now. */
	private async send({ client, api }: Connection, unsent: Unsent): Promise<boolean> {
		const { device, statistics } = this.account!;
		const answers = await client.mutation(api.sync.save, { device, ...unsent });
		if (this.account?.device !== device) return true;

		const entries: Entry[] = [];
		for (const { level, ...result } of answers)
			entries.push(...this.player.setResult(level as LevelPath, { ...result, isSent: true }));
		for (const { level, time } of unsent.startedLevels) {
			const game = this.player.startedLevels.get(level as LevelPath);
			if (!game) continue;
			game.sentTime = time;
			entries.push(...game.toEntries());
		}
		await this.remember({ statistics: { ...statistics, [device]: unsent.statistics } }, entries);
		return answers.length === unsent.results.length;
	}

	private async remember(news: Partial<SavedAccount>, entries: Entry[]): Promise<void> {
		this.account = { ...this.account!, ...news };
		await saveForAccount(this.account, entries);
	}
}
