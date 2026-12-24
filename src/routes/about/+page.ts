// A finished page that needs no JavaScript, so everyone can read it: people, chats and search engines
export const prerender = true;
export const ssr = true;
export const csr = false;

export const load = () => ({
	title: 'About SudokuSu',
	description: 'A small sudoku game for the browser, from 2×2 to 9×9. Free, and without an account.'
});
