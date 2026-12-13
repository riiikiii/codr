/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

const BASE = new URL(self.registration.scope).pathname; // "/" or "/codr/"

// Precache the entire app shell so launching from the iPad Home Screen works 100% offline.
const manifest = self.__WB_MANIFEST;
precacheAndRoute(manifest);
cleanupOutdatedCaches();

// Offline SPA navigation fallback (only in production builds where index.html is precached).
if (manifest.some((e) => (typeof e === 'string' ? e : e.url).endsWith('index.html'))) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL(`${BASE}index.html`), {
      denylist: [new RegExp(`^${BASE}projects/`), /^\/__dev-project/],
    }),
  );
}

self.skipWaiting();
clientsClaim();

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'CLAIM') event.waitUntil(self.clients.claim());
});
