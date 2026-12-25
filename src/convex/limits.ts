import { DAY, HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { ConvexError, v } from 'convex/values';
import { components } from './_generated/api';
import { internalMutation, type MutationCtx } from './_generated/server';

/** How often something can be done. All but the last one count for each player. */
export const limits = new RateLimiter(components.rateLimiter, {
	changeNickname: { kind: 'fixed window', rate: 5, period: DAY },
	/** What is above this waits on the device */
	finishLevel: { kind: 'fixed window', rate: 120, period: HOUR },
	startLevel: { kind: 'fixed window', rate: 120, period: HOUR },
	addDevice: { kind: 'fixed window', rate: 50, period: DAY },
	createMatch: { kind: 'fixed window', rate: 20, period: DAY },
	joinMatch: { kind: 'fixed window', rate: 50, period: DAY },
	/** By everyone together */
	startSignIn: { kind: 'fixed window', rate: 100, period: MINUTE }
});

export const LIMITS = Object.keys(limits.limits!) as (keyof typeof limits.limits & string)[];

export async function forgetLimits(ctx: MutationCtx, player: string): Promise<void> {
	for (const name of LIMITS) await limits.reset(ctx, name, { key: player });
}

/** Everyone can start a sign-in, and each one is saved for a while. auth.ts calls this. */
export const askGoogle = internalMutation({
	args: { stateHash: v.string(), redirectTo: v.string(), codeVerifier: v.string() },
	returns: v.object({ clientId: v.string(), callbackUrl: v.string() }),
	handler: async (ctx, args): Promise<{ clientId: string; callbackUrl: string }> => {
		const { ok } = await limits.limit(ctx, 'startSignIn');
		if (!ok) throw new ConvexError('TOO_BUSY');
		const { provider } = components.authGoogle;
		return ctx.runMutation(provider._internal_dangerous_createAuthorizationRequest, args);
	}
});
