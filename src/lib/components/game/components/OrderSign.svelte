<!--
@component
The sign for a new Round, because its order is a new one.
-->
<script lang="ts">
	let { label }: { label: string } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2.5"
	stroke-linecap="round"
	stroke-linejoin="round"
	role="img"
	aria-label={label}
>
	<path d="M2 6h4c6 0 6 12 12 12h3M2 18h4c6 0 6-12 12-12h3M18 3l3 3-3 3M18 15l3 3-3 3" />
</svg>
