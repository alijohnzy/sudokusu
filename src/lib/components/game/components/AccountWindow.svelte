<!--
@component
Signing in, the Nickname, signing out and deleting the account.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { PUBLIC_TEST_PLAYERS } from '$app/env/public';
	import type { Account } from '#lib/account.svelte.ts';
	import { getPlayer } from '../ts';
	import Dialog from './Dialog.svelte';
	import GoogleLogo from './GoogleLogo.svelte';
	import NicknameForm from './NicknameForm.svelte';
	import Problem from './Problem.svelte';

	let {
		account,
		onlyNickname = false,
		onClose
	}: {
		account: Account;
		/** Opens on the Nickname, and closes after it */
		onlyNickname?: boolean;
		onClose: () => void;
	} = $props();

	// Picking one changes the prop, and the window has to remember why it opened
	const closesAfterNaming = untrack(() => onlyNickname);
	let isNaming = $state(closesAfterNaming);
	const isPicking = $derived(account.isNew || isNaming);
	let isDeleting = $state(false);
	let isLeaving = $state(false);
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

	const player = getPlayer();
	/** What signing out would lose, because it is on this device only */
	const lost = $derived.by(() => {
		const { waitingGames, isSynced } = player.sync;
		const { isUnfinished, size } = player.normalGame;
		return [
			waitingGames === 1 && '1 finished game',
			waitingGames > 1 && `${waitingGames} finished games`,
			!waitingGames && !isSynced && 'what you played last',
			isUnfinished && `your unfinished ${size}×${size} game`
		].filter(Boolean);
	});

	async function signOut() {
		// First, so that the window does not change while it closes
		close();
		await account.signOut();
		await player.clear();
	}

	function close() {
		account.problem = null;
		onClose();
	}
</script>

<Dialog label={isPicking ? 'Nickname' : account.isSignedIn ? 'Account' : 'Sign in'}>
	{#if isPicking}
		<NicknameForm
			{account}
			onDone={() => {
				if (closesAfterNaming) return close();
				account.problem = null;
				isNaming = false;
			}}
		/>
	{:else}
		{#if isLeaving}
			<h2 class="text-xl font-bold">Sign out?</h2>
			<p class="mt-2">
				This is not in your account, and signing out deletes it: {lost.join(' and ')}. Everything
				else comes back when you sign in again.
			</p>
		{:else if isDeleting}
			<h2 class="text-xl font-bold">Delete your account?</h2>
			<p class="mt-2">
				This removes your account and everything in it, on all your devices. Nobody can bring it
				back.
			</p>
		{:else if account.isSignedIn}
			<h2 class="text-xl font-bold">Account</h2>
			<div
				class="mt-4 flex items-center justify-between gap-4 rounded-lg border border-gray-300 bg-white p-4 text-left dark:border-gray-600 dark:bg-gray-700"
			>
				<p>
					<span class="block text-sm">Nickname</span>
					<strong>{account.nickname ?? 'Hidden'}</strong>
				</p>
				<button class="p-2 text-sm underline" onclick={() => (isNaming = true)}>
					{account.nickname ? 'Change' : 'Pick a Nickname'}
				</button>
			</div>
		{:else}
			<h2 class="text-xl font-bold">Sign in</h2>
			<p class="mt-2">
				You can play everything without an account. With Google, SudokuSu only gets the number of
				your account, and never your name, email or photo.
			</p>
		{/if}

		<Problem text={account.problem} />

		<div class="mt-6 space-y-3">
			{#if isLeaving}
				<button class={danger} onclick={signOut}>Sign out anyway</button>
				<button class={outlined} onclick={() => (isLeaving = false)}>Stay signed in</button>
			{:else if isDeleting}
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
				<button class={outlined} onclick={() => (lost.length ? (isLeaving = true) : signOut())}>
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
	{/if}
</Dialog>
