<script lang="ts">
	import { nameOf } from '#lib/rules/symbols.ts';
	import Sign from './Sign.svelte';

	let {
		symbols,
		size = $bindable(),
		isGuess = $bindable(false),
		isMobile = $bindable(false),
		highlightedNumber = $bindable(null),
		isNumberDisabled,
		onNumberSelect,
		onToggleGuess
	} = $props();
</script>

<div data-area="number-pad" class="mx-auto mt-4 grid max-w-[500px] grid-cols-5 gap-2">
	{#each Array.from({ length: size }, (_, i) => i + 1) as number (number)}
		{@const letter = 'QWERT'[number - 5]}
		<button
			data-numpad={number}
			aria-label={symbols && nameOf(symbols, number)}
			class="relative grid aspect-square touch-manipulation place-items-center rounded-md border border-gray-500 text-xl font-bold dark:border-gray-600 dark:text-white
            {highlightedNumber === number
				? 'bg-yellow-100 dark:bg-yellow-900'
				: ' bg-white dark:bg-gray-800'}
            {isNumberDisabled(number)
				? 'cursor-not-allowed opacity-25'
				: 'hover:bg-gray-100 active:bg-gray-200 dark:hover:bg-gray-700'}"
			onclick={() => onNumberSelect(number)}
			disabled={isNumberDisabled(number)}
		>
			{#if symbols}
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
		class="grid aspect-square touch-manipulation place-items-center rounded-md border border-gray-300 bg-white text-xl font-bold hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700"
		onclick={() => onNumberSelect(0)}
	>
		<div class="flex h-4 flex-col items-center justify-start">
			<span class="mb-1 leading-none">⌫</span>
			{#if !isMobile}
				<span class="text-sm leading-none opacity-50">D</span>
			{/if}
		</div>
	</button>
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
</div>
