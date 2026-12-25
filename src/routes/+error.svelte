<!--
@component
Also opens for good links that are newer than the game saved on a device without a connection.
-->
<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import MessagePage from '#lib/components/game/components/MessagePage.svelte';

	const text = $derived.by(() => {
		if (page.status === 404) {
			return browser && !navigator.onLine
				? 'This link may need a newer version. Connect to the internet and open it again.'
				: 'This page does not exist';
		}
		return page.status < 500 && page.error ? page.error.message : 'Something went wrong';
	});
</script>

<MessagePage {text} />
