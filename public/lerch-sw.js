// La agenda exige conexión para evitar el uso de saldos y disponibilidad desactualizados.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate' && new URL(event.request.url).origin === location.origin)
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:12%;font:18px system-ui;color:#573344"><h1>Lerch Nails</h1><p>Sin conexión. Vuelve a conectarte para consultar la agenda.</p><button onclick="location.reload()">Reintentar</button></body></html>',
            { headers: { 'Content-Type': 'text/html;charset=UTF-8' } },
          ),
      ),
    );
});
if (self.PushManager) {
  importScripts(
    './vendor/firebase-app-compat.js',
    './vendor/firebase-messaging-compat.js',
    './js/config/firebase-config.js',
  );
  firebase.initializeApp(firebaseConfig);
  firebase.messaging();
}
