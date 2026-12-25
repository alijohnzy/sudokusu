<!-- The way to a new Match: two buttons, or one that leads to both -->
<script lang="ts">
	import { blue, outlined } from './styles';
	import { world } from './world.svelte.ts';

	let { strong = false }: { strong?: boolean } = $props();
	const button = 'flex-1 rounded-lg px-3 py-3 font-bold';
	const look = $derived(strong ? blue : outlined);
</script>

<div class="mt-2 flex gap-2">
	{#if world.waysIn === 'one'}
		<button class="{button} {look}" onclick={() => (world.window = 'together')}>
			Play together
		</button>
	{:else}
		<button
			class="{button} {look}"
			style:view-transition-name={world.shared === 'new-match' ? 'game' : null}
			onclick={() => world.newMatch()}
		>
			New Match
		</button>
		<button class="{button} {outlined}" onclick={() => (world.window = 'code')}>
			Enter a code
		</button>
	{/if}
</div>
