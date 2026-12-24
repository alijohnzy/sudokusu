import { DAY, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from './_generated/api';

/** How often one player can do something */
export const limits = new RateLimiter(components.rateLimiter, {
	changeNickname: { kind: 'fixed window', rate: 5, period: DAY }
});
