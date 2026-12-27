// Shows notifications and lets the app open without a connection.
// Only the empty app page and its code are cached, never entries or other /api data.
const CACHE = 'homekart-shell';
const NAVIGATION_TIMEOUT_MS = 4000;

async function cacheShell(response) {
  const html = await response.clone().text();
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || [])];
  const cache = await caches.open(CACHE);
  await Promise.all(
    assets.map(async (url) => {
      if (!(await cache.match(url))) await cache.add(url);
    })
  );
  // Saved last, so a stored page always has its code. Then drop old versions.
  await cache.put('/', response);
  const keep = new Set(assets.map((url) => new URL(url, self.location.origin).href));
  for (const request of await cache.keys()) {
    if (request.url.includes('/_next/static/') && !keep.has(request.url)) {
      await cache.delete(request);
    }
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    fetch('/', { cache: 'no-store' })
      .then((response) => (response.ok ? cacheShell(response) : undefined))
      .catch(() => undefined)
  );
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate' && url.pathname === '/') {
    const fresh = fetch(event.request).then((response) => {
      if (response.ok && !response.redirected) {
        event.waitUntil(cacheShell(response.clone()).catch(() => undefined));
      }
      return response;
    });
    const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS));
    event.respondWith(
      Promise.race([fresh, timeout])
        .catch(() => undefined)
        .then(async (response) => response || (await caches.match('/')) || fresh)
    );
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
  }
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Fall through to the default text; iOS requires a visible notification.
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(message.title || 'HomeKart', {
        body: message.body || 'A new entry was added.',
        icon: '/icon-192.png',
        data: { url: message.url || '/' },
      }),
      // So the bell of an open app counts it.
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windows) => windows.forEach((client) => client.postMessage({ arrived: true }))),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      if (windows.length === 0) return self.clients.openWindow(url);
      // Tell the open app where to go, rather than reloading it mid-edit.
      windows[0].postMessage({ open: url });
      return windows[0].focus();
    })
  );
});
