<!--
@component
The board of any game. It shows the cells that it gets and knows no rules.
-->
<script lang="ts" generics="Cell extends ShownCell">
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { BOX, type Size } from '#lib/rules/board.ts';
	import { nameOf, type Symbols } from '#lib/rules/symbols.ts';
	import { isColourful } from '../symbols/drawings.ts';
	import type { Glow, Position, ShownCell } from '../ts/types';
	import { fadeTime } from '../utils/motion';
	import Sign from './Sign.svelte';

	let {
		size,
		cells,
		symbols,
		isPaused,
		isComplete = false,
		isGuess,
		selectedCell,
		highlightedNumber,
		glow,
		hint = null,
		onKeydown,
		onCellClick,
		onToggleGuess
	}: {
		size: Size;
		/** In reading order */
		cells: Cell[];
		symbols: Symbols | null;
		/** Hides the numbers, unless the board is complete */
		isPaused: boolean;
		isComplete?: boolean;
		isGuess: boolean;
		selectedCell: Cell | null;
		highlightedNumber: number | null;
		glow: Glow | null;
		/** It blinks, because only one number fits */
		hint?: Cell | null;
		onKeydown?: (event: KeyboardEvent) => void;
		onCellClick: (cell: Cell) => void;
		onToggleGuess: () => void;
	} = $props();

	// Nobody gets to think while the clock is stopped
	const isHidden = $derived(isPaused && !isComplete);
	const selected = $derived(isHidden ? null : selectedCell);
	const middle = $derived((size + 1) / 2);
	const box = $derived(BOX[size]);

	// Every time the clock starts, the numbers appear from the middle outwards.
	// The clock runs already, so the first tap or key skips the rest.
	let isAppearing = $state(true);
	// The same goes for the cells that a Combo opens
	let skipped = $state.raw<Glow | null>(null);
	const opened = $derived(glow === skipped ? undefined : glow?.opened);
	$effect.pre(() => {
		// Somebody else can enter a number before the first tap
		if (glow) isAppearing = false;
	});
	$effect.pre(() => {
		if (!isPaused) isAppearing = true;
	});
	function skip({ target }: Event) {
		isAppearing = false;
		skipped = glow;
		// A number between two taps on a cell
		if (!(target instanceof Element && target.closest('[data-cell]'))) lastTap = null;
	}

	const cellID = ({ x, y }: Position) => size * (y - 1) + x;
	/** The tutorial is over another board */
	const uid = $props.id();

	/** The longest time between the two taps of a double tap, in milliseconds */
	const DOUBLE_TAP = 400;
	let lastTap: { id: number; time: number } | null = null;
	/** Without "dblclick", because phones also send that for quick taps on two cells near each other */
	function tap(cell: Cell, time: number) {
		const id = cellID(cell);
		// The first tap can also have chosen the cell for a second number, without selecting it
		const isDouble = cell === selected && lastTap?.id === id && time - lastTap.time < DOUBLE_TAP;
		lastTap = isDouble ? null : { id, time };
		onCellClick(cell);
		if (isDouble) onToggleGuess();
	}

	const isSameBox = (a: Position, b: Position) =>
		Math.ceil(a.x / box.width) === Math.ceil(b.x / box.width) &&
		Math.ceil(a.y / box.height) === Math.ceil(b.y / box.height);

	/** Only one background per cell: with two, the order of the style sheet picks the winner. */
	function getBackground(cell: Cell): string {
		if (isHidden) return 'bg-white dark:bg-gray-800';
		if (isComplete) return 'bg-green-100 dark:bg-green-900';
		if (cell.match?.isTheirs || cell.match?.isNew) return 'theirs';
		if (cell.val && cell.val === highlightedNumber && !cell.match?.isPrepared)
			return 'bg-yellow-100 dark:bg-yellow-900';
		if (selected && isSameBox(cell, selected)) {
			return cell.isFixed ? 'bg-[#d9e2ee] dark:bg-[#3a4a68]' : 'bg-[#edf5ff] dark:bg-[#223150]';
		}
		return cell.isFixed ? 'bg-gray-200 dark:bg-gray-700' : 'bg-white dark:bg-gray-800';
	}

	/** A thick line between two boxes */
	function getBorders({ x, y }: Position): string {
		return [
			'border-2 border-gray-300 dark:border-gray-600',
			x % box.width === 0 && x < size ? 'border-r-4 border-r-black dark:border-r-yellow-800' : '',
			y % box.height === 0 && y < size ? 'border-b-4 border-b-black dark:border-b-yellow-800' : ''
		].join(' ');
	}

	/** What a screen reader says, such as "Row 3, column 4: tree, by Ada" */
	function getLabel(cell: Cell): string {
		const { x, y, val, match } = cell;
		const place = `Row ${y}, column ${x}`;
		if (isHidden) return place;
		const fits = cell === hint ? ', only one number fits' : '';
		if (!val) {
			const wrong = match?.wrong.map((number) => nameOf(symbols, number)).join(' and ');
			const dashed = match?.frame?.kind === 'second' ? ', dashed' : '';
			return `${place}${dashed}${wrong ? `, not ${wrong}` : ''}${fits}`;
		}
		const by = match?.isPrepared ? ', not entered yet' : match?.by ? `, by ${match.by}` : '';
		return `${place}: ${nameOf(symbols, val)}${by}${fits}`;
	}
