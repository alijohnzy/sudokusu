<!-- B: a list of what is chosen. Tapping a line opens its choices, and only one is open at a time. -->
<script lang="ts">
	import { slide } from 'svelte/transition';
	import { fadeTime } from '../utils/motion';
	import { blue, card, quiet, wide } from './styles';
	import {
		isQuick,
		KINDS,
		kindName,
		livesName,
		MARKS,
		SIZES,
		SYMBOLS,
		TIMES,
		timeName,
		world,
		type Settings
	} from './world.svelte.ts';

	const settings = $derived(world.settings);
	let open = $state<string | null>(null);

	type Option = { value: Settings[keyof Settings]; name: string; text?: string };
	const lines = $derived(
		[
			{
				key: 'kind',
				label: 'Kind',
				value: kindName(settings),
				options: KINDS as readonly Option[]
			},
			settings.kind === 'survival' && {
				key: 'lives',
				label: 'Lives',
				value: livesName(settings.lives),
				options: [1, 2, 3].map((lives) => ({ value: lives, name: livesName(lives) })) as Option[]
			},
			{
				key: 'size',
				label: 'Size',
				value: `${settings.size}×${settings.size}`,
				options: SIZES as readonly Option[]
			},
			{
				key: 'seconds',
				label: 'Time per Turn',
				value: timeName(settings.seconds),
				options: TIMES.map((time) => ({
					...time,
					text: time.value < 86400 ? 'Everyone has to be there' : 'Play when you have time'
				})) as Option[]
			},
			{
				key: 'marks',
				label: 'Pencil Marks',
				value: settings.marks === 'secret' ? 'Secret' : 'Open',
				options: MARKS as readonly Option[]
			},
			{
				key: 'symbols',
				label: 'Symbols',
				value: settings.symbols,
				options: SYMBOLS.map(({ value, name }) => ({ value, name: value, text: name })) as Option[]
			}
		].filter((line) => line !== false)
	);
	function choose(key: string, value: Option['value']) {
		Object.assign(settings, { [key]: value });
		open = null;
	}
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
	<p class="mt-2 {quiet}">Ready to go. Tap a line to change it.</p>

	<div class="{card} mt-4 divide-y divide-gray-200 overflow-hidden dark:divide-gray-700">
		{#each lines as { key, label, value, options } (key)}
			<div transition:slide={{ duration: fadeTime(200) }}>
				<button
					class="flex w-full items-center justify-between px-4 py-3.5"
					aria-expanded={open === key}
					onclick={() => (open = open === key ? null : key)}
				>
					<span>{label}</span>
					<span class="font-bold">
						{value}
						<span
							class="{quiet} inline-block font-normal {open === key ? 'rotate-90' : ''}"
							aria-hidden="true"
						>
							›
						</span>
					</span>
				</button>
				{#if open === key}
					<div
						class="bg-gray-100 px-2 pb-2 dark:bg-gray-900/50"
						transition:slide={{ duration: fadeTime(200) }}
					>
						{#each options as option (option.value)}
							{@const isOn = settings[key as keyof Settings] === option.value}
							<button
								class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left {isOn
									? 'bg-blue-100 dark:bg-blue-900'
									: ''}"
								aria-pressed={isOn}
								onclick={() => choose(key, option.value)}
							>
								<b class="flex-none">{option.name}</b><span class="flex-1 text-sm {quiet}">
									{option.text ?? ''}
								</span>{isOn ? '✓' : ''}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/each}
	</div>
	<p class="mt-3 text-sm {quiet}">
		{isQuick(settings)
			? 'Everyone has to be there from the start.'
			: 'Everyone plays when they have time. It is as quick as you are.'}
	</p>

	<div
		class="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-6 dark:from-gray-900"
	>
		<button class="{wide} {blue} text-lg font-bold" onclick={() => world.create()}>Create</button>
	</div>
</main>
