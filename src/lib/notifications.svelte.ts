import { on } from 'svelte/events';
import type { FunctionReturnType } from 'convex/server';
import { account, type Account, type Connection } from './account.svelte.ts';
import { Live } from './components/game/utils/live.svelte.ts';
import { isApple, isInstalled } from './moving.ts';

/** The address where this browser gets its messages. Only there while they are on. */
const ADDRESS = 'notifications';
/** Once the player does not want to be asked again on this device */
const REFUSED = 'no-notifications';

/** How long signing out waits for this, in milliseconds */
const PATIENCE = 2000;

type Devices = Connection['api']['devices'];

const PROBLEMS: Record<NonNullable<FunctionReturnType<Devices['turnOn']>>, string> = {
	UNKNOWN_BROWSER: 'Notifications do not work in this browser yet.',
	TOO_OFTEN: 'That is enough for one day. Please try again tomorrow.'
};

/** What the player can do about notifications on this device */
type Choice =
	| 'on'
	| 'off'
	/** The player has said no to the browser, which does not ask again. */
	| 'blocked'
	/** Apple allows them only for a game on the Home Screen. */
	| 'home screen'
	| 'impossible';

const isPossible = () =>
	'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** A Mac has them in the browser too, and no touch screen. */
const needsHomeScreen = () =>
	isApple && !isInstalled && navigator.maxTouchPoints > 1 && !('PushManager' in window);

/** Whether this device says when it is the player's Turn. The backend sends the messages. */
export class Notifications {
	/** Why turning them on did not work, for the player to read */
	problem: string | null = $state(null);
	/** True while the answer is on its way */
	isBusy = $state(false);
	/** Whether the player has turned them on since this page was opened */
	isNew = $state(false);

	#live = new Live<Devices['look']>();
	#permission: NotificationPermission = $state('default');
	/** Where this browser gets its messages, and the key that it was made with */
	#endpoint: string | undefined = $state();
	#madeWith: string | null = $state(null);
	/** Whether we know all this. It takes until the service worker is there. */
	#isKnown = $state(false);
	#hasRefused = $state(localStorage.getItem(REFUSED) !== null);
	/** The address that the backend has got from this device */
	#saved = $state(localStorage.getItem(ADDRESS));

	/** As far as this device knows, without asking the backend */
	isOn = $derived(this.#saved !== null);

	/** Null while it is not known, or nobody can turn them on yet */
	choice: Choice | null = $derived.by(() => {
		const { answer } = this.#live;
		if (!this.account.isSignedIn || !answer?.key) return null;
		if (needsHomeScreen()) return 'home screen';
		if (!isPossible()) return 'impossible';
		if (!this.#isKnown) return null;
		if (this.#permission === 'denied') return 'blocked';
		// After turning them on, this is still the answer from before
		const isKnownThere = answer.isOn || this.isNew;
		const canArrive = this.#madeWith === answer.key && this.#permission === 'granted';
		return isKnownThere && canArrive ? 'on' : 'off';
	});
	/** Whether a page may offer them next to something else */
	isOffered = $derived(
		!this.#hasRefused && !this.isNew && (this.choice === 'off' || this.choice === 'home screen')
	);

	constructor(private account: Account) {
		// What the player does in another tab counts here too
		addEventListener('storage', this.#read);
	}

	#read = (): void => {
		this.#saved = localStorage.getItem(ADDRESS);
		this.#hasRefused = localStorage.getItem(REFUSED) !== null;
	};

	/** For an effect, while any of this is on the screen */
	follow = (): (() => void) | void => {
		// Only players can ask
		if (!this.account.isSignedIn) return;
		if (isPossible()) {
			this.#look();
			if (!this.#isKnown) return;
		}
		const args = { endpoint: this.#endpoint };
		const stop = this.#live.follow(this.account, (api) => api.devices.look, args);
		// The player can change it in the browser at any time
		const stopLooking = on(document, 'visibilitychange', this.#look);
		return () => {
			stop?.();
			stopLooking();
		};
	};

	#look = async (): Promise<void> => {
		if (!isPossible()) return;
		const { active } = await navigator.serviceWorker.ready;
		if (!(await canShow(active!))) return;
		this.#permission = Notification.permission;
		this.#know(await findSubscription());
		this.#isKnown = true;
	};

	#know(subscription: PushSubscription | null): void {
		this.#endpoint = subscription?.endpoint;
		this.#madeWith = keyOf(subscription);
	}

	/** Only after a tap, because the browser asks the player now. */
	turnOn = async (): Promise<void> => {
		const { key } = this.#live.answer ?? {};
		if (!key || this.isBusy) return;
		this.problem = null;
		// Nothing may come before this, or the tap does not count any more. It can also take forever.
		this.#permission = await Notification.requestPermission();
		if (this.#permission !== 'granted' || this.isBusy) return;
		this.isBusy = true;
		try {
			this.problem = await this.#subscribe(key);
			this.isNew = !this.problem;
		} catch (error) {
			console.error(error);
			this.problem = 'That did not work. Please try again.';
		} finally {
			this.isBusy = false;
		}
	};

	/** Returns why it is not possible. With `instead`, the player does not get a first message. */
	async #subscribe(key: string, instead?: string): Promise<string | null> {
		const { connection, isReachable } = this.account;
		// Convex would wait, and do it when nobody expects it any more
		if (!connection || !isReachable) throw new Error('No connection');
		const { pushManager } = await navigator.serviceWorker.ready;
		const old = await findSubscription();
		// A browser refuses to change the key
		if (old && keyOf(old) !== key) await old.unsubscribe();
		const subscription = await pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: key
		});
		const { endpoint, keys } = subscription.toJSON();
		const problem = await connection.client.mutation(connection.api.devices.turnOn, {
			address: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth },
			key,
			site: location.origin,
			instead
		});
		if (problem) {
			await subscription.unsubscribe();
			this.#know(null);
			return PROBLEMS[problem];
		}
		this.#know(subscription);
		this.#save(endpoint!);
		return null;
	}

	#save(address: string | null): void {
		this.#saved = address;
		if (address === null) localStorage.removeItem(ADDRESS);
		else localStorage.setItem(ADDRESS, address);
	}

