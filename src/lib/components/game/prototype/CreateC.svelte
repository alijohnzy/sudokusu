<!-- C: first the question that matters, now or over days. The rules are one sentence, with the words that can change marked. -->
<script lang="ts">
	import { blue, quiet, wide } from './styles';
	import {
		isQuick,
		kindName,
		livesName,
		MINUTE,
		DAY,
		SIZES,
		SYMBOLS,
		timeName,
		world
	} from './world.svelte.ts';

	const settings = $derived(world.settings);
	const quick = $derived(isQuick(settings));
	const next = <T,>(options: readonly T[], now: T) =>
		options[(options.indexOf(now) + 1) % options.length];
	const big = (isOn: boolean) =>
		`w-full rounded-xl border p-4 text-left ${isOn ? 'border-blue-600 bg-blue-100 ring-2 ring-blue-600 dark:border-blue-400 dark:bg-blue-900 dark:ring-blue-400' : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800'}`;
	const word =
		'my-1 rounded-md border-b-2 border-blue-600 bg-white px-2 py-1 font-bold text-blue-600 dark:border-blue-400 dark:bg-gray-800 dark:text-blue-400';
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

	<div class="mt-4 space-y-3">
		<button
			class={big(!quick)}
			aria-pressed={!quick}
			onclick={() => quick && (settings.seconds = DAY)}
		>
			<b class="text-lg">Over days</b>
			<span class="block {quiet}">
				Everyone plays when they have time. If all are there, it goes just as fast.
			</span>
		</button>
		<button
			class={big(quick)}
			aria-pressed={quick}
			onclick={() => !quick && (settings.seconds = MINUTE)}
		>
			<b class="text-lg">Right now</b>
			<span class="block {quiet}">Everyone is there from the start and stays until the end.</span>
		</button>
	</div>

	<p class="mt-8 text-lg leading-10">
		A <button
			class={word}
			onclick={() =>
				(settings.size = next(
					SIZES.map(({ value }) => value),
					settings.size
				))}
		>
			{settings.size}×{settings.size}
		</button>
		<button
			class={word}
			onclick={() => (settings.kind = settings.kind === 'score' ? 'survival' : 'score')}
		>
			{kindName(settings)}
		</button>
		{#if settings.kind === 'survival'}with <button
				class={word}
				onclick={() => (settings.lives = (settings.lives % 3) + 1)}
			>
				{livesName(settings.lives)}
			</button>{/if}
		in
		<button
			class={word}
			onclick={() =>
				(settings.symbols = next(
					SYMBOLS.map(({ value }) => value as string),
					settings.symbols
				))}
		>
			{settings.symbols}
		</button>
		with
		<button
			class={word}
			onclick={() => (settings.marks = settings.marks === 'secret' ? 'open' : 'secret')}
		>
			{settings.marks === 'secret' ? 'Secret' : 'Open'}
		</button>
		Pencil Marks and
		<button
			class={word}
			onclick={() =>
				(settings.seconds = next(quick ? [MINUTE, 5 * MINUTE] : [DAY, 3 * DAY], settings.seconds))}
		>
			{timeName(settings.seconds)}
		</button> per Turn.
	</p>
	<p class="mt-2 text-sm {quiet}">Tap a blue word to change it.</p>

	<div
		class="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-6 dark:from-gray-900"
	>
		<button class="{wide} {blue} text-lg font-bold" onclick={() => world.create()}>Create</button>
	</div>
</main>
