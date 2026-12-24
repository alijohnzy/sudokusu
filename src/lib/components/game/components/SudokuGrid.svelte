<script lang="ts">
	import { getSudokusuContent, type SudokuCell } from '../ts';

	let {
		isGuess = $bindable(false),
		selectedCell = $bindable(null),
		highlightedNumber = null,
		onKeydown,
		onCellClick,
		onToggleGuess
	}: {
		isGuess: boolean;
		selectedCell: SudokuCell | null;
		highlightedNumber: number | null;
		onKeydown: (event: KeyboardEvent) => void;
		onCellClick: (cell: SudokuCell) => void;
		onToggleGuess: () => void;
	} = $props();

	const game = getSudokusuContent();
	// Nobody gets to think while the clock is stopped
	const isHidden = $derived(game.isPaused && !game.isPuzzleComplete());

	function getCellClasses(cell: SudokuCell): string {
		const baseClasses = [
			'aspect-square',
			'w-full',
			'text-center',
			'text-lg',
			'font-bold',
			'border',
			'border-gray-300 dark:border-gray-600',
			'focus:outline-none'
		];

		const borderClasses = [
			game.getBoxBorders(cell.x, cell.y).thickRight
				? 'border-r-2 border-r-black dark:border-r-yellow-800'
				: '',
			game.getBoxBorders(cell.x, cell.y).thickBottom
				? 'border-b-2 border-b-black dark:border-b-yellow-800'
				: ''
		];

		if (selectedCell && selectedCell.x === cell.x && selectedCell.y === cell.y) {
			baseClasses.push(
				isGuess
					? 'ring-2 ring-green-500 dark:ring-green-400 z-10'
					: 'ring-2 ring-blue-500 dark:ring-blue-400 z-10'
			);
		}

		const textColor =
			cell.val !== 0 && !cell.isValid
				? 'text-red-500'
				: cell.guess?.size > 0
					? 'text-green-600 dark:text-green-400'
					: 'dark:text-white';

		return [...baseClasses, ...borderClasses, textColor, getBackground(cell)]
			.filter(Boolean)
			.join(' ');
	}

	/** Only one background per cell: with two, the order of the style sheet picks the winner. */
	function getBackground(cell: SudokuCell): string {
		if (isHidden) return 'bg-white dark:bg-gray-800';
		if (game.isPuzzleComplete()) return 'bg-green-100 dark:bg-green-900';
		if (cell.val && cell.val === highlightedNumber) return 'bg-yellow-100 dark:bg-yellow-900';
		if (selectedCell && game.isSameBox(cell, selectedCell)) {
			return cell.isFixed ? 'bg-[#d9e2ee] dark:bg-[#3a4a68]' : 'bg-[#edf5ff] dark:bg-[#223150]';
		}
		return cell.isFixed ? 'bg-gray-200 dark:bg-gray-700' : 'bg-white dark:bg-gray-800';
	}
</script>

<div
	class="relative mx-auto grid gap-0 rounded-md border border-gray-500 dark:border-gray-600 {isGuess
		? 'border-green-500 dark:border-green-600'
		: ''}"
	style:grid-template-columns={`repeat(${game.size}, minmax(0, 1fr))`}
	style:max-width="500px"
	onkeydown={onKeydown}
	onclick={(event) => event.currentTarget.focus({ preventScroll: true })}
	role="button"
	tabindex="0"
>
	{#each game.sudoku.values() as cell (cell)}
		<div
			data-cell={`${cell.x}-${cell.y}`}
			data-empty={cell.val === 0 || undefined}
			class="relative {getCellClasses(cell)}"
		>
			<input
				readonly
				value={isHidden ? '' : cell.val || ''}
				data-fixed={cell.isFixed}
				class={getCellClasses(cell)}
				ondblclick={onToggleGuess}
				onclick={() => onCellClick(cell)}
			/>
			{#if cell.guess.size > 0 && !cell.val && !isHidden}
				<div
					class="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 p-0.5 text-xs"
				>
					{#each Array.from({ length: 9 }, (_, i) => i + 1) as num (num)}
						<div class="flex items-center justify-center">
							{#if cell.guess.has(num)}
								<span class="text-green-600 opacity-70 dark:text-green-400">{num}</span>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	div[tabindex='0'] {
		transition: all 0.1s ease-in-out;
	}

	input {
		transition: all 0.1s ease-in-out;
	}
</style>
