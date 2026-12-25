import { expect, test as base, type CDPSession, type Worker } from '@playwright/test';
import { knowsTutorial } from './player';

// Players cannot turn notifications on yet. The part that shows them has to be on every device before.

const MATCH = '/match/K7RM4P';
const message = (address: string) => ({
	web_push: 8030,
	notification: {
		title: 'Your Turn',
		body: '9×9 with Ada, Ben and 2 more',
		navigate: address,
		tag: 'one-match'
	}
});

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

const test = base.extend<{ background: Background }>({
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
test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send one');
test.use({
	// The smaller one that tests normally use has no notifications
	channel: 'chromium',
	// Keeps them away from the desktop of this computer, which would show them and close them again
	launchOptions: { env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' } }
});

const shown = (worker: Worker) =>
	worker.evaluate(async () => {
		const { registration } = globalThis as unknown as Inside;
		const all = await registration.getNotifications();
		return all.map(({ title, body, tag }) => ({ title, body, tag }));
	});

test('a message is shown as a notification, and the next one takes its place', async ({
	background: { worker, receive }
}) => {
	const { notification } = message('https://sudokusu.app' + MATCH);
	await receive(JSON.stringify(message(notification.navigate)));
	const { title, body, tag } = notification;
	expect(await shown(worker)).toEqual([{ title, body, tag }]);

	const next = { ...notification, title: 'Less than 3 hours left' };
	await receive(JSON.stringify({ web_push: 8030, notification: next }));
	expect(await shown(worker)).toEqual([{ title: next.title, body, tag }]);
});

test('a message that this version cannot read still says who it is from', async ({
	background: { worker, receive }
}) => {
	await receive('not what we expect');
	expect(await shown(worker)).toMatchObject([{ title: 'SudokuSu' }]);
});

test('a page can ask whether notifications would be shown', async ({ page, background }) => {
	expect(background.worker.url()).toContain('service-worker');
	const answer = await page.evaluate(async () => {
		const { active } = await navigator.serviceWorker.ready;
		const { port1, port2 } = new MessageChannel();
		const answer = new Promise((resolve) => (port1.onmessage = ({ data }) => resolve(data)));
		active!.postMessage('can you show notifications?', [port2]);
		return answer;
	});
	expect(answer).toBe(true);
});

/** Taps the notification. A test cannot do that, so this tells the game that it happened. */
const tap = (worker: Worker) =>
	worker.evaluate(async () => {
		const inside = globalThis as unknown as Inside;
		const { registration } = inside;
		const [notification] = await registration.getNotifications();
		// Browsers only allow these after a real tap
		let work: Promise<unknown> | undefined;
		inside.ExtendableEvent.prototype.waitUntil = (promise) => (work = promise);
		inside.WindowClient.prototype.focus = async function () {
			return this;
		};
		dispatchEvent(new inside.NotificationEvent('notificationclick', { notification }));
		await work;
		return (await registration.getNotifications()).length;
	});

test('a tap opens what the message is about, in the page that is there already', async ({
	page,
	context,
	background: { worker, receive }
}) => {
	const address = new URL('/about', page.url()).href;
	await receive(JSON.stringify(message(address)));
	expect(await shown(worker)).toHaveLength(1);
	expect(await tap(worker)).toBe(0);
	await expect(page).toHaveURL(address);
	expect(context.pages()).toHaveLength(1);
});
