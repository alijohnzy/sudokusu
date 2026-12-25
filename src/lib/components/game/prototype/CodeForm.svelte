<!-- Six characters. A pasted link works too, and the last character opens the Match. -->
<script lang="ts">
	import { world } from './world.svelte.ts';

	let code = $state('');
	let isUnknown = $state(false);

	function check() {
		const text = code.includes('/') ? code.replace(/.*\//, '') : code;
		code = text
			.toUpperCase()
			.replace(/[^A-Z0-9]/g, '')
			.slice(0, 6);
		isUnknown = code.length === 6 && !world.enter(code);
	}
</script>

<input
	class="mt-2 w-full rounded-lg text-center text-2xl font-bold tracking-[0.3em] uppercase placeholder:text-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:placeholder:text-gray-500"
	aria-label="Code"
	aria-describedby="code-help"
	placeholder="K7RM4P"
	autocomplete="off"
	autocapitalize="characters"
	spellcheck="false"
	bind:value={code}
	oninput={check}
/>
<p
	id="code-help"
	class="mt-2 text-sm {isUnknown
		? 'font-bold text-red-600 dark:text-red-400'
		: 'text-gray-600 dark:text-gray-400'}"
	role="status"
>
	{isUnknown
		? 'There is no Match with this code.'
		: 'The 6 characters from the player who made the Match.'}
</p>
