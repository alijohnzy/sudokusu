<!--
@component
How an iPhone or iPad gets notifications. Apple allows them only for a game on the Home Screen, and there
the player has to sign in again.
-->
<script lang="ts">
	import Dialog from './Dialog.svelte';

	let { onClose }: { onClose: () => void } = $props();
</script>

<Dialog label="Notifications on iPhone and iPad">
	<h2 class="text-xl font-bold">Notifications on iPhone and iPad</h2>
	<p class="mt-2">They need SudokuSu on your Home Screen.</p>
	<ol class="mt-4 list-decimal space-y-2 pl-6 text-left">
		<li>Tap Share, then "Add to Home Screen".</li>
		<li>
			Open SudokuSu from there and sign in with the same Google account. Your Matches are already
			there.
		</li>
		<li>Turn on notifications under "Matches".</li>
	</ol>
	<p class="mt-4 text-sm text-gray-600 dark:text-gray-400">
		An unfinished normal game stays here in the browser.
	</p>
	<button
		class="mt-6 w-full rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
		onclick={onClose}
	>
		Close
	</button>
</Dialog>
