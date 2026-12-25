<!--
B: one card that always has the same height and place, and leads to a page with all Matches.
-->
<script lang="ts">
	import Faces from './Faces.svelte';
	import { card, quiet } from './styles';
	import { isLate, left, list, othersIn, world } from './world.svelte.ts';

	const all = $derived(world.mine);
	const turns = $derived(all.filter(({ state }) => state === 'turn'));
	const asks = $derived(
		all.filter(({ state }) => state === 'ask' || state === 'over' || state === 'ready')
	);
	const first = $derived(turns[0]?.match);
	const people = $derived([
		...new Map(
			turns
				.concat(all)
				.flatMap(({ match }) => match.people.filter(({ name }) => othersIn(match).includes(name)))
				.map((person) => [person.name, person])
		).values()
	]);
	const title = $derived(
		!all.length
			? 'Matches'
			: turns.length === 1
				? 'Your Turn'
				: turns.length
					? `Your Turn in ${turns.length} Matches`
					: all.length === 1
						? '1 Match'
						: `${all.length} Matches`
	);
</script>

<button
	class="{card} mt-6 flex w-full items-center gap-3 p-4 text-left {turns.length && world.isOnline
		? 'border-blue-600! dark:border-blue-400!'
		: ''}"
	style:view-transition-name={world.page === 'start' && world.shared !== null ? 'game' : null}
	disabled={!world.isOnline}
	onclick={() => world.go('matches', 'matches')}
>
	{#if people.length && world.isOnline}<Faces {people} />{/if}
	<span class="min-w-0 flex-1">
		<b class="block {turns.length && world.isOnline ? 'text-blue-600 dark:text-blue-400' : ''}">
			{world.isOnline ? title : 'Matches'}
		</b>
		<span class="block text-sm {quiet}">
			{#if !world.isOnline}Matches need a connection.
			{:else if first}
				{list(othersIn(first), 2)}:
				<span class={isLate(first) ? 'font-bold text-red-600 dark:text-red-400' : ''}>
					{left(first)} left
				</span>{asks.length ? `, ${asks.length} more news` : ''}
			{:else if asks.length}{asks.length === 1 ? 'Something is new' : `${asks.length} have news`}
			{:else if all.length}Waiting for others
			{:else}Take turns on one board with 1 to 7 others.{/if}
		</span>
	</span>
	{#if world.isOnline}<span class="text-2xl {quiet}" aria-hidden="true">›</span>{/if}
</button>
