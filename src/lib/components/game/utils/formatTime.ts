/** The clock shows whole seconds, and a finished time also its tenths. */
export function formatTime(seconds: number, { tenths = false } = {}) {
	const time = seconds || 0;
	const hours = Math.floor(time / 3600);
	const mins = Math.floor((time % 3600) / 60);
	const secs = Math.floor(time % 60)
		.toString()
		.padStart(2, '0');

	const minsAndSecs =
		hours > 0 ? `${hours}:${mins.toString().padStart(2, '0')}:${secs}` : `${mins}:${secs}`;
	return tenths ? `${minsAndSecs}.${Math.floor(time * 10) % 10}` : minsAndSecs;
}
