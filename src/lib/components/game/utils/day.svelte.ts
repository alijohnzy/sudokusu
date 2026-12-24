import { createSubscriber } from 'svelte/reactivity';
import { endOf } from '#lib/rules/daily.ts';

const MINUTE = 60_000;
/** In minutes */
const DAY = 24 * 60;

/** For an effect that has to look again every now and then */
export const watchTime = createSubscriber((update) => {
	const timer = setInterval(update, 15_000);
	return () => clearInterval(timer);
});

/** How long it is until the end of this day, such as "3 h 20 min". Null once it is over. */
export function timeLeft(day: string): string | null {
	watchTime();
	const minutes = Math.ceil((endOf(day) - Date.now()) / MINUTE);
	if (minutes <= 0) return null;
	if (minutes >= 2 * DAY) return `${Math.floor(minutes / DAY)} days`;
	return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Such as "24 December" */
export const dayName = (day: string, month: 'long' | 'short' = 'long') =>
	new Intl.DateTimeFormat('en-GB', { day: 'numeric', month, timeZone: 'UTC' }).format(
		Date.parse(day)
	);

/** Such as "December 2026" */
export const monthName = (month: string) =>
	new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
		Date.parse(`${month}-01`)
	);
