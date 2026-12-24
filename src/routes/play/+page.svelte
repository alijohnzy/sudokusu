<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Sudoku from '#lib/components/game/Sudoku.svelte';
	import { getSudokusuContent } from '#lib/components/game/ts/index.ts';

	const game = getSudokusuContent();
	let isGuess = $state(false);

	$effect(() => {
		if (!game.isLoading && !game.size) goto(resolve('/'), { replaceState: true });
	});
</script>

<div
	class="min-h-screen p-4 transition-colors duration-500 {isGuess
		? 'bg-green-50 dark:bg-[#08130b]'
		: 'bg-yellow-50 dark:bg-gray-900'}"
	style:view-transition-name="game"
>
	{#if !game.isLoading && game.size}
		<Sudoku bind:isGuess />
	{/if}
</div>
