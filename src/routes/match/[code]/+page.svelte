<script lang="ts">
	import MatchPage from '#lib/components/game/components/MatchPage.svelte';

	let { data } = $props();
</script>

{#key data.code}
	<MatchPage account={data.account} code={data.code} />
{/key}
