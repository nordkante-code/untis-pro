importScripts("store.js");
const FILES = ["./", "style.css", "key.js", "store.js", "plan.js", "app.js", "manifest.webmanifest", "icon-192.png"];
const CACHE = "untis-pro";
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Ohne Internet öffnet sich die App aus dem Zwischenspeicher
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const answer = await fetch(event.request);
      if (answer.ok) await cache.put(event.request, answer.clone());
      return answer;
    } catch (e) {
      const saved = await cache.match(event.request, { ignoreSearch: true });
      if (saved) return saved;
      throw e;
    }
  })());
});

self.addEventListener("push", (event) => {
  let m = {};
  try { m = event.data.json(); } catch (_) { /* leere Nachricht */ }
  const title = String(m.title || "Untis Pro"), body = String(m.body || "");
  event.waitUntil((async () => {
    // Die Anzeige zuerst: iOS schaltet Nachrichten ab, wenn auf einen Push keine folgt
    await self.registration.showNotification(title, { body, icon: "icon-192.png" });
    try { await addMessage({ title, body, time: Date.now() }); } catch (_) { /* Verlauf ist nicht wichtig */ }
    try { if (m.plan) await savePlan(m.plan); } catch (_) { /* die nächste Nachricht bringt ihn wieder mit */ }
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage("neu");
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    return open.length ? open[0].focus() : self.clients.openWindow("./");
  })());
});
