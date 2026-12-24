// A finished page that needs no JavaScript, see ../about/+page.ts
export const prerender = true;
export const ssr = true;
export const csr = false;

export const load = () => ({
	title: 'Privacy – SudokuSu',
	description: 'What SudokuSu keeps, where it keeps it, and who can see it.'
});
