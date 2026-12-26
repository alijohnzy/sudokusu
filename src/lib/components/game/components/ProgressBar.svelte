<!--
@component
How far somebody is, in a bar and in numbers.
-->
<script lang="ts">
	let {
		count,
		goal,
		unit = '',
		from
	}: {
		count: number;
		goal: number;
		unit?: string;
		/** Where the bar comes from, to show what somebody has just earned */
		from?: number;
	} = $props();
</script>

<span class="flex items-center gap-3 text-sm text-gray-600 tabular-nums dark:text-gray-400">
	<span class="h-2 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
		<!-- Moving it sideways costs a phone nothing, and keeps the end round -->
		<span
			class={[
				'block h-full rounded-full bg-blue-600 dark:bg-blue-400',
				from !== undefined && 'fills',
				!count && 'invisible'
			]}
			style:--from="{(100 * (from ?? 0)) / goal - 100}%"
			style:translate="{(100 * count) / goal - 100}%"
		></span>
	</span>
	<span>{count} of {goal} {unit}</span>
</span>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.fills {
			animation: fill 700ms 500ms var(--glide) backwards;
		}
	}
	@keyframes fill {
		from {
			translate: var(--from);
		}
	}
</style>
