import { on } from 'svelte/events';

/** For an effect. Browsers let go of the screen whenever the page is hidden, and some cannot hold it. */
export function keepScreenOn(): () => void {
	let lock: WakeLockSentinel | undefined;
	let isOver = false;
	const hold = async () => {
		if (document.hidden) return;
		lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
		if (isOver) lock?.release();
	};
	hold();
	const stop = on(document, 'visibilitychange', hold);
	return () => {
		isOver = true;
		stop();
		lock?.release();
	};
}
