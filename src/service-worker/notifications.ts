import { self as sw } from '$app/service-worker';
import icon from './pictures/icon.png?inline';
import shape from './pictures/shape.png?inline';

// Shows the messages that the backend sends. Most of them say that it is a player's Turn. The format is
// "declarative web push", which Safari and Firefox show by themselves. This is for all the others.

// The pictures are inside this file. Browsers load them first, and a phone that has just woken up may
// have a bad connection.

interface Message {
	/** What the browser can show, and the address that a tap opens */
	notification: NotificationOptions & { title: string; navigate: string };
}

sw.addEventListener('push', (event: PushEvent) => {
	const { title, navigate, ...options } = read(event.data);
	event.waitUntil(
		sw.registration.showNotification(title, {
			icon,
			// Android only uses its shape, in one colour
			badge: shape,
			...options,
			data: navigate
		})
	);
});

/** Browsers insist on a notification for every message, so there is one even if this fails. */
function read(data: PushMessageData | null): Message['notification'] {
	try {
		return (data!.json() as Message).notification;
	} catch {
		return { title: 'SudokuSu', navigate: '/' };
	}
}

sw.addEventListener('notificationclick', (event: NotificationEvent) => {
	event.notification.close();
	event.waitUntil(openPage(new URL(event.notification.data, sw.location.origin).href));
});

/** In the game that is open already, if there is one. It saves itself when it goes to another page. */
async function openPage(address: string) {
	const pages = await sw.clients.matchAll({ type: 'window' });
	const page = pages.find(({ url }) => url === address) ?? pages[0];
	if (!page) return sw.clients.openWindow(address);
	await page.focus();
	if (page.url !== address) await page.navigate(address);
}

// An older version would show nothing. So a page asks this before it offers notifications.
sw.addEventListener('message', ({ data, ports }: ExtendableMessageEvent) => {
	if (data === 'can you show notifications?') ports[0].postMessage(true);
});
