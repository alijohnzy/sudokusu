<!--
@component
The quests of this week, for the page of the Player Level.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { ALL_QUESTS_XP, lastDayOfWeek, QUEST_XP } from '#lib/rules/quests.ts';
	import { getPlayer } from '../ts';
	import type { ShownQuest } from '../ts/progress.svelte.ts';
	import { timeLeft } from '../utils/day.svelte.ts';
	import ProgressBar from './ProgressBar.svelte';

	let { account }: { account: Account } = $props();

	const { progress } = getPlayer();
	const now = $derived(progress.quests);
	const left = $derived(now && timeLeft(lastDayOfWeek(now.week)));

	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
</script>

<div class="flex items-baseline justify-between">
	<h2 id="quests" class="font-bold">Quests of this week</h2>
	{#if left}<p class={quiet}>{left} left</p>{/if}
</div>
<p class={quiet}>
	Three new ones every Monday, for {QUEST_XP} XP each. All three give {ALL_QUESTS_XP} more.
</p>

{#if now}
	<ul class="mt-3 space-y-3">
		{#each now.main as shown (shown.id)}{@render quest(shown)}{/each}
	</ul>
	{#if now.extra}
		<h3 class="mt-4 text-sm font-bold">With others</h3>
		<ul class="mt-1">{@render quest(now.extra)}</ul>
	{/if}
{:else if !account.isSignedOut}
	<!-- As high as the quests, so that nothing moves down when they arrive -->
	<p class="mt-3 min-h-56 {quiet}">
		{account.isReachable ? 'Loading…' : 'They need a connection.'}
	</p>
{/if}

{#snippet quest({ text, count, goal, isDone, xp }: ShownQuest)}
	<li class="min-h-10">
		<p class="flex justify-between gap-2 text-sm">
			<span>{text}</span>
			<b class="whitespace-nowrap">+{xp} XP</b>
		</p>
		{#if isDone}
			<p class="text-sm font-bold text-green-700 dark:text-green-400">✓ Done</p>
		{:else}
			<ProgressBar {count} {goal} />
		{/if}
	</li>
{/snippet}
