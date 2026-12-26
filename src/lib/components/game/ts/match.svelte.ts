import type { FunctionArgs, FunctionReturnType } from 'convex/server';
import { on } from 'svelte/events';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { isUp } from '#lib/isUp.ts';
import {
	areSettings,
	CLOSING,
	FIRST_SETTINGS,
	freeColour,
	type MatchSettings
} from '#lib/rules/matchSettings.ts';
import { setOf } from '#lib/rules/symbols.ts';
import { playerLevel } from '#lib/rules/xp.ts';
import { learnTime, serverTime } from '#lib/serverTime.svelte.ts';
import { chosenSymbols } from '../utils/chosenSymbols.svelte.ts';
import { Live } from '../utils/live.svelte.ts';
import type { HeadToHead } from '../utils/matchWords.ts';

type Matches = Connection['api']['matches'];
type Answer = FunctionReturnType<Matches['show']>;

/** What the backend shows to everyone who may see the Match */
export type ShownMatch = Extract<NonNullable<Answer>, { settings: object }>;
export type MatchPlayer = ShownMatch['players'][number];

/** The board and the players of a running Match, as everyone in it sees them */
export type LiveBoard = NonNullable<FunctionReturnType<Connection['api']['turns']['board']>>;
type History = NonNullable<FunctionReturnType<Connection['api']['turns']['list']>>;
type Move = FunctionArgs<Connection['api']['turns']['play']>['move'];

type Problem =
	| NonNullable<FunctionReturnType<Matches['create']>['problem']>
	| NonNullable<FunctionReturnType<Matches['join']>>
	| NonNullable<FunctionReturnType<Matches['start']>>
	| NonNullable<FunctionReturnType<Connection['api']['turns']['play']>>;

export const PROBLEMS: Record<Problem, string> = {
	NO_NICKNAME: 'Pick a Nickname first, so that the others know who you are.',
	TOO_MANY:
		'You are in 10 Matches, and that is the most at once. Finish one, or leave one that has not started.',
	TOO_OFTEN: 'That is enough for one day. Please try again tomorrow.',
	PAUSED: 'Matches are having a short break. Please try again later.',
	NO_NEW: 'New Matches are not possible right now. Please try again later.',
	MONTH_IS_FULL: 'There were very many Matches this month. New ones are possible again next month.',
	CLOSED: 'This Match is closed.',
	STARTED: 'This Match has started.',
	FULL: 'This Match is full.',
	REMOVED: 'You cannot join this Match.',
	TOO_FEW: 'You need at least one other player.',
	CHANGED: 'Somebody has just come or gone. Please look again.',
	TOO_LATE: 'That was too late. The Turn is over.',
	NOT_POSSIBLE: 'That is not possible any more. Please look again.'
};

/** How often a waiting page says "I am here", in milliseconds */
const HERE = 10_000;

/** What the player chose the last time */
const SETTINGS = 'match-settings';
const COLOUR = 'match-colour';

export function lastSettings(): MatchSettings {
	const saved = JSON.parse(localStorage.getItem(SETTINGS) ?? 'null');
	// An older version of the game did not have every choice
	const settings = { ...FIRST_SETTINGS, ...saved };
	// A kind or Symbols from a newer one
	if (!areSettings(settings)) return { ...FIRST_SETTINGS };
	// Somebody else can have signed in since
	const set = setOf(settings.symbols);
	return { ...settings, symbols: set && chosenSymbols.isUnlocked(set) ? set : null };
}

function lastColour(): number | undefined {
	const saved = localStorage.getItem(COLOUR);
	return saved === null ? undefined : Number(saved);
}

/** Something that the player does in the backend. Says why it was not possible. */
class Doing {
	problem: string | null = $state(null);
	/** True while the answer is on its way */
	isBusy = $state(false);

	constructor(readonly account: Account) {}

