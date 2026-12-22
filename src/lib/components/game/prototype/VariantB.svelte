<script lang="ts">
// B: Tabs. Four places along the bottom; a Level opens straight on its hidden board; steps slide up from the bottom.
import Account from "./Account.svelte"
import Board from "./Board.svelte"
import Icon from "./Icon.svelte"
import ListTable from "./ListTable.svelte"
import Pad from "./Pad.svelte"
import Stars from "./Stars.svelte"
import Steps from "./Steps.svelte"
import { clock, LEVEL_COLUMNS, ordinal, SIZES, starsFor, type Proto, type View } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const q = $derived(p.current)
let day = $state<"today" | "yesterday">("today")
let listId = $state("now")
const lists = $derived(p.modes.flatMap((m) => m.lists.map((l) => ({ ...l, mode: m.name }))))
const list = $derived(lists.find((l) => l.id === listId) ?? lists[0])
let side = $derived<"board" | "list">(p.view === "win" ? "list" : "board")
const inLevel = $derived(p.view === "level" || p.view === "play" || p.view === "win")
const tab = $derived<View>(p.view === "home" || (inLevel && q.kind === "daily") ? "home" : inLevel ? "new" : p.view)
const TABS = [["home", "Today", "today"], ["new", "Play", "board"], ["ranking", "Ranking", "trophy"], ["account", "Me", "person"]] as const
const fastest = $derived(p.level(q).find((r) => !r.me))
</script>

