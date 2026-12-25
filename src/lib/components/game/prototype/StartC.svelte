<!--
C: no new section. "Continue" holds everything that is not finished, and "New game" everything that can start.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { moveTime } from '../utils/motion';
	import { card, quiet } from './styles';
	import WaysIn from './WaysIn.svelte';
	import {
		isLate,
		left,
		list,
		othersIn,
		titleOf,
		world,
		type Match,
		type State
	} from './world.svelte.ts';

	let { daily, games, sizes }: { daily: Snippet; games: Snippet; sizes: Snippet } = $props();

	const all = $derived(world.isOnline ? world.mine : []);
	const wanted = $derived(all.filter(({ state }) => state !== 'open' && state !== 'wait'));
	const others = $derived(all.filter(({ state }) => state === 'open' || state === 'wait'));
	const words: Partial<Record<State, string>> = {
		ask: 'Play again?',
		over: 'See the end',
		ready: 'You can start',
		open: 'Not started'
	};
</script>

{#if wanted.length}{@render continuing()}{@render daily()}{:else}{@render daily()}{@render continuing()}{/if}

{#snippet continuing()}
	{#if all.length || world.hasPlayed}
		<section class="mt-8">
			<h2 class="text-lg font-bold">Continue</h2>
			{#each wanted as { match, state } (match.code)}
				<div animate:flip={{ duration: moveTime(420) }}>{@render row(match, state)}</div>
			{/each}
			{@render games()}
			{#if others.length === 1}{@render row(others[0].match, others[0].state)}
			{:else if others.length}
				<details class="{card} mt-2 px-4">
					<summary class="cursor-pointer py-4">
						<b>{others.length} Matches</b> <span class="float-right {quiet}">wait for others</span>
					</summary>
					{#each others as { match, state } (match.code)}
						<button
							class="flex min-h-11 w-full items-center justify-between gap-2 border-t border-gray-200 text-left text-sm dark:border-gray-700"
							onclick={() => world.open(match)}
						>
							<span class="truncate">{list(othersIn(match))}</span>
							<span class="flex-none {quiet}">
								{state === 'open' ? 'Not started' : `${match.turn.split(' ')[0]}, ${left(match)}`}
							</span>
						</button>
					{/each}
				</details>
			{/if}
		</section>
	{/if}
{/snippet}

{#snippet row(match: Match, state: State)}
	<button
		class="{card} mt-2 flex w-full items-center justify-between gap-3 p-4 text-left"
		style:view-transition-name={world.shared === match.code ? 'game' : null}
		onclick={() => world.open(match)}
	>
		<span class="min-w-0">
			<b class="block truncate">{titleOf(match)}</b>
			<span class="block truncate text-sm {quiet}">with {list(othersIn(match))}</span>
		</span>
		<span class="flex-none text-right text-sm {quiet}">
			{#if state === 'turn'}
				<b class="block text-blue-600 dark:text-blue-400">Your Turn</b>
				<span
					class="tabular-nums {match.hasMissed || isLate(match)
						? 'font-bold text-red-600 dark:text-red-400'
						: ''}"
				>
					{match.hasMissed ? 'Last chance, ' : ''}{left(match)}
				</span>
			{:else if state === 'wait'}
				<span class="block">{match.turn}'s Turn</span><span class="tabular-nums">
					{left(match)}
				</span>
			{:else}<b class={state === 'open' ? '' : 'text-blue-600 dark:text-blue-400'}>
					{words[state]}
				</b>{/if}
		</span>
	</button>
{/snippet}

<section class="mt-8">
	<h2 class="text-lg font-bold">New game</h2>
	<h3 class="mt-1 text-sm {quiet}">On your own</h3>
	{@render sizes()}
	<h3 class="mt-4 text-sm {quiet}">
		{world.isOnline
			? 'With 1 to 7 others, taking turns on one board'
			: 'Matches with others need a connection.'}
	</h3>
	{#if world.isOnline}<WaysIn strong />{/if}
</section>
