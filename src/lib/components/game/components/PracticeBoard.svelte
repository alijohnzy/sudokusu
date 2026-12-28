<!--
@component
The board of one lesson with its keys. It works like the real one, but nothing on it counts.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { BOX } from '#lib/rules/board.ts';
	import { getPlayer } from '../ts';
	import { practise, type Lesson } from '../ts/tutorial';
	import type { Glow, SudokuCell } from '../ts/types';
	import { glowAfter } from '../utils/glow';
	import { handleKeyboardInput } from '../utils/keyboardControls';
	import NumberPad from './NumberPad.svelte';
	import SudokuGrid from './SudokuGrid.svelte';

	let { lesson }: { lesson: Lesson } = $props();

	/** From one line to the next, and until they start again, in milliseconds */
	const LINE = 1100;
	const ROUND = 4 * LINE;

	const player = getPlayer();
	// Another lesson gets a board of its own
	const { size, goal, selected, hasHint, showsLines } = untrack(() => lesson);
	const game = practise(
		player,
		untrack(() => lesson)
	);
	const cells = [...game.sudoku.values()];

	let isGuess = $state(false);
	let selectedCell = $state.raw<SudokuCell | null>(selected === undefined ? null : cells[selected]);
	let highlightedNumber = $state<number | null>(showsLines ? 1 : null);
	let glow = $state.raw<Glow | null>(null);

	const isDone = $derived.by(() => {
		if (!goal) return false;
		const { isFixed, guess } = cells[goal.cell];
		return goal.marks ? goal.marks.every((number) => guess.has(number)) : isFixed;
	});
	const usedNumbers = $derived(selectedCell && game.getUsedNumbers(selectedCell));

	/** The first row, then the first column, then the first box */
	function showLines() {
		const { width, height } = BOX[size];
		const lines = [
			cells.filter(({ y }) => y === 1),
			cells.filter(({ x }) => x === 1),
			cells.filter(({ x, y }) => x <= width && y <= height)
		];
		let line = 0;
		const next = () => {
			const lit = lines[line++ % (ROUND / LINE)] ?? [];
			glow = { lit: new Map(lit.map((cell) => [cell, 0])), opened: new Map() };
		};
		next();
		const timer = setInterval(next, LINE);
		return () => clearInterval(timer);
	}
	$effect(() => {
		if (showsLines) return showLines();
	});

	function select(cell: SudokuCell) {
		if (cell.val) highlightedNumber = cell.val;
		selectedCell = cell;
	}

	const isBlocked = (number: number) =>
		!(isGuess && selectedCell?.guess.has(number)) && !!usedNumbers?.has(number);

	function press(number: number) {
		if (!selectedCell || selectedCell.isFixed || isBlocked(number)) return;
		const { x, y, guess } = selectedCell;
		if (isGuess) {
			if (!guess.delete(number) && number) guess.add(number);
		} else {
			const solved = game.enterNumber(game.cellID(x, y), number);
			if (solved.some(({ finished }) => finished.length)) glow = glowAfter(solved);
		}
		highlightedNumber = number || null;
	}

	const toggleGuess = () => (isGuess = !isGuess);
	const onKeydown = (event: KeyboardEvent) =>
		handleKeyboardInput(
			event,
			{
				onNumberSelect: press,
				onToggleGuess: toggleGuess,
				onTogglePause: () => {},
				onMoveCursor: (x, y) => {
					const cell =
						selectedCell && game.sudoku.get(game.cellID(selectedCell.x + x, selectedCell.y + y));
					if (cell) select(cell);
				}
			},
			false,
			size
		);
</script>

<p
	class="mt-3 grid min-h-13 place-content-center rounded-lg px-3 py-1.5 text-sm font-bold text-balance
		{isDone ? 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100' : ''}"
	role="status"
>
	{isDone ? lesson.done : lesson.task}
</p>
<div
	class="-mx-2 mt-2 rounded-lg p-2 transition-colors duration-500 {isGuess
		? 'bg-green-100 dark:bg-[#0d2413]'
		: ''}"
>
	<div class="mx-auto max-w-60">
		<div class="mx-auto short:max-w-44">
			<SudokuGrid
				{size}
				{cells}
				symbols={null}
				isPaused={false}
				isComplete={!showsLines && game.isPuzzleComplete()}
				{isGuess}
				{selectedCell}
				{highlightedNumber}
				{glow}
				hint={hasHint && !isDone ? game.certainCell : null}
				{onKeydown}
				onCellClick={select}
				onToggleGuess={toggleGuess}
			/>
		</div>
		<!-- Without a task they only keep the place of the next ones -->
		<div class:invisible={!lesson.task}>
			<NumberPad
				symbols={null}
				{size}
				isSmall
				{isGuess}
				{highlightedNumber}
				marks={selectedCell?.val ? null : selectedCell?.guess}
				isNumberDisabled={isBlocked}
				onNumberSelect={press}
				onToggleGuess={toggleGuess}
			/>
		</div>
	</div>
</div>
