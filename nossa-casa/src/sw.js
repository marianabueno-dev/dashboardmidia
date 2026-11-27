/* Service worker: recebe as notificações push (Firebase Cloud Messaging) e guarda o app para abrir rápido. */
import { initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

importScripts("/firebase-config.js");

const CACHE = "nossa-casa-v1";
const SHELL = ["/", "/index.html", "/app.js", "/firebase-config.js", "/manifest.webmanifest", "/icons/icon-192.png"];

try {
  const app = initializeApp(self.FIREBASE_CONFIG);
  const messaging = getMessaging(app);
  // Mensagens com "notification" são exibidas automaticamente pelo SDK quando o app está fechado.
  // Este callback só existe para mensagens sem notificação (não usamos).
  onBackgroundMessage(messaging, () => {});
} catch (e) {
  // Sem configuração ainda: o app abre a tela de configuração.
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/__/")) return;
  // Rede primeiro; se estiver sem internet, usa a cópia guardada.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("/index.html") : undefined)))
  );
});

// Fallback para cliques em notificações que não tragam link próprio.
self.addEventListener("notificationclick", (event) => {
  const hash = event.notification && event.notification.data && event.notification.data.hash;
  if (!hash) return;
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(`/#${hash}`).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(`/#${hash}`);
    })
  );
});
