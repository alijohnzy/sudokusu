<script lang="ts">
// A: Home page. A real start page; a Level opens on its Leaderboard first; steps appear as dialogs.
import Account from "./Account.svelte"
import Board from "./Board.svelte"
import Icon from "./Icon.svelte"
import ListTable from "./ListTable.svelte"
import Pad from "./Pad.svelte"
import Stars from "./Stars.svelte"
import Steps from "./Steps.svelte"
import { clock, LEVEL_COLUMNS, ordinal, SIZES, starsFor, type Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const q = $derived(p.current)
const nums = $derived(p.numbers(q))
let modeId = $state("classic")
let listId = $state("now")
const mode = $derived(p.modes.find((m) => m.id === modeId) ?? p.modes[0])
const list = $derived(mode.lists.find((l) => l.id === listId) ?? mode.lists[0])
const next = $derived(p.today.find((t) => !t.result && t.id !== q.id))
</script>

{#snippet top(title: string)}
	<header class="flex items-center gap-2 py-3">
		<button class="btn-icon" aria-label="Home" onclick={() => p.go("home")}><Icon name="back" /></button>
		<h1 class="flex-1 text-lg font-bold">{title}</h1>
		{#if p.view === "level" || p.view === "win"}<button class="btn-icon" aria-label="Share" onclick={() => (p.sheet = "share")}><Icon name="share" /></button>{/if}
	</header>
{/snippet}

<div class="mx-auto w-full max-w-3xl px-4 pb-8">
	{#if p.view === "home" || p.view === "new"}
		<header class="flex items-center justify-between py-4">
			<h1 class="text-2xl font-bold"><span class="text-[#38b6ff]">Su</span><span class="text-[#ff5757]">do</span><span class="text-[#22b8c0]">ku</span><span class="text-[#38b6ff]">Su</span></h1>
			{#if p.signedIn}
				<button class="text-right text-sm" onclick={() => p.go("account")}><span class="block font-bold">{p.nickname ?? "Hidden"}</span><span class="block text-xs {p.online ? 'text-(--p-mute)' : 'text-red-600 dark:text-red-400'}">{p.syncText}</span></button>
			{:else}
				<button class="btn-line" onclick={() => p.signIn()}>Sign in</button>
			{/if}
		</header>

		<section>
			<div class="flex items-baseline justify-between"><h2 class="text-lg font-bold">Today's Levels</h2><span class="text-sm text-(--p-mute)">{p.timeLeft} left</span></div>
			<p class="text-sm text-(--p-mute)">{p.signedIn ? `${p.streak}-day streak. ${p.today.some((t) => t.result) ? "Safe for today." : "Finish any one to keep it."}` : "The same four boards for everyone. New ones every day."}</p>
			<div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
				{#each p.today as t (t.id)}
					{@const n = p.numbers(t)!}
					<button class="card flex flex-col p-3 text-left" onclick={() => p.open(t.id, t.state === "paused" ? "play" : "level")}>
						<span class="flex items-start justify-between"><span class="text-2xl font-bold">{t.size}×{t.size}</span>{#if t.result}<Stars n={t.result.stars} class="pt-1 text-sm" />{/if}</span>
						<span class="text-sm {t.result ? '' : 'font-bold text-blue-600 dark:text-blue-400'}">{t.result ? `${p.status(t)}${p.visible ? `, ${ordinal(p.place(t))}` : ""}` : t.state === "paused" ? p.status(t) : "Play"}</span>
						<span class="mt-3 text-xs leading-5 text-(--p-mute)">{n.finished} finished, {n.perfect} perfect<br />Fastest {clock(n.fastest)}<br />Average {clock(n.average, false)}</span>
					</button>
				{/each}
			</div>
			<div class="mt-3 flex items-center gap-2 text-sm">
				<span class="text-(--p-mute)">Yesterday</span>
				{#each p.yesterday as t (t.id)}
					<button class="card flex-1 px-1 py-2 text-center text-xs" onclick={() => p.open(t.id)}><b>{t.size}×{t.size}</b><br />{t.result && p.visible ? ordinal(p.place(t)) : "Results"}</button>
				{/each}
			</div>
		</section>

		{#if p.unfinished.filter((u) => u.day !== "today").length}
			<section class="mt-7">
				<h2 class="text-lg font-bold">Continue</h2>
				{#each p.unfinished.filter((u) => u.day !== "today") as u (u.id)}
					<button class="card mt-2 flex w-full justify-between p-3 text-left" onclick={() => p.open(u.id, "play")}><b>{p.title(u)}</b><span class="text-(--p-mute)">{p.status(u)}</span></button>
				{/each}
			</section>
		{/if}

		<section class="mt-7">
			<h2 class="text-lg font-bold">New game</h2>
			<p class="text-sm text-(--p-mute)">A fresh board, just for you. Share it any time.</p>
			<div class="mt-2 grid grid-cols-4 gap-2">{#each SIZES as s (s)}<button class="btn-main" onclick={() => p.newGame(s)}>{s}×{s}</button>{/each}</div>
		</section>

		<section class="mt-7">
			<div class="flex items-baseline justify-between"><h2 class="text-lg font-bold">Monthly Ranking</h2><button class="btn-text text-sm" onclick={() => p.go("ranking")}>See all</button></div>
			<div class="card mt-2 overflow-hidden"><ListTable columns={p.modes[0].lists[0].columns} rows={p.monthRows("now")} top={3} /></div>
		</section>
	{:else if p.view === "level"}
		{@render top(p.title(q))}
		<p class="text-sm text-(--p-mute)">
			{#if q.day === "yesterday"}This Leaderboard is closed. You can still play the board for fun.
			{:else if q.day === "today"}Counts for the Monthly Ranking for another {p.timeLeft}.
			{:else if nums}{nums.finished} players finished this Level.{:else}Nobody else has finished this Level yet.{/if}
		</p>
		{#if q.result}
			<div class="card mt-3 flex items-center justify-between p-3"><span><b class="block">Your Result</b><span class="text-sm text-(--p-mute)">This one counts, for good</span></span><span class="text-right"><Stars n={q.result.stars} /><b class="block tabular-nums">{clock(q.result.time)}</b></span></div>
		{/if}
		<div class="card mt-3 overflow-hidden"><ListTable columns={LEVEL_COLUMNS} rows={p.level(q)} top={8} /></div>
		<div class="sticky bottom-0 -mx-4 bg-(--p-page) px-4 pt-3 pb-2">
			{#if q.result || q.day === "yesterday"}
				<button class="btn-line w-full py-3" onclick={() => p.replay()}>{q.result ? "Replay for fun" : "Play for fun"}</button>
				<p class="mt-1 text-center text-xs text-(--p-mute)">Does not change the Leaderboard or your statistics.</p>
			{:else}
				<button class="btn-main w-full py-3 text-lg" onclick={() => p.start()}>{q.state === "paused" ? "Continue" : "Start"}</button>
				<p class="mt-1 text-center text-xs text-(--p-mute)">Your first finish is the one that counts. You can pause, but not start over.</p>
			{/if}
		</div>
	{:else if p.view === "play"}
		<header class="flex items-center justify-between py-3">
			<button class="btn-icon" aria-label="Home" onclick={() => p.go("home")}><Icon name="back" /></button>
			<div class="text-center"><b>{p.title(q)}</b>{#if q.replay}<span class="ml-2 rounded bg-violet-600 px-2 py-0.5 text-xs text-white">Replay</span>{/if}<br /><span class="tabular-nums">{clock(q.ms / 1000)}</span> <Stars n={starsFor(q.mistakes)} class="ml-2 text-sm" /></div>
			<button class="btn-icon" aria-label="Pause" onclick={() => p.pause()}><Icon name="pause" /></button>
		</header>
		{#snippet cover()}
			<div class="w-full max-w-64">
				<p class="text-lg font-bold">Paused at {clock(q.ms / 1000, false)}</p>
				<p class="mb-4 text-sm text-(--p-mute)">The board is hidden while the clock is stopped.</p>
				<button class="btn-main w-full" onclick={() => p.start()}>Resume</button>
				<div class="mt-2 grid grid-cols-2 gap-2"><button class="btn-line" onclick={() => (p.sheet = "share")}>Share</button><button class="btn-line" onclick={() => p.go("home")}>Home</button></div>
			</div>
		{/snippet}
		<Board {p} cover={q.state === "running" ? undefined : cover} />
		<div class={q.state === "running" ? "" : "invisible"}><Pad {p} /></div>
	{:else if p.view === "win"}
		{@render top(p.title(q))}
		<div class="py-3 text-center">
			{#if q.replay}
				<p class="text-sm font-bold text-violet-600 dark:text-violet-400">Replay, just for fun</p>
				<p class="text-4xl font-bold tabular-nums">{clock(q.replayTime ?? 0)}</p>
				{#if q.result}<p class="text-(--p-mute)">Your Result stays {clock(q.result.time)}</p>{/if}
			{:else if q.result}
				<Stars n={q.result.stars} class="text-4xl" />
				<p class="text-4xl font-bold tabular-nums">{clock(q.result.time)}</p>
				<p class="text-(--p-mute)">{q.result.mistakes || "No"} Mistake{q.result.mistakes === 1 ? "" : "s"}{p.numbers(q) ? `, ${p.visible ? "" : "would be "}${ordinal(p.place(q))} on the Leaderboard` : ""}</p>
			{/if}
		</div>
		{#if !p.signedIn}
			<div class="card mb-3 flex items-center justify-between gap-3 p-3"><span class="text-sm">Sign in to take your place{q.day === "today" ? ` within ${p.timeLeft}` : ""}.</span><button class="btn-main shrink-0" onclick={() => p.signIn()}>Sign in</button></div>
		{:else if !p.online}
			<p class="card mb-3 p-3 text-sm">You are offline. Connect within {p.timeLeft} for this Result to count.</p>
		{/if}
		{#if p.numbers(q)}<div class="card overflow-hidden"><ListTable columns={LEVEL_COLUMNS} rows={p.level(q)} top={5} /></div>{/if}
		<div class="mt-4 grid gap-2 sm:grid-cols-2">
			<button class="btn-main" onclick={() => (p.sheet = "share")}>Challenge a friend</button>
			{#if next}<button class="btn-line" onclick={() => p.open(next.id, next.state === "paused" ? "play" : "level")}>Next: today's {next.size}×{next.size}</button>{/if}
			<button class="btn-line" onclick={() => p.go("home")}>Home</button>
		</div>
	{:else if p.view === "ranking"}
		{@render top("Monthly Ranking")}
		{#if p.modes.length > 1}<div class="mb-3 flex gap-2">{#each p.modes as m (m.id)}<button class={m.id === mode.id ? "btn-main" : "btn-line"} onclick={() => (modeId = m.id)}>{m.name}</button>{/each}</div>{/if}
		<div class="flex gap-4 border-b border-(--p-line)">{#each mode.lists as l (l.id)}<button class="-mb-px border-b-2 px-1 py-2 {l.id === list.id ? 'border-blue-500 font-bold' : 'border-transparent text-(--p-mute)'}" onclick={() => (listId = l.id)}>{l.title}</button>{/each}</div>
		<p class="py-3 text-sm text-(--p-mute)">{list.note}</p>
		<div class="card overflow-hidden"><ListTable columns={list.columns} rows={list.rows(p)} /></div>
	{:else if p.view === "account"}
		{@render top("Account")}
		<Account {p} />
	{/if}
</div>

{#if p.sheet}
	<div class="fixed inset-x-0 top-0 bottom-13 z-40 grid grid-cols-[minmax(0,28rem)] place-content-center bg-black/50 p-4"><div role="dialog" aria-modal="true" class="w-full max-w-md rounded-xl bg-(--p-page) p-5"><Steps {p} /></div></div>
{/if}
