<!--
@component
The way from the start page to the Player Level. It always has the same height.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { playerLevel } from '#lib/rules/xp.ts';
	import { getPlayer } from '../ts';
	import PlayerBadge from './PlayerBadge.svelte';
	import ProgressBar from './ProgressBar.svelte';

	let {
		account,
		isShared,
		onOpen
	}: {
		account: Account;
		/** Whether the page grows out of the card */
		isShared: boolean;
		onOpen: () => void;
	} = $props();

	const { progress } = getPlayer();
	const done = $derived(progress.quests?.main.filter(({ isDone }) => isDone).length);
	const now = $derived(account.xp === undefined ? null : playerLevel(account.xp));
	// Whoever is here sees it
	$effect(() => progress.forgetNews);
</script>

<button
	class="mt-2 flex w-full items-center gap-3 rounded-xl border border-gray-300 bg-white p-3 text-left hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800"
	style:view-transition-name={isShared ? 'game' : null}
	onclick={onOpen}
>
	<PlayerBadge level={now?.level ?? 1} isBig />
	<span class="min-w-0 flex-1">
		<span class="flex items-baseline justify-between gap-2">
			<b class="truncate">
				Player Level
				<!-- The badge says it too, where there is no room -->
				{#if now}<span class="max-[359px]:sr-only">{now.level}</span>{/if}
			</b>
			{#if done !== undefined}
				<span class="text-sm whitespace-nowrap text-gray-600 dark:text-gray-400">
					{done} of 3 quests
				</span>
			{/if}
		</span>
		<span class="block h-5">
			{#if now}
				<ProgressBar count={now.xp} goal={now.needed} unit="XP" />
			{:else if account.isSignedOut}
				<span class="block truncate text-sm text-gray-600 dark:text-gray-400">
					Sign in for XP and weekly quests.
				</span>
			{/if}
		</span>
	</span>
	<span class="text-2xl text-gray-600 dark:text-gray-400" aria-hidden="true">›</span>
</button>
