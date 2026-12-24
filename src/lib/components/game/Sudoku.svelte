<script lang="ts">
	import { getSudokusuContent, setSudokusuContent, type SudokuCell } from './ts';
	import { browser } from '$app/env';
	import GameMenu from './components/GameMenu.svelte';
	import GameHeader from './components/GameHeader.svelte';
	import RemainingNumbers from './components/RemainingNumbers.svelte';
	import WinModal from './components/WinModal.svelte';
	import PauseModal from './components/PauseModal.svelte';
	import SudokuGrid from './components/SudokuGrid.svelte';
	import NumberPad from './components/NumberPad.svelte';
	import Tutorial from './components/Tutorial.svelte';
	import MovedWindow from './components/MovedWindow.svelte';
	import WhatsNew from './components/WhatsNew.svelte';

	import { handleKeyboardInput, type KeyboardHandlers } from './utils/keyboardControls';
	import { isInstalled, isOldAddress } from '#lib/moving.ts';
	import { hasNews } from '#lib/news.ts';
	import type { Size } from '#lib/rules/board.ts';
	import type { Glow } from './ts/types';
	import { moveTime } from './utils/motion';

	let isWon = $state(false);
	/** Runs while the board celebrates, before the finish screen opens */
	let celebration = $state.raw<ReturnType<typeof setTimeout>>();
	let glow = $state.raw<Glow | null>(null);
	let showMenu = $state(true);
	/** Moving needs a connection, so without one the old game just opens */
	let showMoved = $state(isOldAddress && isInstalled && navigator.onLine);
	/** Players of the old address read this once they have moved */
	let showNews = $state(!isOldAddress && hasNews());
	let { size = $bindable(), isGuess = $bindable(false) }: { size: Size; isGuess?: boolean } =
		$props();

	// const sendGuess = $derived(isGuess)

	let isMobile = $derived(
		browser &&
			typeof navigator !== 'undefined' &&
			/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
	);

	//Tutorial Stuff
	let showTutorial = $state(false);

	function handleTutorialComplete() {
		showTutorial = false;
		if (browser) {
			localStorage.setItem('tutorial-completed', 'true');
		}
	}
	function handleTutorialSkip() {
		showTutorial = false;
		if (browser) {
			localStorage.setItem('tutorial-completed', 'true');
		}
	}

	setSudokusuContent();
	const game = getSudokusuContent();
	// $inspect(game.autoPause)

	if (game.size !== 0 && game.size !== size) {
		size = game.size;
	}

	let highlightedNumber: number | null = $state(null);
	let selectedCell = $state.raw<SudokuCell | null>(null);
	let usedNumbersInBox = $derived(
		selectedCell ? game.getUsedNumbersInBox(selectedCell.x, selectedCell.y) : new Set<number>()
	);

	function handleNewGame(selectedSize: Size) {
		size = selectedSize;
		handleReset();
		showMenu = false;
		// Start tutorial if it's never been completed
		if (browser && localStorage.getItem('tutorial-completed') !== 'true') {
			showTutorial = true;
		}
	}

	function handleContinueGame() {
		showMenu = false;
		game.resume();
	}

	$effect(() => {
		if (size !== game.size) {
			selectedCell = null;
			highlightedNumber = null;
			game.reload(size);
		}
	});

	function handleReset() {
		game.reset();
		game.time.timeElapsed = 0;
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

	function handleNextDifficulty() {
		const difficulties: Size[] = [2, 4, 6, 8, 9];
		const currentIndex = difficulties.indexOf(size);
		if (currentIndex < difficulties.length - 1) {
			size = difficulties[currentIndex + 1];
		}
		handleReset();
	}
	// Handle keyboard input
	function handleKeydown(event: KeyboardEvent) {
		const handlers: KeyboardHandlers = {
			onNumberSelect: handleNumberSelect,
			onToggleGuess: toggleGuessMode,
			onTogglePause: () => {
				if (!showMenu) game.togglePause();
			},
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

{#if showTutorial && !showMenu && !game.isPaused}
	<Tutorial onComplete={handleTutorialComplete} onSkip={handleTutorialSkip} />
{/if}

<!-- Add Menu component -->
{#if showMoved}
	<MovedWindow onLater={() => (showMoved = false)} />
{:else if showNews}
	<WhatsNew onClose={() => (showNews = false)} />
{:else if showMenu}
	<GameMenu onNewGame={handleNewGame} onContinue={handleContinueGame} />
{/if}

<GameHeader />

<RemainingNumbers {highlightedNumber} />

<!-- Add a win message with reset option -->
{#if isWon && !celebration && !showMenu}
	<WinModal
		{size}
		onReset={handleReset}
		onNextDifficulty={handleNextDifficulty}
		onShowMenu={() => {
			showMenu = true;
		}}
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
{#if game.isPaused && !isWon && !showMenu}
	<PauseModal
		onReset={handleReset}
		onNewGame={() => (showMenu = true)}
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
