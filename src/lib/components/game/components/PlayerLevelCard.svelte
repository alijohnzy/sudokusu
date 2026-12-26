<!--
@component
The way from the start page to the Player Level. It always has the same height.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { playerLevel } from '#lib/rules/xp.ts';
	import PlayerBadge from './PlayerBadge.svelte';
	import XpBar from './XpBar.svelte';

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

	const now = $derived(account.xp === undefined ? null : playerLevel(account.xp));
</script>

<button
	class="mt-2 flex w-full items-center gap-3 rounded-xl border border-gray-300 bg-white p-3 text-left hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800"
	style:view-transition-name={isShared ? 'game' : null}
	onclick={onOpen}
>
	<PlayerBadge level={now?.level ?? 1} isBig />
	<span class="min-w-0 flex-1">
		<b class="block">Player Level{now ? ` ${now.level}` : ''}</b>
		<span class="block h-5">
			{#if now}
				<XpBar {...now} />
			{:else if account.isSignedOut}
				<span class="block truncate text-sm text-gray-600 dark:text-gray-400">
					Sign in to earn XP with Daily Levels.
				</span>
			{/if}
		</span>
	</span>
	<span class="text-2xl text-gray-600 dark:text-gray-400" aria-hidden="true">›</span>
</button>
