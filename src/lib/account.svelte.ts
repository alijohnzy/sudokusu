import { AuthClient, type AuthState } from '@convex-dev/auth/browser';
import type { ConvexClient } from 'convex/browser';
import { browser } from '$app/env';
import { PUBLIC_CONVEX_URL } from '$app/env/public';
import { isOldAddress } from './moving.ts';

/** What the browser remembers while the player is at Google */
const AT_GOOGLE = 'at-google';

/** Who is signed in on this device. Playing never waits for any of this. */
export class Account {
	/** Why signing in or deleting did not work, for the player to read */
	problem: string | null = $state(null);
	/** True while the answer of the backend is on its way */
	isBusy = $state(false);

	#session: AuthState = $state.raw({ isLoading: true, isAuthenticated: false, token: null });
	/** Stays true without a connection, for as long as the sign-in lasts */
	isSignedIn = $derived(this.#session.isAuthenticated);

	#auth: AuthClient;
	#connection: ConvexClient | null = null;

	constructor(private url: string) {
		this.#auth = new AuthClient({
			mode: 'spa',
			storage: localStorage,
			// Not the address of the backend: moving it would sign everybody out
			storageNamespace: 'sudokusu',
			authApi: {
				refreshSession: (refreshToken) =>
					this.#call((http, api) => http.mutation(api.auth.refreshSession, { refreshToken })),
				signOut: async (refreshToken) => {
					await this.#call((http, api) => http.mutation(api.auth.signOut, { refreshToken }));
				}
			}
		});
		this.#auth.subscribe(() => {
			this.#session = this.#auth.getSnapshot();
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
		await this.#auth.init();
		if (answer) await this.#finishSignIn(answer);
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

	/** Deletes everything of this player from the backend, and signs out all their devices. */
	deleteAccount = () =>
		this.#try(async () => {
			const token = await this.#auth.fetchAccessToken({ forceRefreshToken: true });
			if (!token) return;
			await this.#call((http, api) => {
				http.setAuth(token);
				return http.mutation(api.players.deleteAccount, {});
			});
			await this.#auth.signOut();
		});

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
			this.problem = 'That did not work. Please try again.';
		} finally {
			this.isBusy = false;
		}
	}

	/** One question to the backend, without staying connected */
	async #call<Answer>(ask: (http: Http, api: Backend['api']) => Promise<Answer>): Promise<Answer> {
		const { ConvexHttpClient, api } = await import('./backend.ts');
		return ask(new ConvexHttpClient(this.url), api);
	}

	/** Stays connected while signed in, to notice when the sign-in ends on another device. */
	async #connect(): Promise<void> {
		if (this.isSignedIn === !!this.#connection) return;
		const { ConvexClient, api } = await import('./backend.ts');
		if (this.isSignedIn && !this.#connection) {
			this.#connection = new ConvexClient(this.url, { initialAuthTokenReuse: true });
			this.#connection.setAuth(this.#fetchToken);
			this.#connection.onUpdate(api.auth.isAuthenticated, {}, (isSignedIn) => {
				if (!isSignedIn) this.#auth.signOut();
			});
		} else if (!this.isSignedIn && this.#connection) {
			this.#connection.close();
			this.#connection = null;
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

type Backend = typeof import('./backend.ts');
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
