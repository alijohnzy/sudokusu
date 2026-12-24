<!--
@component
A page to read. It is sent without JavaScript, so nothing in it can react to the reader.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Logo from './game/components/Logo.svelte';

	let { heading, children }: { heading: string; children: Snippet } = $props();
</script>

<svelte:head>
	<link rel="canonical" href="https://sudokusu.app{page.url.pathname}" />
</svelte:head>

<div class="min-h-screen bg-yellow-50 p-4 dark:bg-gray-900">
	<div class="mx-auto max-w-xl">
		<header class="flex items-center justify-between">
			<a href={resolve('/')}><Logo /></a>
			<a
				class="rounded-lg bg-blue-600 px-6 py-2 font-bold text-white hover:bg-blue-700"
				href={resolve('/')}
			>
				Play
			</a>
		</header>

		<main
			class="prose mt-8 max-w-none prose-gray dark:prose-invert prose-headings:font-bold prose-h1:text-3xl prose-h2:mt-8 prose-h2:text-xl prose-code:before:content-none prose-code:after:content-none"
		>
			<h1>{heading}</h1>
			{@render children()}
		</main>

		<footer
			class="mt-10 flex justify-center gap-6 border-t border-gray-300 pt-4 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400"
		>
			<a class="p-2 underline" href={resolve('/about')}>About</a>
			<a class="p-2 underline" href={resolve('/privacy')}>Privacy</a>
		</footer>
	</div>
</div>
