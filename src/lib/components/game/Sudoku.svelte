<!--
@component
The board of the game that the page chose, with everything around it. `level` is there when it is one.
-->
<script lang="ts">
	import { navigating } from '$app/state';
	import { getSudokusuContent, type SudokuCell } from './ts';
	import GameHeader from './components/GameHeader.svelte';
	import Heap from './components/Heap.svelte';
	import RemainingNumbers from './components/RemainingNumbers.svelte';
	import WinModal from './components/WinModal.svelte';
	import PauseModal from './components/PauseModal.svelte';
	import SudokuGrid from './components/SudokuGrid.svelte';
	import NumberPad from './components/NumberPad.svelte';
	import Tutorial from './components/Tutorial.svelte';
	import Weather from './components/Weather.svelte';

	import { handleKeyboardInput, type KeyboardHandlers } from './utils/keyboardControls';
	import { SIZES, type Size } from '#lib/rules/board.ts';
	import type { Level } from '#lib/rules/level.ts';
	import { setOf } from '#lib/rules/symbols.ts';
	import { theme } from '#lib/theme.svelte.ts';
	import type { Glow, Solved } from './ts/types';
	import { chosenSymbols } from './utils/chosenSymbols.svelte.ts';
	import { glowAfter } from './utils/glow';
	import { moveTime } from './utils/motion';
	import { travel } from './utils/travel';
	import { heapOn } from './utils/weather';
	import { onNavigate } from '$app/navigation';

	let { level }: { level?: Level } = $props();

	const game = getSudokusuContent();
	const size = $derived(game.size as Size);
	const cells = $derived([...game.sudoku.values()]);

	let isGuess = $state(false);
	$effect(() => theme.showMarking(isGuess));
	let isWon = $state(game.isPuzzleComplete());
	/** Runs while the board celebrates, before the finish screen opens */
	let celebration = $state.raw<ReturnType<typeof setTimeout>>();
	let glow = $state.raw<Glow | null>(null);
	// Not on a Level, where nobody wants to read first
	const isFirstGame =
		!game.path && !game.timeElapsed && localStorage.getItem('tutorial-completed') !== 'true';
	/** The tutorial, while the game waits: before the first one, or from the pause window */
	let learning: 'first' | 'again' | null = $state(isFirstGame ? 'first' : null);

	// Whoever picked a game on the start page wants to play. After reopening the game, going back with
	// the browser or sharing the board, it waits.
	if (navigating.type === 'goto' && navigating.from?.route.id === '/' && !isFirstGame)
		game.resume();
	onNavigate(() => game.pause());

	function closeTutorial() {
		if (learning === 'first') game.resume();
		learning = null;
	}

	let highlightedNumber: number | null = $state(null);
	let selectedCell = $state.raw<SudokuCell | null>(null);
	let usedNumbers = $derived(selectedCell ? game.getUsedNumbers(selectedCell) : new Set<number>());

	/** The Pencil Marks that the board shows in the selected cell */
	const marks = $derived(game.isPaused || selectedCell?.val ? null : selectedCell?.guess);

	function startOver(setUp: () => void) {
		setUp();
		selectedCell = null;
		highlightedNumber = null;
		glow = null;
		isWon = false;
		game.resume();
	}

	/** Goes on with the same set of Symbols. Only the smallest board has none to go on with. */
	const handleNewGame = (next: Size) =>
		startOver(() => game.newGame(next, size === 2 ? chosenSymbols.for(next) : setOf(game.symbols)));

	/** Lights up the whole board, starting at the last cell. */
	function celebrate(solved: Solved[]) {
		const all = [...game.sudoku.values()];
		const last = solved.length - 1;
		glow = glowAfter(solved.map(({ cell }, i) => ({ cell, finished: i === last ? all : [] })));
		const duration = moveTime(430 + Math.max(...glow.lit.values()));
		if (duration) celebration = setTimeout(endCelebration, duration);
	}

	function endCelebration() {
		clearTimeout(celebration);
		celebration = undefined;
	}

	function toggleGuessMode() {
		game.updateInteraction();
		isGuess = !isGuess;
	}

	/** Wherever the last click was, because only the board needs a keyboard here */
	function handleKeydown(event: KeyboardEvent) {
		if (isWon || learning) return;
		// A button that somebody went to with the keyboard
		const isOnButton =
			event.target instanceof Element && event.target.closest('button:not([data-cell])');
		if (isOnButton && [' ', 'Enter'].includes(event.key)) return;

		const handlers: KeyboardHandlers = {
			onNumberSelect: handleNumberSelect,
			onToggleGuess: toggleGuessMode,
			onTogglePause: () => game.togglePause(),
			onMoveCursor: (moveX, moveY) => {
				if (!selectedCell) return;
				const { x, y } = selectedCell;
				const newCell = game.sudoku.get(game.cellID(x + moveX, y + moveY));
				if (newCell) handleCellClick(newCell);
			}
		};

		game.updateInteraction();
		handleKeyboardInput(event, handlers, game.isPaused, size);
	}

	function handleCellClick(cell: SudokuCell) {
		if (game.isPaused) return;
		game.updateInteraction();
		// If cell has a value, highlight it
		if (cell.val !== 0) {
			highlightedNumber = cell.val;
		}

		// Always allow selection of any cell
		selectedCell = cell;
	}

	function handleNumberSelect(num: number) {
		if (game.isPaused) return;
		game.updateInteraction();

		const cell = selectedCell;
		if (!cell || cell.isFixed || isNumberDisabled(num)) return;

		let solved: Solved[] = [];
		if (isGuess) {
			if (cell.guess.has(num)) cell.guess.delete(num);
			else cell.guess.add(num);
		} else {
			solved = game.enterNumber(game.cellID(cell.x, cell.y), num);
			if (solved.some(({ finished }) => finished.length)) glow = glowAfter(solved);
		}

		highlightedNumber = num || null;
		// Check completion after state updates
		const isComplete = game.checkAndHandleCompletion();
		if (isComplete) {
			celebrate(solved);
			selectedCell = null;
			highlightedNumber = null;
			isWon = true;
		}

		game.save();
	}

	function isNumberDisabled(num: number): boolean {
		// A Pencil Mark from an older version can still be removed
		if (isGuess && selectedCell?.guess.has(num)) return false;
		return !game.isPaused && usedNumbers.has(num);
	}
