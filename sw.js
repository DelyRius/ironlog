// IronLog Service Worker
// Verzija cache-a — povećaj broj pri svakom update-u
const CACHE_NAME = 'ironlog-v1';

// Resursi koji se cachiraju za offline rad
const ASSETS = [
  '/ironlog/trening-plan.html',
  '/ironlog/manifest.json',
  '/ironlog/icon-192.png',
  '/ironlog/icon-512.png',
  // Vanjske knjižnice — cachiramo ih lokalno
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800&family=Barlow:wght@300;400;500;600&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'
];

// ── INSTALL: preuzmi i cacheiraj sve resurse ──
self.addEventListener('install', event => {
  console.log('[SW] Install — caching assets');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Cachiramo jedan po jedan — ako neki fail, nastavljamo
      return Promise.allSettled(
        ASSETS.map(url =>
          cache.add(url).catch(err => {
            console.warn('[SW] Could not cache:', url, err);
          })
        )
      );
    }).then(() => {
      console.log('[SW] Install complete');
      return self.skipWaiting(); // odmah aktiviraj novi SW
    })
  );
});

// ── ACTIVATE: očisti stare cache verzije ──
self.addEventListener('activate', event => {
  console.log('[SW] Activate');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: Cache-first strategija ──
// Prvo pokušaj iz cachea, ako nema — idi na mrežu i cacheiraj
self.addEventListener('fetch', event => {
  // Ignoriraj ne-GET zahtjeve
  if (event.request.method !== 'GET') return;

  // Ignoriraj chrome-extension i sl.
  if (!event.request.url.startsWith('http')) return;

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) {
        // Nađeno u cacheu — vrati odmah
        // Background fetch za update (stale-while-revalidate)
        fetch(event.request).then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, networkResponse.clone());
            });
          }
        }).catch(() => {}); // tiho ignoriraj mrežne greške
        return cachedResponse;
      }

      // Nije u cacheu — idi na mrežu
      return fetch(event.request).then(networkResponse => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'opaque') {
          return networkResponse;
        }
        // Cacheiraj novi resurs
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, networkResponse.clone());
        });
        return networkResponse;
      }).catch(() => {
        // Nema mreže i nema cachea — vrati offline fallback
        return caches.match('/ironlog/trening-plan.html');
      });
    })
  );
});

// ── Background Sync (za buduće API pozive ako dodam) ──
self.addEventListener('sync', event => {
  console.log('[SW] Background sync:', event.tag);
});

// ── Push notifikacije (za alarme) ──
self.addEventListener('push', event => {
  const data = event.data ? event.data.json() : {};
  self.registration.showNotification(data.title || 'IronLog', {
    body: data.body || 'Obavijest',
    icon: '/ironlog/icon-192.png',
    badge: '/ironlog/icon-192.png',
    tag: 'ironlog-notif',
    renotify: true,
  });
});
