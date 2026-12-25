// PROTOTYPE, never merge. Builds everything into one file that opens without a server.
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const oneFile: Plugin = {
	name: 'one-file',
	enforce: 'post',
	generateBundle(_, bundle) {
		const page = bundle['index.html'];
		if (page?.type !== 'asset') return;
		let html = String(page.source);
		for (const [name, file] of Object.entries(bundle)) {
			if (file === page) continue;
			// Without the comments that name folders of this computer
			const code = (file.type === 'chunk' ? file.code : String(file.source)).replace(
				/^\/\/ (?:\.\.\/|src\/).*$/gm,
				''
			);
			const tag =
				file.type === 'chunk'
					? new RegExp(`<script[^>]*${file.fileName}[^>]*></script>`)
					: new RegExp(`<link[^>]*${file.fileName}[^>]*>`);
			if (!tag.test(html)) continue;
			html = html.replace(tag, '');
			html =
				file.type === 'chunk'
					? html.replace(
							'</body>',
							() =>
								`<script type="module">${code.replaceAll('</script', '<\\/script')}</script></body>`
						)
					: html.replace('</head>', () => `<style>${code}</style></head>`);
			delete bundle[name];
		}
		page.source = html;
	}
};

export default defineConfig({
	root: import.meta.dirname,
	base: './',
	plugins: [tailwindcss(), svelte({ configFile: false, preprocess: vitePreprocess() }), oneFile],
	build: { outDir: 'dist', emptyOutDir: true, modulePreload: false, minify: false }
});
