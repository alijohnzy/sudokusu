<!--
@component
The Player Level next to a Nickname, in a colour that changes every 10 Player Levels. Nothing for
hidden players.
-->
<script lang="ts" module>
	/** From which Player Level a badge has this colour. All of them can be read in light and dark. */
	export const BADGE_COLOURS = [
		[1, 'bg-gray-600 text-white'],
		[10, 'bg-green-700 text-white'],
		[20, 'bg-sky-700 text-white'],
		[30, 'bg-violet-700 text-white'],
		[40, 'bg-pink-700 text-white'],
		[50, 'bg-red-700 text-white'],
		[60, 'bg-orange-300 text-gray-900'],
		[70, 'bg-yellow-300 text-gray-900']
	] as const;
</script>

<script lang="ts">
	let {
		level,
		isBig = false
	}: {
		level?: number | null;
		isBig?: boolean;
	} = $props();

	const colour = $derived(BADGE_COLOURS.findLast(([from]) => (level ?? 0) >= from)?.[1]);
</script>

{#if level}
	<span
		role="img"
		aria-label="Player Level {level}"
		class="inline-grid flex-none place-items-center rounded-full font-bold tabular-nums {colour} {isBig
			? 'h-11 min-w-11 px-2 text-xl'
			: 'h-4.5 min-w-4.5 px-1 text-[0.7rem] leading-none'}"
	>
		{level}
	</span>
{/if}
