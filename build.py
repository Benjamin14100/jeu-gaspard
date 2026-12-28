"""Fabrique la version à installer (dossier docs/) à partir de src/."""
import hashlib, shutil, os, json
src, out = 'src/', 'docs/'
os.makedirs(out + 'fonts', exist_ok=True)
for f in ['game.js', 'three.module.min.js', 'three.core.min.js']: shutil.copy(src + f, out + f)
h = open(src + 'index.html').read()
def r(a, b):
    global h
    assert h.count(a) == 1, a; h = h.replace(a, b)
i = h.index('<link rel="stylesheet"'); j = h.index('>', i) + 1
h = h[:i] + '''<meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Gaspard">
<meta name="theme-color" content="#12a5bd">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-180.png">
<style>
@font-face{font-family:"Lilita One";src:url(fonts/lilita-one.woff2) format("woff2");font-display:swap}
@font-face{font-family:Nunito;font-weight:700;src:url(fonts/nunito-700.woff2) format("woff2");font-display:swap}
@font-face{font-family:Nunito;font-weight:900;src:url(fonts/nunito-900.woff2) format("woff2");font-display:swap}
#tip{inset:0;z-index:9;background:var(--sea);display:grid;place-items:center;text-align:center}
#tip>div{background:var(--paper);border-radius:24px;padding:16px 22px;width:min(480px,88%)}
#tip h2{margin:0 0 8px;font-weight:400;font-size:26px}#tip p{margin:8px 0;font-size:17px}
#tip svg{width:22px;height:22px;vertical-align:-4px;fill:none;stroke:#1f6fe5;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#tip button{margin-top:6px;min-height:44px;border-radius:14px;background:#efe1c4;padding:4px 20px}
</style>''' + h[j:]
i = h.index('<meta name="claude:search"'); h = h[:i] + h[h.index('\n', i) + 1:]
r('<div id="load"', '''<div id="tip" class="panel" hidden><div><h2 class="big">Mets le jeu sur ton écran d'accueil</h2>
<p>1. Touche <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg> <b>Partager</b> dans Safari</p><p>2. Choisis <b>Sur l'écran d'accueil</b></p><p>3. Ouvre le jeu avec sa nouvelle icône</p><button id="tipNo">Jouer ici quand même</button></div></div>
<div id="load"''')
r('<script type="importmap">', '''<script>
if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!navigator.standalone){const t=document.getElementById('tip');t.hidden=false;document.getElementById('tipNo').onclick=()=>{t.hidden=true}}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
</script>
<script type="importmap">''')
open(out + 'index.html', 'w').write(h)
json.dump({'name': 'Le jeu de Gaspard', 'short_name': 'Gaspard', 'lang': 'fr', 'id': './', 'start_url': './', 'scope': './', 'display': 'fullscreen', 'orientation': 'landscape', 'background_color': '#12a5bd', 'theme_color': '#12a5bd', 'icons': [{'src': f'icon-{n}.png', 'sizes': f'{n}x{n}', 'type': 'image/png'} for n in (180, 512)]}, open(out + 'manifest.webmanifest', 'w'), ensure_ascii=False, indent=1)
files = ['index.html', 'game.js', 'three.module.min.js', 'three.core.min.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'fonts/lilita-one.woff2', 'fonts/nunito-700.woff2', 'fonts/nunito-900.woff2']
v = hashlib.sha256(b''.join(open(out + f, 'rb').read() for f in files)).hexdigest()[:10]
open(out + 'sw.js', 'w').write(f'''// Garde le jeu sur le téléphone pour y jouer sans internet. Une nouvelle version sert au lancement suivant.
const C = 'jeu-{v}', F = {json.dumps(['./'] + files)};
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, {{ cache: 'reload' }})))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('jeu-') && n !== C).map(n => caches.delete(n))))));
addEventListener('fetch', e => {{ if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(C).then(c => c.match(e.request, {{ ignoreSearch: true }})).then(r => r || fetch(e.request))); }});
''')
print('docs', v)
