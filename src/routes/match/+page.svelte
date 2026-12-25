<script lang="ts">
	import MatchesPage from '#lib/components/game/components/MatchesPage.svelte';

	let { data } = $props();
</script>

<MatchesPage account={data.account} />
