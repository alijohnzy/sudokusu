<!--
@component
How the game works, in short lessons with a board to try each thing. It has nothing to do with the game
that the player has open, which waits until this closes.
-->
<script lang="ts">
	import { LESSONS } from '../ts/tutorial';
	import BottomBar from './BottomBar.svelte';
	import Dialog from './Dialog.svelte';
	import PracticeBoard from './PracticeBoard.svelte';

	let { onClose }: { onClose: () => void } = $props();

	let at = $state(0);
	const lesson = $derived(LESSONS[at]);
	const isLast = $derived(at === LESSONS.length - 1);

	function close() {
		localStorage.setItem('tutorial-completed', 'true');
		onClose();
	}
</script>

<Dialog label="How to play">
	<div class="flex items-center justify-between gap-4">
		<p class="flex gap-1.5" role="img" aria-label="Lesson {at + 1} of {LESSONS.length}">
			{#each LESSONS as { title }, i (title)}
				<span class="size-2 rounded-full {i <= at ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}"
				></span>
			{/each}
		</p>
		<button
			class="-my-2 -mr-2 p-2 text-sm text-gray-600 underline dark:text-gray-400"
			onclick={close}
		>
			Skip
		</button>
	</div>
	<!-- As high as the longest lesson, so that the buttons stay in the same place -->
	<div class="mt-3 min-h-28">
		<h2 class="text-xl font-bold">{lesson.title}</h2>
		<p class="mt-1 text-sm text-balance text-gray-600 dark:text-gray-300">{lesson.text}</p>
	</div>
	{#key at}<PracticeBoard {lesson} />{/key}
	<BottomBar isInWindow>
		<div class="grid grid-cols-2 gap-3">
			<button
				class="rounded-lg border border-gray-300 bg-white py-3 dark:border-gray-600 dark:bg-gray-700"
				class:invisible={!at}
				onclick={() => at--}
			>
				Back
			</button>
			<button
				class="rounded-lg bg-blue-600 py-3 font-bold text-white hover:bg-blue-700"
				onclick={() => (isLast ? close() : at++)}
			>
				{isLast ? 'Done' : 'Next'}
			</button>
		</div>
	</BottomBar>
</Dialog>
