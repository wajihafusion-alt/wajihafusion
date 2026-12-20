importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
const firebaseConfig={apiKey:'AIzaSyBH7G4S7KpI5b-0RN7lLVcBxmMX1fg_Mmg',authDomain:'wajiha-fusion-8f325.firebaseapp.com',projectId:'wajiha-fusion-8f325',storageBucket:'wajiha-fusion-8f325.firebasestorage.app',messagingSenderId:'615401040029',appId:'1:615401040029:web:bf39f433a5407e11158c74'};
try{if(!firebase.apps.length)firebase.initializeApp(firebaseConfig);const messaging=firebase.messaging();messaging.onBackgroundMessage(payload=>{const n=payload.notification||payload.data||{};return self.registration.showNotification(n.title||'Wajiha Fusion Admin',{body:n.body||'নতুন আপডেট এসেছে',icon:'./icons/admin-192.png',badge:'./icons/admin-192.png',tag:payload.data?.tag||'wf-admin',data:{url:payload.data?.url||'./admin.html'}})});}catch(e){console.error('Firebase messaging init failed',e)}
const CACHE = 'wajiha-admin-shell-v78';
const SHELL = ['./admin.html', './wf-invoice.js?v=20261206-receiptbutton1', './admin.css?v=20261210-fullcolornames1', './styles.css?v=20261124-referralwallet2', './admin.js?v=20261213-color-autosync-off1', './supplier.js?v=20261208-importcolors1', './faq-admin.js?v=20261206-faqmanagement1', './faq-admin.css?v=20261206-faqmanagement1', './config.js', './admin-manifest.webmanifest', './icons/admin-192.png', './icons/admin-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Auth shell files must always come from the network; never restore stale cached JS/HTML.
  if (url.pathname.endsWith('/admin.html') || url.pathname.endsWith('/admin.js') || url.pathname.endsWith('/config.js')) {
    event.respondWith(fetch(new Request(event.request, { cache: 'no-store' })));
    return;
  }
  event.respondWith(fetch(event.request).then(response => {
    if (response && response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); }
    return response;
  }).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./admin.html') : undefined))));
});


/* Web Push: notifications are received by the Admin PWA service worker,
   including when the PWA window is closed. */
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Wajiha Fusion Admin';
  const options = {
    body: data.body || 'নতুন Admin Notification এসেছে।',
    icon: './icons/admin-192.png',
    badge: './icons/admin-192.png',
    tag: data.tag || 'wf-admin-' + Date.now(),
    renotify: true,
    data: { url: data.url || './admin.html' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './admin.html', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
