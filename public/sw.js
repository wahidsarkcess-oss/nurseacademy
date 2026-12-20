/*
 * NurseAcademy service worker.
 *
 * What it keeps: the app's own static files (scripts, styles, fonts, icons), the
 * offline page and the offline calculators page. Those pages are built once at
 * deploy time and hold no personal data. It never stores signed-in pages, API
 * answers or anything else that belongs to one person. Lessons and flashcards that a
 * person saves for offline use are kept by the page itself in that person's IndexedDB
 * store, and are deleted when they sign out.
 */
const VERSION = "v2";
const SHELL_CACHE = `na-shell-${VERSION}`;
const STATIC_CACHE = `na-static-${VERSION}`;
const OFFLINE_URL = "/offline";
const CALCULATORS_URL = "/tools/calculators";
// Pages kept whole, with every static file they refer to.
const SHELL_PAGES = [OFFLINE_URL, CALCULATORS_URL];
const SHELL_FILES = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

function isStaticAsset(url) {
  return url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"));
}

/** Fetches the offline pages and every static file they refer to, so they open with no connection. */
async function cacheShell() {
  const shell = await caches.open(SHELL_CACHE);
  const statics = await caches.open(STATIC_CACHE);
  const assets = new Set();
  for (const path of SHELL_PAGES) {
    const page = await fetch(path, { cache: "no-store", credentials: "omit" });
    if (!page.ok) throw new Error(`${path} unavailable`);
    const html = await page.clone().text();
    await shell.put(path, page);
    for (const match of html.matchAll(/["'(](\/_next\/static\/[^"'()\s]+)/g)) assets.add(match[1].replace(/\\u0026/g, "&"));
  }
  for (const path of SHELL_FILES) {
    const res = await fetch(path, { cache: "no-store", credentials: "omit" });
    if (res.ok) await shell.put(path, res);
  }
  for (const asset of assets) {
    if (await statics.match(asset)) continue;
    const res = await fetch(asset, { credentials: "omit" });
    if (res.ok) await statics.put(asset, res);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== SHELL_CACHE && key !== STATIC_CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.origin && event.origin !== self.location.origin) return;
  if (event.data === "refresh-shell") event.waitUntil(cacheShell().catch(() => undefined));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Static files have content-hashed names, so a stored copy is always correct.
  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok && url.pathname.startsWith("/_next/static/")) {
          const copy = res.clone();
          event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.put(request, copy)));
        }
        return res;
      })(),
    );
    return;
  }

  // Pages always come from the network. With no connection, show the offline
  // calculators for their own address and the offline page for any other.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        if (url.pathname === CALCULATORS_URL || url.pathname === `${CALCULATORS_URL}/`) {
          const calculators = await caches.match(CALCULATORS_URL);
          if (calculators) return calculators;
        }
        const offline = await caches.match(OFFLINE_URL);
        return offline || new Response("You are offline.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
      }),
    );
    return;
  }

  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((r) => r || Response.error())));
  }
  // Everything else (API calls, server actions, data for signed-in pages) is never stored.
});
