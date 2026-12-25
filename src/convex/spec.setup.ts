// What the tests of the backend share. Convex skips files with two dots in their name.
import aggregate from '@convex-dev/aggregate/test';
import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { registerGoogleOauth } from '@convex-dev/auth/components/google/test';
import rateLimiter from '@convex-dev/rate-limiter/test';
import { convexTest } from 'convex-test';
import { beforeEach, vi } from 'vitest';
import { api } from './_generated/api';
import { addResult } from './leaderboards';
import schema from './schema';

const modules = import.meta.glob(['./**/*.{js,ts}', '!./*.*.ts']);

export function startBackend() {
	const backend = convexTest(schema, modules);
	registerCore(backend);
	registerGoogleOauth(backend);
	rateLimiter.register(backend);
	aggregate.register(backend);
	return backend;
}

export type Backend = ReturnType<typeof startBackend>;

/** Signs in on another device */
export async function signIn(backend: Backend, name: string) {
	const session = await backend.mutation(api.testPlayers.signIn, { name });
	return { id: session.userId, ...backend.withIdentity(sessionIdentity(session)) };
}

/** A player with a Nickname */
export async function join(backend: Backend, name: string) {
	const player = await signIn(backend, name);
	await player.mutation(api.players.setNickname, { nickname: name });
	return player;
}
export type Player = Awaited<ReturnType<typeof join>>;

/** Lets time pass, and runs one timer after the other. Needs all of vi.useFakeTimers(). */
export async function pass(backend: Backend, seconds: number) {
	// JavaScript has no timers for more than 24 days
	const MOST = 1_000_000;
	if (seconds > MOST) await pass(backend, seconds - MOST);
	let isOver = false;
	setTimeout(() => (isOver = true), Math.min(seconds, MOST) * 1000);
	while (!isOver) {
		vi.advanceTimersToNextTimer();
		await backend.finishInProgressScheduledFunctions();
	}
}

/** Finishes many Levels at once, which the limit does not let a player do */
export const finishMany = (backend: Backend, player: string, levels: string[]) =>
	backend.run(async (ctx) => {
		const id = ctx.db.normalizeId('players', player)!;
		for (const level of levels) await addResult(ctx, { player: id, level, time: 9, mistakes: 0 });
	});

beforeEach(() => {
	vi.stubEnv('CONVEX_CLOUD_URL', 'https://backend.example');
	// As the Google part of the backend sees them
	vi.stubEnv('CONVEX_SITE_URL', 'https://backend.example/oauth/google');
	vi.stubEnv('CLIENT_ID', 'id');
	vi.stubEnv('SITES', 'https://sudokusu.app');
	vi.stubEnv('TEST_PLAYERS', 'yes');
});
