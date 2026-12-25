<!--
@component
Somebody wants to play again. "Join" leads to the next Match, and "No thanks" ends the question.
-->
<script lang="ts">
	import { nameOf } from '../utils/matchWords.ts';

	let {
		by,
		isBusy,
		onJoin,
		onRefuse
	}: {
		/** Null for a hidden player */
		by: string | null;
		isBusy: boolean;
		onJoin: () => void;
		onRefuse: () => void;
	} = $props();

	const button = 'rounded-lg px-6 py-3 disabled:opacity-60';
</script>

<p class="font-bold wrap-anywhere">
	{nameOf({ nickname: by, isDeleted: false })} wants to play again
</p>
<div class="mt-3 grid grid-cols-2 gap-3">
	<button
		class="{button} bg-blue-600 font-bold text-white hover:bg-blue-700"
		disabled={isBusy}
		onclick={onJoin}
	>
		Join
	</button>
	<button
		class="{button} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800"
		disabled={isBusy}
		onclick={onRefuse}
	>
		No thanks
	</button>
</div>
