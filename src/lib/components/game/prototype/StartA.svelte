<!--
A: a section of its own. Above today's Levels as soon as there is a Match, below "New game" before that.
Matches that want something from the player are cards, the others share one card with a line each.
-->
<script lang="ts">
	import { flip } from 'svelte/animate';
	import { moveTime, rise } from '../utils/motion';
	import Face from './Face.svelte';
	import Faces from './Faces.svelte';
	import { blue, card, outlined, quiet } from './styles';
	import WaysIn from './WaysIn.svelte';
	import {
		isLate,
		isQuick,
		left,
		list,
		news,
		othersIn,
		titleOf,
		world,
		type Match
	} from './world.svelte.ts';

	const all = $derived(world.mine);
	const wanted = $derived(
		all.filter(({ state }) => ['turn', 'ask', 'over', 'ready'].includes(state))
	);
	const others = $derived(all.filter(({ state }) => ['open', 'wait'].includes(state)));
	let showAll = $state(false);
	const shown = $derived(showAll || others.length <= 3 ? others : others.slice(0, 2));
	const part = (match: Match) =>
		Math.max(0, Math.min(1, (match.end - world.now) / 1000 / match.seconds));
</script>

<section class="mt-8" aria-labelledby="matches">
	<h2 id="matches" class="text-lg font-bold">Matches</h2>
	{#if !world.isOnline}
		<p class="{card} mt-2 p-4 text-sm">Matches need a connection.</p>
	{:else}
		{#if !all.length}
			<p class="text-sm {quiet}">Take turns on one board with 1 to 7 others, live or over days.</p>
		{/if}
		{#each wanted as { match, state } (match.code)}
			{@const late = state === 'turn' && isLate(match)}
			<div
				animate:flip={{ duration: moveTime(420) }}
				in:rise
				class="{card} mt-2 overflow-hidden {state === 'turn'
					? 'border-blue-600! dark:border-blue-400!'
					: ''}"
				style:view-transition-name={world.shared === match.code ? 'game' : null}
			>
				<button
					class="flex w-full items-center gap-3 p-3 text-left"
					onclick={() => world.open(match)}
				>
					<Faces people={match.people.filter(({ name }) => othersIn(match).includes(name))} />
					<span class="min-w-0 flex-1">
						<span class="block truncate font-bold">{list(othersIn(match))}</span>
						<span class="block truncate text-sm {quiet}">
							{#if state === 'turn' && match.hasMissed}
								<span class="font-bold text-red-600 dark:text-red-400">
									Miss this one too and you are out
								</span>
							{:else if state === 'turn'}{titleOf(match)}, {news(match.news)}
							{:else if state === 'ask'}{match.askedBy} wants to play again
							{:else if state === 'ready'}{match.people.length - 1} have joined, you can start
							{:else}The {titleOf(match)} is over{/if}
						</span>
					</span>
					<span class="text-right text-sm">
						{#if state === 'turn'}
							<b class="block text-blue-600 dark:text-blue-400">Your Turn</b>
							<span
								class="tabular-nums {late ? 'font-bold text-red-600 dark:text-red-400' : quiet}"
							>
								{left(match)} left
							</span>
						{:else if state === 'over'}<b class="text-blue-600 dark:text-blue-400">See the end</b>
						{:else if state === 'ready'}<b class="text-blue-600 dark:text-blue-400">Start</b>{/if}
					</span>
				</button>
				{#if state === 'ask'}
					<div class="flex gap-2 px-3 pb-3">
						<button class="flex-1 rounded-lg py-2 {blue}" onclick={() => world.accept(match)}>
							Join
						</button>
						<button class="flex-1 rounded-lg py-2 {outlined}" onclick={() => world.refuse(match)}>
							No thanks
						</button>
					</div>
				{:else if state === 'turn'}
					<div
						class="h-1 origin-left {late
							? 'bg-red-600 dark:bg-red-400'
							: 'bg-blue-600 dark:bg-blue-400'}"
						style:transform="scaleX({part(match)})"
					></div>
				{/if}
			</div>
		{/each}
		{#if others.length}
			<div class="{card} mt-2 divide-y divide-gray-200 px-3 dark:divide-gray-700">
				{#each shown as { match, state } (match.code)}
					{@const turn = match.people.find(({ name }) => name === match.turn)}
					<div animate:flip={{ duration: moveTime(420) }}>
						<button
							class="flex min-h-11 w-full items-center gap-2 text-left text-sm"
							style:view-transition-name={world.shared === match.code ? 'game' : null}
							onclick={() => world.open(match)}
						>
							<span class="min-w-0 flex-1 truncate">{list(othersIn(match))}</span>
							{#if state === 'wait'}
								<Face person={turn!} size={22} />
								<span class="w-13 text-right tabular-nums {quiet}">{left(match)}</span>
							{:else}
								<span class="{quiet} text-right">
									{isQuick(match) ? 'Open it to take part' : 'Not started'}
								</span>
							{/if}
						</button>
					</div>
				{/each}
				{#if shown.length < others.length || showAll}
					<button class="min-h-11 w-full text-sm font-bold" onclick={() => (showAll = !showAll)}>
						{showAll ? 'Show less' : `${others.length - shown.length} more`}
					</button>
				{/if}
			</div>
		{/if}
		<WaysIn strong={!all.length} />
	{/if}
</section>
