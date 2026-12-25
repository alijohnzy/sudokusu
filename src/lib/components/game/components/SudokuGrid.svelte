<script lang="ts">
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { getSudokusuContent, type SudokuCell } from '../ts';
	import type { Glow } from '../ts/types';
	import { fadeTime } from '../utils/motion';
	import { nameOf } from '#lib/rules/symbols.ts';
	import Sign from './Sign.svelte';

	let {
		isGuess,
		selectedCell,
		highlightedNumber,
		glow,
		onKeydown,
		onCellClick,
		onToggleGuess
	}: {
		isGuess: boolean;
		selectedCell: SudokuCell | null;
		highlightedNumber: number | null;
		glow: Glow | null;
		onKeydown: (event: KeyboardEvent) => void;
		onCellClick: (cell: SudokuCell) => void;
		onToggleGuess: () => void;
	} = $props();

	const game = getSudokusuContent();
	const isComplete = $derived(game.isPuzzleComplete());
	// Nobody gets to think while the clock is stopped
	const isHidden = $derived(game.isPaused && !isComplete);
	const selected = $derived(isHidden ? null : selectedCell);
	const middle = $derived((game.size + 1) / 2);

	// Every time the clock starts, the numbers appear from the middle outwards.
	// The clock runs already, so the first tap or key skips the rest.
	let isAppearing = $state(true);
	// The same goes for the cells that a Combo opens
	let skipped = $state.raw<Glow | null>(null);
	const opened = $derived(glow === skipped ? undefined : glow?.opened);
	$effect.pre(() => {
		if (!game.isPaused) isAppearing = true;
	});
	function skip() {
		isAppearing = false;
		skipped = glow;
	}

	/** Only one background per cell: with two, the order of the style sheet picks the winner. */
	function getBackground(cell: SudokuCell): string {
		if (isHidden) return 'bg-white dark:bg-gray-800';
		if (isComplete) return 'bg-green-100 dark:bg-green-900';
		if (cell.val && cell.val === highlightedNumber) return 'bg-yellow-100 dark:bg-yellow-900';
		if (selected && game.isSameBox(cell, selected)) {
			return cell.isFixed ? 'bg-[#d9e2ee] dark:bg-[#3a4a68]' : 'bg-[#edf5ff] dark:bg-[#223150]';
		}
		return cell.isFixed ? 'bg-gray-200 dark:bg-gray-700' : 'bg-white dark:bg-gray-800';
	}

	function getBorders(cell: SudokuCell): string {
		const { thickRight, thickBottom } = game.getBoxBorders(cell.x, cell.y);
		return [
			'border-2 border-gray-300 dark:border-gray-600',
			thickRight ? 'border-r-4 border-r-black dark:border-r-yellow-800' : '',
			thickBottom ? 'border-b-4 border-b-black dark:border-b-yellow-800' : ''
		].join(' ');
	}
</script>

<svelte:window onpointerdowncapture={skip} onkeydowncapture={skip} />

<div
	role="grid"
	aria-label="Board"
	aria-activedescendant={selected ? `cell-${game.cellID(selected.x, selected.y)}` : undefined}
	tabindex="0"
	class="relative mx-auto grid max-w-[500px] rounded-md border {isGuess
		? 'border-green-500 dark:border-green-600'
		: 'border-gray-500 dark:border-gray-600'}"
	style:grid-template-columns={`repeat(${game.size}, minmax(0, 1fr))`}
	onkeydown={onKeydown}
	onclick={(event) => event.currentTarget.focus({ preventScroll: true })}
>
	{#each { length: game.size }, row (row)}
		<div role="row" class="contents">
			{#each [...game.sudoku.values()].slice(row * game.size, (row + 1) * game.size) as cell (cell)}
				{@const id = game.cellID(cell.x, cell.y)}
				{@const isWrong = !isHidden && !cell.isValid}
				{@const openWait = opened?.get(cell) ?? 0}
				<button
					role="gridcell"
					tabindex="-1"
					id="cell-{id}"
					data-cell={`${cell.x}-${cell.y}`}
					data-empty={cell.val === 0 || undefined}
					aria-label="Row {cell.y}, column {cell.x}{!isHidden && cell.val
						? `: ${nameOf(game.symbols, cell.val)}`
						: ''}"
					aria-selected={cell === selected}
					aria-invalid={isWrong || undefined}
					class="cell relative aspect-square touch-manipulation text-lg font-bold {getBorders(
						cell
					)} {getBackground(cell)} {isWrong ? 'text-red-500' : 'dark:text-white'}"
					class:complete={isComplete}
					style:--wait="{isAppearing
						? 45 * Math.hypot(cell.x - middle, cell.y - middle)
						: openWait}ms"
					style:--open-wait="{openWait}ms"
					style:--glow-wait="{glow?.lit.get(cell) ?? 0}ms"
					onclick={() => onCellClick(cell)}
					ondblclick={onToggleGuess}
				>
					{#if glow?.lit.has(cell)}
						{#key glow}<span class="glow bg-green-300 dark:bg-green-700"></span>{/key}
					{/if}
					{#if !isHidden}
						{#if cell.val}
							{#key cell.val}
								{@const isEntered = untrack(() => !isAppearing)}
								<span
									class="number"
									class:crossed={game.symbols && !cell.isValid}
									class:shake={!cell.isValid && isEntered}
									out:fade={{ duration: fadeTime(110) }}
								>
									<Sign number={cell.val} symbols={game.symbols} isPlain={!cell.isValid} />
								</span>
							{/key}
						{:else}
							<span
								class="absolute inset-0 grid grid-cols-3 grid-rows-3 p-0.5 text-xs leading-none text-green-600 dark:text-green-400"
							>
								{#each { length: 9 }, i (i)}
									<span class="grid place-items-center">
										{#if cell.guess.has(i + 1)}
											<span class="guess" out:fade={{ duration: fadeTime(180) }}>
												<Sign number={i + 1} symbols={game.symbols} />
											</span>
										{/if}
									</span>
								{/each}
							</span>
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
			style:width="{100 / game.size}%"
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
	.glow {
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
	.guess {
		display: grid;
		width: 100%;
		place-items: center;
		--sign-size: 86%;
	}
	.glow {
		opacity: 0;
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
	}
	@media (prefers-reduced-motion: no-preference) {
		.number {
			animation: land 240ms var(--pop) var(--wait) backwards;
		}
		.number.shake {
			animation: shake 320ms ease-in-out;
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
	@keyframes glow {
		35% {
			opacity: 1;
		}
	}
</style>
