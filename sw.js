/* Applore Sales CRM — service worker for Web Push (works with the tab closed). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (_) { try { d = { body: event.data && event.data.text() }; } catch (__) {} }
  const title = d.title || 'Applore Sales CRM';
  const options = {
    body: d.body || 'You have a new notification.',
    icon: d.icon || '/icon.png',
    badge: d.badge || '/icon.png',
    tag: d.tag || 'applore-crm',
    renotify: true,
    requireInteraction: !!d.requireInteraction,
    data: { url: d.url || '/?view=report' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/?view=report';
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { try { await c.navigate(url); } catch (_) {} return c.focus(); }
    }
    if (clients.openWindow) return clients.openWindow(url);
  })());
});
