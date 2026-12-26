<!--
@component
Shows one rule of a Match as a small moving picture. Without movement, it is how it looks at the end.
Says nothing to a screen reader, because the text next to it says the same.
-->
<script lang="ts" module>
	export type Rule =
		'turns' | 'score' | 'lives' | 'combo' | 'extra' | 'marks' | 'hints' | 'symbols' | 'time';
</script>

<script lang="ts">
	import { BOX } from '#lib/rules/board.ts';
	import type { MatchSettings } from '#lib/rules/matchSettings.ts';
	import { isColourful } from '../symbols/drawings.ts';
	import Face from './Face.svelte';
	import Sign from './Sign.svelte';

	let { rule, settings }: { rule: Rule; settings: MatchSettings } = $props();

	const { symbols, size, hasOpenMarks } = $derived(settings);

	const face = (nickname: string, colour: number) => ({
		nickname,
		colour,
		isDeleted: false,
		isHere: true
	});
	const [ada, ben, me] = [face('Ada', 1), face('Ben', 0), face('You', 3)];
	const own = 'var(--player-3)';

	/** A cell with a number. `at` says when it appears, and without it the number was there before. */
	interface Cell {
		number: number;
		at?: number;
		isWrong?: boolean;
		isDashed?: boolean;
	}
	const given = (number: number): Cell => ({ number });
	/** A full box of this board, where 6 was entered and 2 came by itself */
	const box = $derived(
		{ 6: [1, 5, 6, 4, 2, 3], 8: [1, 8, 5, 6, 4, 2, 7, 3], 9: [1, 8, 6, 4, 2, 9, 7, 3, 5] }[
			size
		].map((number): Cell =>
			number === 6 ? { number, at: 1 } : number === 2 ? { number, at: 2 } : { number }
		)
	);
	const row = [given(2), { number: 6, at: 1 }, given(5), { number: 3, at: 3, isWrong: true }];
	const extra = [given(3), { number: 1, at: 2 }, given(5), { number: 6, at: 4, isDashed: true }];
</script>

