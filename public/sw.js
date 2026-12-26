self.addEventListener('push', e => {
  const { title, body } = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(title || 'Us in 2027', { body: body || 'You have a new message.', icon: '/icon.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(open => (open[0] ? open[0].focus() : self.clients.openWindow('/#today'))));
});
