// Runs the backend on this computer only, with test players and without a Convex account.
// Everything after "bun run backend" goes on to "convex dev".
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { pushKeys } from './push-keys.ts';

const env = { ...process.env, CONVEX_AGENT_MODE: 'anonymous' };
const convex = ['bun', '--bun', 'node_modules/convex/bin/main.js'];

/** What the backend needs. Real Google credentials that were set by hand stay. */
const SETTINGS = {
	AUTH_GOOGLE_CLIENT_ID: 'none',
	AUTH_GOOGLE_CLIENT_SECRET: 'none',
	SITES: 'http://localhost:5173,http://localhost:4173,http://localhost:4174',
	TEST_PLAYERS: 'yes',
	...(await pushKeys())
};

// Convex takes settings only once there is a backend, and the first start fails without them
if (!existsSync('.convex')) Bun.spawnSync([...convex, 'dev', '--once'], { env });
const known = Bun.spawnSync([...convex, 'env', 'list'], { env }).stdout.toString();
const missing = Object.entries(SETTINGS).filter(([name]) => !known.includes(name));
if (missing.length) {
	const input = Buffer.from(missing.map(([name, value]) => `${name}=${value}`).join('\n'));
	Bun.spawnSync([...convex, 'env', 'set'], { env, stdin: input, stderr: 'inherit' });
}

// Convex wrote its address into this file, where the game reads it
if (!readFileSync('.env.local', 'utf8').includes('PUBLIC_TEST_PLAYERS'))
	appendFileSync('.env.local', '\nPUBLIC_TEST_PLAYERS=yes\n');

const backend = Bun.spawnSync([...convex, 'dev', ...process.argv.slice(2)], {
	env,
	stdio: ['inherit', 'inherit', 'inherit']
});
process.exit(backend.exitCode);
