// Shows job alerts, also when GIBISBIG is closed. It does not cache anything.
self.addEventListener('push', (e) => {
  const m = e.data ? e.data.json() : { title: 'New job near you', body: 'Open GIBISBIG to see it.', url: '/#jobs' };
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, icon: '/icon-192.png', data: { url: m.url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url ?? '/#jobs', self.location.origin).href;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow(url);
    await open.navigate(url);
    return open.focus();
  })());
});
