<!--
@component
Signing in. Goes into a window, with the reason to do it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { PUBLIC_TEST_PLAYERS } from '$app/env/public';
	import type { Account } from '#lib/account.svelte.ts';
	import GoogleLogo from './GoogleLogo.svelte';
	import Problem from './Problem.svelte';

	let {
		account,
		hint,
		children,
		onDone,
		onCancel
	}: {
		account: Account;
		/** Below the button */
		hint?: string;
		children: Snippet;
		/** Only for test players, because Google opens the page again */
		onDone?: () => void;
		onCancel: () => void;
	} = $props();

	let testPlayer = $state('');

	const outlined =
		'w-full rounded-lg border border-gray-300 bg-white px-6 py-3 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-700';
</script>

<h2 class="text-xl font-bold">Sign in</h2>
<p class="mt-2">
	{@render children()} With Google, SudokuSu only gets the number of your account, and never your name,
	email or photo.
</p>

<Problem text={account.problem} />

<div class="mt-6 space-y-3">
	<button
		class="{outlined} flex items-center justify-center gap-3 font-medium"
		disabled={account.isBusy}
		onclick={account.signIn}
	>
		<GoogleLogo /> Sign in with Google
	</button>
	{#if hint}<p class="text-sm text-gray-600 dark:text-gray-400">{hint}</p>{/if}
	{#if PUBLIC_TEST_PLAYERS}
		<form
			class="flex gap-2"
			onsubmit={async (event) => {
				event.preventDefault();
				await account.signInAsTestPlayer(testPlayer);
				if (!account.problem) onDone?.();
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
	<button class="w-full rounded-lg px-6 py-3 underline" onclick={onCancel}>Not now</button>
	<p class="text-sm">
		<a class="underline" href={resolve('/privacy')} data-sveltekit-reload>Privacy</a>
	</p>
</div>
