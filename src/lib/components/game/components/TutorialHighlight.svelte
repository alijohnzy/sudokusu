<script lang="ts">
	let {
		type,
		target
	}: {
		type: 'cell' | 'number' | 'button' | 'area';
		target: string | number;
	} = $props();

	function getHighlightPosition() {
		if (!target) return null;

		let element: HTMLElement | null = null;
		switch (type) {
			case 'number':
				// Target number pad button
				element = document.querySelector(`[data-numpad="${target}"]`);
				break;
			case 'button':
				// Target specific button like guess mode
				element = document.querySelector(`[data-tutorial="${target}"]`);
				break;
			case 'cell':
				// Target specific cell or the first empty cell
				element = document.querySelector(
					target === 'empty' ? '[data-cell][data-empty]' : `[data-cell="${target}"]`
				);
				break;
			case 'area':
				// Target larger areas like the grid or number pad
				element = document.querySelector(`[data-area="${target}"]`);
				break;
		}

		if (!element) return null;

		const rect = element.getBoundingClientRect();
		return {
			top: rect.top + scrollY,
			left: rect.left + scrollX,
			width: rect.width,
			height: rect.height
		};
	}

	let position = $derived(getHighlightPosition());
</script>

{#if position}
	<div
		class="pointer-events-none absolute z-[95] motion-safe:transition-all motion-safe:duration-300"
		style="top: {position.top}px; left: {position.left}px; width: {position.width}px; height: {position.height}px;"
	>
		<div
			data-highlight
			class="absolute inset-0 rounded-lg border-2 border-yellow-400 motion-safe:animate-pulse dark:border-yellow-500"
		></div>
		<div class="absolute inset-0 rounded-lg bg-yellow-400/20 dark:bg-yellow-500/20"></div>
	</div>
{/if}
