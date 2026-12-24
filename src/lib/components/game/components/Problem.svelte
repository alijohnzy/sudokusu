<!--
@component
Says what went wrong, or nothing at all.
-->
<script lang="ts">
	let { text }: { text: string | null } = $props();
</script>

{#if text}
	<p
		role="alert"
		class="mt-4 rounded-lg bg-red-100 p-3 text-red-900 dark:bg-red-900 dark:text-red-100"
	>
		{text}
	</p>
{/if}
