import { DAY, HOUR, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from './_generated/api';

/** How often one player can do something */
export const limits = new RateLimiter(components.rateLimiter, {
	changeNickname: { kind: 'fixed window', rate: 5, period: DAY },
	/** What is above this waits on the device */
	finishLevel: { kind: 'fixed window', rate: 120, period: HOUR }
});
