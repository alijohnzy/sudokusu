<!--
@component
Snow behind a page without a board, in December and January.
-->
<script lang="ts">
	import { effects } from '../utils/effects.svelte.ts';
	import Weather from './Weather.svelte';
</script>

{#if effects.isSnowTime}<Weather symbols="christmas" height={0.5} />{/if}
