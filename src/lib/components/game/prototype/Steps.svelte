<script lang="ts">
// Content of the Google, Nickname and Share steps. Each variant decides where it appears.
import { suggestName, type Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
let name = $state(suggestName())
let editing = $state(false)
const problem = $derived(p.nameProblem(name))
const q = $derived(p.current)
</script>

{#if p.sheet === "google"}
	<h2 class="text-lg font-bold">Continue with Google</h2>
	<p class="mt-1 text-sm text-(--p-mute)">In the real game, Google's own sign-in page opens here. The prototype skips it.</p>
	<div class="mt-4 flex gap-2">
		<button class="btn-main flex-1" onclick={() => p.fromGoogle()}>Pretend I signed in</button>
		<button class="btn-line" onclick={() => (p.sheet = null)}>Cancel</button>
	</div>
{:else if p.sheet === "nickname"}
	<h2 class="text-lg font-bold">{p.nickname ? "Change your Nickname" : "How should others see you?"}</h2>
	<p class="mt-1 text-sm text-(--p-mute)">Your Nickname is public on every Leaderboard. Your Google name and email are never shown.</p>
	{#if editing}
		<label class="mt-4 block text-sm">Nickname<input class="mt-1 w-full rounded-lg border-gray-400 bg-transparent text-lg" bind:value={name} maxlength="24" /></label>
		<p class="mt-1 min-h-5 text-sm text-red-600 dark:text-red-400" role="status">{problem}</p>
	{:else}
		<p class="mt-4 text-2xl font-bold">{name}</p>
		<div class="mt-1 flex gap-4 text-sm">
			<button class="btn-text" onclick={() => (editing = true)}>Change it</button>
			<button class="btn-text" onclick={() => (name = suggestName())}>Suggest another</button>
		</div>
	{/if}
	<div class="mt-4 flex flex-wrap gap-2">
		<button class="btn-main flex-1" disabled={!!problem} onclick={() => p.setNickname(name.trim())}>Use this name</button>
		<button class="btn-line" onclick={() => p.setNickname(null)}>Stay hidden</button>
	</div>
	<p class="mt-3 text-xs text-(--p-mute)">Hidden players still sync and keep their streak. You can switch later.</p>
{:else if p.sheet === "share"}
	<h2 class="text-lg font-bold">Share this {q.size}×{q.size} Level</h2>
	<p class="mt-1 text-sm text-(--p-mute)">
		Whoever opens the link gets the empty starting board, not your progress.{q.day === "today" ? ` Their Result counts if they finish within ${p.timeLeft}.` : ""}
	</p>
	<p class="mt-3 truncate rounded-lg border border-(--p-line) px-3 py-2 font-mono text-sm">sudokusu…/{q.size}-{q.given.slice(0, 24).join("")}…</p>
	<div class="mt-3 flex gap-2">
		<button class="btn-main flex-1" onclick={() => (p.copied = true)}>{p.copied ? "Link copied" : "Copy link"}</button>
		<button class="btn-line" onclick={() => { p.sheet = null; p.copied = false }}>Close</button>
	</div>
{/if}