<div class="flex min-h-full flex-col md:flex-row-reverse md:justify-end">
	<div class="mx-auto w-full max-w-xl flex-1 px-4 pb-6">
		{#if p.view === "home"}
			<header class="flex items-end justify-between pt-5 pb-3">
				<div><h1 class="text-2xl font-bold">{day === "today" ? "Today" : "Yesterday"}</h1><p class="text-sm text-(--p-mute)">{day === "today" ? `${p.timeLeft} left` : "Closed, final results"}</p></div>
				{#if p.signedIn}<div class="text-right"><b class="block text-2xl leading-none">{p.streak}</b><span class="text-xs text-(--p-mute)">day streak, best {p.longest}</span></div>{/if}
			</header>
			<ul class="border-t border-(--p-line)">
				{#each day === "today" ? p.today : p.yesterday as t (t.id)}
					{@const n = p.numbers(t)!}
					<li>
						<button class="flex w-full items-center gap-4 border-b border-(--p-line) py-4 text-left" onclick={() => p.open(t.id, t.result ? "win" : "level")}>
							<span class="grid size-14 shrink-0 place-items-center rounded-lg text-lg font-bold {t.result ? 'bg-green-600 text-white' : t.state === 'paused' ? 'bg-yellow-300 text-black' : 'bg-blue-600 text-white'}">{t.size}×{t.size}</span>
							<span class="flex-1 text-sm"><b class="block text-base">{t.result ? `${clock(t.result.time)}${p.visible ? `, ${ordinal(p.place(t))} of ${n.finished}` : ""}` : p.status(t)}</b><span class="text-(--p-mute)">{n.finished} finished, {n.perfect} perfect<br />{clock(n.fastest)} fastest, {clock(n.average, false)} average</span></span>
							{#if t.result}<Stars n={t.result.stars} />{/if}
						</button>
					</li>
				{/each}
			</ul>
			<button class="btn-text mt-3" onclick={() => (day = day === "today" ? "yesterday" : "today")}>{day === "today" ? "See yesterday's results" : "Back to today"}</button>
		{:else if p.view === "new"}
			<h1 class="pt-5 pb-3 text-2xl font-bold">Play</h1>
			{#if p.unfinished.length}
				<h2 class="text-sm text-(--p-mute)">Half-finished</h2>
				<ul class="mb-6 border-t border-(--p-line)">{#each p.unfinished as u (u.id)}<li><button class="flex w-full justify-between border-b border-(--p-line) py-3 text-left" onclick={() => p.open(u.id, "play")}><b>{p.title(u)}</b><span class="text-(--p-mute)">{p.status(u)}</span></button></li>{/each}</ul>
			{/if}
			<h2 class="text-sm text-(--p-mute)">New board, just for you</h2>
			<div class="mt-2 grid grid-cols-2 gap-3">{#each SIZES as s (s)}<button class="rounded-xl bg-blue-600 py-8 text-2xl font-bold text-white hover:bg-blue-700" onclick={() => p.newGame(s)}>{s}×{s}</button>{/each}</div>
		{:else if p.view === "ranking"}
			<h1 class="pt-5 pb-3 text-2xl font-bold">Ranking</h1>
			<div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-3">{#each lists as l (l.id)}<button class="shrink-0 rounded-full px-4 py-2 text-sm {l.id === list.id ? 'bg-blue-600 text-white' : 'border border-(--p-line)'}" onclick={() => (listId = l.id)}>{p.modes.length > 1 ? `${l.mode}: ` : ""}{l.title}</button>{/each}</div>
			<ListTable columns={list.columns} rows={list.rows(p)} top={12} />
			<p class="pt-3 text-sm text-(--p-mute)">{list.note}</p>
		{:else if p.view === "account"}
			<h1 class="pt-5 pb-3 text-2xl font-bold">Me</h1>
			<Account {p} />
		{:else}
			<header class="flex items-center gap-2 pt-4 pb-3">
				<div class="flex-1"><b>{p.title(q)}</b>{#if q.replay}<span class="ml-2 rounded bg-violet-600 px-2 py-0.5 text-xs text-white">Replay</span>{/if}<p class="text-sm tabular-nums">{clock((q.state === "done" && !q.replay && q.result ? q.result.time : q.ms / 1000))} <Stars n={starsFor(q.mistakes)} class="ml-1" /></p></div>
				<button class="btn-icon" aria-label="Share" onclick={() => { p.pause(); p.sheet = "share" }}><Icon name="share" /></button>
				{#if q.state === "running"}<button class="btn-icon" aria-label="Pause" onclick={() => p.pause()}><Icon name="pause" /></button>{/if}
			</header>
			{#if q.state !== "running" && p.numbers(q)}
				<div class="mb-3 grid grid-cols-2 rounded-lg border border-(--p-line) p-1 text-sm">{#each [["board", "Board"], ["list", "Leaderboard"]] as const as [id, label] (id)}<button class="rounded-md py-1.5 {side === id ? 'bg-blue-600 text-white' : ''}" onclick={() => (side = id)}>{label}</button>{/each}</div>
			{/if}
			{#if side === "list" && q.state !== "running" && p.numbers(q)}
				{#if q.replay && q.replayTime}<p class="mb-2 rounded-lg bg-violet-100 p-3 text-sm dark:bg-violet-950">Replay finished in <b>{clock(q.replayTime)}</b>. {q.result ? `Your Result stays ${clock(q.result.time)}.` : "It does not count."}</p>
				{:else if q.result && !p.visible}<div class="mb-2 flex items-center justify-between gap-3 rounded-lg bg-blue-100 p-3 text-sm dark:bg-blue-950"><span>{p.signedIn ? "You are hidden, so others do not see this." : `You would be ${ordinal(p.place(q))}. Sign in to appear.`}</span><button class="btn-main shrink-0" onclick={() => (p.signedIn ? (p.sheet = "nickname") : p.signIn())}>{p.signedIn ? "Pick a Nickname" : "Sign in"}</button></div>
				{:else if q.result && !p.online}<p class="mb-2 rounded-lg bg-yellow-200 p-3 text-sm text-black">Offline. Connect within {p.timeLeft} for this to count.</p>{/if}
				<ListTable columns={LEVEL_COLUMNS} rows={p.level(q)} top={8} />
				{#if q.result}<div class="mt-4 flex gap-2"><button class="btn-main flex-1" onclick={() => (p.sheet = "share")}>Challenge a friend</button><button class="btn-line" onclick={() => p.replay()}>Replay for fun</button></div>{/if}
			{:else}
				{#snippet cover()}
					<div class="w-full max-w-64">
						{#if q.state === "paused"}
							<button class="btn-main w-full py-4 text-xl" onclick={() => p.start()}>Resume</button>
						{:else if q.day === "yesterday"}
							<button class="btn-line w-full py-4 text-xl" onclick={() => p.replay()}>Play for fun</button>
							<p class="mt-2 text-sm text-(--p-mute)">This Leaderboard is closed.</p>
						{:else}
							{#if q.kind === "shared"}<p class="mb-3">Someone sent you this Level.</p>{/if}
							<button class="btn-main w-full py-4 text-xl" onclick={() => p.start()}>Start</button>
							<p class="mt-3 text-sm text-(--p-mute)">The clock starts now and you cannot start over. Pausing is fine.</p>
							{#if fastest}<p class="mt-3 text-sm">Best so far<br /><b>{fastest.name}</b> <Stars n={Number(fastest.stars)} /> {clock(Number(fastest.time))}</p>{/if}
						{/if}
					</div>
				{/snippet}
				<Board {p} cover={q.state === "running" || q.state === "done" ? undefined : cover} />
				{#if q.state === "running"}<Pad {p} />{:else if q.state === "done"}<div class="mt-4 flex gap-2"><button class="btn-main flex-1" onclick={() => (p.sheet = "share")}>Challenge a friend</button><button class="btn-line" onclick={() => p.replay()}>Replay for fun</button></div>{/if}
				{#if p.view === "level" && p.unfinished.some((u) => u.id !== q.id)}<p class="mt-4 text-center text-sm text-(--p-mute)">Your other game is safe. Find it under Play.</p>{/if}
			{/if}
		{/if}
	</div>
	{#if q.state !== "running" || !inLevel}
		<nav class="sticky bottom-0 z-30 grid grid-cols-4 border-t border-(--p-line) bg-(--p-card) md:top-0 md:h-(--p-app) md:w-24 md:grid-cols-1 md:content-start md:border-t-0 md:border-r md:pt-4">
			{#each TABS as [view, label, icon] (view)}
				<button aria-current={tab === view ? "page" : undefined} class="flex flex-col items-center gap-0.5 py-2 text-xs md:py-4 {tab === view ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-(--p-mute)'}" onclick={() => p.go(view)}><Icon name={icon} size={24} />{label}</button>
			{/each}
		</nav>
	{/if}
</div>

{#if p.sheet}
	<div class="fixed inset-x-0 top-0 bottom-13 z-40 flex items-end justify-center bg-black/50"><div role="dialog" aria-modal="true" class="w-full max-w-xl rounded-t-2xl bg-(--p-page) p-5 pb-8"><Steps {p} /></div></div>
{/if}
