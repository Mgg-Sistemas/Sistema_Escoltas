/* ============================================================
   Sistema de Escoltas · Service Worker de notificaciones (Web Push)
   Solo PUSH: sin caché ni handler de `fetch`, para no interferir con
   la carga ni con las actualizaciones de la aplicación.
   ============================================================ */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Sistema de Escoltas';
  const options = {
    body: data.body || data.message || '',
    icon: data.icon || '/favicon.png',
    badge: '/favicon.png',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { url: data.url || data.link || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const cliente of clientes) {
      if ('focus' in cliente) {
        try {
          await cliente.focus();
          if (url && 'navigate' in cliente) await cliente.navigate(url);
          return;
        } catch {
          /* si no deja navegar, al menos quedó enfocada */
        }
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
