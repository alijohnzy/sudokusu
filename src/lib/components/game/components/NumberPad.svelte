<script lang="ts">
	import type { Size } from '#lib/rules/board.ts';
	import { nameOf, type SymbolSet } from '#lib/rules/symbols.ts';
	import { isMobile } from '../utils/isMobile.ts';
	import Sign from './Sign.svelte';

	let {
		symbols,
		size,
		isGuess = false,
		highlightedNumber,
		isNumberDisabled,
		left,
		onNumberSelect,
		onToggleGuess
	}: {
		symbols: SymbolSet | null;
		size: Size;
		isGuess?: boolean;
		highlightedNumber: number | null;
		isNumberDisabled: (number: number) => boolean;
		/** How many of each are still to place. With them, the keys are lower. */
		left?: (number: number) => number;
		/** 0 erases */
		onNumberSelect: (number: number) => void;
		/** Without it, there is no key for Pencil Marks. */
		onToggleGuess?: () => void;
	} = $props();

	const shape = $derived(left ? 'min-h-12 short:min-h-11' : 'aspect-square');
</script>

<div
	data-area="number-pad"
	class="mx-auto mt-4 grid max-w-[500px] grid-cols-5 gap-2 {left
		? 'short:mt-2.5 short:gap-y-1.5'
		: ''}"
>
	{#each Array.from({ length: size }, (_, i) => i + 1) as number (number)}
		{@const letter = 'QWERT'[number - 5]}
		<button
			data-numpad={number}
			aria-label={symbols && nameOf(symbols, number)}
			class="relative grid {shape} touch-manipulation place-items-center rounded-md border border-gray-500 text-xl font-bold dark:border-gray-600 dark:text-white
            {highlightedNumber === number
				? 'bg-yellow-100 dark:bg-yellow-900'
				: ' bg-white dark:bg-gray-800'}
            {isNumberDisabled(number)
				? 'cursor-not-allowed opacity-25'
				: 'hover:bg-gray-100 active:bg-gray-200 dark:hover:bg-gray-700'}"
			onclick={() => onNumberSelect(number)}
			disabled={isNumberDisabled(number)}
		>
			{#if left}
				{@const count = left(number)}
				<span class="grid justify-items-center gap-0.5 leading-none [--sign-size:1.5rem]">
					<Sign {number} {symbols} />
					<span class="text-xs font-medium">{count ? `${count} left` : 'done'}</span>
				</span>
				{#if symbols && !isMobile}
					<span class="absolute top-1 left-1.5 text-xs leading-none opacity-50">{number}</span>
				{/if}
			{:else if symbols}
				<span class="grid justify-items-center gap-1 [--sign-size:2rem]">
					<Sign {number} {symbols} />
					{#if !isMobile}
						<!-- A picture does not say which key it is -->
						<span class="text-sm leading-none opacity-50">
							{letter ? `${number} or ${letter}` : number}
						</span>
					{/if}
				</span>
			{:else}
				<div class="flex h-4 flex-col items-center justify-start">
					<span class="mb-1 leading-none">{number}</span>
					{#if !isMobile && letter}
						<span class="text-sm leading-none opacity-50">{letter}</span>
					{/if}
				</div>
			{/if}
		</button>
	{/each}
	<button
		class="grid {shape} touch-manipulation place-items-center rounded-md border border-gray-300 bg-white text-xl font-bold hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700"
		onclick={() => onNumberSelect(0)}
	>
		<div class="flex flex-col items-center justify-start {left ? '' : 'h-4'}">
			<span class="mb-1 leading-none">⌫</span>
			{#if !isMobile}
				<span class="text-sm leading-none opacity-50">D</span>
			{/if}
		</div>
	</button>
	{#if onToggleGuess}
		<button
			class="grid aspect-square touch-manipulation place-items-center rounded-md border border-gray-300 bg-white text-xl font-bold dark:border-gray-600 dark:bg-gray-800 dark:text-white {isGuess
				? 'border-green-600 bg-green-200 dark:border-green-600'
				: ''}"
			data-tutorial="guess-mode"
			onclick={onToggleGuess}
		>
			<div class="flex h-4 flex-col items-center justify-start">
				<span
					class="mb-1 leading-none {isGuess
						? 'text-green-500 dark:text-green-600'
						: 'bg-white hover:bg-gray-100 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700'} "
				>
					﹖
				</span>
				{#if !isMobile}
					<span class="text-sm leading-none opacity-50">C</span>
				{/if}
			</div>
		</button>
	{/if}
</div>
