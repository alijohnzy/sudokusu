<script lang="ts">
	import { localDayOf } from '#lib/rules/daily.ts';
	import { isHatTime } from '#lib/rules/holidays.ts';
	import Sign from './Sign.svelte';

	const hasHat = isHatTime(localDayOf(Date.now()));
</script>

<span class="text-3xl font-bold" role="img" aria-label="SudokuSu">
	<span class="relative text-[#38b6ff]">
		Su{#if hasHat}
			<span class="absolute -top-4 left-0.5 scale-y-80 -rotate-5 [--sign-size:2rem]" data-hat>
				<Sign number={1} symbols="christmas-C" />
			</span>
		{/if}
	</span><span class="text-[#ff5757]">do</span><span class="text-[#22b8c0] dark:text-[#5ce1e6]">
		ku
	</span><span class="text-[#38b6ff]">Su</span>
</span>
