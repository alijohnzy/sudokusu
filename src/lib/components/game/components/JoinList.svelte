<!--
@component
Below a list that the player is not on: how to get on it. Nothing for everyone else.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import AccountWindow from './AccountWindow.svelte';

	let {
		account,
		isHidden,
		invitation
	}: {
		account: Account;
		/** Whether the row of the player is only visible to them */
		isHidden: boolean;
		/** Why to sign in, or null when that does not help */
		invitation: string | null;
	} = $props();

	let showAccount = $state(false);
	const button = 'mt-2 block w-full rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700';
</script>

{#if invitation && account.isSignedOut}
	<p class="mt-3 px-2 text-center text-sm">
		{invitation}
		<button class={button} onclick={() => (showAccount = true)}>Sign in</button>
	</p>
{:else if isHidden && account.nickname === null}
	<p class="mt-3 px-2 text-center text-sm">
		You are hidden, so nobody else sees your row.
		<button class={button} onclick={() => (showAccount = true)}>Pick a Nickname</button>
	</p>
{/if}

{#if showAccount || account.isNew || account.problem}
	<AccountWindow
		{account}
		onlyNickname={account.nickname === null}
		onClose={() => (showAccount = false)}
	/>
{/if}
