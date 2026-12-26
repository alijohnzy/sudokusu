import { AuthClient, type AuthState } from '@convex-dev/auth/browser';
import type { ConvexClient } from 'convex/browser';
import { browser } from '$app/env';
import { PUBLIC_CONVEX_URL } from '$app/env/public';
import type { NicknameProblem } from '../convex/players.ts';
import { hasMatches } from './hasMatches.svelte.ts';
import { isUp } from './isUp.ts';
import { isOldAddress } from './moving.ts';
import type { Streak } from './rules/daily.ts';
import { tidyNickname } from './rules/nickname.ts';
import { learnTime } from './serverTime.svelte.ts';

/** What the browser remembers while the player is at Google */
const AT_GOOGLE = 'at-google';
/** The Nickname, for when there is no connection */
const NICKNAME = 'nickname';
/** The same for the XP */
const XP = 'xp';

const NICKNAME_PROBLEMS: Record<NicknameProblem, string> = {
	LENGTH: 'Use 3 to 20 characters.',
	CHARACTERS: 'Only letters, numbers, spaces, - and _ are possible.',
	BLOCKED: 'This Nickname is not allowed. Please pick another one.',
	TAKEN: 'Someone already has this Nickname.',
	TOO_MANY: 'You can change your Nickname 5 times a day. Please try again tomorrow.'
};

/** How long a question to the backend may take, in milliseconds */
const PATIENCE = 5000;

/** Who is signed in on this device. Playing never waits for any of this. */
export class Account {
	/** Why the last thing did not work, for the player to read */
	problem: string | null = $state(null);
	/** True while the answer of the backend is on its way */
	isBusy = $state(false);
	/** True until the page knows who is signed in, also on the way back from Google */
	isOpening = $state(true);
	/** Null while the player is hidden, and undefined until they have chosen */
	nickname = $state(savedNickname());
	/** Null before the first Daily Level, and undefined while it is not known */
	streak: Streak | null | undefined = $state.raw();
	/** Everything the player has earned, and undefined while it is not known */
	xp: number | undefined = $state(savedXp());
	/** Whether the player gets notifications on any device */
	isNotified = $state(false);
	/** True when the backend has just said that this player never chose a Nickname or to stay hidden */
	isNew = $state(false);

