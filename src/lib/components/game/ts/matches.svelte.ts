import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { MOST_AT_ONCE } from '#lib/rules/matchSettings.ts';
import { serverTime } from '#lib/serverTime.svelte.ts';
import { Live } from '../utils/live.svelte.ts';
import { TURN_ENDS_EARLY } from '../utils/turnClock.svelte.ts';

type Question = Connection['api']['matches'];
/** A Match on the Matches page */
export type ListedMatch = NonNullable<FunctionReturnType<Question['mine']>>['matches'][number];

/** A Match on the page of the finished ones */
export type FinishedMatch = NonNullable<
	FunctionReturnType<Connection['api']['finishedMatches']['list']>
>['page'][number];

const HOUR = 60 * 60 * 1000;

/** All Matches of the player, for the Matches page, the start page and the title of the tab */
export class Matches {
	#live = new Live<Question['mine']>();
	#waiting = new Live<Question['waiting']>();
	#connection: Connection | null = null;
	/** By the clock of the backend, as far as it is known */
	#now = $state(Date.now());

	/** Undefined while it is not known, and null while Matches are closed */
	answer = $derived(this.#live.answer);
	isReachable = $derived(this.#live.isReachable);
	isPaused = $derived(!!this.answer?.isPaused);

	#all = $derived([...(this.answer?.matches ?? [])].sort((a, b) => endOf(a) - endOf(b)));
	/** The ones that run out first come first. */
	myTurn = $derived(this.#all.filter((match) => whoseTurn(match) === 'mine'));
	others = $derived(this.#all.filter((match) => whoseTurn(match) === 'theirs'));
	/** There is an end to see, or somebody wants to play again. */
	news = $derived(this.#all.filter(({ state }) => state === 'over' || state === 'again'));
	invites = $derived(this.#all.filter(({ state }) => state === 'invite'));
	count = $derived(this.#all.length);
	/** The player cannot be in one more. */
	isFull = $derived.by(() => {
		const isIn = (match: ListedMatch) =>
			match.state === 'invite' || (match.state === 'running' && !match.isOut);
		return this.#all.filter(isIn).length >= MOST_AT_ONCE;
	});

	/** For an effect, while any of this is on the screen */
	follow = (account: Account): (() => void) => {
		this.#meet(account);
		const look = () => (this.#now = serverTime() ?? Date.now());
		look();
		const timer = setInterval(look, 1000);
		const stop = this.#live.follow(account, (api) => api.matches.mine, {});
		return () => {
			clearInterval(timer);
			stop?.();
		};
	};

	/** For an effect. The backend has to answer less often for this number than for the whole list. */
	countWaiting = (account: Account): (() => void) | void => {
		this.#meet(account);
		return this.#waiting.follow(account, (api) => api.matches.waiting, {});
	};
	/** Null while it is not known */
	waiting = $derived(this.#waiting.answer ?? null);

	/** The answers belong to one sign-in, and nobody else may see them. */
	#meet({ connection }: Account): void {
		if (connection === this.#connection) return;
		this.#connection = connection;
		this.#live.answer = this.#waiting.answer = undefined;
	}

	/** What is left of the running Turn, in milliseconds */
	left = (match: ListedMatch) => Math.max(0, endOf(match) - TURN_ENDS_EARLY - this.#now);
	isLate = (match: ListedMatch) =>
		this.left(match) < Math.min((match.settings.seconds * 1000) / 8, 3 * HOUR);
}

const endOf = (match: ListedMatch) => ('until' in match ? match.until : 0);

function whoseTurn(match: ListedMatch): 'mine' | 'theirs' | null {
	if (match.state !== 'running') return null;
	return match.current === match.me ? 'mine' : 'theirs';
}

export const isMine = ({ me }: ListedMatch) => me === 0;
export const othersIn = ({ players, me }: Pick<ListedMatch, 'players' | 'me'>) =>
	players.filter((_, i) => i !== me);
/** Whether the player made this Match and can start it */
export const canStart = (match: ListedMatch) =>
	match.state === 'invite' && isMine(match) && match.players.length > 1;
