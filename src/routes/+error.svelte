<!--
@component
Also opens for good links that are newer than the game saved on a device without a connection.
-->
<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const text = $derived.by(() => {
		if (page.status === 404) {
			return browser && !navigator.onLine
				? 'This link may need a newer version. Connect to the internet and open it again.'
				: 'This page does not exist';
		}
		return page.status < 500 && page.error ? page.error.message : 'Something went wrong';
	});
</script>

<main
	class="flex min-h-screen flex-col items-center justify-center gap-4 bg-yellow-50 p-4 text-center dark:bg-gray-900 dark:text-white"
>
	<h1 class="text-2xl font-bold">
		{text}
	</h1>
	<a class="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700" href={resolve('/')}>
		Home
	</a>
</main>
