<script lang="ts">
import type { Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
</script>

{#if p.signedIn}
	<dl class="divide-y divide-(--p-line) rounded-xl border border-(--p-line) bg-(--p-card) px-4 text-sm">
		<div class="flex items-center justify-between gap-3 py-3">
			<dt class="text-(--p-mute)">Nickname</dt>
			<dd class="flex items-center gap-3 font-bold">{p.nickname ?? "Hidden"}<button class="btn-text font-normal" onclick={() => (p.sheet = "nickname")}>{p.nickname ? "Change or hide" : "Pick one"}</button></dd>
		</div>
		<div class="flex justify-between gap-3 py-3"><dt class="text-(--p-mute)">Sync</dt><dd class={p.online ? "" : "text-red-600 dark:text-red-400"}>{p.syncText}</dd></div>
		<div class="flex justify-between gap-3 py-3"><dt class="text-(--p-mute)">Daily streak</dt><dd>{p.streak} days, longest {p.longest}</dd></div>
		<div class="flex justify-between gap-3 py-3"><dt class="text-(--p-mute)">Google account</dt><dd><button class="btn-text" onclick={() => p.signOut()}>Sign out</button></dd></div>
	</dl>
{:else}
	<div class="rounded-xl border border-(--p-line) bg-(--p-card) p-4">
		<h2 class="font-bold">Playing without an account</h2>
		<p class="mt-1 text-sm text-(--p-mute)">Everything works, and stays on this device. Sign in to appear on Leaderboards, keep a streak and play on several devices.</p>
		<button class="btn-main mt-4 w-full" onclick={() => p.signIn()}>Sign in with Google</button>
	</div>
{/if}
