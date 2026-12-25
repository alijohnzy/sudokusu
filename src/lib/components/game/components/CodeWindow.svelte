<!--
@component
Where a player enters the code of a Match. Its last character opens the Match, and a pasted link works
too.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { CODE_LENGTH, readCode } from '#lib/rules/matchSettings.ts';
	import Dialog from './Dialog.svelte';

	let {
		account,
		onOpen,
		onClose
	}: {
		account: Account;
		/** With the code of a Match that exists */
		onOpen: (code: string) => void;
		onClose: () => void;
	} = $props();

	let text = $state('');
	let problem = $state<string | null>(null);
	const UNKNOWN = 'There is no Match with this code.';
	/** Somebody can go on typing or cancel before the answer is here */
	let question = 0;

	function close() {
		question++;
		onClose();
	}

	async function look() {
		const asked = ++question;
		problem = null;
		const code = readCode(text);
		if (!code) {
			if (text.trim().length >= CODE_LENGTH) problem = UNKNOWN;
			return;
		}
		text = code;
		try {
			const shown = await account.ask((client, api) => client.query(api.matches.show, { code }));
			if (asked !== question) return;
			if (shown) onOpen(code);
			else problem = UNKNOWN;
		} catch {
			if (asked === question) problem = 'Matches need a connection. Please try again later.';
		}
	}

	/** So that the keyboard of a phone opens at once */
	const focus = (input: HTMLInputElement) => input.focus();
</script>

<Dialog label="Enter a code">
	<h2 class="text-xl font-bold">Enter a code</h2>
	<input
		class="mt-4 w-full rounded-lg text-center text-2xl font-bold tracking-[0.3em] uppercase placeholder:text-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:placeholder:text-gray-500"
		aria-label="Code"
		aria-describedby="code-help"
		placeholder="K7RM4P"
		autocomplete="off"
		autocapitalize="characters"
		spellcheck="false"
		bind:value={text}
		oninput={look}
		{@attach focus}
	/>
	<p
		id="code-help"
		class="mt-2 text-sm text-balance {problem
			? 'font-bold text-red-600 dark:text-red-400'
			: 'text-gray-600 dark:text-gray-400'}"
		role="status"
	>
		{problem ?? 'The 6 characters from the player who made the Match. You can also paste the link.'}
	</p>
	<button
		class="mt-6 w-full rounded-lg border border-gray-300 bg-white px-6 py-3 dark:border-gray-600 dark:bg-gray-800"
		onclick={close}
	>
		Cancel
	</button>
</Dialog>
