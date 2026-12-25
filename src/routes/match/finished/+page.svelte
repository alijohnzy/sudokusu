<script lang="ts">
	import FinishedMatches from '#lib/components/game/components/FinishedMatches.svelte';

	let { data } = $props();
</script>

<FinishedMatches account={data.account} />
