import { self as sw } from '$app/service-worker';
import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';
import './notifications.ts';

const CACHE = `game-sudokusu-${version}`;

/** Every address of the game opens with this page, and the game then reads the address itself. */
const START_PAGE = '/';
/** The others can be read without the game */
const PAGES = [START_PAGE, '/about', '/privacy'];

// All that the game needs without a connection. It is saved once per version and nothing is added
// later, so the page always fits its files, and answers about players can never end up here.
const FILES = [
	...immutable.map(({ path }) => asset(path as AssetPath)),
	asset('ios/64.png'),
	asset('christmas/64.png')
];

/** How long the server may take before the saved game opens, in milliseconds */
const PATIENCE = 4000;

sw.addEventListener('install', (event: ExtendableEvent) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) =>
				cache.addAll([...PAGES.map((page) => new Request(page, { cache: 'reload' })), ...FILES])
			)
	);
});

sw.addEventListener('activate', (event: ExtendableEvent) => {
	async function deleteOldCaches() {
		for (const key of await caches.keys()) {
			if (key !== CACHE) await caches.delete(key);
		}
	}

	event.waitUntil(deleteOldCaches());
});

sw.addEventListener('fetch', (event: FetchEvent) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== 'GET' || origin !== sw.location.origin) return;

	// On the way back from Google, which only the server can answer
	if (pathname.startsWith('/oauth/')) return;
	if (request.mode === 'navigate') event.respondWith(openPage(request, pathname));
	else if (FILES.includes(pathname)) event.respondWith(openFile(request, pathname));
	// Everything else goes straight to the server
});

/** True when a page of the server did not get all its files. The saved one has them. */
let areFilesMissing = false;
sw.addEventListener('message', ({ data }: ExtendableMessageEvent) => {
	if (data === 'files are missing') areFilesMissing = true;
});

const saved = (path: string) => caches.match(path, { cacheName: CACHE });

async function openFile(request: Request, path: string): Promise<Response> {
	return (await saved(path)) ?? fetch(request);
}

/** The newest page from the server, or the saved one when the server fails or takes too long. */
async function openPage(request: Request, path: string): Promise<Response> {
	const page = await saved(PAGES.includes(path) ? path : START_PAGE);
	if (!page) return fetch(request);
	if (areFilesMissing) {
		areFilesMissing = false;
		return page;
	}

	const answer = fetch(request).then(
		(response) => (response.status < 500 ? response : page),
		() => page
	);
	const outOfPatience = new Promise<Response>((resolve) =>
		setTimeout(() => resolve(page), PATIENCE)
	);
	return Promise.race([answer, outOfPatience]);
}
