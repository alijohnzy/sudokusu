<!--
@component
Why the Result of a Level is not what the player just played, or nothing at all.
-->
<script lang="ts">
	import type { LevelPath } from '#lib/rules/level.ts';
	import { getPlayer } from '../ts';
	import type { Result } from '../ts/types';

	let { path }: { path: LevelPath } = $props();

	const NOTES: Record<NonNullable<Result['note']>, string> = {
		KNOWN: 'You finished this Level before on another device, and only the first Result counts.',
		SAVED_PLACE:
			'You played this Level on another device too, so the time and Mistakes from there count.',
		TOO_FAST: 'This Result does not count, because nobody can be that fast.',
		BROKEN: 'This Result does not count, because the board is not one of ours.'
	};
	const player = getPlayer();
	const note = $derived(player.results.get(path)?.note);
</script>

{#if note}
	<p class="mt-2 text-sm text-gray-600 dark:text-gray-400" role="note">{NOTES[note]}</p>
{/if}
