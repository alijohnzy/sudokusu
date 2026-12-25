<!-- Some players, overlapping -->
<script lang="ts">
	import Face from './Face.svelte';
	import type { Person } from './world.svelte.ts';

	let {
		people,
		most = 3,
		size = 28
	}: { people: Person[]; most?: number; size?: number } = $props();
	const shown = $derived(people.length > most ? people.slice(0, most - 1) : people);
</script>

<span class="flex flex-none">
	{#each shown as person, i (person.name)}
		<span class={['rounded-full ring-2 ring-white dark:ring-gray-800', i && '-ml-2']}>
			<Face {person} {size} />
		</span>
	{/each}
	{#if shown.length < people.length}
		<span
			class="-ml-2 grid place-items-center rounded-full bg-gray-200 text-xs font-bold ring-2 ring-white dark:bg-gray-600 dark:ring-gray-800"
			style="width:{size}px;height:{size}px"
		>
			+{people.length - shown.length}
		</span>
	{/if}
</span>
