<!--
@component
Why the Result of a Level is not what the player just played, or does not count yet. Or nothing at all.
-->
<script lang="ts">
	import { account } from '#lib/account.svelte.ts';
	import { readDaily } from '#lib/rules/daily.ts';
	import type { LevelPath } from '#lib/rules/level.ts';
	import { getPlayer } from '../ts';
	import type { Result } from '../ts/types';
	import { timeLeft } from '../utils/day.svelte.ts';

	let { path }: { path: LevelPath } = $props();

	const NOTES: Record<NonNullable<Result['note']>, string> = {
		KNOWN: 'You finished this Level before on another device, and only the first Result counts.',
		SAVED_PLACE:
			'You played this Level on another device too, so the time and Mistakes from there count.',
		TOO_FAST: 'This Result does not count, because nobody can be that fast.',
		TOO_LATE: 'This Result does not count, because its day has ended.',
		BROKEN: 'This Result does not count, because the board is not one of ours.'
	};
	const player = getPlayer();
	const daily = $derived(readDaily(path));
	const left = $derived(daily && timeLeft(daily.day));
	const result = $derived(player.results.get(path));
	const text = $derived.by(() => {
		if (!result) return null;
		if (result.note) return NOTES[result.note];
		if (!daily || result.isSent) return null;
		if (!left) return NOTES.TOO_LATE;
		if (!account?.isSignedIn || account.isReachable) return null;
		return `There is no connection. Connect within ${left} for this Result to count.`;
	});
</script>

{#if text}
	<p class="mt-2 text-sm text-gray-600 dark:text-gray-400" role="note">{text}</p>
{/if}
