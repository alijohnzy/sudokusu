// Needs no JavaScript, so everyone can read it: people, chats and search engines. It is not finished
// at build time, because it has to fit the site that serves it, which has a backend or not.
export const ssr = true;
export const csr = false;

export const load = () => ({
	title: 'About SudokuSu',
	description:
		'A small sudoku game for the browser, from 2×2 to 9×9. Free, and you can play alone without an account.'
});
