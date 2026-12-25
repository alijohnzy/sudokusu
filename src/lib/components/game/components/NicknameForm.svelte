<!--
@component
Picking a Nickname, or being hidden. Goes into a window.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { suggestNickname } from '#lib/rules/nickname.ts';
	import Problem from './Problem.svelte';

	let {
		account,
		onDone = () => {},
		onRefuse
	}: {
		account: Account;
		onDone?: () => void;
		/** For a Match, where nobody can be hidden. The player can only go back. */
		onRefuse?: () => void;
	} = $props();

	const start = () => account.nickname ?? suggestNickname();
	let nickname = $state(start());

	const wide = 'w-full rounded-lg px-6 py-3 disabled:opacity-60';

	async function save(chosen: string | null) {
		await account.setNickname(chosen);
		if (!account.problem) onDone();
	}

	function hide() {
		if (account.nickname === null) return onDone();
		save(null);
		// New players are hidden already, so they never wait for this
		account.isNew = false;
	}
</script>

<h2 class="text-xl font-bold">
	{account.isNew || onRefuse ? 'How should others see you?' : 'Your Nickname'}
</h2>
<p class="mt-2">
	{#if onRefuse}
		The others in the Match see your Nickname, and so does everyone on the Leaderboards.
	{:else}
		Your Nickname is public: everyone can see it on the Leaderboards. Hidden players are on no list.
	{/if}
	You can change this at any time.
</p>

<form
	onsubmit={(event) => {
		event.preventDefault();
		save(nickname);
	}}
>
	<input
		class="mt-6 w-full rounded-lg text-center text-lg font-bold dark:border-gray-600 dark:bg-gray-700"
		aria-label="Nickname"
		maxlength="20"
		autocomplete="off"
		spellcheck="false"
		bind:value={nickname}
	/>
	<button
		type="button"
		class="mt-1 p-2 text-sm underline"
		onclick={() => (nickname = suggestNickname())}
	>
		Suggest another
	</button>

	<Problem text={account.problem} />

	<div class="mt-4 space-y-3">
		<button class="{wide} bg-blue-600 text-white hover:bg-blue-700" disabled={account.isBusy}>
			Use this name
		</button>
		{#if onRefuse}
			<button type="button" class="{wide} underline" onclick={onRefuse}>Not now</button>
		{:else}
			<button
				type="button"
				class="{wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-700"
				disabled={account.isBusy}
				onclick={hide}
			>
				{account.nickname ? 'Hide my name' : 'Stay hidden'}
			</button>
			{#if account.nickname}
				<button type="button" class="p-2 text-sm underline" onclick={onDone}>Cancel</button>
			{/if}
		{/if}
	</div>
</form>
