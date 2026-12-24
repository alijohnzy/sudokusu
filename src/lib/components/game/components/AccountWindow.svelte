<!--
@component
Signing in, signing out and deleting the account.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { PUBLIC_TEST_PLAYERS } from '$app/env/public';
	import type { Account } from '#lib/account.svelte.ts';
	import Dialog from './Dialog.svelte';
	import GoogleLogo from './GoogleLogo.svelte';

	let { account, onClose }: { account: Account; onClose: () => void } = $props();

	let isDeleting = $state(false);
	let testPlayer = $state('');

	const wide = 'w-full rounded-lg px-6 py-3 disabled:opacity-60';
	const main = `${wide} bg-blue-600 text-white hover:bg-blue-700`;
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-700`;
	const danger = `${wide} bg-red-600 text-white hover:bg-red-700`;

	/** Leaves the window open when something went wrong, because it says what */
	async function closeAfter(action: Promise<void>) {
		await action;
		if (!account.problem) onClose();
	}

	function close() {
		account.problem = null;
		onClose();
	}
</script>

<Dialog label={account.isSignedIn ? 'Account' : 'Sign in'}>
	{#if isDeleting}
		<h2 class="text-xl font-bold">Delete your account?</h2>
		<p class="mt-2">
			This removes your account and everything in it, on all your devices. Nobody can bring it back.
		</p>
	{:else if account.isSignedIn}
		<h2 class="text-xl font-bold">Account</h2>
		<p class="mt-2">You are signed in.</p>
	{:else}
		<h2 class="text-xl font-bold">Sign in</h2>
		<p class="mt-2">
			You can play everything without an account. With Google, SudokuSu only gets the number of your
			account, and never your name, email or photo.
		</p>
	{/if}

	{#if account.problem}
		<p
			role="alert"
			class="mt-4 rounded-lg bg-red-100 p-3 text-red-900 dark:bg-red-900 dark:text-red-100"
		>
			{account.problem}
		</p>
	{/if}

	<div class="mt-6 space-y-3">
		{#if isDeleting}
			<button
				class={danger}
				disabled={account.isBusy}
				onclick={() => closeAfter(account.deleteAccount())}
			>
				Delete my account
			</button>
			<button class={outlined} onclick={() => (isDeleting = false)}>Keep it</button>
		{:else if account.isSignedIn}
			<button class={main} onclick={close}>Close</button>
			<button
				class={outlined}
				onclick={() => {
					// First, so that the window does not change while it closes
					close();
					account.signOut();
				}}
			>
				Sign out
			</button>
			<button class="p-2 text-sm underline" onclick={() => (isDeleting = true)}>
				Delete account
			</button>
		{:else}
			<button
				class="{outlined} flex items-center justify-center gap-3 font-medium"
				disabled={account.isBusy}
				onclick={account.signIn}
			>
				<GoogleLogo /> Sign in with Google
			</button>
			{#if PUBLIC_TEST_PLAYERS}
				<form
					class="flex gap-2"
					onsubmit={(event) => {
						event.preventDefault();
						closeAfter(account.signInAsTestPlayer(testPlayer));
					}}
				>
					<input
						class="min-w-0 flex-1 rounded-lg dark:border-gray-600 dark:bg-gray-700"
						aria-label="Test player"
						placeholder="Any name"
						required
						bind:value={testPlayer}
					/>
					<button class="rounded-lg border px-3" disabled={account.isBusy}>Test player</button>
				</form>
			{/if}
			<button class="{wide} underline" onclick={close}>Not now</button>
			<p class="text-sm">
				<a class="underline" href={resolve('/privacy')} data-sveltekit-reload>Privacy</a>
			</p>
		{/if}
	</div>
</Dialog>
