<!--
@component
A player of a Match: their colour, and two letters of their Nickname. The player who is looking is a
square, so nobody needs the colours to find themselves. Says nothing to a screen reader.
-->
<script lang="ts">
	import type { MatchPlayer } from '../ts/match.svelte.ts';
	import { lettersOf } from '../utils/matchWords.ts';

	let {
		player,
		isMe = false,
		size = 30
	}: {
		player: Pick<MatchPlayer, 'nickname' | 'colour'>;
		isMe?: boolean;
		/** In pixels, or more in a game that grows with its window */
		size?: number;
	} = $props();
</script>

<span
	class="inline-grid flex-none place-items-center font-extrabold text-white dark:text-gray-900 {isMe
		? 'rounded-[28%]'
		: 'rounded-full'}"
	style:width="calc({size} * var(--px, 1px))"
	style:height="calc({size} * var(--px, 1px))"
	style:font-size="calc({size * 0.42} * var(--px, 1px))"
	style:background="var(--player-{player.colour})"
	aria-hidden="true"
>
	{isMe ? 'You' : lettersOf(player)}
</span>
