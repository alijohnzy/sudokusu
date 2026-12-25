<!--
@component
What flies over the board after a move, and the light around it. Only to look at: the news says it too.
-->
<script lang="ts">
	import type { Step } from '#lib/rules/match.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';

	let { game }: { game: MatchGame } = $props();

	const { last, news, now, film } = $derived(game);
	/** Long enough to be read, in milliseconds */
	const filmTime = $derived(Math.max(420, Math.min(1000, film.pace * 1.3)));

	/** From this many points on, a word is big and in the middle */
	const BIG = 3;

	function describe(step: Step): { text: string; isLost?: boolean; isBig?: boolean } {
		const { type, player, standing } = step;
		const name = game.nameOf(player);
		const isMe = player === game.me;
		if (type === 'marks') return { text: '' };
		if (type === 'number' && step.isCorrect) {
			const score = 1 + step.opened.length;
			return {
				text: `${score > 1 ? 'Combo ' : ''}+${score}`,
				isBig: score >= BIG && !film.isPlaying
			};
		}
		if (type === 'left') return { text: `${name} left`, isLost: true };
		if (standing.out)
			return { text: `${name} ${isMe ? 'are' : 'is'} out`, isLost: true, isBig: !film.isPlaying };
		return {
			text: type === 'number' ? '−1' : type === 'late' ? '' : `${name} missed`,
			isLost: true
		};
	}

	/** Above the cell, or below it in the first row, so that its number stays readable */
	function placeOf(step: Step, text: string, isBig = false): string {
		if (isBig || (step.type !== 'number' && step.type !== 'marks')) return 'left: 50%; top: 42%';
		const [column, row] = [step.cell % now.size, Math.floor(step.cell / now.size)];
		const [x, y] = [column + 0.5, row ? row - 0.2 : 1.3].map((at) => (100 * at) / now.size);
		// A name can be as wide as the board
		const isLong = text.length > 'Combo +9'.length;
		return `left: ${isLong ? '50%' : `clamp(3.2rem, ${x}%, 100% - 3.2rem)`}; top: ${y}%`;
	}
</script>

{#key news}
	{#if news && last}
		{@const { text, isLost, isBig } = describe(last)}
		{@const color = isLost ? 'var(--color-red-600)' : game.colorOf(last.player)}
		<div class="pointer-events-none absolute inset-0 z-20" aria-hidden="true">
			{#if last.type === 'number' && !film.isPlaying}<span class="ring" style:color></span>{/if}
			<span
				class="word"
				class:big={isBig}
				style="{placeOf(last, text, isBig)}; color: {color}"
				style:animation-duration={film.isPlaying ? `${filmTime}ms` : undefined}
			>
				{text}
			</span>
		</div>
	{/if}
{/key}

<style>
	.word {
		position: absolute;
		translate: -50% -50%;
		font-size: 1.4rem;
		font-weight: 900;
		line-height: 1;
		white-space: nowrap;
		opacity: 0;
		paint-order: stroke;
		-webkit-text-stroke: 7px var(--color-yellow-50);
		animation: show 1200ms;
	}
	:global(.dark) .word {
		-webkit-text-stroke-color: var(--color-gray-900);
	}
	.word.big {
		font-size: min(2.6rem, 11vw);
		animation-duration: 1700ms;
	}
	.ring {
		position: absolute;
		inset: 0;
		border-radius: 0.375rem;
		box-shadow:
			0 0 0 4px,
			0 0 18px 4px;
		opacity: 0;
		animation: show 560ms;
	}
	@media (prefers-reduced-motion: no-preference) {
		.word {
			animation-name: fly;
		}
	}
	@keyframes show {
		20%,
		60% {
			opacity: 1;
		}
	}
	@keyframes fly {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.4);
		}
		16% {
			opacity: 1;
			transform: scale(1.15);
		}
		50% {
			opacity: 1;
			transform: translateY(-4px);
		}
		to {
			opacity: 0;
			transform: translateY(-50px) scale(0.9);
		}
	}
</style>
