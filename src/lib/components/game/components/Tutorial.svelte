<script lang="ts">
	import { TUTORIAL_STEPS } from '../ts/tutorial';
	// import { getSudokusuContent } from "../ts"
	import TutorialHighlight from './TutorialHighlight.svelte';
	let { onComplete, onSkip }: { onComplete: () => void; onSkip: () => void } = $props();

	// const game = getSudokusuContent()
	let currentStep = $state(0);

	// const stepGroups = [
	//     { title: "Basics", steps: [0, 1, 2] },
	//     { title: "Numbers", steps: [3, 4] },
	//     { title: "Advanced", steps: [5, 6, 7] }
	// ];

	// function getCurrentGroup() {
	//     return stepGroups.find(group =>
	//         group.steps.includes(currentStep)
	//     );
	// }

	function handleNext() {
		if (currentStep < TUTORIAL_STEPS.length - 1) {
			currentStep++;
		} else {
			onComplete();
		}
	}
</script>

<!-- Highlight current element -->
{#if TUTORIAL_STEPS[currentStep].highlight}
	<TutorialHighlight
		type={TUTORIAL_STEPS[currentStep].highlight!.type}
		target={TUTORIAL_STEPS[currentStep].highlight!.target}
	/>
{/if}

<!-- Tutorial Box -->
<div class="fixed bottom-1 left-1/2 z-[100] w-[70%] max-w-sm -translate-x-1/2">
	<div
		class="transform rounded-lg border border-gray-200
                bg-white p-4 shadow-xl transition-all
                duration-300 dark:border-gray-600 dark:bg-gray-800"
	>
		<!-- Progress bar -->
		<div class="absolute -top-2 right-0 left-0 flex justify-center">
			<div class="h-1 w-32 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
				<div
					class="h-full bg-blue-500 transition-all duration-300"
					style="width: {((currentStep + 1) / TUTORIAL_STEPS.length) * 100}%"
				></div>
			</div>
		</div>

		<div class="mb-3 flex items-start justify-between">
			<h3 class="text-base font-bold dark:text-white">
				{TUTORIAL_STEPS[currentStep].title}
			</h3>
			<button
				class="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
				onclick={onSkip}
			>
				Skip
			</button>
		</div>

		<p class="mb-3 text-sm text-gray-600 dark:text-gray-300">
			{TUTORIAL_STEPS[currentStep].message}
		</p>

		<div class="flex items-center justify-end gap-2">
			{#if currentStep > 0}
				<button
					class="rounded px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
					onclick={() => currentStep--}
				>
					Back
				</button>
			{/if}
			<button
				class="rounded bg-blue-500 px-3 py-1.5 text-sm text-white hover:bg-blue-600"
				onclick={handleNext}
			>
				{currentStep === TUTORIAL_STEPS.length - 1 ? 'Finish' : 'Next'}
			</button>
		</div>
	</div>
</div>
