<!--
@component
Promises to the players, so every sentence has to be true. Change it together with the game.
-->
<script lang="ts">
	import TextPage from '#lib/components/TextPage.svelte';
</script>

<TextPage heading="Privacy">
	<p>
		<strong>Your games stay on your device.</strong> SudokuSu has no accounts, no ads and no trackers.
	</p>

	<h2>What your device keeps</h2>
	<p>
		Your browser saves your boards, results, statistics, playing time and settings, and the files
		that let the game open without a connection. We cannot see any of it. To delete everything,
		clear the data of sudokusu.app in your browser. Nobody can bring it back after that.
	</p>
	<p>
		If you played at the old address, sudokusu.vercel.app, your games move to the new one without
		passing through a server.
	</p>

	<h2>What happens when you open the game</h2>
	<p>
		The game comes from the servers of Vercel, a company in the United States. Like every web
		server, they see your IP address, what browser you use and which page you ask for. They need
		this to send you the page and to stop attacks. We can look at these requests for a short time to
		find errors, and use them for nothing else. Vercel explains what it does in its
		<a href="https://vercel.com/legal/privacy-notice">privacy notice</a>.
	</p>
	<p>
		There is one cookie, <code>__vdpl</code>. It says which version of the game you have open, so
		that all files fit together. It says nothing about you, and it is gone when you close your
		browser.
	</p>

	<h2>What a shared link contains</h2>
	<p>Only the board. It does not say who shared it, how you played or how long you took.</p>

	<h2>Links to other sites</h2>
	<p>
		Ko-fi and GitHub belong to others. Nothing goes to them while you play, and their own privacy
		rules apply once you open a link to them.
	</p>

	<h2>Questions</h2>
	<p>
		SudokuSu is made by AliJohn. Write to <a href="mailto:caygin@duck.com">caygin@duck.com</a>, or
		ask <a href="https://github.com/alijohnzy/sudokusu/issues">on GitHub</a>. Everyone can read what
		you write on GitHub, so leave out anything private there.
	</p>

	<h2>Changes</h2>
	<p>
		Accounts and leaderboards are planned. Before they open, this page will say what they keep. It
		was last changed on 24 December 2026.
	</p>
</TextPage>
