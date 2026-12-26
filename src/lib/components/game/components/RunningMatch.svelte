<!--
@component
A Match after its start: the players, the board that they share, and the keys.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { CONTACT, reportTo } from '#lib/contact.ts';
	import { isQuick, KINDS, matchName, type MatchSettings } from '#lib/rules/matchSettings.ts';
	import { theme } from '#lib/theme.svelte.ts';
	import { getPlayer } from '../ts';
	import type { LiveBoard, LiveMatch, ShownMatch } from '../ts/match.svelte.ts';
	import { MatchGame } from '../ts/matchGame.svelte.ts';
	import { handleKeyboardInput } from '../utils/keyboardControls';
	import { keepScreenOn } from '../utils/keepScreenOn.ts';
	import { factsOf } from '../utils/matchWords.ts';
	import { travel } from '../utils/travel';
	import { heightOn } from '../utils/weather';
	import Countdown from './Countdown.svelte';
	import Dialog from './Dialog.svelte';
	import MatchEffects from './MatchEffects.svelte';
	import MatchEnd from './MatchEnd.svelte';
	import MatchFilm from './MatchFilm.svelte';
	import MatchKeys from './MatchKeys.svelte';
	import MatchNews from './MatchNews.svelte';
	import MatchPlayers from './MatchPlayers.svelte';
	import MatchRules from './MatchRules.svelte';
	import SudokuGrid from './SudokuGrid.svelte';
	import Weather from './Weather.svelte';

	/** Long enough to read why something did not work, in milliseconds */
	const PROBLEM = 6000;

	let {
		match,
		shown,
		settings,
		board,
		back
	}: {
		match: LiveMatch;
		shown: ShownMatch;
		settings: MatchSettings;
		board: LiveBoard;
		/** The page that the player came from */
		back: '/match' | '/match/finished';
	} = $props();

	const player = getPlayer();
	const game = untrack(
		() =>
			new MatchGame(
				match,
				settings,
				() => ({ shown, board }),
				(number) => {
					player.countPlaced(settings.symbols, number);
					if (settings.symbols) player.saveCollection();
				}
			)
	);
	const { now, current, film, isPlaying } = $derived(game);

	let menu: 'closed' | 'open' | 'rules' | 'reporting' | 'leaving' = $state('closed');

	$effect.pre(game.keepUp);
	$effect(game.open);
	$effect(game.keepTime);
	$effect(game.keepLooking);
	$effect(game.compare);
	$effect(() => {
		if (menu === 'closed') return game.keepHinting();
	});
	$effect(() => {
		if (player.isLoading) return;
		untrack(() => {
			if (player.find(settings.symbols, settings.size)) player.saveCollection();
		});
		return () => player.sync.update();
	});
	$effect(() => game.tips.keepUp(menu !== 'closed'));
	$effect(game.tips.open);
	$effect(() => theme.showMarking(game.isMarking));
	// Nobody touches the screen while seven others play, and a phone that sleeps misses the Turn
	$effect(() => {
		if (isPlaying && isQuick(settings)) return keepScreenOn();
	});

	// What happens next is more important than what went wrong
	$effect(() => {
		if (!match.problem) return;
		const timer = setTimeout(() => (match.problem = null), PROBLEM);
		return () => clearTimeout(timer);
	});

	/** Everyone else with a name that somebody could report */
	const others = $derived(
		shown.players.flatMap(({ nickname }, i) => (nickname && i !== shown.me ? nickname : []))
	);

	function lookBack() {
		menu = 'closed';
		game.lookBack();
	}

	/** Also when it is over, because somebody can still want to play again */
	const canMute = $derived(match.account.isNotified);
	function mute() {
		menu = 'closed';
		match.mute(!match.isMuted);
	}

	async function leave() {
		menu = 'closed';
		await match.leave();
	}

	/** While the page shows an earlier moment */
	function lookAround(event: KeyboardEvent) {
		const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		// The slider does it by itself
		if (by && !(event.target instanceof HTMLInputElement)) film.show(film.at! + by);
		if (event.key === 'Escape') film.stop();
	}

	/** Works everywhere on the page, but not in a window, and Enter still presses other buttons. */
	function onkeydown(event: KeyboardEvent) {
		if (menu !== 'closed' || event.ctrlKey || event.metaKey || event.altKey) return;
		if (['Tab', 'Shift'].includes(event.key)) return;
		// It ends the film, and still counts
		game.skip();
		if (film.at !== null) return lookAround(event);
		const isOnButton =
			event.target instanceof Element &&
			event.target.closest('button:not([data-cell], [data-numpad])');
		if (event.key === 'Enter') {
			if (isOnButton) return;
			event.preventDefault();
			game.confirm();
		} else if (event.key.toLowerCase() === 'x') game.toggleExtraMove();
		else
			handleKeyboardInput(
				event,
				{
					onNumberSelect: game.press,
					onToggleGuess: game.toggleMarks,
					onTogglePause: () => {},
					onMoveCursor: game.move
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

<!-- The first tap ends a film that is playing, and still counts. -->
<svelte:window {onkeydown} onclickcapture={game.skip} />

<div
	class="isolate min-h-screen px-2.5 pt-1 pb-6 transition-colors duration-500 dark:text-white short:pb-2 {game.isMarking
		? 'bg-green-50 dark:bg-[#08130b]'
		: 'bg-yellow-50 dark:bg-gray-900'}"
	style:view-transition-name="game"
>
	<Weather symbols={settings.symbols} height={heightOn(game.cells)} />
	<main class="mx-auto max-w-[500px]">
		<header class="flex items-center justify-between">
			<button
				class={corner}
				aria-label="Back to {back === '/match' ? 'your' : 'finished'} Matches"
				onclick={() => travel(back)}
			>
				‹
			</button>
			<h1 class="font-bold">{matchName(settings)}</h1>
			<button class={corner} aria-label="Menu" onclick={() => (menu = 'open')}>⋯</button>
		</header>

		{#if game.isKnown}
			<MatchPlayers {game} />
			<MatchNews {game} onExplain={() => (menu = 'rules')} />
		{:else}
			<!-- It would give away what the Recap is going to show -->
			<div class="h-28"></div>
		{/if}

		<!-- Nobody has to scroll to the keys in every Turn. The rest of the page has a fixed height. -->
		<div
			class="relative mx-auto max-w-[clamp(300px,100svh-362px,500px)] short:max-w-[clamp(300px,100svh-324px,500px)] {game.tips.frame(
				'board'
			)}"
		>
			<SudokuGrid
				size={now.size}
				cells={game.cells}
				symbols={settings.symbols}
				isPaused={game.isWaiting || !game.isKnown}
				isGuess={game.isMarking}
				selectedCell={game.selectedCell}
				highlightedNumber={film.at === null ? game.highlighted : null}
				glow={game.glow}
				hint={game.hint}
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

		{#if film.at !== null}
			<MatchFilm {game} />
		{:else if game.isKnown && now.winners}
			<MatchEnd {game} />
		{:else if game.isKnown}
			<MatchKeys {game} />
		{/if}
	</main>
</div>

{#if menu !== 'closed'}
	<Dialog label={menu === 'rules' ? 'How a Match works' : 'Menu'}>
		{#if menu === 'open'}
			<h2 class="text-xl font-bold">{matchName(settings)}</h2>
			<p class="mt-2">{KINDS[settings.kind].text}</p>
			<p class="text-sm text-gray-600 dark:text-gray-400">{factsOf(settings).join(' · ')}</p>
			<div class="mt-6 space-y-3">
				<button class={outlined} onclick={() => (menu = 'rules')}>How a Match works</button>
				{#if board.steps}
					<button class={outlined} onclick={lookBack}>Earlier Turns</button>
				{/if}
				{#if others.length}
					<button class={outlined} onclick={() => (menu = 'reporting')}>Report a Nickname</button>
				{/if}
				{#if canMute}
					<button class={outlined} onclick={mute}>
						{match.isMuted ? 'Unmute this Match' : 'Mute this Match'}
					</button>
				{/if}
				{#if isPlaying}
					<button class={outlined} onclick={() => (menu = 'leaving')}>Leave the Match</button>
				{/if}
				<button class={outlined} onclick={() => (menu = 'closed')}>Close</button>
			</div>
		{:else if menu === 'rules'}
			<MatchRules {settings} onClose={() => (menu = 'closed')} />
		{:else if menu === 'reporting'}
			<h2 class="text-xl font-bold">Report a Nickname</h2>
			<p class="mt-2">
				Tap the one that is not okay. This opens an email to {CONTACT}, and nobody else hears about
				it.
			</p>
			<div class="mt-6 space-y-3">
				{#each others as nickname (nickname)}
					<a class="{outlined} block font-bold wrap-anywhere" href="mailto:{reportTo(nickname)}">
						{nickname}
					</a>
				{/each}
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
