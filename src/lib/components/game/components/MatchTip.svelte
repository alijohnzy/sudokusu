<!--
@component
One rule of the Match, in the moment in which it matters for the first time. It has the place of the news
and is two lines high at most, so nothing moves. A tap leads to all rules.
-->
<script lang="ts">
	import { SYMBOLS } from '#lib/rules/symbols.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import type { TipName } from '../ts/tips.svelte.ts';
	import OrderSign from './OrderSign.svelte';

	let { game, name, onExplain }: { game: MatchGame; name: TipName; onExplain: () => void } =
		$props();

	const { now, settings } = $derived(game);
	const hasLives = $derived(settings.lives !== null);
</script>

<button
	class="min-h-10 w-full rounded-lg border-l-4 border-blue-600 bg-blue-100 pr-1 pl-1.5 text-left leading-tight dark:border-blue-400 dark:bg-blue-950"
	onclick={onExplain}
>
	{#if name === 'turn'}
		<b>Your Turn.</b> One number in any empty cell. Right is +1, wrong is −1{hasLives
			? ' and costs a Life'
			: ''}.
	{:else if name === 'extra'}
		{#if now.second !== null}
			<b>Right!</b> Now the number for the dashed cell.
		{:else if game.second !== null}
			<b>Extra Move.</b> Now your first number, in any other cell. If it is wrong, the second one is lost.
		{:else if game.isPickingSecond}
			<b>Extra Move.</b> Tap the cell for your second number.
		{:else}
			<b>Extra Move.</b> You can fill 2 cells in this Turn. Tap its button first.
		{/if}
	{:else if name === 'secret'}
		<b>Pencil Marks.</b> Only you see them, and they are free at any time.
	{:else if name === 'open'}
		<b>Open Pencil Marks</b> take your Turn, and everyone sees them. Next time, enter a number.
	{:else if name === 'hints'}
		<b>Hints.</b> Only one number fits in the cells that blink. They stop with your next tap.
	{:else if name === 'combo'}
		<b>Combo.</b> The last empty cell of a row, column or box opens by itself. Each one is a point.
	{:else if name === 'mistake'}
		<b>Mistake.</b> It costs 1 point{hasLives ? ' and a Life' : ''}. The number stays crossed out,
		so nobody tries it again.
	{:else if name === 'symbols' && settings.symbols}
		<b class="inline-block first-letter:uppercase">{SYMBOLS[settings.symbols].text}.</b> There are
		{now.size} of them, like 1 to {now.size}. The keys show them all.
	{:else if name === 'order'}
		<b>Turns.</b> Whoever is in front plays.
		{#if game.stillIn > 2}
			After
			<span class="inline-block w-4 align-text-bottom">
				<OrderSign label="the sign for a new order" />
			</span>
			comes a new Round, in a new order.
		{:else}
			The two of you take turns.
		{/if}
	{/if}
</button>
