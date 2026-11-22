// Guarda la app en el dispositivo para que abra al instante y sin internet.
// La página siempre intenta traer la versión nueva primero; si no hay red, usa la guardada.
// Lo demás (iconos, fuentes, librería de Supabase) se sirve de la copia y se actualiza por detrás.
// Los datos de Supabase nunca pasan por aquí.
const VERSION = "mi-semana-v6";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Notificaciones que manda la función "recordatorios" de Supabase, aunque la app esté cerrada.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data?.text() }; }
  // Globito con tus pendientes de hoy en el ícono de la app (iPhone 16.4+ con la app en inicio).
  const nav = self.navigator;
  const globito = typeof data.badge !== "number" ? Promise.resolve()
    : data.badge > 0 ? nav.setAppBadge?.(data.badge) : nav.clearAppBadge?.();
  event.waitUntil(Promise.all([
    Promise.resolve(globito).catch(() => {}),
    self.registration.showNotification(data.title || "Mi Semana", {
      body: data.body || "",
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: data.tag || "mi-semana",
      renotify: true, // aunque reemplace a una anterior, vuelve a sonar
      requireInteraction: true, // en la laptop se queda en pantalla hasta que la quites
    }),
  ]));
});

// Al tocar la notificación, abre la app (o la trae al frente si ya estaba abierta).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => w.url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return;

  if (req.mode === "navigate") {
    // `no-cache`: siempre pregunta al servidor por la versión nueva (GitHub Pages deja que el
    // navegador reuse la página 10 min, y así veías cambios viejos después de una actualización).
    event.respondWith(
      fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok || res.type === "opaque") {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
