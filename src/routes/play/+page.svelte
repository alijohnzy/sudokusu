<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Sudoku from '#lib/components/game/Sudoku.svelte';
	import { getPlayer, setSudokusuContent } from '#lib/components/game/ts/index.ts';

	const player = getPlayer();
	const game = setSudokusuContent(player.normalGame);

	$effect(() => {
		if (!player.isLoading && !game.size) goto(resolve('/'), { replaceState: true });
	});
</script>

{#if !player.isLoading && game.size}
	<Sudoku />
{/if}
