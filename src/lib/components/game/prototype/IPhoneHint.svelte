<script lang="ts">
	import { isIn, world, type Match } from './world.svelte.ts';

	let { match }: { match: Match } = $props();
</script>

{#if world.isIPhone && !isIn(match)}
	<div
		class="mt-4 flex items-center gap-3 rounded-lg bg-blue-100 p-3 text-left text-sm dark:bg-blue-900"
	>
		<p class="flex-1">Have SudokuSu on your Home Screen? Open it and enter <b>{match.code}</b>.</p>
		<button
			class="rounded-lg border border-current px-3 py-2 font-bold"
			onclick={() => world.share('code')}
		>
			Copy
		</button>
	</div>
{/if}
