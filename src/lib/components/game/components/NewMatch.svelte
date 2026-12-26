<!--
@component
What the next Match is like. Everything is chosen already, and a line opens its choices.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import type { Account } from '#lib/account.svelte.ts';
	import { MOST_PLAYERS } from '#lib/rules/match.ts';
	import {
		isQuick,
		KINDS,
		MATCH_SIZES,
		matchPath,
		TURN_TIMES,
		type MatchKind,
		type MatchSettings
	} from '#lib/rules/matchSettings.ts';
	import { NewMatch } from '../ts/match.svelte.ts';
	import { chosenSymbols, OFFERED_SETS } from '../utils/chosenSymbols.svelte.ts';
	import { hintsName, livesName, marksName, symbolsName, timeName } from '../utils/matchWords.ts';
	import { moveTime } from '../utils/motion';
	import { change, open, travel } from '../utils/travel';
	import { Wish } from '../utils/wish.svelte.ts';
	import MenuWeather from './MenuWeather.svelte';
	import Problem from './Problem.svelte';
	import Sign from './Sign.svelte';
	import WishWindow from './WishWindow.svelte';

	let { account }: { account: Account } = $props();

	const match = untrack(() => new NewMatch(account));
	const { settings } = match;
	// Going back from the Invite leads to where the player came from, and not to a second Match
	const create = () =>
		match.create((code) => change(() => open(matchPath(code), { replaceState: true })));
	const wish = new Wish(match.account, create);

	interface Choice {
		name: string;
		text?: string;
		/** Shows its first signs */
		symbols?: MatchSettings['symbols'];
		change: Partial<MatchSettings>;
	}
	const livesIn = (kind: MatchKind): readonly (number | null)[] => KINDS[kind].lives;
	const lines = $derived.by(() => {
		const { kind, lives, size, seconds, hasOpenMarks, hasHints, symbols } = settings;
		const all: { label: string; value: string; choices: Choice[] }[] = [
			{
				label: 'Kind',
				value: KINDS[kind].name,
				choices: (Object.keys(KINDS) as MatchKind[]).map((kind) => {
					const { name, text } = KINDS[kind];
					return { name, text, change: { kind } };
				})
			},
			{
				label: 'Lives',
				value: lives ? livesName(lives) : '',
				choices: livesIn(kind).flatMap((lives) =>
					lives ? { name: livesName(lives), change: { lives } } : []
				)
			},
			{
				label: 'Size',
				value: `${size}×${size}`,
				choices: MATCH_SIZES.map((size) => ({
					name: `${size}×${size}`,
					text: `2 to ${MOST_PLAYERS[size]} players`,
					change: { size }
				}))
			},
			{
				label: 'Time per Turn',
				value: timeName(seconds),
				choices: TURN_TIMES.map((seconds) => ({
					name: timeName(seconds),
					text: isQuick({ seconds }) ? 'Everyone has to be there' : 'Play when you have time',
					change: { seconds }
				}))
			},
			{
				label: 'Pencil Marks',
				value: marksName(hasOpenMarks),
				choices: [false, true].map((hasOpenMarks) => ({
					name: marksName(hasOpenMarks),
					text: hasOpenMarks ? 'Everyone sees them, and they take a Turn' : 'Only you see yours',
					change: { hasOpenMarks }
				}))
			},
			{
				label: 'Hints',
				value: hintsName(hasHints),
				choices: [false, true].map((hasHints) => ({
					name: hintsName(hasHints),
					text: hasHints
						? 'When you are stuck, a cell with only one possible number blinks'
						: 'Nobody gets help from the game',
					change: { hasHints }
				}))
			},
			{
				label: 'Symbols',
				value: symbolsName(symbols),
				choices: [null, ...OFFERED_SETS.filter(chosenSymbols.isUnlocked)].map((symbols) => ({
					name: symbolsName(symbols),
					symbols,
					change: { symbols }
				}))
			}
		];
		return all.filter(({ choices }) => choices.length);
	});
	let opened = $state<string | null>(null);

	function choose(change: Partial<MatchSettings>) {
		Object.assign(settings, change);
		const possible = livesIn(settings.kind);
		if (!possible.includes(settings.lives)) settings.lives = possible[0];
		opened = null;
	}
	const isChosen = (change: Partial<MatchSettings>) =>
		Object.entries(change).every(([key, value]) => settings[key as keyof MatchSettings] === value);

	const quiet = 'text-gray-600 dark:text-gray-400';
</script>

<div
	class="isolate min-h-screen bg-yellow-50 p-4 pb-0 dark:bg-gray-900 dark:text-white"
	style:view-transition-name="game"
>
	<MenuWeather />
	<main class="mx-auto flex min-h-[calc(100dvh-1rem)] max-w-xl flex-col">
		<div class="flex items-center">
			<button
				class="-ml-2 size-11 text-2xl"
				aria-label="Back to your Matches"
				onclick={() => travel('/match')}
			>
				‹
			</button>
			<h1 class="text-2xl font-bold">New Match</h1>
		</div>
		<p class="mt-2 {quiet}">Ready to go. Tap a line to change it.</p>

		<div
			class="mt-4 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-300 bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800"
		>
			{#each lines as { label, value, choices } (label)}
				{@const isOpen = opened === label}
				<div transition:slide={{ duration: moveTime(200) }}>
					<button
						class="flex w-full items-center justify-between px-4 py-3.5"
						aria-expanded={isOpen}
						onclick={() => (opened = isOpen ? null : label)}
					>
						<span>{label}</span>
						<span class="font-bold">
							{value}
							<span
								class="{quiet} inline-block w-4 text-center font-normal motion-safe:transition-transform {isOpen
									? 'rotate-90'
									: ''}"
								aria-hidden="true"
							>
								›
							</span>
						</span>
					</button>
					{#if isOpen}
						<div
							class="bg-gray-100 px-2 pb-2 dark:bg-gray-900/50"
							transition:slide={{ duration: moveTime(200) }}
						>
							{#each choices as { name, text, symbols, change } (name)}
								{@const isOn = isChosen(change)}
								<button
									class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left {isOn
										? 'bg-blue-100 dark:bg-blue-900'
										: ''}"
									aria-pressed={isOn}
									onclick={() => choose(change)}
								>
									<b class="flex-none">{name}</b>
									<span class="flex-1 text-sm {quiet}">{text}</span>
									{#if symbols}
										<span class="flex gap-2 [--sign-size:1.4rem]" aria-hidden="true">
											{#each { length: 4 }, i (i)}<Sign number={i + 1} {symbols} />{/each}
										</span>
									{/if}
									<span class="w-4" aria-hidden="true">{isOn ? '✓' : ''}</span>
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
			class="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 text-center dark:from-gray-900"
		>
			<Problem text={match.problem} />
			<button
				class="mt-2 w-full rounded-lg bg-blue-600 px-6 py-3 text-lg font-bold text-white hover:bg-blue-700 disabled:opacity-60"
				disabled={match.isBusy}
				onclick={() => {
					match.saveSettings();
					wish.make();
				}}
			>
				Create
			</button>
		</div>
	</main>
</div>

<WishWindow {wish} />
