<script lang="ts">
	import { resolve } from '$app/paths';
	import TextPage from '#lib/components/TextPage.svelte';
</script>

<TextPage heading="About SudokuSu">
	<p>
		SudokuSu is a small sudoku game for your browser. It is free, and you do not need an account.
	</p>

	<h2>The game</h2>
	<ul>
		<li>Boards come in five sizes. A 2×2 takes seconds, a 9×9 is the real thing.</li>
		<li>Every board has exactly one solution, so you never have to guess.</li>
		<li>Finish without a mistake to earn all four stars.</li>
		<li>The clock stops when you leave, and your game waits for you.</li>
	</ul>

	<h2>Play with friends</h2>
	<p>
		Play 4×4 or bigger, press “Share this board” and send the link. Your friend gets the same board,
		and you can compare your stars and time. Only the first time you finish it counts.
	</p>

	<h2>On your phone</h2>
	<p>
		Choose “Add to Home Screen” or “Install” in the menu of your browser, and SudokuSu opens like an
		app. After one visit it also works without a connection.
	</p>

	<h2>Your data</h2>
	<p>
		Your games stay on your device. The <a href={resolve('/privacy')}>privacy page</a> has the details.
	</p>

	<h2>Who makes it</h2>
	<p>
		SudokuSu is made by AliJohn. Everyone can read the code
		<a href="https://github.com/alijohnzy/sudokusu">on GitHub</a>. Did you find a bug, or do you
		have an idea? <a href="https://github.com/alijohnzy/sudokusu/issues">Tell us there</a>, or write
		to <a href="mailto:caygin@duck.com">caygin@duck.com</a>.
	</p>

	<h2>Support SudokuSu</h2>
	<p>
		If you enjoy the game, you can support it on <a href="https://ko-fi.com/alijohn">Ko-fi</a>. It
		unlocks nothing, because everyone gets the whole game.
	</p>
</TextPage>