<div class="picture" style:--own={own} aria-hidden="true">
	{#if rule === 'turns'}
		<div class="line">
			{#each [ada, ben, me] as player (player)}
				<span style:--by="var(--player-{player.colour})">
					<Face {player} isMe={player === me} size={24} />
				</span>
			{/each}
		</div>
	{:else if rule === 'score'}
		<div class="labels">
			<b class="own" data-at="1" style:grid-column="2">+1</b>
			<b class="bad" data-at="3" style:grid-column="4">−1</b>
		</div>
		{@render cells(row, 4)}
	{:else if rule === 'lives'}
		<div class="hearts">
			♥<span class="lost" data-at="2">♥</span>
		</div>
	{:else if rule === 'combo'}
		<div class="flex items-center gap-x-1 {size === 8 ? 'flex-col' : ''}">
			{@render cells(box, BOX[size].width)}
			<b class="own" data-at="3">+2</b>
		</div>
	{:else if rule === 'extra'}
		{@render cells(extra, 4)}
	{:else if rule === 'marks'}
		<div class="cells" style:--columns="3">
			<span class="given"><Sign number={2} {symbols} /></span>
			<span class="marks">
				<span data-at="1" style:color={hasOpenMarks ? 'var(--player-1)' : null}>
					<Sign number={4} {symbols} isPlain={hasOpenMarks} />
				</span>
				<span data-at="2" style:color={hasOpenMarks ? own : null}>
					<Sign number={3} {symbols} isPlain={hasOpenMarks} />
				</span>
			</span>
			<span class="given"><Sign number={5} {symbols} /></span>
		</div>
	{:else if rule === 'hints'}
		<div class="cells" style:--columns="4">
			<span class="given"><Sign number={2} {symbols} /></span>
			<span><span class="hint bg-violet-300 dark:bg-violet-800"></span></span>
			<span class="given"><Sign number={5} {symbols} /></span>
			<span></span>
		</div>
	{:else if rule === 'symbols'}
		<div class="cells" style:--columns={BOX[size].width}>
			{#each { length: size }, i (i)}
				<span><Sign number={i + 1} {symbols} /></span>
			{/each}
		</div>
	{:else}
		<div class="clock"><span></span></div>
	{/if}
</div>

{#snippet cells(all: Cell[], columns: number)}
	<div class="cells" style:--columns={columns}>
		{#each all as { number, at, isWrong, isDashed }, i (i)}
			<span
				class={{ given: !at, bad: isWrong, own: at && !isWrong, dashed: isDashed }}
				class:corner={at && !isWrong && isColourful(symbols)}
			>
				<span class:crossed={isWrong} data-at={at}>
					<Sign {number} {symbols} isPlain={isWrong} />
				</span>
			</span>
		{/each}
	</div>
{/snippet}

<style>
	.picture {
		display: grid;
		flex: none;
		width: 6.25rem;
		place-content: center;
		justify-items: center;
		--sign-size: 1.05rem;
	}
	.own {
		color: var(--own);
	}
	.bad {
		color: var(--color-red-600);
	}
	:global(.dark) .bad {
		color: var(--color-red-400);
	}

	.cells {
		display: grid;
		grid-template-columns: repeat(var(--columns), 1.5rem);
		overflow: hidden;
		border: 2px solid var(--color-gray-500);
		border-radius: 4px;
		font-weight: 700;
	}
	.cells > span {
		display: grid;
		height: 1.5rem;
		place-items: center;
		border: 1px solid var(--color-gray-300);
		background: white;
	}
	.cells > .given {
		background: var(--color-gray-200);
	}
	.cells > .dashed {
		border: 2px dashed var(--own);
	}
	:global(.dark) .cells > span {
		border-color: var(--color-gray-600);
		background: var(--color-gray-800);
	}
	:global(.dark) .cells > .given {
		background: var(--color-gray-700);
	}
	:global(.dark) .cells > .dashed {
		border-color: var(--own);
	}
	/* As on the board */
	.cells > .corner {
		position: relative;
	}
	.corner::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0;
		width: 30%;
		aspect-ratio: 1;
		background: linear-gradient(135deg, var(--own) 50%, transparent 51%);
	}
	.cells > span > span {
		display: grid;
		place-items: center;
	}
	.hint {
		width: 100%;
		height: 100%;
	}
	.crossed {
		position: relative;
	}
	.crossed::after {
		content: '';
		position: absolute;
		inset: 44% -15%;
		border-radius: 1px;
		background: currentColor;
		rotate: -38deg;
	}
	.cells > .marks {
		display: flex;
		align-items: center;
		justify-content: space-evenly;
		color: var(--color-green-600);
		font-size: 0.7rem;
		--sign-size: 0.6rem;
	}
	:global(.dark) .cells > .marks {
		color: var(--color-green-400);
	}
	.labels {
		display: grid;
		grid-template-columns: repeat(4, 1.5rem);
		justify-items: center;
		font-size: 0.875rem;
	}

	.line {
		display: flex;
		gap: 0.25rem;
	}
	.line > span {
		position: relative;
		display: flex;
		padding: 4px;
	}
	.line > span::after {
		content: '';
		position: absolute;
		inset: 0;
		border: 2px solid var(--by);
		border-radius: 0.5rem;
		opacity: 0;
	}
	.line > :first-child::after {
		opacity: 1;
	}

	.hearts {
		color: var(--color-red-600);
		font-size: 2rem;
		line-height: 1;
	}
	:global(.dark) .hearts {
		color: var(--color-red-400);
	}
	.lost {
		opacity: 0.25;
	}
	.clock {
		width: 5rem;
		height: 0.6rem;
		overflow: hidden;
		border-radius: 0.3rem;
		background: color-mix(in srgb, var(--own) 25%, transparent);
	}
	.clock span {
		display: block;
		width: 60%;
		height: 100%;
		background: var(--own);
	}

	@media (prefers-reduced-motion: no-preference) {
		[data-at] {
			/* Without a name, the build would turn the short form into "none" */
			animation-duration: 6s;
			animation-iteration-count: infinite;
		}
		[data-at='1'] {
			animation-name: first;
		}
		[data-at='2'] {
			animation-name: second;
		}
		[data-at='3'] {
			animation-name: third;
		}
		[data-at='4'] {
			animation-name: fourth;
		}
		.hint {
			animation: blink 6s ease-in-out infinite;
		}
		.lost[data-at] {
			animation-name: lose;
		}
		.line > span::after {
			animation: take-turn 9s infinite;
		}
		.line > :nth-child(2)::after {
			animation-delay: -6s;
		}
		.line > :nth-child(3)::after {
			animation-delay: -3s;
		}
		.clock span {
			width: 100%;
			transform-origin: left;
			animation: run 9s linear infinite;
		}
	}
	@keyframes first {
		0%,
		10% {
			opacity: 0;
			transform: scale(0.5);
		}
		14%,
		94% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes second {
		0%,
		24% {
			opacity: 0;
			transform: scale(0.5);
		}
		28%,
		94% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes third {
		0%,
		36% {
			opacity: 0;
			transform: scale(0.5);
		}
		40%,
		94% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes fourth {
		0%,
		50% {
			opacity: 0;
			transform: scale(0.5);
		}
		54%,
		94% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes lose {
		0%,
		28% {
			opacity: 1;
		}
		36%,
		94% {
			opacity: 0.25;
		}
		100% {
			opacity: 1;
		}
	}
	@keyframes blink {
		0%,
		20%,
		34%,
		48%,
		to {
			opacity: 0;
		}
		27%,
		41% {
			opacity: 1;
		}
	}
	@keyframes take-turn {
		0%,
		32% {
			opacity: 1;
		}
		34%,
		98% {
			opacity: 0;
		}
		100% {
			opacity: 1;
		}
	}
	@keyframes run {
		to {
			transform: scaleX(0);
		}
	}
</style>
