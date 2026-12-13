/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

const BASE = new URL(self.registration.scope).pathname; // "/" or "/codr/"

// Precache the entire app shell so launching from the iPad Home Screen works 100% offline.
const manifest = self.__WB_MANIFEST;
precacheAndRoute(manifest);
cleanupOutdatedCaches();

// Network-first for HTML navigations when online (so refreshing always picks up the latest
// index.html + inlined CSS + matching JS bundle), falling back instantly to precached index.html offline.
if (manifest.some((e) => (typeof e === 'string' ? e : e.url).endsWith('index.html'))) {
  const indexUrl = `${BASE}index.html`;
  registerRoute(
    new NavigationRoute(
      async ({ request }) => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3000);
          try {
            const res = await fetch(request, { cache: 'no-cache', signal: controller.signal });
            if (res.ok) return res;
          } finally {
            clearTimeout(timer);
          }
        } catch {
          // Offline or timed out — serve precached app shell
        }
        const cached = await matchPrecache(indexUrl);
        return cached ?? fetch(request);
      },
      {
        denylist: [new RegExp(`^${BASE}projects/`), /^\/__dev-project/],
      },
    ),
  );
}

self.skipWaiting();
clientsClaim();

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'CLAIM') event.waitUntil(self.clients.claim());
});
