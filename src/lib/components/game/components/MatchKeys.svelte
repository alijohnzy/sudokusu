<!--
@component
The keys of a Match. A number waits until the player presses Enter, because a Turn cannot be taken back.
-->
<script lang="ts">
	import { hasExtraMove } from '#lib/rules/match.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { isMobile } from '../utils/isMobile.ts';
	import { keepFocus } from '../utils/keepFocus.ts';
	import NumberPad from './NumberPad.svelte';
	import Sign from './Sign.svelte';

	let { game }: { game: MatchGame } = $props();

	const { now, mine, settings, missing, isMarking, isPickingSecond } = $derived(game);
	const { symbols } = $derived(settings);
	const isDeclared = $derived(isPickingSecond || game.second !== null);

	const HINTS = {
		connection: 'No connection',
		break: 'A short break',
		out: 'You are out, but you can watch',
		cell: 'Pick a cell',
		'cell for later': 'Tap the cell for your second number',
		number: 'Pick a number',
		'second cell': 'Play in the dashed cell',
		'another cell': 'This cell is for your second number'
	};

	const key =
		'min-h-12 short:min-h-11 touch-manipulation rounded-md border px-1 text-sm leading-tight font-bold disabled:cursor-not-allowed';
	const quiet = `${key} border-gray-300 bg-white disabled:opacity-40 dark:border-gray-600 dark:bg-gray-800`;
</script>

<div class="relative" data-area="keys" {@attach keepFocus}>
	<div class={game.tips.frame('numbers')}>
		<NumberPad
			{symbols}
			size={now.size}
			highlightedNumber={game.highlighted}
			marks={game.selectedCell?.guess}
			isNumberDisabled={game.isBlocked}
			left={game.left}
			onNumberSelect={game.press}
		/>
	</div>
	<div class="mt-2 grid grid-cols-[1fr_1.6fr_3.6fr] gap-2 short:mt-1.5">
		<button
			class="{quiet} {isMarking
				? 'border-green-600! bg-green-200! text-green-700 dark:bg-green-900! dark:text-green-300'
				: ''} {game.tips.frame('marks')}"
			aria-pressed={isMarking}
			disabled={!game.canMark}
			onclick={game.toggleMarks}
		>
			Marks
			{#if !isMobile}<span class="block text-xs font-normal opacity-50">C</span>{/if}
		</button>
		<button
			class="{quiet} {isDeclared ? 'declared' : ''} {game.tips.frame('extra move')}"
			style:--by={game.colorOf(game.me)}
			aria-pressed={isDeclared}
			disabled={!hasExtraMove(mine) || !!mine.out}
			onclick={game.toggleExtraMove}
		>
			Extra Move
			<span class="block text-xs font-normal">
				{isDeclared
					? 'cancel'
					: hasExtraMove(mine)
						? 'ready'
						: `${mine.towardsExtraMove} of 2`}{isMobile ? '' : ' · X'}
			</span>
		</button>
		<button
			class="{key} text-base! {missing
				? 'border-gray-300 bg-white font-medium! text-gray-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400'
				: 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'}"
			disabled={!!missing || game.match.isBusy}
			onclick={game.enter}
		>
			{#if missing === 'turn'}
				{#if isMarking}Ready.{:else}{@render number()} is ready.{/if} Wait for your Turn
			{:else if missing === 'marks'}
				{now.hasOpenMarks ? 'Pick your marks' : 'Marks are free'}
			{:else if missing}
				{HINTS[missing]}
			{:else if isMarking}
				Write marks, uses your Turn
			{:else}
				Enter {@render number()}{game.worth > 1 ? ` for ${game.worth}` : ''}
			{/if}
		</button>
	</div>

	<!-- A light runs over the keys once when it is the player's Turn -->
	{#key now.turn}
		{#if game.isMyTurn && !game.isWaiting}
			<div class="glass" aria-hidden="true"><span></span></div>
		{/if}
	{/key}
</div>

{#snippet number()}
	<span class="inline-flex align-middle [--sign-size:1.3em]">
		<Sign number={game.number!} {symbols} isPlain />
	</span>
{/snippet}

<style>
	.declared {
		border: 2px solid var(--by);
		color: var(--by);
	}
	.glass {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: 0.375rem;
		pointer-events: none;
		--light: rgb(37 99 235 / 0.4);
	}
	:global(.dark) .glass {
		--light: rgb(191 219 254 / 0.5);
	}
	.glass span {
		position: absolute;
		inset: 0;
		background: var(--light);
		opacity: 0;
		animation: blink 400ms;
	}
	@media (prefers-reduced-motion: no-preference) {
		.glass span {
			inset: -110% auto auto 0;
			width: 34%;
			height: 320%;
			background: linear-gradient(90deg, transparent, var(--light) 45% 55%, transparent);
			animation: pass 1000ms cubic-bezier(0.35, 0.1, 0.45, 1);
		}
	}
	@keyframes blink {
		50% {
			opacity: 0.6;
		}
	}
	@keyframes pass {
		from {
			opacity: 1;
			transform: translateX(-220%) rotate(32deg);
		}
		to {
			opacity: 1;
			transform: translateX(415%) rotate(32deg);
		}
	}
</style>
