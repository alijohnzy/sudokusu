import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { registerGoogleOauth } from '@convex-dev/auth/components/google/test';
import rateLimiter from '@convex-dev/rate-limiter/test';
import { convexTest } from 'convex-test';
import { beforeEach, expect, test, vi } from 'vitest';
import { api, components, internal } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob(['./**/*.{js,ts}', '!./**/*.{spec,d}.ts']);

function startBackend() {
	const backend = convexTest(schema, modules);
	registerCore(backend);
	registerGoogleOauth(backend);
	rateLimiter.register(backend);
	return backend;
}

type Backend = ReturnType<typeof startBackend>;

/** Signs in on another device */
async function signIn(backend: Backend, name: string) {
	const session = await backend.mutation(api.testPlayers.signIn, { name });
	const device = backend.withIdentity(sessionIdentity(session));
	return {
		id: session.userId,
		...device,
		/** What stops this Nickname, or null once the player has it */
		pick: (nickname: string | null) => device.mutation(api.players.setNickname, { nickname }),
		nickname: async () => (await device.query(api.players.me))?.nickname
	};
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

	expect(await phone.query(api.players.me)).toBeNull();
	expect(await computer.query(api.players.me)).toBeNull();
	expect(await somebodyElse.query(api.players.me)).not.toBeNull();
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

test('a player picks a Nickname, changes it, and hides', async () => {
	const backend = startBackend();
	const phone = await signIn(backend, 'Ada');
	const computer = await signIn(backend, 'Ada');
	expect(await phone.nickname()).toBeUndefined();

	expect(await phone.pick('  Lemon   Otter ')).toBeNull();
	expect(await computer.nickname()).toBe('Lemon Otter');
	expect(await computer.pick('Quiet Fox')).toBeNull();
	expect(await phone.nickname()).toBe('Quiet Fox');
	expect(await phone.pick(null)).toBeNull();
	expect(await computer.nickname()).toBeNull();
});

test('a Nickname belongs to one player until it is free again', async () => {
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	await ada.pick('Lemon Otter');

	expect(await grace.pick('LEMON OTTER')).toBe('TAKEN');
	expect(await grace.nickname()).toBeUndefined();
	// Writing your own name differently is fine
	expect(await ada.pick('lemon otter')).toBeNull();
	expect(await ada.nickname()).toBe('lemon otter');

	await ada.pick('Quiet Fox');
	expect(await grace.pick('Lemon Otter')).toBeNull();
	await grace.pick(null);
	expect(await ada.pick('Lemon Otter')).toBeNull();
	await ada.mutation(api.players.deleteAccount);
	expect(await grace.pick('Lemon Otter')).toBeNull();
});

test.each([
	['Al', 'LENGTH'],
	['Ada!', 'CHARACTERS'],
	['fuck you', 'BLOCKED'],
	['F-u_c k', 'BLOCKED'],
	['Sh1thead', 'BLOCKED'],
	['Hitler 88', 'BLOCKED'],
	['Admin', 'BLOCKED'],
	['SudokuSu Team', 'BLOCKED']
])('nobody can be called %s', async (nickname, problem) => {
	const player = await signIn(startBackend(), 'Ada');
	expect(await player.pick(nickname)).toBe(problem);
	expect(await player.nickname()).toBeUndefined();
});

test.each(['Scunthorpe', 'Cumhur', 'Nazif', 'Badminton Fan', 'Josh Itani', 'A B C'])(
	'%s is a fine Nickname',
	async (nickname) => {
		const player = await signIn(startBackend(), 'Ada');
		expect(await player.pick(nickname)).toBeNull();
	}
);

test('a Nickname changes 5 times a day, and hiding always works', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	await grace.pick('Quiet Fox');

	for (const nickname of ['One', 'Two', 'Three', 'Four', 'Five']) {
		expect(await ada.pick(nickname)).toBeNull();
		// Neither of these is a change
		expect(await ada.pick(nickname)).toBeNull();
		expect(await ada.pick('Quiet Fox')).toBe('TAKEN');
	}
	expect(await ada.pick('Six')).toBe('TOO_MANY');
	expect(await ada.nickname()).toBe('Five');
	expect(await grace.pick('Six')).toBeNull();
	expect(await ada.pick(null)).toBeNull();

	vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
	expect(await ada.pick('Seven')).toBeNull();
	vi.useRealTimers();
});

test('only signed-in players have a Nickname', async () => {
	const backend = startBackend();
	expect(await backend.query(api.players.me)).toBeNull();
	await expect(
		backend.mutation(api.players.setNickname, { nickname: 'Lemon Otter' })
	).rejects.toThrow('NOT_SIGNED_IN');
});

test('the owner renames, hides and deletes players by their Nickname', async () => {
	const backend = startBackend();
	const ada = await signIn(backend, 'Ada');
	const grace = await signIn(backend, 'Grace');
	await ada.pick('Lemon Otter');
	await grace.pick('Quiet Fox');

	await backend.mutation(internal.owner.rename, { from: 'lemon otter', to: 'Player 1' });
	expect(await ada.nickname()).toBe('Player 1');
	await expect(
		backend.mutation(internal.owner.rename, { from: 'Player 1', to: 'Quiet Fox' })
	).rejects.toThrow('TAKEN');
	await backend.mutation(internal.owner.hide, { nickname: 'Player 1' });
	expect(await ada.nickname()).toBeNull();
	await backend.mutation(internal.owner.deletePlayer, { nickname: 'Quiet Fox' });
	expect(await grace.query(api.players.me)).toBeNull();
	await expect(backend.mutation(internal.owner.hide, { nickname: 'Quiet Fox' })).rejects.toThrow(
		'NO_SUCH_PLAYER'
	);
});
