<!-- B: the page with all Matches -->
<script lang="ts">
	import { flip } from 'svelte/animate';
	import { moveTime } from '../utils/motion';
	import Face from './Face.svelte';
	import { blue, card, outlined, quiet } from './styles';
	import {
		isLate,
		left,
		list,
		ME,
		news,
		othersIn,
		timeName,
		titleOf,
		world
	} from './world.svelte.ts';

	const groups = $derived(
		[
			{ title: 'Your Turn', rows: world.mine.filter(({ state }) => state === 'turn') },
			{ title: 'New', rows: world.mine.filter(({ state }) => state === 'ask' || state === 'over') },
			{
				title: 'Not started',
				rows: world.mine.filter(({ state }) => state === 'ready' || state === 'open')
			},
			{ title: 'Waiting for others', rows: world.mine.filter(({ state }) => state === 'wait') }
		].filter(({ rows }) => rows.length)
	);
</script>

<main class="flex min-h-full flex-col p-4 dark:text-white">
	<div class="flex items-center">
		<button
			class="-ml-2 size-11 text-2xl"
			aria-label="Back to the start page"
			onclick={() => world.go('start')}
		>
			‹
		</button>
		<h1 class="text-2xl font-bold">Matches</h1>
	</div>
	{#each groups as { title, rows } (title)}
		<section class="mt-6">
			<h2 class="text-lg font-bold">{title}</h2>
			{#each rows as { match, state } (match.code)}
				<div
					animate:flip={{ duration: moveTime(420) }}
					class="{card} mt-2 {state === 'turn' ? 'border-blue-600! dark:border-blue-400!' : ''}"
				>
					<button class="w-full p-3 text-left" onclick={() => world.open(match)}>
						<span class="flex items-baseline justify-between gap-2">
							<b class="truncate">{list(othersIn(match))}</b>
							{#if state === 'turn' || state === 'wait'}
								<span
									class="flex-none text-sm tabular-nums {state === 'turn' && isLate(match)
										? 'font-bold text-red-600 dark:text-red-400'
										: quiet}"
								>
									{left(match)} left
								</span>
							{/if}
						</span>
						<span class="block text-sm {quiet}">
							{titleOf(match)}{match.symbols === 'Numbers' ? '' : ` with ${match.symbols}`}, {timeName(
								match.seconds
							)} per Turn
						</span>
						<span class="mt-2 flex items-center gap-1">
							{#each match.people as person (person.name)}
								<span
									class={[
										'rounded-full p-0.5',
										match.state === 'running' && person.name === match.turn && 'ring-2 ring-current'
									]}
								>
									<Face {person} size={26} />
								</span>
							{/each}
							<span class="ml-auto text-sm {quiet}">
								{#if match.state === 'running' && match.news}{news(match.news)}
								{:else if state === 'over'}<b class="text-blue-600 dark:text-blue-400">
										See the end
									</b>
								{:else if state === 'ready'}<b class="text-blue-600 dark:text-blue-400">
										You can start
									</b>
								{:else if state === 'open'}{match.creator === ME
										? 'Nobody has joined'
										: `${match.creator} starts it`}{/if}
							</span>
						</span>
						{#if match.hasMissed && state === 'turn'}<b
								class="mt-1 block text-sm text-red-600 dark:text-red-400"
							>
								Miss this one too and you are out
							</b>{/if}
					</button>
					{#if state === 'ask'}
						<p class="px-3 text-sm">{match.askedBy} wants to play again.</p>
						<div class="flex gap-2 p-3">
							<button class="flex-1 rounded-lg py-2 {blue}" onclick={() => world.accept(match)}>
								Join
							</button>
							<button class="flex-1 rounded-lg py-2 {outlined}" onclick={() => world.refuse(match)}>
								No thanks
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</section>
	{:else}
		<p class="mt-4">
			Take turns on one sudoku board with 1 to 7 others. Everyone can be there at once, or play over
			several days.
		</p>
	{/each}
	<div
		class="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
	>
		<div class="flex gap-2">
			<button class="flex-1 rounded-lg px-3 py-3 font-bold {blue}" onclick={() => world.newMatch()}>
				New Match
			</button>
			<button
				class="flex-1 rounded-lg px-3 py-3 font-bold {outlined}"
				onclick={() => (world.window = 'code')}
			>
				Enter a code
			</button>
		</div>
	</div>
</main>
