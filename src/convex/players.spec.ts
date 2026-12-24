import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { registerGoogleOauth } from '@convex-dev/auth/components/google/test';
import { convexTest } from 'convex-test';
import { beforeEach, expect, test, vi } from 'vitest';
import { api, components } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob(['./**/*.{js,ts}', '!./**/*.{spec,d}.ts']);

function startBackend() {
	const backend = convexTest(schema, modules);
	registerCore(backend);
	registerGoogleOauth(backend);
	return backend;
}

type Backend = ReturnType<typeof startBackend>;

/** Signs in on another device */
async function signIn(backend: Backend, name: string) {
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

test('the same sign-in is the same player on every device', async () => {
	const backend = startBackend();
	const phone = await signIn(backend, 'Ada');
	const computer = await signIn(backend, 'Ada');
	const somebodyElse = await signIn(backend, 'Grace');

	expect(computer.id).toBe(phone.id);
	expect(somebodyElse.id).not.toBe(phone.id);
});

test('deleting an account ends it on every device, and nobody else notices', async () => {
	const backend = startBackend();
	const phone = await signIn(backend, 'Ada');
	const computer = await signIn(backend, 'Ada');
	const somebodyElse = await signIn(backend, 'Grace');

	await phone.mutation(api.players.deleteAccount);

	expect(await phone.query(api.auth.isAuthenticated)).toBe(false);
	expect(await computer.query(api.auth.isAuthenticated)).toBe(false);
	expect(await somebodyElse.query(api.auth.isAuthenticated)).toBe(true);
	await expect(computer.mutation(api.players.deleteAccount)).rejects.toThrow('NOT_SIGNED_IN');
	expect((await signIn(backend, 'Ada')).id).not.toBe(phone.id);
});

test('deleting an account forgets the Google account number', async () => {
	const backend = startBackend();
	const { id, mutation } = await signIn(backend, 'Ada');
	const google = components.authGoogle.provider;
	const account = { providerAccountId: '1234567890' };
	await backend.run((ctx) =>
		ctx.runMutation(google._internal_dangerous_createAccount, { ...account, userId: id })
	);

	await mutation(api.players.deleteAccount);

	const owner = await backend.run((ctx) => ctx.runQuery(google.getUserIdByAccount, account));
	expect(owner).toBeNull();
});

test('nobody becomes a test player unless the backend allows it', async () => {
	vi.stubEnv('TEST_PLAYERS', undefined);
	const backend = startBackend();
	await expect(signIn(backend, 'Ada')).rejects.toThrow('NO_TEST_PLAYERS');
});

test('Google only sends players back to the game', async () => {
	const backend = startBackend();
	const start = (redirectTo: string) =>
		backend.mutation(api.auth.startSignInWithGoogle, { redirectTo });

	const { redirect } = await start('https://sudokusu.app/play');
	expect(new URL(redirect).host).toBe('accounts.google.com');
	await expect(start('https://sudokusu.example/play')).rejects.toThrow();
});