	#session: AuthState = $state.raw({ isLoading: true, isAuthenticated: false, token: null });
	/** Stays true without a connection, for as long as the sign-in lasts */
	isSignedIn = $derived(this.#session.isAuthenticated);
	/** False while the sign-in of this device is still being opened */
	isSignedOut = $derived(!this.#session.isLoading && !this.#session.isAuthenticated);
	/** Only there while signed in. Without the internet it waits and connects again by itself. */
	connection: Connection | null = $state.raw(null);
	/** Whether what a signed-in player does arrives right now */
	isReachable = $state(true);

	#auth: AuthClient;

	constructor(private url: string) {
		this.#auth = new AuthClient({
			mode: 'spa',
			storage: localStorage,
			// Not the address of the backend: moving it would sign everybody out
			storageNamespace: 'sudokusu',
			authApi: {
				refreshSession: (refreshToken) =>
					this.#call((http, api) => http.mutation(api.auth.refreshSession, { refreshToken })),
				// This device does not wait for the answer, because it has to forget the sign-in at once
				signOut: async (refreshToken) => {
					this.#call((http, api) => http.mutation(api.auth.signOut, { refreshToken })).catch(
						() => {}
					);
				}
			}
		});
		this.#auth.subscribe(() => {
			this.#session = this.#auth.getSnapshot();
			if (this.isSignedOut) {
				this.#update(undefined, false);
				this.streak = undefined;
				this.#updateXp(undefined);
				this.isNotified = false;
			}
			this.#connect();
		});
	}

	/** Opens the sign-in that is saved on this device, or finishes the one that Google sent back. */
	async open(): Promise<void> {
		// Going back from Google can bring this page back as it was left
		addEventListener('pageshow', ({ persisted }) => {
			if (persisted) this.isBusy = false;
		});
		const answer = takeAnswerOfGoogle();
		try {
			await this.#auth.init();
			if (answer) await this.#finishSignIn(answer);
		} finally {
			this.isOpening = false;
		}
	}

	/** Leaves for Google, which sends the player back to this page. */
	signIn = () =>
		this.#try(async () => {
			const { redirect, state } = await this.#call((http, api) =>
				http.mutation(api.auth.startSignInWithGoogle, { redirectTo: location.href })
			);
			localStorage.setItem(AT_GOOGLE, state);
			location.href = onlyForTheNumber(redirect);
			await new Promise(() => {}); // Busy until the page is gone
		});

	signInAsTestPlayer = (name: string) =>
		this.#try(async () => {
			const session = await this.#call((http, api) =>
				http.mutation(api.testPlayers.signIn, { name })
			);
			await this.#auth.setSession(session);
		});

	/** Also works without a connection. The backend then forgets the sign-in after 90 days. */
	signOut = () => this.#auth.signOut();

	/** Null hides the player. The backend checks the Nickname, because it knows what others are called. */
	setNickname = (nickname: string | null) =>
		this.#tryAsPlayer(async (http, api) => {
			const problem = await http.mutation(api.players.setNickname, { nickname });
			if (problem) return void (this.problem = NICKNAME_PROBLEMS[problem]);
			const tidy = nickname && tidyNickname(nickname);
			await this.#hearsOf(tidy);
			this.#update(tidy, false);
		});

	/** Deletes everything of this player from the backend, and signs out all their devices. */
	deleteAccount = () =>
		this.#tryAsPlayer(async (http, api) => {
			await http.mutation(api.players.deleteAccount, {});
			await this.#auth.signOut();
		});

	/** Whether an account is still there. Fails without a connection. */
	find = (player: string) => this.#call((http, api) => http.query(api.players.find, { player }));

	/**
	 * Asks the backend something that stays up to date. Visitors get a connection too, only for this.
	 * For an effect, which calls it again when the sign-in changes.
	 */
	follow(ask: (connection: Connection) => () => void, onFail: () => void): (() => void) | void {
		if (this.connection) return ask(this.connection);
		if (!this.isSignedOut) return;
		let isOver = false;
		let stop = () => {};
		loadBackend(onFail).then(({ ConvexClient, api }) => {
			if (isOver) return;
			const client = new ConvexClient(this.url);
			const stopAsking = ask({ client, api });
			stop = () => {
				stopAsking();
				client.close();
			};
		});
		return () => {
			isOver = true;
			stop();
		};
	}

	/** Asks the backend something once. Fails when the answer does not come soon. */
	async ask<Answer>(
		question: (client: Pick<Http, 'query'>, api: Backend['api']) => Promise<Answer>
	): Promise<Answer> {
		const { connection } = this;
		if (connection && !isUp(connection.client.connectionState())) throw new Error('No connection');
		return Promise.race([
			connection ? question(connection.client, connection.api) : this.#call(question),
			new Promise<never>((_, reject) => setTimeout(() => reject(new Error('No answer')), PATIENCE))
		]);
	}

	async #finishSignIn({ code, state, problem }: AnswerOfGoogle): Promise<void> {
		// The player pressed Cancel
		if (problem === 'access_denied') return;
		await this.#try(async () => {
			if (!code || !state) throw new Error(problem ?? 'This sign-in did not start here');
			const answer = await this.#call((http, api) =>
				http.mutation(api.auth.completeSignInWithGoogle, { code, state })
			);
			if (answer.status === 'error') throw new Error(answer.userError.error);
			await this.#auth.setSession(answer.tokens);
		});
	}

	async #try(action: () => Promise<void>): Promise<void> {
		if (this.isBusy) return;
		this.problem = navigator.onLine ? null : 'You are offline. Please try again later.';
		if (this.problem) return;
		this.isBusy = true;
		try {
			await action();
		} catch (error) {
			console.error(error);
			const isTooBusy = (error as { data?: unknown }).data === 'TOO_BUSY';
			this.problem = isTooBusy
				? 'Very many players are signing in. Please try again in a minute.'
				: 'That did not work. Please try again.';
		} finally {
			this.isBusy = false;
		}
	}

	/** Does nothing when the sign-in has ended on another device. This device then signs out as well. */
	#tryAsPlayer(action: (http: Http, api: Backend['api']) => Promise<void>): Promise<void> {
		return this.#try(async () => {
			const token = await this.#auth.fetchAccessToken({ forceRefreshToken: true });
			if (!token) return;
			await this.#call((http, api) => {
				http.setAuth(token);
				return action(http, api);
			});
		});
	}

	/**
	 * Waits until the live connection knows the new Nickname too. A question before that would get an
	 * answer from before, such as no place on a Leaderboard.
	 */
	#hearsOf(nickname: string | null): Promise<void> {
		const { connection } = this;
		if (!connection) return Promise.resolve();
		return new Promise((resolve) => {
			const done = () => {
				clearTimeout(timer);
				stop();
				resolve();
			};
			// Without a connection it finds out later, and then everything is asked again
			const timer = setTimeout(done, 1000);
			const stop = connection.client.onUpdate(connection.api.players.me, {}, (me) => {
				if (me?.nickname === nickname) done();
			});
		});
	}

	#update(nickname: string | null | undefined, isNew: boolean): void {
		this.nickname = nickname;
		this.isNew = isNew;
		if (nickname === undefined) localStorage.removeItem(NICKNAME);
		else localStorage.setItem(NICKNAME, JSON.stringify(nickname));
	}

	#updateXp(xp: number | undefined): void {
		this.xp = xp;
		if (xp === undefined) localStorage.removeItem(XP);
		else localStorage.setItem(XP, String(xp));
	}

	/** One question to the backend, without staying connected */
	async #call<Answer>(ask: (http: Http, api: Backend['api']) => Promise<Answer>): Promise<Answer> {
		const { ConvexHttpClient, api } = await import('./backend.ts');
		return ask(new ConvexHttpClient(this.url), api);
	}

	/** Stays connected while signed in, to notice what the player does on another device. */
	async #connect(): Promise<void> {
		if (this.isSignedIn === !!this.connection) return;
		const { ConvexClient, api } = await loadBackend();
		if (this.isSignedIn && !this.connection) {
			const client = new ConvexClient(this.url, { initialAuthTokenReuse: true });
			client.setAuth(this.#fetchToken);
			client.onUpdate(api.players.me, {}, (me) => {
				if (!me) return void this.#auth.signOut();
				this.#update(me.nickname, me.nickname === undefined);
				this.streak = me.streak ?? null;
				this.#updateXp(me.xp);
				this.isNotified = me.isNotified;
			});
			// Only Matches need the exact time, and every try is a call
			const tries = hasMatches() ? 3 : 1;
			learnTime(() => client.mutation(api.players.visit, {}), tries).catch(console.error);
			client.subscribeToConnectionState((state) => (this.isReachable = isUp(state)));
			this.connection = { client, api };
		} else if (!this.isSignedIn && this.connection) {
			this.connection.client.close();
			this.connection = null;
		}
	}

	/** Convex never connects again after this fails, so it waits and tries again instead. */
	#fetchToken = async (options: { forceRefreshToken: boolean }): Promise<string | null> => {
		for (let wait = 1000; ; wait = Math.min(2 * wait, 30_000)) {
			try {
				return await this.#auth.fetchAccessToken(options);
			} catch {
				await onlineOrAfter(wait);
			}
		}
	};
}

