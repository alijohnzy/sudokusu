<!-- A player: their colour and the first letters of their name. You are a square, as in a running Match. -->
<script lang="ts">
	import { ME, type Person } from './world.svelte.ts';

	let { person, size = 28 }: { person: Person; size?: number } = $props();

	const letters = $derived.by(() => {
		const words = person.name.split(/[ _-]+/);
		return words.length > 1 && /\p{L}/u.test(words[1])
			? words[0][0] + words[1][0].toUpperCase()
			: person.name.slice(0, 2);
	});
</script>

<span
	class="inline-grid flex-none place-items-center font-extrabold text-white dark:text-gray-900"
	style="width:{size}px;height:{size}px;font-size:{size *
		0.42}px;background:var(--p{person.colour});border-radius:{person.name === ME ? '28%' : '50%'}"
	aria-hidden="true"
>
	{person.name === ME ? 'You'.slice(0, size > 24 ? 3 : 1) : letters}
</span>
