<script lang="ts">
	import Dialog from '../components/Dialog.svelte';
	import GoogleLogo from '../components/GoogleLogo.svelte';
	import { suggestNickname } from '#lib/rules/nickname.ts';
	import CodeForm from './CodeForm.svelte';
	import { blue, outlined, quiet, wide } from './styles';
	import { list, world } from './world.svelte.ts';

	let nickname = $state(suggestNickname());
	const away = $derived(
		world.current?.people.filter(({ isHere }) => !isHere).map(({ name }) => name) ?? []
	);
	const here = $derived((world.current?.people.length ?? 0) - away.length);
	const close = () => (world.window = null);
	const danger = 'bg-red-600 text-white hover:bg-red-700';
</script>

{#if world.window === 'sign-in'}
	<Dialog label="Sign in">
		<h2 class="text-xl font-bold">Sign in</h2>
		<p class="mt-2">
			{world.wish && world.page !== 'start'
				? 'A Match needs an account, so that the others know who plays and you find it on all your devices.'
				: 'You can play alone without an account.'}
			With Google, SudokuSu only gets the number of your account, and never your name, email or photo.
		</p>
		<div class="mt-6 space-y-3">
			<button
				class="{wide} {outlined} flex items-center justify-center gap-3 font-medium"
				onclick={() => world.google()}
			>
				<GoogleLogo /> Sign in with Google
			</button>
			{#if world.wish && world.page === 'invite'}
				<p class="text-sm {quiet}">
					Google says no? Then open this page in your normal browser, not inside the chat app.
				</p>
			{/if}
			<button class="{wide} underline" onclick={close}>Not now</button>
		</div>
	</Dialog>
{:else if world.window === 'nickname'}
	<Dialog label="Nickname">
		<h2 class="text-xl font-bold">How should others see you?</h2>
		<p class="mt-2">
			The others in the Match see your Nickname, and so does everyone on the Leaderboards. You can
			change it at any time.
		</p>
		<form
			onsubmit={(event) => {
				event.preventDefault();
				world.nickname = nickname;
				world.need(world.wish ?? (() => {}));
			}}
		>
			<input
				class="mt-6 w-full rounded-lg text-center text-lg font-bold dark:border-gray-600 dark:bg-gray-700"
				aria-label="Nickname"
				maxlength="20"
				bind:value={nickname}
			/>
			<button
				type="button"
				class="mt-1 p-2 text-sm underline"
				onclick={() => (nickname = suggestNickname())}
			>
				Suggest another
			</button>
			<div class="mt-4 space-y-3">
				<button class="{wide} {blue}">Use this name</button>
				<button type="button" class="{wide} underline" onclick={close}>Not now</button>
			</div>
		</form>
	</Dialog>
{:else if world.window === 'code'}
	<Dialog label="Enter a code">
		<h2 class="text-xl font-bold">Enter a code</h2>
		<CodeForm />
		<button class="{wide} mt-4 underline" onclick={close}>Cancel</button>
	</Dialog>
{:else if world.window === 'together'}
	<Dialog label="Play together">
		<h2 class="text-xl font-bold">Play together</h2>
		<p class="mt-2">Take turns on one board with 1 to 7 others.</p>
		<button class="{wide} {blue} mt-6 font-bold" onclick={() => world.newMatch()}>New Match</button>
		<h3 class="mt-6 font-bold">Or enter a code</h3>
		<CodeForm />
		<button class="{wide} mt-4 underline" onclick={close}>Cancel</button>
	</Dialog>
{:else if world.window === 'limit'}
	<Dialog label="10 Matches">
		<h2 class="text-xl font-bold">You are in 10 Matches</h2>
		<p class="mt-2">That is the most at once. Finish one, or leave one that has not started.</p>
		<button class="{wide} {blue} mt-6" onclick={close}>Close</button>
	</Dialog>
{:else if world.window === 'missing'}
	<Dialog label="Start">
		<h2 class="text-xl font-bold">
			{list(away)}
			{away.length === 1 ? 'is' : 'are'} not here and will not play
		</h2>
		<p class="mt-2">
			{here > 1
				? 'With this little time per Turn, only those who have this page open can play.'
				: 'You need at least one other player.'}
		</p>
		<div class="mt-6 space-y-3">
			{#if here > 1}<button class="{wide} {blue}" onclick={() => world.begin()}>
					Start with {here} players
				</button>{/if}
			<button class="{wide} {outlined}" onclick={close}>Wait</button>
		</div>
	</Dialog>
{:else if world.window === 'remove'}
	<Dialog label="Remove a player">
		<h2 class="text-xl font-bold">Remove {world.person}?</h2>
		<p class="mt-2">They cannot join this Match again.</p>
		<div class="mt-6 space-y-3">
			<button class="{wide} {danger}" onclick={() => world.remove()}>Remove</button>
			<button class="{wide} {outlined}" onclick={close}>Cancel</button>
		</div>
	</Dialog>
{:else if world.window === 'leave'}
	<Dialog label="Leave the Match">
		<h2 class="text-xl font-bold">Leave your own Match?</h2>
		<p class="mt-2">Then it closes for everyone, and nobody can join any more.</p>
		<div class="mt-6 space-y-3">
			<button class="{wide} {danger}" onclick={() => world.leave()}>Leave and close it</button>
			<button class="{wide} {outlined}" onclick={close}>Stay</button>
		</div>
	</Dialog>
{/if}
