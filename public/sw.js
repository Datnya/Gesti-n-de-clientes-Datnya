/* Keep business records, credentials and responses out of a service worker cache. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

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
        icon: "/app-icon-192.png",
        badge: "/app-icon-192.png",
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
