/* Cache only the public QR card, never CRM data or authenticated responses. */
const CARD_PATH = "/tarjeta-qr/index.html";
const CARD_CACHE_PREFIX = "gestion-tarjeta-qr-";
const CARD_CACHE = CARD_CACHE_PREFIX + "v1";
const CARD_ASSETS = [
  CARD_PATH,
  "/tarjeta-qr/datnya-foto.webp",
  "/tarjeta-qr/qr-contacto.svg",
  "/tarjeta-qr/poppins-400.woff2",
  "/tarjeta-qr/poppins-600.woff2",
  "/tarjeta-qr/poppins-800.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CARD_CACHE);
      await cache.addAll(
        CARD_ASSETS.map((path) => new Request(path, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith(CARD_CACHE_PREFIX) && name !== CARD_CACHE,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.search
  )
    return;

  if (CARD_ASSETS.includes(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CARD_CACHE);
        return (await cache.match(url.pathname)) ?? fetch(request);
      })(),
    );
    return;
  }

  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch (error) {
          const cache = await caches.open(CARD_CACHE);
          const card = await cache.match(CARD_PATH);
          if (card) return card;
          throw error;
        }
      })(),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    payload = {};
  }
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(payload?.date || "")
    ? payload.date
    : "";
  event.waitUntil(
    self.registration.showNotification(
      typeof payload?.title === "string"
        ? payload.title
        : "Gestión de Clientes",
      {
        body:
          typeof payload?.body === "string"
            ? payload.body
            : "Revisa tu agenda.",
        icon: "/app-icon-dm-192.png",
        badge: "/app-icon-dm-192.png",
        tag: typeof payload?.tag === "string" ? payload.tag : "gestion-aviso",
        data: { url: targetDate ? "/?agenda=" + targetDate : "/" },
      },
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url || "/";
  const url = new URL(path, self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find((client) => {
        const current = new URL(client.url);
        return current.origin === url.origin && current.pathname === "/";
      });
      if (existing) {
        await existing.focus();
        existing.postMessage({
          type: "OPEN_AGENDA",
          date: url.searchParams.get("agenda"),
        });
      } else {
        await self.clients.openWindow(url.href);
      }
    })(),
  );
});
