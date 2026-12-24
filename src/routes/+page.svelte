<script lang="ts">
	import StartPage from '#lib/components/game/components/StartPage.svelte';
	import { getSudokusuContent } from '#lib/components/game/ts/index.ts';

	const game = getSudokusuContent();
</script>

<div class="min-h-screen bg-yellow-50 p-4 dark:bg-gray-900">
	{#if !game.isLoading}
		<StartPage />
	{/if}
</div>
