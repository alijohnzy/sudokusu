<!--
@component
A Match after its start: the players, the board that they share, and the keys.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { isQuick, KINDS, matchName, type MatchSettings } from '#lib/rules/matchSettings.ts';
	import type { LiveBoard, LiveMatch, ShownMatch } from '../ts/match.svelte.ts';
	import { MatchGame } from '../ts/matchGame.svelte.ts';
	import { handleKeyboardInput } from '../utils/keyboardControls';
	import { keepScreenOn } from '../utils/keepScreenOn.ts';
	import { factsOf, listOf } from '../utils/matchWords.ts';
	import { travel } from '../utils/travel';
	import Countdown from './Countdown.svelte';
	import Dialog from './Dialog.svelte';
	import MatchEffects from './MatchEffects.svelte';
	import MatchKeys from './MatchKeys.svelte';
	import MatchNews from './MatchNews.svelte';
	import MatchPlayers from './MatchPlayers.svelte';
	import SudokuGrid from './SudokuGrid.svelte';

	let {
		match,
		shown,
		settings,
		board
	}: {
		match: LiveMatch;
		shown: ShownMatch;
		settings: MatchSettings;
		board: LiveBoard;
	} = $props();

	const game = untrack(() => new MatchGame(match, settings, () => ({ shown, board })));
	const { now, current } = $derived(game);
	const isPlaying = $derived(current !== null && !game.mine.out);

	$effect(game.open);
	$effect(game.keepTime);
	// Nobody touches the screen while seven others play, and a phone that sleeps misses the Turn
	$effect(() => {
		if (isPlaying && isQuick(settings)) return keepScreenOn();
	});

	let menu: 'closed' | 'open' | 'leaving' = $state('closed');

	async function leave() {
		menu = 'closed';
		await match.leave();
	}

	/** Works everywhere on the page, but not in a window, and Enter still presses other buttons. */
	function onkeydown(event: KeyboardEvent) {
		if (menu !== 'closed' || event.ctrlKey || event.metaKey || event.altKey) return;
		const isOnButton =
			event.target instanceof Element &&
			event.target.closest('button:not([data-cell], [data-numpad])');
		if (event.key === 'Enter') {
			if (isOnButton) return;
			event.preventDefault();
			game.enter();
		} else if (event.key === 'x') game.toggleExtraMove();
		else
			handleKeyboardInput(
				event,
				{
					onNumberSelect: game.press,
					onToggleGuess: game.toggleMarks,
					onTogglePause: () => {},
					onMoveCursor: (x, y) => {
						const from = game.selectedCell ?? game.cells[0];
						const to = game.cells.find((cell) => cell.x === from.x + x && cell.y === from.y + y);
						if (to) game.pick(to.index);
					}
				},
				false,
				now.size
			);
	}

	const corner = 'size-11 flex-none text-2xl leading-none';
	const wide = 'w-full rounded-lg px-6 py-3';
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800`;
	const danger = `${wide} bg-red-600 text-white hover:bg-red-700`;
</script>

<svelte:window {onkeydown} />

<div
	class="min-h-screen px-2.5 pt-1 pb-6 transition-colors duration-500 dark:text-white {game.isMarking
		? 'bg-green-50 dark:bg-[#08130b]'
		: 'bg-yellow-50 dark:bg-gray-900'}"
	style:view-transition-name="game"
>
	<main class="mx-auto max-w-[500px]">
		<header class="flex items-center justify-between">
			<button class={corner} aria-label="Back to the start page" onclick={() => travel('/')}>
				‹
			</button>
			<h1 class="font-bold">{matchName(settings)}</h1>
			<button class={corner} aria-label="Menu" onclick={() => (menu = 'open')}>⋯</button>
		</header>

		<MatchPlayers {game} />
		<MatchNews {game} />

		<div class="relative">
			<SudokuGrid
				size={now.size}
				cells={game.cells}
				symbols={settings.symbols}
				isPaused={game.isWaiting}
				isGuess={game.isMarking}
				selectedCell={game.selectedCell}
				highlightedNumber={game.highlighted}
				glow={game.glow}
				onCellClick={({ index }) => game.pick(index)}
				onToggleGuess={game.toggleMarks}
			/>
			<MatchEffects {game} />
			{#if game.isWaiting && current !== null}
				<Countdown number={game.clock.startsIn}>
					{game.isMyTurn ? 'You start' : `${game.nameOf(current)} starts`}
				</Countdown>
			{/if}
		</div>

		{#if now.winners}
			<!-- The final ranking comes with the next step -->
			<p class="mt-6 text-center text-xl font-bold">
				{now.winners.length ? `${listOf(now.winners.map(game.nameOf))} won` : 'Nobody won'}
			</p>
			<button class="{outlined} mt-4" onclick={() => travel('/')}>Home</button>
		{:else}
			<MatchKeys {game} />
		{/if}
	</main>
</div>

{#if menu !== 'closed'}
	<Dialog label="Menu">
		{#if menu === 'open'}
			<h2 class="text-xl font-bold">{matchName(settings)}</h2>
			<p class="mt-2">{KINDS[settings.kind].text}</p>
			<p class="text-sm text-gray-600 dark:text-gray-400">{factsOf(settings).join(' · ')}</p>
			<div class="mt-6 space-y-3">
				{#if isPlaying}
					<button class={outlined} onclick={() => (menu = 'leaving')}>Leave the Match</button>
				{/if}
				<button class={outlined} onclick={() => (menu = 'closed')}>Close</button>
			</div>
		{:else}
			<h2 class="text-xl font-bold">Leave the Match?</h2>
			<p class="mt-2">
				You will be out for good, below everyone who still plays. You can still watch.
			</p>
			<div class="mt-6 space-y-3">
				<button class={danger} onclick={leave}>Leave</button>
				<button class={outlined} onclick={() => (menu = 'closed')}>Stay</button>
			</div>
		{/if}
	</Dialog>
{/if}
