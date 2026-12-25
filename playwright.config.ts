import { defineConfig } from '@playwright/test';

const ALONE = 4173;
const ONLINE = 4174;

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	projects: [
		{
			name: 'alone',
			testIgnore: 'online/**',
			use: { baseURL: `http://localhost:${ALONE}` }
		},
		{
			name: 'online',
			testMatch: 'online/**',
			use: { baseURL: `http://localhost:${ONLINE}` }
		}
	],
	// Started one after the other: a backend on this computer, and the same build without and with it
	webServer: [
		{
			command: 'bun run backend',
			wait: { stderr: /Convex functions ready/ }
		},
		{
			command: `bun run build && bun run preview --port ${ALONE}`,
			env: { PUBLIC_CONVEX_URL: '', PUBLIC_CONVEX_SITE_URL: '' },
			port: ALONE
		},
		{
			command: `bun run preview --port ${ONLINE} --bypass-lock`,
			port: ONLINE
		}
	]
});
