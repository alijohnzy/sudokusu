<!-- A: every setting open on one page -->
<script lang="ts">
	import { slide } from 'svelte/transition';
	import { fadeTime } from '../utils/motion';
	import { blue, quiet, wide } from './styles';
	import {
		isQuick,
		KINDS,
		livesName,
		MARKS,
		SIZES,
		SYMBOLS,
		TIMES,
		world
	} from './world.svelte.ts';

	const settings = $derived(world.settings);
	const choice = (isOn: boolean) =>
		`rounded-lg border px-1 py-2 text-center ${isOn ? 'border-blue-600 bg-blue-100 ring-1 ring-blue-600 dark:border-blue-400 dark:bg-blue-900 dark:ring-blue-400' : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800'}`;
</script>

<main class="flex min-h-full flex-col p-4 dark:text-white">
	<div class="flex items-center">
		<button
			class="-ml-2 size-11 text-2xl"
			aria-label="Back to the start page"
			onclick={() => world.go(world.look.start === 'B' ? 'matches' : 'start')}
		>
			‹
		</button>
		<h1 class="text-2xl font-bold">New Match</h1>
	</div>

	<fieldset class="mt-3">
		<legend class="mb-1 font-bold">Kind</legend>
		<div class="grid grid-cols-2 gap-2">
			{#each KINDS as { value, name, text } (value)}
				<button
					class={choice(settings.kind === value)}
					aria-pressed={settings.kind === value}
					onclick={() => (settings.kind = value)}
				>
					<b class="block">{name}</b><span class="text-xs {quiet}">{text}</span>
				</button>
			{/each}
		</div>
		{#if settings.kind === 'survival'}
			<div class="flex items-center gap-2 pt-2" transition:slide={{ duration: fadeTime(200) }}>
				<span class="flex-1 text-sm">Lives</span>
				{#each [1, 2, 3] as lives (lives)}
					<button
						class="{choice(settings.lives === lives)} w-20 text-red-600 dark:text-red-400"
						aria-pressed={settings.lives === lives}
						aria-label={livesName(lives)}
						onclick={() => (settings.lives = lives)}
					>
						{'♥'.repeat(lives)}
					</button>
				{/each}
			</div>
		{/if}
	</fieldset>

	<fieldset class="mt-4">
		<legend class="mb-1 font-bold">Size</legend>
		<div class="grid grid-cols-3 gap-2">
			{#each SIZES as { value, name, text } (value)}
				<button
					class={choice(settings.size === value)}
					aria-pressed={settings.size === value}
					onclick={() => (settings.size = value)}
				>
					<b class="block">{name}</b><span class="text-xs {quiet}">{text}</span>
				</button>
			{/each}
		</div>
	</fieldset>

	<fieldset class="mt-4">
		<legend class="mb-1 font-bold">Time per Turn</legend>
		<div class="grid grid-cols-4 gap-2">
			{#each TIMES as { value, name } (value)}
				<button
					class="{choice(settings.seconds === value)} text-sm"
					aria-pressed={settings.seconds === value}
					onclick={() => (settings.seconds = value)}
				>
					{name}
				</button>
			{/each}
		</div>
		<p class="mt-1 text-xs {quiet}">
			{isQuick(settings)
				? 'Everyone has to be there from the start.'
				: 'Everyone plays when they have time. It is as quick as you are.'}
		</p>
	</fieldset>

	<fieldset class="mt-4">
		<legend class="mb-1 font-bold">Pencil Marks</legend>
		<div class="grid grid-cols-2 gap-2">
			{#each MARKS as { value, name, text } (value)}
				<button
					class={choice(settings.marks === value)}
					aria-pressed={settings.marks === value}
					onclick={() => (settings.marks = value)}
				>
					<b class="block">{name}</b><span class="block text-xs {quiet}">{text}</span>
				</button>
			{/each}
		</div>
	</fieldset>

	<fieldset class="mt-4">
		<legend class="mb-1 font-bold">Symbols</legend>
		<div class="grid grid-cols-4 gap-2">
			{#each SYMBOLS as { value, name, text } (value)}
				<button
					class={choice(settings.symbols === value)}
					aria-pressed={settings.symbols === value}
					onclick={() => (settings.symbols = value)}
				>
					<b class="block whitespace-nowrap">{name}</b><span class="text-xs {quiet}">{text}</span>
				</button>
			{/each}
		</div>
	</fieldset>

	<div
		class="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-6 dark:from-gray-900"
	>
		<button class="{wide} {blue} text-lg font-bold" onclick={() => world.create()}>Create</button>
	</div>
</main>
