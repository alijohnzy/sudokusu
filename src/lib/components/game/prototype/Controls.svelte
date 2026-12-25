<!-- The prototype's own controls: dark, so that nobody takes them for the game -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { run, SCENES } from './scenes.ts';
	import { world, type Look } from './world.svelte.ts';

	let { width = $bindable() }: { width: number } = $props();

	const LOOKS = {
		start: { title: 'Start page', names: { A: 'Own section', B: 'Own page ✓', C: 'Mixed in' } },
		create: { title: 'New Match', names: { A: 'All open', B: 'List ✓', C: 'Sentence' } },
		invite: { title: 'Invite', names: { A: 'Letter ✓', B: 'Seats', C: 'At the board' } }
	};
	type Part = keyof typeof LOOKS;
	const part = $derived<Part>(
		world.page === 'create' ? 'create' : world.page === 'invite' ? 'invite' : 'start'
	);
	const groups = [...new Set(SCENES.map(({ group }) => group))];

	let index = $state(0);
	const isPhone = innerWidth < 860;
	/** Only on a phone, a computer always shows everything */
	let isOpen = $state(!isPhone);
	let isDark = $state(
		document.documentElement.dataset.theme
			? document.documentElement.dataset.theme === 'dark'
			: matchMedia('(prefers-color-scheme: dark)').matches
	);
	$effect(() => {
		document.documentElement.classList.toggle('dark', isDark);
	});

	function remember() {
		try {
			history.replaceState(
				null,
				'',
				`?scene=${index}&start=${world.look.start}&create=${world.look.create}&invite=${world.look.invite}`
			);
		} catch {
			// Not possible everywhere, and not important
		}
	}
	function pick(i: number) {
		index = (i + SCENES.length) % SCENES.length;
		run(index);
		remember();
		if (isPhone) {
			isOpen = false;
			world.say(SCENES[index].text);
			world.later(6000, () => (world.note = null));
		}
	}
	function look(which: Part, value: Look) {
		world.look[which] = value;
		remember();
	}
	function turn(by: number) {
		const keys: Look[] = ['A', 'B', 'C'];
		look(part, keys[(keys.indexOf(world.look[part]) + by + 3) % 3]);
	}
	onMount(() => {
		const asked = new URLSearchParams(location.search);
		for (const key of ['start', 'create', 'invite'] as const) {
			const value = asked.get(key);
			if (value === 'A' || value === 'B' || value === 'C') world.look[key] = value;
		}
		pick(Number(asked.get('scene') ?? 0) || 0);
	});
	function onkeydown(event: KeyboardEvent) {
		if ((event.target as Element).matches?.('input, select')) return;
		if (event.key === 'ArrowLeft') turn(-1);
		if (event.key === 'ArrowRight') turn(1);
	}
	const set = (isOn: boolean) =>
		`min-h-9 flex-1 rounded-md border px-2 text-sm ${isOn ? 'border-yellow-300 bg-yellow-300 font-bold text-indigo-950' : 'border-indigo-600 bg-indigo-800'}`;
</script>

<svelte:window {onkeydown} />

<aside class="proto text-indigo-100" aria-label="Prototype controls">
	<div class="bar">
		<button class="size-11 text-xl" aria-label="Previous version" onclick={() => turn(-1)}>
			‹
		</button>
		<button class="min-w-0 flex-1 truncate text-sm" onclick={() => (isOpen = !isOpen)}>
			{LOOKS[part].title}: <b>{world.look[part]}, {LOOKS[part].names[world.look[part]]}</b>
			<span aria-hidden="true">{isOpen ? '▾' : '▴'}</span>
		</button>
		<button class="size-11 text-xl" aria-label="Next version" onclick={() => turn(1)}>›</button>
	</div>
	<div class={['panel', isOpen && 'open']}>
		<p class="intro text-sm">
			Everything dark blue belongs to the prototype. The game is on the light side, and all of it
			can be tapped.
		</p>
		<div>
			<label for="scene" class="text-sm">Situation</label>
			<div class="mt-1 flex gap-1">
				<select
					id="scene"
					class="min-h-10 min-w-0 flex-1 rounded-md border-indigo-600 bg-indigo-800 font-bold"
					value={index}
					onchange={(event) => pick(+event.currentTarget.value)}
				>
					{#each groups as group (group)}
						<optgroup label={group}>
							{#each SCENES as scene, i (scene.name)}{#if scene.group === group}<option value={i}>
										{scene.name}
									</option>{/if}{/each}
						</optgroup>
					{/each}
				</select>
				<button
					class="{set(false)} flex-none!"
					aria-label="Start this situation again"
					onclick={() => pick(index)}
				>
					↻
				</button>
				<button
					class="{set(false)} flex-none!"
					aria-label="Next situation"
					onclick={() => pick(index + 1)}
				>
					›
				</button>
			</div>
			<p class="mt-2 text-sm">{SCENES[index].text}</p>
		</div>
		{#each Object.entries(LOOKS) as [key, { title, names }] (key)}
			<div class={part === key ? '' : 'opacity-60'}>
				<p class="text-sm">{title}{part === key ? ', you are here' : ''}</p>
				<div class="mt-1 flex gap-1">
					{#each Object.entries(names) as [value, name] (value)}
						<button
							class={set(world.look[key as Part] === value)}
							aria-pressed={world.look[key as Part] === value}
							onclick={() => look(key as Part, value as Look)}
						>
							{value}. {name}
						</button>
					{/each}
				</div>
			</div>
		{/each}
		<div>
			<p class="text-sm">The way to a new Match, in A and C</p>
			<div class="mt-1 flex gap-1">
				<button class={set(world.waysIn === 'two')} onclick={() => (world.waysIn = 'two')}>
					Two buttons
				</button>
				<button class={set(world.waysIn === 'one')} onclick={() => (world.waysIn = 'one')}>
					One for both
				</button>
			</div>
		</div>
		<div class="flex gap-1">
			<button class={set(false)} onclick={() => (isDark = !isDark)}>
				{isDark ? 'Light' : 'Dark'}
			</button>
			<button class={set(world.isIPhone)} onclick={() => (world.isIPhone = !world.isIPhone)}>
				iPhone
			</button>
			<button class="{set(false)} desktop" onclick={() => (width = width === 390 ? 360 : 390)}>
				{width} wide
			</button>
		</div>
	</div>
</aside>

<style>
	.proto {
		background: #1e1b4b;
	}
	.bar {
		display: flex;
		align-items: center;
	}
	.panel {
		display: none;
		gap: 0.75rem;
		padding: 0.75rem;
		max-height: 65dvh;
		overflow: auto;
	}
	.panel.open {
		display: grid;
	}
	.intro,
	.desktop {
		display: none;
	}
	@media (max-width: 859px) {
		.proto {
			position: fixed;
			inset: auto 0 0;
			z-index: 100;
			display: flex;
			flex-direction: column-reverse;
			box-shadow: 0 -4px 20px rgb(0 0 0 / 0.3);
		}
	}
	@media (min-width: 860px) {
		.proto {
			align-self: start;
			width: 26rem;
			border-radius: 0.75rem;
			overflow: hidden;
		}
		.panel {
			display: grid;
			gap: 1rem;
			padding: 1rem;
			max-height: none;
		}
		.bar {
			background: #312e81;
		}
		.intro,
		.desktop {
			display: block;
		}
	}
</style>
