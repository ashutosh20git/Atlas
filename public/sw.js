self.addEventListener('push', event => {
  if (!event.data) return;
  const data = event.data.json();
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  event.waitUntil(self.registration.showNotification(data.title || 'ATLAS', {
    body: data.body || 'New upload in a channel you follow',
    data: { url },
    tag: `atlas-${url}`,
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin);
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = clients.find(client => new URL(client.url).origin === url.origin);
    if (existing) { await existing.focus(); await existing.navigate(url.href); }
    else await self.clients.openWindow(url.href);
  })());
});
