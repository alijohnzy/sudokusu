<script lang="ts">
	import type { Size } from '#lib/rules/board.ts';
	import { meaningOf, nameOf, readingOf, type Symbols } from '#lib/rules/symbols.ts';
	import { isMobile } from '../utils/isMobile.ts';
	import { keepFocus } from '../utils/keepFocus.ts';
	import Sign from './Sign.svelte';

	let {
		symbols,
		size,
		isGuess = false,
		highlightedNumber,
		marks,
		isNumberDisabled,
		left,
		isSmall = false,
		onNumberSelect,
		onToggleGuess
	}: {
		symbols: Symbols | null;
		size: Size;
		isGuess?: boolean;
		highlightedNumber: number | null;
		/** The Pencil Marks in the selected cell. Their keys have a green border. */
		marks?: ReadonlySet<number> | null;
		isNumberDisabled: (number: number) => boolean;
		/** How many of each are still to place. With them, the keys are lower. */
		left?: (number: number) => number;
		/** Keys without room for the letters of a keyboard */
		isSmall?: boolean;
		/** 0 erases */
		onNumberSelect: (number: number) => void;
		/** Without it, there is no key for Pencil Marks. */
		onToggleGuess?: () => void;
	} = $props();

	const shape = $derived(left ? 'min-h-12 short:min-h-11' : 'aspect-square');
</script>

<div
	{@attach keepFocus}
	class="mt-4 grid grid-cols-5 gap-2 {left ? 'short:mt-2.5 short:gap-y-1.5' : ''}"
>
	{#each Array.from({ length: size }, (_, i) => i + 1) as number (number)}
		{@const letter = 'QWERT'[number - 5]}
		{@const reading = readingOf(symbols, number)}
		{@const meaning = meaningOf(symbols, number)}
		{@const isMarked = marks?.has(number)}
		<button
			data-numpad={number}
			data-marked={isMarked || undefined}
			aria-label={symbols || isMarked
				? [nameOf(symbols, number), meaning, isMarked && 'noted'].filter(Boolean).join(', ')
				: null}
			class="relative grid {shape} touch-manipulation place-items-center rounded-md border text-xl font-bold dark:text-white {isMarked
				? 'border-green-600 ring-2 ring-green-600 dark:border-green-400 dark:ring-green-400'
				: 'border-gray-500 dark:border-gray-600'}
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
				<span
					class="grid justify-items-center gap-0.5 leading-none {reading
						? '[--sign-size:1em]'
						: '[--sign-size:1.2em]'}"
				>
					<Sign {number} {symbols} />
					{#if reading}<span class="text-[0.55em] font-medium">({reading})</span>{/if}
					<span class="font-medium {reading ? 'text-[0.5em] opacity-70' : 'text-xs'}">
						{count ? `${count} left` : 'done'}
					</span>
				</span>
				{#if !isMobile}
					<span class="absolute inset-x-1.5 top-1 flex text-xs leading-none opacity-50">
						{#if symbols}<span>{number}</span>{/if}
						{#if letter}<span class="ml-auto">{letter}</span>{/if}
					</span>
				{/if}
			{:else if symbols}
				<span
					class="grid justify-items-center {meaning
						? 'gap-0.5 [--sign-size:1.28em]'
						: 'gap-1 [--sign-size:1.6em]'}"
				>
					<Sign {number} {symbols} />
					{#if reading}<span class="text-[0.55em] leading-none font-medium">
							({reading})
						</span>{/if}
					{#if meaning}<span class="text-[0.55em] leading-none font-medium opacity-70">
							{meaning}
						</span>{/if}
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
					{#if !isMobile && !isSmall && letter}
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
			{#if !isMobile && !isSmall}
				<span class="text-sm leading-none opacity-50">D</span>
			{/if}
		</div>
	</button>
	{#if onToggleGuess}
		<button
			class="grid aspect-square touch-manipulation place-items-center rounded-md border text-xl font-bold {isGuess
				? 'border-green-600 bg-green-200 text-green-700 dark:bg-green-900 dark:text-green-300'
				: 'border-gray-300 bg-white hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700'}"
			aria-label="Pencil Marks"
			aria-pressed={isGuess}
			onclick={onToggleGuess}
		>
			<span class="grid justify-items-center gap-1">
				<svg
					class={isMobile ? 'size-7' : 'size-6'}
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path
						d="M4 20l1.2-4.8L16.6 3.8a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.8 18.8zM14 6.4l3.6 3.6"
					/>
				</svg>
				{#if !isMobile}
					<span class="text-sm leading-none opacity-50">C</span>
				{/if}
			</span>
		</button>
	{/if}
</div>
