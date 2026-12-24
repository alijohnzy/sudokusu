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

	import { handleKeyboardInput, type KeyboardHandlers } from './utils/keyboardControls';
	import type { Size } from '#lib/rules/board.ts';
	import { SvelteSet } from 'svelte/reactivity';

	let isWon = $state(false);
	let showMenu = $state(true);
	let {
		size = $bindable(),
		darkMode = $bindable(false),
		isGuess = $bindable(false)
	}: { size: Size; darkMode?: boolean; isGuess?: boolean } = $props();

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
	let selectedCell: SudokuCell = $state({
		x: 0,
		y: 0,
		guess: new SvelteSet([]),
		val: 0,
		isFixed: false,
		isValid: false,
		solution: 0
	});
	let usedNumbersInBox = $derived(
		selectedCell.x !== 0
			? game.getUsedNumbersInBox(selectedCell.x, selectedCell.y)
			: new Set<number>()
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
			selectedCell.x = 0;
			highlightedNumber = null;
			game.reload(size);
		}
	});

	function handleReset() {
		game.reset();
		game.time.timeElapsed = 0;
		selectedCell = {
			x: 0,
			y: 0,
			guess: new SvelteSet([]),
			val: 0,
			isFixed: false,
			isValid: false,
			solution: 0
		};
		highlightedNumber = null;
		isWon = false;
		game.resume();
	}

	$effect(() => {
		if (browser) {
			const savedPreference = localStorage.getItem('sudoku-dark-mode');
			if (savedPreference !== null) {
				darkMode = savedPreference === 'true';
			} else if (typeof window !== 'undefined') {
				darkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
			}
		}
	});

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
				if (!isWon && !showMenu) game.togglePause();
			},
			onMoveCursor: (moveX, moveY) => {
				if (!selectedCell || selectedCell.x === 0) return;

				const x = selectedCell.x;
				const y = selectedCell.y;

				const newCell = game.sudoku.get(game.cellID(x + moveX, y + moveY));

				if (newCell) {
					handleCellClick(newCell);
				}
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
		selectedCell = {
			x: cell.x,
			y: cell.y,
			guess: cell.guess,
			val: cell.val,
			isFixed: cell.isFixed,
			isValid: cell.isValid,
			solution: cell.solution
		};
	}

	function handleNumberSelect(num: number) {
		if (game.isPaused) return;
		game.updateInteraction();

		if (!selectedCell || selectedCell.x === 0) return;

		// If selected cell is fixed, don't modify it
		if (selectedCell.isFixed) return;

		const id = game.cellID(selectedCell.x, selectedCell.y);
		const cell = game.sudoku.get(id);

		if (cell) {
			if (isGuess) {
				if (cell.guess?.has(num)) cell.guess.delete(num);
				else cell.guess?.add(num);
			} else {
				game.enterNumber(id, num);

				// Force a reactive update by accessing selectedCell
				selectedCell = {
					...selectedCell,
					val: cell.val,
					isFixed: cell.isFixed,
					isValid: cell.isValid
				};
			}
		}

		highlightedNumber = num || null;
		// Check completion after state updates
		const isComplete = game.checkAndHandleCompletion();
		if (isComplete) {
			selectedCell = {
				x: 0,
				y: 0,
				guess: new SvelteSet([]),
				val: 0,
				isFixed: false,
				isValid: false,
				solution: 0
			};
			highlightedNumber = null;
			isWon = true;
		}

		game.saveGame();
	}

	function isNumberDisabled(num: number): boolean {
		if (game.isPaused || selectedCell.x === 0) return false;
		return usedNumbersInBox.has(num);
	}
</script>

<svelte:document
	onvisibilitychange={() => {
		if (document.hidden) game.pause();
	}}
/>

{#if showTutorial && !showMenu && !game.isPaused}
	<Tutorial onComplete={handleTutorialComplete} onSkip={handleTutorialSkip} />
{/if}

<!-- Add Menu component -->
{#if showMenu}
	<GameMenu onNewGame={handleNewGame} onContinue={handleContinueGame} />
{/if}

<GameHeader />

<RemainingNumbers {highlightedNumber} />

<!-- Add a win message with reset option -->
{#if isWon && !showMenu}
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
	bind:selectedCell
	{highlightedNumber}
	onKeydown={handleKeydown}
	onCellClick={handleCellClick}
	onToggleGuess={toggleGuessMode}
/>

<!-- Pause Overlay -->
{#if game.isPaused && !isWon && !showMenu}
	<PauseModal
		bind:darkMode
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
