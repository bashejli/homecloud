self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function finish(event, title) {
  try { await event.updateUI({ title }); } catch { /* not available for this event */ }
  const windows = await self.clients.matchAll({ type: 'window' });
  for (const client of windows) client.postMessage(title);
}

self.addEventListener('backgroundfetchsuccess', (e) => e.waitUntil(finish(e, 'Upload complete')));
self.addEventListener('backgroundfetchfail', (e) => e.waitUntil(finish(e, 'Upload failed')));
self.addEventListener('backgroundfetchabort', (e) => e.waitUntil(finish(e, 'Upload cancelled')));
self.addEventListener('backgroundfetchclick', (e) => e.waitUntil(self.clients.openWindow('/')));