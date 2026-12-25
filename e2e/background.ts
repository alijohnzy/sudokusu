import { test as base, type CDPSession, type Page, type Worker } from '@playwright/test';
import { knowsTutorial } from './player';

// The part of the game that also runs while no page is open, for tests about notifications

/** The part of the game that also runs while no page is open, and a way to send it a message */
interface Background {
	worker: Worker;
	receive: (data: string) => Promise<void>;
}

/** What there is in a service worker, and not in a page */
interface Inside {
	/** Only in these tests */
	isShown: Promise<void>;
	registration: ServiceWorkerRegistration;
	ExtendableEvent: { prototype: { waitUntil: (work: Promise<unknown>) => void } };
	WindowClient: { prototype: { focus: () => Promise<unknown> } };
	NotificationEvent: new (type: string, init: { notification: Notification }) => Event;
}

/** Chromium loses a notification when a test looks for it before it is on the screen. */
function noticeNext() {
	const inside = globalThis as unknown as Inside;
	const { registration } = inside;
	const show = ServiceWorkerRegistration.prototype.showNotification;
	inside.isShown = new Promise((resolve, reject) => {
		registration.showNotification = (...message) => {
			const work = show.apply(registration, message);
			work.then(resolve, reject);
			return work;
		};
	});
}

export const test = base.extend<{ background: Background }>({
	background: async ({ page, context }, use) => {
		await context.grantPermissions(['notifications']);
		const devTools: CDPSession = await context.newCDPSession(page);
		const registration = new Promise<string>((resolve) =>
			devTools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
				if (registrations.length) resolve(registrations[0].registrationId);
			})
		);
		await devTools.send('ServiceWorker.enable');

		await knowsTutorial(page);
		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
		// From its second visit on, a page belongs to the service worker
		await page.reload();
		const [worker] = context.serviceWorkers();
		await use({
			worker,
			receive: async (data) => {
				await worker.evaluate(noticeNext);
				await devTools.send('ServiceWorker.deliverPushMessage', {
					origin: new URL(page.url()).origin,
					registrationId: await registration,
					data
				});
				await worker.evaluate(() => (globalThis as unknown as Inside).isShown);
			}
		});
	}
});
/** For test.use. Only Chromium lets a test send a message. */
export const BROWSER = {
	// The smaller one that tests normally use has no notifications
	channel: 'chromium',
	// Keeps them away from the desktop of this computer, which would show them and close them again
	launchOptions: { env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' } }
};

/** For the page or the service worker: remembers the number on the icon of the game */
export const watchIcon = () =>
	Object.assign(navigator, {
		setAppBadge: async (number: number) => void Object.assign(globalThis, { onIcon: number })
	});
export const onIcon = (place: Page | Worker): Promise<number> =>
	(place as Page).evaluate(() => (globalThis as unknown as { onIcon: number }).onIcon);

export const shown = (worker: Worker) =>
	worker.evaluate(async () => {
		const { registration } = globalThis as unknown as Inside;
		const all = await registration.getNotifications();
		return all.map(({ title, body, tag }) => ({ title, body, tag }));
	});

/** Taps the notification. A test cannot do that, so this tells the game that it happened. */
export const tap = (worker: Worker, title: string) =>
	worker.evaluate(async (title) => {
		const inside = globalThis as unknown as Inside;
		const { registration } = inside;
		const all = await registration.getNotifications();
		const notification = all.find((notification) => notification.title === title)!;
		// Browsers only allow these after a real tap
		let work: Promise<unknown> | undefined;
		inside.ExtendableEvent.prototype.waitUntil = (promise) => (work = promise);
		inside.WindowClient.prototype.focus = async function () {
			return this;
		};
		dispatchEvent(new inside.NotificationEvent('notificationclick', { notification }));
		await work;
		return (await registration.getNotifications()).length;
	}, title);
