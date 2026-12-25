/**
 * The number on the icon of the installed game, which 0 takes away. Browsers without it do nothing, and
 * an iPhone allows it only together with notifications.
 */
export async function showOnIcon(number: number): Promise<void> {
	await navigator.setAppBadge?.(number).catch(() => {});
}
