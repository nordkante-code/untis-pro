importScripts("store.js");
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let m = {};
  try { m = event.data.json(); } catch (_) { /* leere Nachricht */ }
  const title = String(m.title || "Untis Pro"), body = String(m.body || "");
  event.waitUntil((async () => {
    // Die Anzeige zuerst: iOS schaltet Nachrichten ab, wenn auf einen Push keine folgt
    await self.registration.showNotification(title, { body, icon: "icon-192.png" });
    try { await addMessage({ title, body, time: Date.now() }); } catch (_) { /* Verlauf ist nicht wichtig */ }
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