</script>

<svelte:window onpointerdowncapture={skip} onkeydowncapture={skip} />

<div
	role="grid"
	aria-label="Board"
	aria-activedescendant={selected ? `${uid}-${cellID(selected)}` : undefined}
	tabindex="0"
	class="relative mx-auto grid max-w-[500px] rounded-md border {isGuess
		? 'border-green-500 dark:border-green-600'
		: 'border-gray-500 dark:border-gray-600'}"
	style:grid-template-columns={`repeat(${size}, minmax(0, 1fr))`}
	onkeydown={onKeydown}
	onclick={(event) => event.currentTarget.focus({ preventScroll: true })}
>
	{#each { length: size }, row (row)}
		<div role="row" class="contents">
			{#each cells.slice(row * size, (row + 1) * size) as cell (cell)}
				{@const { match } = cell}
				{@const isWrong = !isHidden && !cell.isValid}
				{@const openWait = opened?.get(cell) ?? 0}
				<button
					role="gridcell"
					tabindex="-1"
					id="{uid}-{cellID(cell)}"
					data-cell={`${cell.x}-${cell.y}`}
					data-empty={cell.val === 0 || match?.isPrepared || undefined}
					aria-label={getLabel(cell)}
					aria-selected={cell === selected}
					aria-invalid={isWrong || undefined}
					class="cell relative aspect-square touch-manipulation place-self-stretch text-lg font-bold {getBorders(
						cell
					)} {getBackground(cell)} {isWrong ? 'text-red-500' : 'dark:text-white'}"
					class:complete={isComplete}
					class:faint={match?.isTheirs === false}
					style:--by={match?.color}
					style:--wait="{isAppearing
						? 45 * Math.hypot(cell.x - middle, cell.y - middle)
						: openWait}ms"
					style:--open-wait="{openWait}ms"
					style:--glow-wait="{glow?.lit.get(cell) ?? 0}ms"
					onclick={({ timeStamp }) => tap(cell, timeStamp)}
				>
					{#if glow?.lit.has(cell)}
						{#key glow}<span class="glow bg-green-300 dark:bg-green-700"></span>{/key}
					{/if}
					{#if cell === hint}
						<span class="hint bg-violet-300 dark:bg-violet-800"></span>
					{/if}
					{#if !isHidden}
						{#if cell.val}
							{#key cell.val}
								{@const isEntered = untrack(() => !isAppearing)}
								<span
									class="number"
									class:by={match?.color}
									class:corner={match?.color && isColourful(symbols)}
									class:prepared={match?.isPrepared}
									class:crossed={symbols && !cell.isValid}
									class:shake={!cell.isValid && isEntered}
									out:fade={{ duration: fadeTime(110) }}
								>
									<Sign number={cell.val} {symbols} isPlain={!cell.isValid} />
								</span>
							{/key}
						{:else}
							<span
								class="absolute inset-0 grid grid-cols-3 grid-rows-3 p-0.5 text-xs leading-none text-green-600 dark:text-green-400"
								class:late={match?.tried}
							>
								{#each { length: 9 }, i (i)}
									<span class="grid place-items-center">
										{#if cell.guess.has(i + 1)}
											<span
												class="guess"
												style:color={match?.marks[i + 1]}
												out:fade={{ duration: fadeTime(180) }}
											>
												<Sign number={i + 1} {symbols} isPlain={!!match?.marks[i + 1]} />
											</span>
										{:else if match?.wrong.includes(i + 1)}
											<span
												class="wrong text-red-600 dark:text-red-400"
												class:crossed={symbols}
												class:alone={symbols && match.wrong.length === 1 && !cell.guess.size}
											>
												<Sign number={i + 1} {symbols} isPlain />
											</span>
										{/if}
									</span>
								{/each}
							</span>
							{#key match?.tried}
								{#if match?.tried}
									<span class="number tried text-red-500" class:crossed={symbols}>
										<Sign number={match.tried} {symbols} isPlain />
									</span>
								{/if}
							{/key}
						{/if}
						{#if match?.frame}
							<span class="frame {match.frame.kind}" style:color={match.frame.color}></span>
						{/if}
					{/if}
				</button>
			{/each}
		</div>
	{/each}

	{#if selected}
		<div
			class="selection ring-3 {isGuess
				? 'ring-green-500 dark:ring-green-400'
				: 'ring-blue-500 dark:ring-blue-400'}"
			style:width="{100 / size}%"
			style:transform="translate({(selected.x - 1) * 100}%, {(selected.y - 1) * 100}%)"
			transition:fade={{ duration: fadeTime(120) }}
		></div>
	{/if}
</div>

<style>
	.cell {
		transition: background-color 160ms ease-out var(--open-wait);
	}
	.cell.complete {
		transition-delay: var(--glow-wait);
	}
	.number,
	.glow,
	.hint {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		--sign-size: 64%;
	}
	/* Behind the picture, because in front of a small one nobody could tell what it is */
	.crossed {
		isolation: isolate;
	}
	.crossed::before {
		content: '';
		position: absolute;
		inset: 47% 6%;
		z-index: -1;
		border-radius: 2px;
		background: currentColor;
		rotate: -38deg;
	}
	.guess,
	.wrong {
		display: grid;
		width: 100%;
		place-items: center;
		--sign-size: 86%;
	}
	.wrong:not(.crossed) {
		text-decoration: line-through;
	}
	.wrong.crossed {
		position: relative;
	}
	/* A small picture is hard to recognise, so it takes the room that nothing else needs */
	.wrong.alone {
		position: absolute;
		inset: 0;
		--sign-size: 45%;
	}
	.by {
		color: var(--by);
	}
	/* A picture has its own colours, so the corner says who entered it */
	.corner::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0;
		width: 27%;
		aspect-ratio: 1;
		background: linear-gradient(135deg, var(--by) 50%, transparent 51%);
	}
	.prepared {
		opacity: 0.6;
		font-style: italic;
	}
	/* A wrong number is big first. Then it goes to the ones that everyone knows are wrong. */
	.number.tried {
		opacity: 0;
		animation: stay 1600ms;
	}
	.late {
		animation: appear 200ms 1500ms backwards;
	}
	.faint > * {
		opacity: 0.2;
	}
	.theirs {
		background: color-mix(in srgb, var(--by) 26%, white);
	}
	:global(.dark) .theirs {
		background: color-mix(in srgb, var(--by) 26%, var(--color-gray-800));
	}
	.frame {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.frame.entered {
		box-shadow: inset 0 0 0 3px;
	}
	.frame.opened {
		box-shadow: inset 0 0 0 1.5px;
	}
	.frame.second,
	.frame.choice {
		border: 3px dashed;
	}
	.frame.choice {
		border-width: 2px;
		opacity: 0.6;
	}
	.glow {
		opacity: 0;
	}
	/* Blinks three times, and then again after a while */
	.hint {
		animation: blink 10s ease-in-out infinite both;
	}
	.selection {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 10;
		aspect-ratio: 1;
		border-radius: 2px;
		pointer-events: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.cell,
		.cell.complete {
			transition: background-color 100ms;
		}
		.number,
		.guess {
			animation: appear 100ms;
		}
		.hint {
			animation: appear 100ms;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.number {
			animation: land 240ms var(--pop) var(--wait) backwards;
		}
		.number.shake {
			animation: shake 320ms ease-in-out;
		}
		.number.tried {
			animation:
				shake 320ms ease-in-out,
				stay 1600ms;
		}
		.guess {
			animation: land 180ms var(--pop) var(--wait) backwards;
		}
		.glow {
			animation: glow 520ms ease-out var(--glow-wait);
		}
		.selection {
			transition:
				transform 130ms var(--pop),
				box-shadow 200ms;
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@keyframes stay {
		from,
		to {
			opacity: 0;
		}
		6%,
		92% {
			opacity: 1;
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(0.55);
		}
	}
	@keyframes shake {
		20% {
			transform: translateX(-14%);
		}
		45% {
			transform: translateX(11%);
		}
		70% {
			transform: translateX(-6%);
		}
		88% {
			transform: translateX(3%);
		}
	}
	@keyframes blink {
		0%,
		8%,
		16%,
		24%,
		to {
			opacity: 0;
		}
		4%,
		12%,
		20% {
			opacity: 1;
		}
	}
	@keyframes glow {
		35% {
			opacity: 1;
		}
	}
</style>