function savedNickname(): string | null | undefined {
	const saved = localStorage.getItem(NICKNAME);
	return saved ? JSON.parse(saved) : undefined;
}

function savedXp(): number | undefined {
	const saved = localStorage.getItem(XP);
	return saved ? Number(saved) : undefined;
}

type Backend = typeof import('./backend.ts');

/** Keeps trying, because a page that opens without a connection may not have this part yet. */
async function loadBackend(onFail = () => {}): Promise<Backend> {
	for (let wait = 1000; ; wait = Math.min(2 * wait, 30_000)) {
		try {
			return await import('./backend.ts');
		} catch {
			onFail();
			await onlineOrAfter(wait);
		}
	}
}

export interface Connection {
	client: ConvexClient;
	api: Backend['api'];
}
type Http = InstanceType<Backend['ConvexHttpClient']>;

/** Without this, Google also sends the name, email and photo, and picks the last account by itself. */
function onlyForTheNumber(address: string): string {
	const google = new URL(address);
	google.searchParams.set('scope', 'openid');
	google.searchParams.set('prompt', 'select_account');
	return google.href;
}

type AnswerOfGoogle = ReturnType<typeof takeAnswerOfGoogle> & {};

/** Takes the answer out of the address, so that reloading or sharing the page does not repeat it. */
function takeAnswerOfGoogle() {
	const address = new URL(location.href);
	const code = address.searchParams.get('convexAuthCode');
	const problem = address.searchParams.get('convexAuthError');
	if (!code && !problem) return null;
	address.searchParams.delete('convexAuthCode');
	address.searchParams.delete('convexAuthError');
	history.replaceState(history.state, '', address);

	const state = localStorage.getItem(AT_GOOGLE);
	localStorage.removeItem(AT_GOOGLE);
	return { code, problem, state };
}

function onlineOrAfter(milliseconds: number): Promise<void> {
	return new Promise((resolve) => {
		const go = () => {
			clearTimeout(timer);
			removeEventListener('online', go);
			resolve();
		};
		const timer = setTimeout(go, milliseconds);
		addEventListener('online', go);
	});
}

/** Null when this version of the game has no backend, and at the old address, which players leave. */
export const account =
	browser && PUBLIC_CONVEX_URL && !isOldAddress ? new Account(PUBLIC_CONVEX_URL) : null;
