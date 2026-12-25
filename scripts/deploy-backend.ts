// Updates the live backend. Everything after "bun run deploy:backend" goes on to "convex deploy".
// Vercel runs this before it builds the live site, so that the backend always knows what the site asks.
import { cpSync, globSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';

if (!process.env.CONVEX_DEPLOY_KEY) {
	console.log('No CONVEX_DEPLOY_KEY, so there is no backend to update.');
	process.exit();
}

// Test players sign in without a password, so the live backend must not even have that file. Convex
// takes everything in its folder, so it gets a copy.
const COPY = '.live-backend';
rmSync(COPY, { recursive: true, force: true });
mkdirSync(COPY);
for (const path of ['convex.json', 'package.json', 'src/convex', 'src/lib/rules'])
	cpSync(path, `${COPY}/${path}`, { recursive: true });
for (const path of globSync(`${COPY}/src/convex/{testPlayers,*.spec,spec.setup}.ts`)) rmSync(path);
symlinkSync('../node_modules', `${COPY}/node_modules`);

const convex = ['bun', '--bun', 'node_modules/convex/bin/main.js'];
const { exitCode } = Bun.spawnSync([...convex, 'deploy', ...process.argv.slice(2)], {
	cwd: COPY,
	stdio: ['inherit', 'inherit', 'inherit']
});
rmSync(COPY, { recursive: true });
process.exit(exitCode);
