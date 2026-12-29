// Guarda só o esqueleto do app. Dados e fotos nunca ficam neste cache.
const C = 'chameguinho-2', F = ['./', 'casal.js', 'supabase.js', 'coalas.webp', 'ela.webp', 'ele.webp', 'folha1.webp', 'folha2.webp', 'folha3.webp', 'titulo.woff2', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.titulo || 'Chameguinho', { body: d.texto || 'Tem novidade para você', icon: 'icone-192.png', badge: 'icone-192.png', data: { tela: d.tela || 'hoje' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./'))); });
