<!--
@component
Asks for the account and the Nickname that a wish needs, see wish.svelte.ts. Nothing without one.
-->
<script lang="ts">
	import type { Wish } from '../utils/wish.svelte.ts';
	import Dialog from './Dialog.svelte';
	import NicknameForm from './NicknameForm.svelte';
	import SignInForm from './SignInForm.svelte';

	let { wish }: { wish: Wish } = $props();

	const { account } = $derived(wish);
	const missing = $derived.by(() => {
		if (!wish.isActive || account.isOpening) return null;
		if (account.isSignedOut) return 'account';
		return account.isNew || account.nickname === null ? 'nickname' : null;
	});
</script>

{#if missing === 'account'}
	<Dialog label="Sign in">
		<SignInForm
			{account}
			hint="Google says no? Then open this page in your normal browser, not inside a chat app."
			onCancel={wish.drop}
		>
			A Match needs an account, so that the others know who plays and you find it on all your
			devices.
		</SignInForm>
	</Dialog>
{:else if missing === 'nickname'}
	<Dialog label="Nickname">
		<NicknameForm {account} onRefuse={wish.drop} />
	</Dialog>
{/if}