	/** Returns whether it is done now. */
	protected async do(
		action: (connection: Connection) => Promise<Problem | null>
	): Promise<boolean> {
		const { connection, isReachable } = this.account;
		if (!connection || this.isBusy) return false;
		this.problem = null;
		this.isBusy = true;
		try {
			// Convex would wait, and do it when nobody expects it any more
			if (!isReachable) throw new Error('No connection');
			const problem = await action(connection);
			if (problem) this.problem = PROBLEMS[problem];
			return !problem;
		} catch (error) {
			console.error(error);
			this.problem = 'That did not work. Please try again.';
			return false;
		} finally {
			this.isBusy = false;
		}
	}
}

/** The Match that this device has just created, so that its page opens at once */
let created: { code: string; answer: ShownMatch } | null = null;

export class NewMatch extends Doing {
	settings: MatchSettings = $state(lastSettings());

	/** Also for the way to Google and back */
	saveSettings(): void {
		localStorage.setItem(SETTINGS, JSON.stringify(this.settings));
	}

	/** Calls `open` with the code of the Match. */
	async create(open: (code: string) => Promise<void>): Promise<void> {
		const settings = $state.snapshot(this.settings);
		await this.do(async ({ client, api }) => {
			const colour = lastColour();
			const { code, problem } = await client.mutation(api.matches.create, { settings, colour });
			if (!code) return problem!;
			const nickname = this.account.nickname ?? null;
			const { level } = playerLevel(this.account.xp ?? 0);
			const me = {
				nickname,
				playerLevel: nickname ? level : null,
				isDeleted: false,
				colour: freeColour([], colour),
				isHere: true
			};
			const answer = {
				state: 'invite' as const,
				isPaused: false,
				hasExtras: false,
				settings,
				until: null,
				next: null
			};
			created = { code, answer: { ...answer, players: [me], me: 0 } };
			await open(code);
			return null;
		});
	}
}

/** The page of a Match: what the backend says about it, and what the player does before the start. */
export class LiveMatch extends Doing {
	#live = new Live<Matches['show']>();
	/** The Creator has left, and the page goes away without changing */
	#isLeft = $state(false);

	/** Whether the player gets no notifications about this Match */
	isMuted = $state(false);

