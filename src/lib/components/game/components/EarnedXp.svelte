<!--
@component
The XP for a finished Daily Level. Only the account knows it, so it comes a moment later, and nothing
moves then.
-->
<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Account } from '#lib/account.svelte.ts';
	import { playerLevel } from '#lib/rules/xp.ts';
	import type { Result } from '../ts/types';
	import PlayerBadge from './PlayerBadge.svelte';
	import ProgressBar from './ProgressBar.svelte';

	let { account, result }: { account: Account; result: Result } = $props();

	const { earned } = $derived(result);
	const gained = $derived(earned ? earned.result + earned.streak + (earned.quests ?? 0) : 0);
	const now = $derived(playerLevel(account.xp ?? 0));
	const before = $derived(playerLevel((account.xp ?? 0) - gained));
	const isUp = $derived(now.level > before.level);
	/** The bar fills up first, and then the new Player Level begins */
	let isFull = $state(prefersReducedMotion.current);
	const isNew = $derived(isUp && isFull);
	const shown = $derived(isUp && !isFull ? { ...before, xp: before.needed } : now);
</script>

<div
	class="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-100 p-3 text-left dark:border-gray-700 dark:bg-gray-800/50"
	onanimationend={() => (isFull = true)}
>
	<span class={['grid', isNew && 'pops']}><PlayerBadge level={shown.level} isBig /></span>
	<div class="min-w-0 flex-1">
		<p class="flex min-h-6 items-baseline justify-between gap-2" role="status">
			{#if earned}
				<b class="whitespace-nowrap">+{gained} XP</b>
				{#if isNew}
					<b class="truncate text-green-700 dark:text-green-400">New Player Level!</b>
				{:else if earned.quests}
					<span class="truncate text-sm text-gray-600 dark:text-gray-400">
						{earned.quests} for quests
					</span>
				{:else if earned.streak}
					<span class="truncate text-sm text-gray-600 dark:text-gray-400">
						{earned.streak} for your streak
					</span>
				{:else if result.withNumbers}
					<span class="truncate text-sm text-gray-600 dark:text-gray-400">
						Half, with numbers
					</span>
				{/if}
			{:else}
				<span class="text-sm">
					{account.isReachable ? 'Counting your XP…' : 'Your XP waits for a connection.'}
				</span>
			{/if}
		</p>
		{#key `${gained} ${isNew}`}
			<ProgressBar
				count={shown.xp}
				goal={shown.needed}
				unit="XP"
				from={earned && (isNew ? 0 : before.xp)}
			/>
		{/key}
	</div>
</div>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.pops {
			animation: pop 450ms var(--pop);
		}
	}
	@keyframes pop {
		30% {
			scale: 1.35;
		}
	}
</style>
