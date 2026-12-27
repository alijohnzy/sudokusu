<!--
@component
Promises to the players, so every sentence has to be true. Change it together with the game, and the
date at the end too. A site with a backend says more, see src/env.ts.
-->
<script lang="ts">
	import { PUBLIC_CONVEX_URL } from '$app/env/public';
	import TextPage from '#lib/components/TextPage.svelte';
	import { CONTACT } from '#lib/contact.ts';
</script>

<TextPage heading="Privacy">
	{#if PUBLIC_CONVEX_URL}
		<p>
			<strong>You can play alone without an account. Your games then stay on your device.</strong> If
			you sign in, your account keeps them too. SudokuSu has no ads and no trackers.
		</p>
	{:else}
		<p>
			<strong>Your games stay on your device.</strong> SudokuSu has no accounts, no ads and no trackers.
		</p>
	{/if}

	<h2>What your device keeps</h2>
	{#if PUBLIC_CONVEX_URL}
		<p>
			Your browser saves your boards, results, statistics, playing time and settings, and the files
			that let the game open without a connection. While you are signed in, it also saves your
			sign-in, your Nickname and what is in your account. We can only see what is in an account.
		</p>
		<p>
			To delete everything on your device, clear the data of sudokusu.app in your browser. Without
			an account, nobody can bring it back after that.
		</p>
	{:else}
		<p>
			Your browser saves your boards, results, statistics, playing time and settings, and the files
			that let the game open without a connection. We cannot see any of it. To delete everything,
			clear the data of sudokusu.app in your browser. Nobody can bring it back after that.
		</p>
	{/if}
	<p>
		If you played at the old address, sudokusu.vercel.app, your games move to the new one without
		passing through a server.
	</p>

	{#if PUBLIC_CONVEX_URL}
		<h2>What an account keeps</h2>
		<p>
			You sign in with Google, and
			<a href="https://policies.google.com/privacy">its privacy policy</a> applies there. The game asks
			Google only for the number of your Google account. It never saves your name, email address or photo,
			even when Google mentions them. Your account keeps:
		</p>
		<ul>
			<li>the number of your Google account, and when you signed in</li>
			<li>your Nickname, or that you stay hidden</li>
			<li>
				your results with time and mistakes, whether you played with numbers in place of Symbols,
				your Points, your streak and your XP
			</li>
			<li>what you did for the quests of the last week you played in</li>
			<li>the Levels you have started, and what you entered</li>
			<li>your statistics, Collection and playing time on each device, under a random number</li>
			<li>the month in which you last opened the game</li>
			<li>how often you did something that has a limit, such as changing your Nickname</li>
		</ul>
		<p>
			<strong>Matches.</strong> Your account also keeps the Matches you play: your numbers, Pencil Marks
			and Score, who you played with, and who finished ahead. Every Turn is deleted 30 days after the
			end. The final ranking stays.
		</p>
		<p>
			<strong>Notifications.</strong> If you turn them on, we save an address for that device. The messages
			go through Google, Apple, Mozilla or Microsoft, depending on your browser. They see when we send
			one, but not what it says. A message that has already arrived stays on that device, with the Nicknames
			in it. When you turn them off or sign out, the address stops working and we delete it.
		</p>
		<p>
			We need this to show your games on all your devices, to rank players, to let you play Matches
			and to stop misuse. We use it for nothing else.
		</p>

		<h2>What others can see</h2>
		<p>
			If you pick a Nickname, everyone can see it on the Leaderboards and in the Monthly Ranking,
			with your times, mistakes, Points, streak, number of games and Player Level. If you stay
			hidden, you are on no list. You can hide your Nickname at any time, and then it is gone from
			the old lists too.
		</p>
		<p>
			<strong>Matches.</strong> Until a Match starts, anyone with its link sees the Nicknames and Player
			Levels of everyone who joined, and who is waiting there. After that, only its players see the names,
			the numbers and the Scores, and they can watch it again for 30 days after the end. Whoever finishes
			a Match with you can always see how often each of you finished ahead of the other. No other player
			can.
		</p>

		<h2 id="delete">Deleting your account</h2>
		<p>
			Sign in, tap your Nickname or “Hidden” at the top of the start page, and choose “Delete
			account”. This removes everything that your account keeps, and the games on all your devices.
			You cannot get them back. A random number stays, so that your other devices find out that the
			account is gone. Your place in the Matches of others stays too, as “Deleted player”.
		</p>
		<p>
			An account that nobody has used for three years is deleted automatically. The games on your
			device then stay there.
		</p>
		<p>
			Every day we save a copy of all accounts on a computer of our own, in case something breaks.
			We delete each copy after about a month. Until then, the older copies still have an account
			that was deleted.
		</p>
	{/if}

	<h2>What happens when you open the game</h2>
	<p>
		The game comes from the servers of Vercel, a company in the United States. Like every web
		server, they see your IP address, what browser you use and which page you ask for. They need
		this to send you the page and to stop attacks. We can look at these requests for a short time to
		find errors, and use them for nothing else. Vercel explains what it does in its
		<a href="https://vercel.com/legal/privacy-notice">privacy notice</a>.
	</p>
	{#if PUBLIC_CONVEX_URL}
		<!-- When the backend moves: change where its servers are -->
		<p>
			Accounts, Matches, the Levels of the day and all lists are on the servers of Convex, another
			company in the United States. These servers are in Ireland. The game asks them for the lists,
			and for the Invite of a Match, also when you are not signed in. So they see your IP address
			too. If you finish a Level without an account, the game sends your time and mistakes along to
			show which place that would be. They are not saved. Convex explains what it does in its
			<a href="https://www.convex.dev/legal/privacy">privacy policy</a>.
		</p>
	{/if}
	<p>
		There is one cookie, <code>__vdpl</code>. It says which version of the game you have open, so
		that all files fit together. It says nothing about you, and it is gone when you close your
		browser.
	</p>

	<h2>What a shared link contains</h2>
	<p>
		Only the board and its Symbols. It does not say who shared it, how you played or how long you
		took.
		{#if PUBLIC_CONVEX_URL}The link of a Match has only a code.{/if}
	</p>

	<h2>Links to other sites</h2>
	<p>
		Ko-fi and GitHub belong to others. Nothing goes to them while you play, and their own privacy
		rules apply once you open a link to them.
	</p>

	<h2>Questions</h2>
	<p>
		SudokuSu is made by AliJohn. Write to <a href="mailto:{CONTACT}">{CONTACT}</a>, or ask
		<a href="https://github.com/alijohnzy/sudokusu/issues">on GitHub</a>. Everyone can read what you
		write on GitHub, so leave out anything private there.
	</p>
	{#if PUBLIC_CONVEX_URL}
		<p>
			You can ask for a copy of what your account keeps, or have something in it corrected. If you
			think that we handle your data wrongly, you can also complain to the data protection authority
			of your country.
		</p>
	{/if}

	<h2>Changes</h2>
	<p>
		{#if !PUBLIC_CONVEX_URL}
			Accounts and leaderboards are planned. Before they open, this page will say what they keep.
		{/if}
		This page was last changed on 26 December 2026.
	</p>
</TextPage>