	/** Undefined while it is not known, and null when no Match has this code */
	answer = $derived(this.#live.answer);
	isReachable = $derived(this.#live.isReachable);

	constructor(
		account: Account,
		readonly code: string
	) {
		super(account);
		if (created?.code === code) this.#live.answer = created.answer;
		created = null;
	}

	/** For an effect */
	follow = (): (() => void) | void => {
		if (this.#isLeft) return;
		return this.#live.follow(this.account, (api) => api.matches.show, { code: this.code });
	};

	/** For an effect, on the waiting page of a quick Match. Only those who are here can play. */
	stayHere = (): (() => void) | void => {
		const { connection, isReachable } = this.account;
		if (!connection || !isReachable) return;
		const { client, api } = connection;
		const say = () => {
			if (document.hidden || !isUp(client.connectionState())) return;
			learnTime(() => client.mutation(api.matches.here, { code: this.code })).catch(console.error);
		};
		say();
		const timer = setInterval(say, HERE);
		const stop = on(document, 'visibilitychange', say);
		return () => {
			clearInterval(timer);
			stop();
		};
	};

	/** Once the Match has started. Returns what the player has not watched, and what only they know. */
	visit = async () => {
		const { client, api } = this.account.connection!;
		const visit = async () => {
			const mine = await client.mutation(api.turns.visit, { code: this.code });
			if (!mine) throw new Error('Not in this Match');
			this.isMuted = mine.isMuted;
			return mine;
		};
		let mine: Awaited<ReturnType<typeof visit>>;
		await learnTime(async () => (mine = await visit()).now);
		return mine!;
	};

	/** The player sees the newest, so they need no message about it. */
	sayLooking = (): void => {
		const { connection, isReachable, isNotified } = this.account;
		if (!connection || !isReachable || !isNotified || document.hidden) return;
		const { client, api } = connection;
		client.mutation(api.notifications.looked, { code: this.code }).catch(console.error);
	};

	/** For an effect, on the Invite of a Creator. It runs again whenever somebody comes or goes. */
	keepLooking = (until: number | null): (() => void) => {
		this.sayLooking();
		const stop = on(document, 'visibilitychange', this.sayLooking);
		// Then a message says that the Invite closes soon. A second later, so that it counts for that one.
		const warning =
			until === null ? Infinity : until - CLOSING + 1000 - (serverTime() ?? Date.now());
		const timer = warning > 0 && warning < Infinity && setTimeout(this.sayLooking, warning);
		return () => {
			stop();
			if (timer) clearTimeout(timer);
		};
	};

	/** On all devices of the player */
	mute = async (isMuted: boolean): Promise<void> => {
		const isDone = await this.do(async ({ client, api }) => {
			await client.mutation(api.notifications.mute, { code: this.code, isMuted });
			return null;
		});
		if (isDone) this.isMuted = isMuted;
	};

	/** Everything that has happened, or null when it is out of reach */
	async history(): Promise<History | null> {
		try {
			return await this.account.ask((client, api) =>
				client.query(api.turns.list, { code: this.code })
			);
		} catch (error) {
			console.error(error);
			this.problem = 'That did not work. Please try again.';
			return null;
		}
	}

	/** With every player, by their number, or null when it is out of reach */
	async headToHeads(): Promise<(HeadToHead | null)[] | null> {
		try {
			return await this.account.ask((client, api) =>
				client.query(api.finishedMatches.headToHeads, { code: this.code })
			);
		} catch (error) {
			console.error(error);
			return null;
		}
	}

	/** This many Steps. The end counts only once somebody has watched it. */
	async watched(steps: number): Promise<void> {
		const { client, api } = this.account.connection!;
		await client.mutation(api.turns.watched, { code: this.code, steps });
	}

	play = (turn: number, move: Move) =>
		this.do(({ client, api }) => client.mutation(api.turns.play, { code: this.code, turn, move }));

	/** Secret Pencil Marks in some cells */
	async saveMarks(changed: { cell: number; numbers: number[] }[]): Promise<void> {
		const { client, api } = this.account.connection!;
		await client.mutation(api.turns.saveMarks, { code: this.code, changed });
	}

	join = () =>
		this.do(({ client, api }) =>
			client.mutation(api.matches.join, { code: this.code, colour: lastColour() })
		);

	leave = async (): Promise<boolean> => {
		this.#isLeft = this.answer?.state === 'invite' && this.answer.me === 0;
		const isDone = await this.do(({ client, api }) =>
			client.mutation(api.matches.leave, { code: this.code })
		);
		if (!isDone) this.#isLeft = false;
		return isDone;
	};

	remove = ({ colour, nickname }: MatchPlayer) =>
		this.do(({ client, api }) =>
			client.mutation(api.matches.remove, { code: this.code, colour, nickname })
		);

	/** The page shows it at once. When somebody else was quicker, it goes back. */
	pickColour = async (colour: number): Promise<void> => {
		const { connection, isReachable } = this.account;
		if (!connection || !isReachable) return;
		const { client, api } = connection;
		const { code } = this;
		const isMine = await client.mutation(
			api.matches.pickColour,
			{ code, colour },
			{
				optimisticUpdate(store) {
					const shown = store.getQuery(api.matches.show, { code });
					if (!shown?.players || shown.me === null) return;
					const { players, me } = shown;
					const changed = players.with(me, { ...players[me], colour });
					store.setQuery(api.matches.show, { code }, { ...shown, players: changed });
				}
			}
		);
		if (isMine) localStorage.setItem(COLOUR, String(colour));
	};

	/** Calls `open` with the code of the next Match, which is the same for everyone. */
	playAgain = (open: (code: string) => Promise<void>) =>
		this.do(async ({ client, api }) => {
			const args = { code: this.code, colour: lastColour() };
			const { code, problem } = await client.mutation(api.matches.playAgain, args);
			if (!code) return problem!;
			await open(code);
			return null;
		});

	/** "No thanks" to playing again */
	sayNo = () =>
		this.do(({ client, api }) => client.mutation(api.matches.sayNo, { code: this.code }));

	/** With this many players. In a quick Match, those who are here. */
	start = (players: number) =>
		this.do(({ client, api }) => client.mutation(api.matches.start, { code: this.code, players }));
}
