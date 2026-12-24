// What the tests of the backend share. Convex skips files with two dots in their name.
import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { registerGoogleOauth } from '@convex-dev/auth/components/google/test';
import rateLimiter from '@convex-dev/rate-limiter/test';
import { convexTest } from 'convex-test';
import { beforeEach, vi } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob(['./**/*.{js,ts}', '!./*.*.ts']);

export function startBackend() {
	const backend = convexTest(schema, modules);
	registerCore(backend);
	registerGoogleOauth(backend);
	rateLimiter.register(backend);
	return backend;
}

export type Backend = ReturnType<typeof startBackend>;

/** Signs in on another device */
export async function signIn(backend: Backend, name: string) {
	const session = await backend.mutation(api.testPlayers.signIn, { name });
	return { id: session.userId, ...backend.withIdentity(sessionIdentity(session)) };
}

beforeEach(() => {
	vi.stubEnv('CONVEX_CLOUD_URL', 'https://backend.example');
	// As the Google part of the backend sees them
	vi.stubEnv('CONVEX_SITE_URL', 'https://backend.example/oauth/google');
	vi.stubEnv('CLIENT_ID', 'id');
	vi.stubEnv('SITES', 'https://sudokusu.app');
	vi.stubEnv('TEST_PLAYERS', 'yes');
});
