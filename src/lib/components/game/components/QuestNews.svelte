<!--
@component
The quests that the player has just finished, over the end of a game. The account says so a moment later,
when the player may already be tapping a button, so nothing moves for it and taps go through.
-->
<script lang="ts">
	import { getPlayer } from '../ts';
	import { drop } from '../utils/motion';

	const { quests } = getPlayer();

	/** Long enough to read all of them, in milliseconds. The page of the Player Level has them too. */
	const STAYS = 7000;

	$effect(() => {
		if (!quests.news.length) return;
		const timer = setTimeout(quests.forgetNews, STAYS);
		return () => clearTimeout(timer);
	});
	$effect(() => quests.forgetNews);
</script>

<!-- Is there before anything is finished, because otherwise screen readers stay silent -->
{#if quests.now}
	<div
		class="pointer-events-none fixed inset-x-4 top-2 z-[60] mx-auto max-w-md space-y-1"
		role="status"
		aria-label="Finished quests"
	>
		{#each quests.news as { text, xp } (text)}
			<p
				class="flex items-center gap-2 rounded-lg bg-green-700 px-3 py-2 text-left text-sm text-white shadow-lg"
				transition:drop
			>
				<span aria-hidden="true">✓</span>
				<span class="flex-1">{text}</span>
				<b class="whitespace-nowrap">+{xp} XP</b>
			</p>
		{/each}
	</div>
{/if}