	/** Also works without a connection: the browser then refuses the next message. */
	turnOff = async (): Promise<void> => {
		const { connection } = this.account;
		const endpoint = await this.#stop();
		if (connection && endpoint)
			await connection.client.mutation(connection.api.devices.turnOff, { endpoint });
	};

	/** Before signing out, which does not wait for long */
	leave = async (): Promise<void> => {
		// A tab that was asleep has not heard from the others
		this.#read();
		if (!this.isOn) return;
		const outOfPatience = new Promise<void>((resolve) => setTimeout(resolve, PATIENCE));
		await Promise.race([this.turnOff().catch(console.error), outOfPatience]);
	};

	/** This browser gets no more messages. Returns where they went. */
	async #stop(): Promise<string | null> {
		const saved = this.#saved;
		this.isNew = false;
		this.problem = null;
		this.#save(null);
		const subscription = await findSubscription();
		this.#know(null);
		await subscription?.unsubscribe();
		return subscription?.endpoint ?? saved;
	}

	/** Hides the offer for good on this device. The switch on the Matches page stays. */
	refuse = (): void => {
		localStorage.setItem(REFUSED, 'yes');
		this.#hasRefused = true;
	};

	/** For an effect, on every page */
	keepUp = (): (() => void) | void => {
		if (!this.isOn) return;
		// It has ended somewhere else, and the messages are for that player only
		if (this.account.isSignedOut) return void this.#stop().catch(console.error);
		if (!this.account.connection) return;
		this.#compare().catch(console.error);
		const look = () => {
			if (!document.hidden) closeShown();
		};
		look();
		return on(document, 'visibilitychange', look);
	};

	/**
	 * For an effect, on every page. After a few messages without an answer, only the important ones still
	 * come, and coming back on any device is an answer.
	 */
	answer = (): (() => void) | void => {
		const { connection, isNotified } = this.account;
		if (!connection || !isNotified) return;
		return on(document, 'visibilitychange', () => {
			if (document.hidden || !this.account.isReachable) return;
			connection.client.mutation(connection.api.players.visit, {}).catch(console.error);
		});
	};

	/** A browser can have a new address, or none any more. */
	async #compare(): Promise<void> {
		const saved = this.#saved;
		const subscription = await findSubscription();
		if (!saved || subscription?.endpoint === saved) return;
		const key = keyOf(subscription);
		if (key && Notification.permission === 'granted') await this.#subscribe(key, saved);
		else {
			this.#save(null);
			const { client, api } = this.account.connection!;
			await client.mutation(api.devices.turnOff, { endpoint: saved });
		}
	}
}

/** The text that the backend knows it by, or null without one */
function keyOf(subscription: PushSubscription | null): string | null {
	const key = subscription?.options.applicationServerKey;
	if (!key) return null;
	const text = btoa(String.fromCharCode(...new Uint8Array(key)));
	return text.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Without a permission there cannot be one, and not every browser is ready for the question then. */
async function findSubscription(): Promise<PushSubscription | null> {
	if (!isPossible() || Notification.permission !== 'granted') return null;
	const registration = await navigator.serviceWorker.getRegistration();
	return (await registration?.pushManager.getSubscription()) ?? null;
}

/** An old version of the service worker would get the messages, and show nothing. */
function canShow(worker: ServiceWorker): Promise<boolean> {
	const { port1, port2 } = new MessageChannel();
	return new Promise((resolve) => {
		port1.onmessage = () => resolve(true);
		setTimeout(() => resolve(false), PATIENCE);
		worker.postMessage('can you show notifications?', [port2]);
	});
}

/** Whoever has the game open sees all of it there. */
async function closeShown(): Promise<void> {
	const registration = await navigator.serviceWorker?.getRegistration();
	const shown = (await registration?.getNotifications?.()) ?? [];
	for (const notification of shown) notification.close();
}

/** Null without a backend, like the account */
export const notifications = account && new Notifications(account);
