// Garde le jeu sur le téléphone pour y jouer sans internet. Une nouvelle version sert au lancement suivant.
const C = 'jeu-7b7e6a8390', F = ["./", "index.html", "game.js", "three.module.min.js", "three.core.min.js", "manifest.webmanifest", "icon-180.png", "icon-512.png", "fonts/lilita-one.woff2", "fonts/nunito-700.woff2", "fonts/nunito-900.woff2"];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('jeu-') && n !== C).map(n => caches.delete(n))))));
addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