</script>

<svelte:document
	onvisibilitychange={() => {
		if (document.hidden) game.pause();
	}}
/>
<!-- A tap or key skips the rest of the celebration -->
<svelte:window
	onkeydown={handleKeydown}
	onpointerdowncapture={endCelebration}
	onkeydowncapture={endCelebration}
/>

<div
	class="isolate min-h-screen p-4 transition-colors duration-500 {isGuess
		? 'bg-green-50 dark:bg-[#08130b]'
		: 'bg-yellow-50 dark:bg-gray-900'}"
	style:view-transition-name="game"
>
	<Weather symbols={game.symbols} isStill={game.isPaused && !celebration} />
	<div class="fits-window [--high:943]">
		<GameHeader />
		<RemainingNumbers {highlightedNumber} />
		<div class="relative fits-window-board">
			<Heap symbols={game.symbols} onBoard={heapOn(cells)} />
			<SudokuGrid
				{size}
				{cells}
				symbols={game.symbols}
				isPaused={game.isPaused}
				isComplete={game.isPuzzleComplete()}
				{isGuess}
				{selectedCell}
				{highlightedNumber}
				{glow}
				hint={game.hint}
				onCellClick={handleCellClick}
				onToggleGuess={toggleGuessMode}
			/>
		</div>
		<NumberPad
			symbols={game.symbols}
			{size}
			{isGuess}
			{highlightedNumber}
			{marks}
			{isNumberDisabled}
			onNumberSelect={handleNumberSelect}
			onToggleGuess={toggleGuessMode}
		/>
	</div>

	{#if isWon && !celebration}
		<WinModal
			{size}
			nextSize={SIZES[SIZES.indexOf(size) + 1]}
			onNewGame={handleNewGame}
			onReplay={level && (() => startOver(() => game.startLevel(level, !!game.removed)))}
			onHome={() => travel('/')}
		/>
	{:else if learning}
		<Tutorial onClose={closeTutorial} />
	{:else if game.isPaused && !isWon}
		<PauseModal
			onReset={level ? undefined : () => handleNewGame(size)}
			onHome={() => travel('/')}
			onResume={() => game.resume()}
			onLearn={() => (learning = 'again')}
		/>
	{/if}
</div>
