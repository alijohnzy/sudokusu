<script lang="ts">
	import { PUBLIC_CONVEX_URL } from '$app/env/public';
	import { resolve } from '$app/paths';
	import TextPage from '#lib/components/TextPage.svelte';
	import { CONTACT } from '#lib/contact.ts';
</script>

<TextPage heading="About SudokuSu">
	<p>
		SudokuSu is a small sudoku game for your browser. It is free, and you can play alone without an
		account.
	</p>

	<h2>The game</h2>
	<ul>
		<li>Boards come in five sizes. A 2×2 takes seconds, a 9×9 is the real thing.</li>
		<li>Every board has exactly one solution, so you never have to guess.</li>
		<li>
			From 6×6 up, the last empty cell of a row, column or box opens by itself. A good number can
			set off a whole Combo.
		</li>
		<li>Stuck? Do nothing for 10 seconds, and a cell where only one number fits will blink.</li>
		<li>Finish without a mistake to earn all four stars.</li>
		<li>
			You can play with Symbols in place of the numbers: Greek, Japanese, Chinese or Korean letters,
			shapes, or holiday pictures. Every game picks others, and the keys say how to read a letter.
			Your Collection, under “Statistics”, shows which ones you have found and learned.
		</li>
		<li>The clock stops when you leave, and your game waits for you.</li>
	</ul>

	{#if PUBLIC_CONVEX_URL}
		<h2>Every day</h2>
		<p>
			Four new boards come out every day, and everyone gets the same ones. They have the Symbols of
			the day, such as Greek letters or animals. You can play them with numbers instead, which gives
			half the XP and changes nothing else. They earn Points for the Monthly Ranking, and one a day
			keeps your streak. A new day starts at midnight UTC, everywhere at the same moment. You can
			play them without a connection too, but they only count when you are online again before the
			day ends.
		</p>
		<p>
			With an account, they also give XP for your Player Level: more for bigger boards, for fewer
			mistakes, and for every day of your streak. Three new quests come out every Monday and give XP
			too. Some of them also count your own games. Everyone sees your Player Level next to your
			Nickname, and at levels 3, 6, 10 and 15 it unlocks new pictures to play with.
		</p>
	{/if}

	<h2>Play with friends</h2>
	<p>
		Play 4×4 or bigger, press “Share this board” and send the link. Your friend gets the same board,
		and you can compare your stars and time. Only the first time you finish it counts.
	</p>

	{#if PUBLIC_CONVEX_URL}
		<h2>Matches</h2>
		<p>
			In a Match, you take turns on one board with 1 to 7 others. Send them a link, and play at once
			or over several days. The highest Score wins, or in Survival the last one left. “How a Match
			works” in its menu has all the rules. When you are stuck, a cell only blinks if whoever
			created the Match has turned on Hints. Everyone in a Match needs an account and a Nickname.
		</p>
		<p>
			You can watch a finished Match again for 30 days. “Played with” shows everyone you have
			finished a Match with, and who was ahead more often. Only the two of you see that.
		</p>
		<p>
			Your phone or computer can tell you when it is your Turn. Turn on notifications under
			“Matches”. On an iPhone or iPad, add SudokuSu to your Home Screen first.
		</p>

		<h2>Your account</h2>
		<p>
			Sign in with Google to have your games on all your devices, to play Matches, and to get a
			place on the Leaderboards. You pick a Nickname, or stay hidden if you only play alone.
		</p>
	{/if}

	<h2>On your phone</h2>
	<p>
		Choose “Add to Home Screen” or “Install” in the menu of your browser, and SudokuSu opens like an
		app. After one visit it also works without a connection.
	</p>

	<h2>Your data</h2>
	<p>
		Your games stay on your device.
		{#if PUBLIC_CONVEX_URL}If you have an account, they are in there too.{/if}
		The <a href={resolve('/privacy')}>privacy page</a> has the details.
	</p>

	<h2>Who makes it</h2>
	<p>
		SudokuSu is made by AliJohn. Everyone can read the code
		<a href="https://github.com/alijohnzy/sudokusu">on GitHub</a>. Did you find a bug, or do you
		have an idea? <a href="https://github.com/alijohnzy/sudokusu/issues">Tell us there</a>, or write
		to <a href="mailto:{CONTACT}">{CONTACT}</a>.
	</p>

	<h2>Support SudokuSu</h2>
	<p>
		If you enjoy the game, you can support it on <a href="https://ko-fi.com/alijohn">Ko-fi</a>. It
		changes nothing in the game, because nobody can buy anything there.
	</p>
</TextPage>
