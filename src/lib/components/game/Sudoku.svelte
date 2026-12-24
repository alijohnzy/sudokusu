<script lang="ts">
	import { navigating } from '$app/state';
	import { getSudokusuContent, type SudokuCell } from './ts';
	import GameHeader from './components/GameHeader.svelte';
	import RemainingNumbers from './components/RemainingNumbers.svelte';
	import WinModal from './components/WinModal.svelte';
	import PauseModal from './components/PauseModal.svelte';
	import SudokuGrid from './components/SudokuGrid.svelte';
	import NumberPad from './components/NumberPad.svelte';
	import Tutorial from './components/Tutorial.svelte';

	import { handleKeyboardInput, type KeyboardHandlers } from './utils/keyboardControls';
	import { SIZES, type Size } from '#lib/rules/board.ts';
	import type { Glow } from './ts/types';
	import { moveTime } from './utils/motion';
	import { travel } from './utils/travel';
	import { onNavigate } from '$app/navigation';

	let { isGuess = $bindable(false) }: { isGuess?: boolean } = $props();

	const game = getSudokusuContent();
	const size = $derived(game.size as Size);

	let isWon = $state(game.isPuzzleComplete());
	/** Runs while the board celebrates, before the finish screen opens */
	let celebration = $state.raw<ReturnType<typeof setTimeout>>();
	let glow = $state.raw<Glow | null>(null);
	let showTutorial = $state(
		game.time.timeElapsed === 0 && localStorage.getItem('tutorial-completed') !== 'true'
	);

	const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
		navigator.userAgent
	);

	// Whoever picked a game on the start page wants to play. After reopening the game or going back
	// with the browser, the paused board waits.
	if (navigating.type === 'goto') game.resume();
	onNavigate(() => game.pause());

	function closeTutorial() {
		showTutorial = false;
		localStorage.setItem('tutorial-completed', 'true');
	}

	let highlightedNumber: number | null = $state(null);
	let selectedCell = $state.raw<SudokuCell | null>(null);
	let usedNumbersInBox = $derived(
		selectedCell ? game.getUsedNumbersInBox(selectedCell.x, selectedCell.y) : new Set<number>()
	);

	function handleNewGame(size: Size) {
		game.newGame(size);
		selectedCell = null;
		highlightedNumber = null;
		glow = null;
		isWon = false;
		game.resume();
	}

	/** Lights up cells one after the other, starting at the last entry. Returns how long that takes. */
	function lightUp(from: SudokuCell, cells: SudokuCell[]): number {
		const distances = cells.map((cell) => Math.hypot(cell.x - from.x, cell.y - from.y));
		glow = {
			id: (glow?.id ?? 0) + 1,
			cells: new Map(cells.map((cell, i) => [game.cellID(cell.x, cell.y), distances[i]]))
		};
		return 430 + 50 * Math.max(...distances);
	}

	function celebrate(lastEntry: SudokuCell) {
		const duration = moveTime(lightUp(lastEntry, [...game.sudoku.values()]));
		if (duration) celebration = setTimeout(endCelebration, duration);
	}

	function endCelebration() {
		clearTimeout(celebration);
		celebration = undefined;
	}

	function toggleGuessMode() {
		isGuess = !isGuess;
	}

	// Handle keyboard input
	function handleKeydown(event: KeyboardEvent) {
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
		if (!cell || cell.isFixed) return;

		if (isGuess) {
			if (cell.guess.has(num)) cell.guess.delete(num);
			else cell.guess.add(num);
		} else {
			game.enterNumber(game.cellID(cell.x, cell.y), num);
			const finished = cell.isFixed ? game.finishedBy(cell) : [];
			if (finished.length) lightUp(cell, finished);
		}

		highlightedNumber = num || null;
		// Check completion after state updates
		const isComplete = game.checkAndHandleCompletion();
		if (isComplete) {
			celebrate(cell);
			selectedCell = null;
			highlightedNumber = null;
			isWon = true;
		}

		game.saveGame();
	}

	function isNumberDisabled(num: number): boolean {
		return !game.isPaused && usedNumbersInBox.has(num);
	}
</script>

<svelte:document
	onvisibilitychange={() => {
		if (document.hidden) game.pause();
	}}
/>
<!-- A tap or key skips the rest of the celebration -->
<svelte:window onpointerdowncapture={endCelebration} onkeydowncapture={endCelebration} />

{#if showTutorial && !game.isPaused}
	<Tutorial onComplete={closeTutorial} onSkip={closeTutorial} />
{/if}

<GameHeader />

<RemainingNumbers {highlightedNumber} />

<!-- Add a win message with reset option -->
{#if isWon && !celebration}
	<WinModal
		{size}
		nextSize={SIZES[SIZES.indexOf(size) + 1]}
		onNewGame={handleNewGame}
		onHome={() => travel('/')}
	/>
{/if}

<!-- Sudoku grid -->
<SudokuGrid
	{isGuess}
	{selectedCell}
	{highlightedNumber}
	{glow}
	onKeydown={handleKeydown}
	onCellClick={handleCellClick}
	onToggleGuess={toggleGuessMode}
/>

<!-- Pause Overlay -->
{#if game.isPaused && !isWon}
	<PauseModal
		onReset={() => handleNewGame(size)}
		onHome={() => travel('/')}
		onResume={() => game.resume()}
		onEnableTutorial={() => {
			showTutorial = true;
		}}
	/>
{/if}

<!-- Number pad -->
<NumberPad
	{size}
	bind:isGuess
	{isMobile}
	bind:highlightedNumber
	{isNumberDisabled}
	onNumberSelect={handleNumberSelect}
	onToggleGuess={toggleGuessMode}
/>
