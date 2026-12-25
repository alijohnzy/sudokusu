import { onDestroy, untrack } from 'svelte';
import type { Account } from '#lib/account.svelte.ts';

const WISH = 'wish';

/**
 * Something that needs an account and a Nickname, such as joining a Match. The player says once what
 * they want, and it happens as soon as they have both, also after the way to Google and back.
 * WishWindow.svelte asks for what is missing. For the start of a component.
 */
export class Wish {
	/** The page has loaded again on the way back from Google */
	#isBack = sessionStorage.getItem(WISH) === location.pathname;
	isActive = $state(this.#isBack);

	constructor(
		readonly account: Account,
		fulfil: () => void
	) {
		$effect(() => {
			if (!this.isActive) return;
			if (account.connection && account.nickname) {
				this.drop();
				return untrack(fulfil);
			}
			// The player pressed Cancel at Google
			const isStillOut = !account.isOpening && account.isSignedOut && !account.problem;
			if (this.#isBack && isStillOut) this.drop();
		});
		onDestroy(this.drop);
	}

	make = () => {
		this.#isBack = false;
		this.isActive = true;
		// Only the way to Google loads the page again
		if (this.account.isSignedOut) sessionStorage.setItem(WISH, location.pathname);
	};

	drop = () => {
		if (!this.isActive) return;
		this.isActive = false;
		this.account.problem = null;
		sessionStorage.removeItem(WISH);
	};
}
