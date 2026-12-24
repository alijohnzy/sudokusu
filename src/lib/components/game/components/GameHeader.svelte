<script lang="ts">
	import { starsFor } from '#lib/rules/stars.ts';
	import { getPlayer, getSudokusuContent } from '../ts';
	import { formatTime } from '../utils/formatTime';
	import Stars from './Stars.svelte';

	const player = getPlayer();
	const game = getSudokusuContent();
	const stars = $derived(starsFor(game.mistakes.current));
</script>

<div class="mb-4 flex items-center justify-between dark:text-white">
	<div class="flex flex-col items-center">
		<span>Mistakes: {game.mistakes.current}</span>
		<Stars {stars} />
	</div>
	<div class="flex flex-col items-center">
		<span class="tabular-nums">Time: {formatTime(game.timeElapsed)}</span>
		{#if game.isReplay}
			<span class="rounded bg-violet-600 px-2 text-sm text-white">
				{player.results.has(game.path!) ? 'Replay' : 'Just for fun'}
			</span>
		{/if}
	</div>
	<div class="flex gap-2">
		<button class="rounded bg-sky-800 px-4 py-2 text-white" onclick={() => game.togglePause()}>
			{game.isPaused && !game.isPuzzleComplete() ? 'Resume' : 'Pause'}
		</button>
	</div>
</div>
