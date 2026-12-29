// Première version jouable du jeu de Gaspard : ville, conduite, tremplins, boost, garage.
import * as T from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- Réglages ----------
const S = 72, N = 11, HALF = S * (N - 1) / 2, ROAD = 14, BLOCK = S - ROAD; // plan de la ville
const G = 19;                       // gravité
const BOOST_TIME = 10, JUMPS_FOR_BOOST = 3, BOOST_GAIN = 25; // pièces par seconde
const RAMP = { len: 9, w: 2.6, h: 3.5, pow: 1.7 }; // pente creusée, raide au bout : on décolle
const GB = [4, 5], PB = [5, 3]; // îlots du garage et du commissariat

const PAINTS = [
  ['Rouge', '#e2352b', 0], ['Bleu', '#1f6fe5', 0], ['Blanc', '#f5f3ec', 0], ['Vert', '#2fa84f', 0],
  ['Jaune', '#ffc61a', 100], ['Orange', '#ff7a1a', 100], ['Rose', '#ff5fa2', 100], ['Violet', '#7a3cf0', 150],
  ['Turquoise', '#10b9b4', 150], ['Noir', '#20232b', 200], ['Citron vert', '#a6e22e', 200], ['Or', '#d9a520', 500],
].map(([name, color, price], id) => ({ id, name, color, price }));

const STICKERS = [
  { id: 0, name: 'Aucun', price: 0 }, { id: 1, name: 'Bandes', price: 150 }, { id: 2, name: 'Étoile', price: 150 },
  { id: 3, name: 'Éclair', price: 200 }, { id: 4, name: 'Numéro 9', price: 200 }, { id: 5, name: 'Flammes', price: 300 },
  { id: 6, name: 'Patte', price: 300 },
];

// L longueur, W largeur, base/hood/deck hauteurs, cab = points de la cabine (arrière bas, arrière haut, avant haut, avant bas)
const VEH = [
  { id: 'cita', name: 'Citadine', price: 300, paint: 1, max: 27, acc: 15, L: 3.7, W: 1.8, base: .35, hood: .95, deck: 1.05, nose: .8, cab: [-1.6, -1.35, .3, .95], roof: 1.65, wr: .36 },
  { id: 'break', name: 'Break', price: 300, paint: 3, max: 27, acc: 15, L: 4.7, W: 1.85, base: .35, hood: .95, deck: 1, nose: .85, cab: [-2.2, -2, .5, 1.1], roof: 1.55, wr: .37 },
  { id: 'camion', name: 'Camionnette', price: 300, paint: 0, max: 27, acc: 15, L: 4.9, W: 1.95, base: .5, hood: 1.15, deck: 1.1, nose: 1.05, cab: [-.35, -.2, .85, 1.3], roof: 1.95, wr: .46, bed: 1 },
  { id: 'buggy', name: 'Buggy', price: 1200, paint: 5, max: 30, acc: 19, jump: 1.18, off: 1, L: 3.9, W: 1.6, base: .55, hood: .95, deck: .95, nose: .7, cab: [-.9, -.7, .3, .8], roof: 1.8, wr: .58, cage: 1 },
  { id: 'quatre', name: '4x4', price: 1500, paint: 3, max: 29, acc: 17, off: 1, L: 4.7, W: 2.1, base: .65, hood: 1.35, deck: 1.4, nose: 1.3, cab: [-2.2, -2.1, .5, .85], roof: 2.2, wr: .56, spare: 1 },
  { id: 'sport', name: 'Sportive', price: 3000, paint: 2, max: 34, acc: 20, L: 4.7, W: 1.95, base: .3, hood: .92, deck: 1, nose: .78, cab: [-1.75, -.95, .3, 1.05], roof: 1.45, wr: .4 },
  { id: 'super', name: 'Supercar', price: 8000, paint: 4, max: 39, acc: 25, L: 4.6, W: 2.1, base: .24, hood: .78, deck: .98, nose: .48, cab: [-1.5, -.45, .3, 1.35], roof: 1.2, wr: .42, wing: .28 },
  { id: 'course', name: 'Course', price: 15000, paint: 0, max: 43, acc: 28, L: 5, W: 2.15, base: .2, hood: .72, deck: .85, nose: .4, cab: [-1.4, -.6, .15, 1], roof: 1.15, wr: .45, wing: .7 },
  { id: 'moto', name: 'Vieille moto', price: 0, paint: 0, max: 29, acc: 22, moto: 1, off: 1, L: 2.3, W: .8, wr: .4 },
  { id: 'motoc', name: 'Moto de course', price: 4000, paint: 4, max: 40, acc: 30, moto: 1, L: 2.4, W: .8, wr: .4, sport: 1 },
];
const V = Object.fromEntries(VEH.map(v => [v.id, v]));

// ---------- Sauvegarde ----------
const KEY = 'jeu-gaspard-v1';
let save = null;
const fresh = car => ({ money: 0, car, own: [car, 'moto'], paints: [0, 1, 2, 3], sticks: [0], deco: {}, mute: false });
const valid = s => s && V[s.car] && Array.isArray(s.own) && s.own.includes(s.car) && Number.isFinite(s.money);
const load = d => { try { const s = d || JSON.parse(localStorage.getItem(KEY)); if (valid(s)) save = s; } catch { } };
const store = () => { try { if (save) localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
const decoOf = id => save?.deco[id] || { paint: V[id].paint, stick: 0 };

// ---------- Fabrique de formes : tout est fusionné en un seul maillage coloré ----------
const plain = g => (g.index ? g.toNonIndexed() : g);
const prism = (() => { const s = new T.Shape([new T.Vector2(-.5, 0), new T.Vector2(.5, 0), new T.Vector2(0, 1)]); return plain(new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5)); })();
const GEO = {
  box: plain(new T.BoxGeometry(1, 1, 1)), cyl: plain(new T.CylinderGeometry(.5, .5, 1, 14)),
  cone: plain(new T.ConeGeometry(.5, 1, 10)), ball: plain(new T.IcosahedronGeometry(.5, 1)), rock: plain(new T.IcosahedronGeometry(.5, 0)), sheet: plain(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), prism,
};
class Build {
  p = []; n = []; c = [];
  static o = new T.Object3D(); static nm = new T.Matrix3(); static v = new T.Vector3(); static col = new T.Color();
  add(g, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const { o, nm, v, col } = Build;
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz, 'YXZ'); o.updateMatrix();
    nm.getNormalMatrix(o.matrix); col.set(color);
    const P = g.attributes.position, M = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(M, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(col.r, col.g, col.b);
    }
    return this;
  }
  box(color, x, y, z, sx, sy, sz, ry = 0) { return this.add(GEO.box, color, x, y + sy / 2, z, sx, sy, sz, 0, ry); }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh(mat) { const m = new T.Mesh(this.geo(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
const matCity = new T.MeshLambertMaterial({ vertexColors: true });
const matCar = new T.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555 });

// ---------- Véhicules (l'avant regarde vers -Z) ----------
const slab = (pts, w, bevel = .07) => plain(new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))),
  { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -(w - bevel * 2) / 2).rotateY(Math.PI / 2));

function carBody(b, s, color) {
  const { L, W, base, hood, deck, nose, cab, roof } = s, f = L / 2, one = [b, 0, 0, 0];
  const put = (g, c) => b.add(g, c, 0, 0, 0);
  put(slab([[-f, base + .12], [-f + .12, base], [f - .15, base], [f, base + .15], [f - .04, nose], [cab[3], hood], [cab[0], deck], [-f + .05, deck - .04]], W), color);
  if (s.cage) { // buggy ouvert
    for (const x of [-1, 1]) {
      b.box('#2b2f3a', x * W * .4, deck, .85, .1, roof - deck, .1); b.box('#2b2f3a', x * W * .4, deck, -.35, .1, roof - deck, .1);
      b.box('#2b2f3a', x * W * .4, roof, .25, .1, .1, 1.3);
    }
    b.box('#3a2f2a', 0, deck, .5, W * .7, .5, .3); b.box(color, 0, roof + .08, .25, W * .86, .08, 1);
  } else {
    put(slab([[cab[0], deck - .08], [cab[1], roof], [cab[2], roof], [cab[3], hood - .08]], W - .28), '#26364c');
    const len = cab[2] - cab[1]; b.box(color, 0, roof - .02, -(cab[1] + cab[2]) / 2, W - .26, .13, len + .1);
    for (const x of [-1, 1]) b.box(color, x * (W / 2 - .15), hood, -(cab[1] + cab[2]) / 2, .1, roof - hood, .12);
  }
  if (s.bed) { b.box('#4a3b30', 0, deck + .02, f * .55 + .12, W - .4, .06, 2.1); b.box('#c98d4b', .3, deck + .05, f * .6, .8, .6, .8); }
  for (const x of [-1, 1]) {
    b.box('#fff6c8', x * W * .34, nose - .22, -f - .03, W * .22, .16, .12); b.box('#d6211b', x * W * .34, deck - .3, f + .02, W * .22, .15, .1);
    b.add(GEO.cyl, '#8b9099', x * W * .22, base + .08, f + .1, .16, .3, .16, Math.PI / 2);
    b.box('#20242e', x * (W / 2 + .1), hood + .02, -cab[3] + .25, .2, .14, .16);
  }
  if (s.wing) { for (const x of [-1, 1]) b.box('#20242e', x * W * .33, deck, f - .3, .09, s.wing, .25); b.box(color, 0, deck + s.wing, f - .28, W, .09, .5); }
  if (s.spare) b.add(GEO.cyl, '#22252c', 0, 1.25, f + .16, .85, .24, .85, Math.PI / 2);
}
function motoBody(b, s, color) {
  b.box('#2b2f3a', 0, .4, .05, .3, .35, .8); b.add(GEO.ball, color, 0, .95, -.25, .46, .42, .85);
  b.box('#1f222a', 0, .88, .42, .32, .14, .75); b.box(color, 0, .85, .85, .3, .16, .4);
  b.box('#8b9099', 0, .5, -.75, .1, .65, .1); b.box('#2b2f3a', 0, 1.15, -.6, .85, .07, .07);
  b.add(GEO.ball, '#fff6c8', 0, .95, -.88, .26, .26, .2); b.box('#d6211b', 0, .9, 1.06, .2, .1, .05);
  if (s.sport) b.box(color, 0, .6, -.72, .42, .5, .4);
  for (const x of [-1, 1]) b.add(GEO.cyl, '#a9afb8', x * .22, .5, .8, .13, .7, .13, Math.PI / 2 - .15);
  // pilote
  b.add(GEO.box, '#22304a', 0, 1.35, .18, .5, .7, .32, -.5); b.add(GEO.ball, color, 0, 1.88, -.12, .46, .46, .5); b.box('#141821', 0, 1.8, -.35, .32, .14, .08);
  for (const x of [-1, 1]) { b.add(GEO.box, '#22304a', x * .3, 1.36, -.25, .14, .14, .65, .35); b.add(GEO.box, '#1b2435', x * .24, .85, .15, .18, .2, .65, -.4); }
}
const wheelGeo = r => { const b = new Build(); b.add(GEO.cyl, '#1b1d23', 0, 0, 0, r * 2, .28, r * 2, 0, 0, Math.PI / 2); b.add(GEO.cyl, '#c9ced6', 0, 0, 0, r * 1.1, .31, r * 1.1, 0, 0, Math.PI / 2); b.box('#7d838d', 0, -r * .5, 0, .32, r, .08); return b.geo(); };
const wheelSpots = s => s.moto ? [[0, -s.L / 2 + .3], [0, s.L / 2 - .3]] : [-1, 1].flatMap(x => [[x * (s.W / 2 - .06), -s.L * .31], [x * (s.W / 2 - .06), s.L * .31]]);

const stickTex = {};
function drawSticker(id, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.scale(size / 128, size / 128);
  const poly = (pts, fill) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1d2433'; x.lineJoin = 'round'; x.stroke(); };
  if (id === 1) { x.fillStyle = '#fff'; x.fillRect(34, 0, 22, 128); x.fillRect(72, 0, 22, 128); x.fillStyle = '#1d2433'; for (const a of [30, 56, 68, 94]) x.fillRect(a, 0, 4, 128); }
  if (id === 2) poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 24 : 56, a = i * Math.PI / 5 - Math.PI / 2; return [64 + r * Math.cos(a), 66 + r * Math.sin(a)]; }), '#ffd52e');
  if (id === 3) poly([[74, 6], [28, 72], [58, 72], [48, 122], [100, 50], [68, 50]], '#ffe23b');
  if (id === 4) { x.beginPath(); x.arc(64, 64, 54, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#1d2433'; x.stroke(); x.fillStyle = '#1d2433'; x.font = '900 88px "Lilita One",Arial Black,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('9', 64, 70); }
  if (id === 5) { poly([[8, 6], [120, 6], [112, 74], [98, 50], [86, 116], [72, 62], [60, 124], [46, 60], [32, 104], [26, 48], [14, 80]], '#ff5a1a'); x.lineWidth = 0; x.beginPath(); [[26, 10], [102, 10], [96, 42], [84, 78], [74, 40], [60, 92], [48, 40], [34, 68]].forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.fillStyle = '#ffd52e'; x.fill(); }
  if (id === 6) { x.fillStyle = '#fff'; x.strokeStyle = '#1d2433'; x.lineWidth = 5; for (const [a, b, r, q] of [[64, 86, 32, 26], [24, 52, 13, 17], [49, 28, 13, 17], [79, 28, 13, 17], [104, 52, 13, 17]]) { x.beginPath(); x.ellipse(a, b, r, q, 0, 0, 7); x.fill(); x.stroke(); } }
  return c;
}
function stickerMat(id) { return stickTex[id] ||= (() => { const t = new T.CanvasTexture(drawSticker(id)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); })(); }
const planeGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function makeVehicle(id, deco) {
  const s = V[id], color = PAINTS[deco.paint].color, g = new T.Group(), b = new Build();
  (s.moto ? motoBody : carBody)(b, s, color); g.add(b.mesh(matCar));
  const wg = wheelGeo(s.wr), wheels = wheelSpots(s).map(([x, z]) => { const w = new T.Mesh(wg, matCar); w.castShadow = true; w.rotation.order = 'YXZ'; w.position.set(x, s.wr, z); if (s.moto) w.scale.x = .6; g.add(w); return w; });
  if (deco.stick) {
    const spots = s.moto ? [[1.18, -.25, .4, .55, 0]] : (() => {
      const [, a, c, d] = s.cab, f = s.L / 2, run = f - d, tilt = Math.atan2(s.hood - s.nose, run);
      return [[s.roof + (s.cage ? .18 : .125), s.cage ? .25 : -(a + c) / 2, s.W * .78, Math.min(c - a, s.W * .9) || 1, 0], [(s.hood + s.nose) / 2 + .085, -(d + f) / 2, s.W * .72, run * .86, -tilt]];
    })();
    for (const [y, z, w, l, t] of spots) { const m = new T.Mesh(planeGeo, stickerMat(deco.stick)); m.position.set(0, y, z); m.scale.set(w, 1, l); m.rotation.x = t; g.add(m); }
  }
  g.userData = { wheels, spec: s, geos: [b, wg] };
  return g;
}
function trafficGeo(id, color) {
  const s = V[id], b = new Build(); carBody(b, s, color);
  for (const [x, z] of wheelSpots(s)) b.add(GEO.cyl, '#1b1d23', x, s.wr, z, s.wr * 2, .28, s.wr * 2, 0, 0, Math.PI / 2);
  return b.geo();
}

// ---------- Moteur de rendu ----------
const app = $('app');
const renderer = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(); scene.background = new T.Color('#9fe0f2'); scene.fog = new T.Fog('#9fe0f2', 150, 330);
const cam = new T.PerspectiveCamera(48, 2, 1, 360);
const lights = sc => {
  sc.add(new T.HemisphereLight('#dff4ff', '#e8c990', 2));
  const sun = new T.DirectionalLight('#fff0cf', 2.7); sun.position.set(30, 60, 22); sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536); const c = sun.shadow.camera; c.left = c.bottom = -72; c.right = c.top = 72; c.near = 1; c.far = 170; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
  sc.add(sun, sun.target); return sun;
};
const sun = lights(scene);
let ratio = Math.min(devicePixelRatio || 1, 2), VW = 1, VH = 1;
function resize() {
  let w = innerWidth, h = innerHeight; if (navigator.standalone) h = Math.max(h, $('full').offsetHeight); // sur l'écran d'accueil, iOS oublie parfois la barre du haut
  const turned = h > w && matchMedia('(pointer:coarse)').matches; // téléphone debout : l'écran est couché d'office
  app.classList.toggle('turned', turned); if (turned) [w, h] = [h, w];
  VW = w; VH = h; app.style.width = w + 'px'; app.style.height = h + 'px';
  app.style.setProperty('--u', clamp(Math.min(h / 4.3, w / 8.6), 48, 92) + 'px');
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = gcam.aspect = w / h; cam.updateProjectionMatrix(); gcam.updateProjectionMatrix();
}

// ---------- La ville ----------
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const line = i => -HALF + i * S, mid = i => line(i) + S / 2;
const walls = [], pools = [], ramps = [], towers = [], posts = [];
const garage = { x: 0, z: 0 }, police = { x: 0, z: 0 }, props = [], strolls = [];

const rampH = u => RAMP.h * Math.pow(u, RAMP.pow);
// grandes séries d'objets : on n'envoie à l'écran que ceux qui sont proches et devant nous
const nears = [];
function nearMesh(geo, items, cap) { const mesh = new T.InstancedMesh(geo, matCity, Math.min(cap, items.length || 1)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh); const n = { mesh, items }; nears.push(n); return n; }
function fillNear() {
  const fx = -Math.sin(P.camH), fz = -Math.cos(P.camH);
  for (const { mesh, items } of nears) { let n = 0; const cap = mesh.instanceMatrix.count; for (const it of items) { if (it.off > 0) continue; const dx = it.x - P.x, dz = it.z - P.z, d = dx * dx + dz * dz; if (d > 44000 || (d > 3600 && dx * fx + dz * fz < -20)) continue; mesh.setMatrixAt(n++, it.m); if (n >= cap) break; } mesh.count = n; mesh.instanceMatrix.needsUpdate = true; }
}
// lieux à découvrir
const SPECIAL = { '7_2': 'foire', '1_6': 'foot', '1_7': 'foot', '2_6': 'foot', '2_7': 'foot', '7_7': 'canard', '2_2': 'chien' }, spins = [], ball = { x: line(2), z: line(7), y: 9, vx: 0, vz: 0, vy: 0, cx: line(2), cz: line(7), m: null, wait: 0, slow: 0, mine: false };
const PITCH = { x: 50, z: 38, goal: 8, top: 5.6, r: 2.4 }, STAD = S - ROAD / 2; // le stade occupe quatre îlots réunis
const inStad = (x, z) => Math.abs(x - ball.cx) < STAD && Math.abs(z - ball.cz) < STAD;
function special(k, x, z, b, flat, wall, palm) {
  flat(k === 'foire' ? '#f0cf9a' : '#79c15f', x, z, 50, 50, .16);
  if (k === 'canard') { // canard géant sur son bassin
    b.add(GEO.cyl, '#fff7e6', x, .4, z, 32, .8, 32); b.add(GEO.cyl, '#22c3e6', x, .45, z, 30, .8, 30); wall(x, z, 23, 23, 9);
    b.add(GEO.ball, '#ffd52e', x, 4, z, 14, 8, 17); b.add(GEO.ball, '#ffd52e', x, 10.2, z - 5, 8, 8, 8); b.add(GEO.cone, '#ffd52e', x, 6.4, z + 8, 5, 6, 4, .9); b.add(GEO.ball, '#ff7a1a', x, 9.6, z - 9.4, 4, 1.4, 3.4); for (const e of [-1, 1]) { b.add(GEO.ball, '#1d2433', x + e * 2.4, 11.6, z - 8, 1.1, 1.4, .9); b.add(GEO.ball, '#f5b91f', x + e * 6.6, 4.8, z + 1, 3, 4.6, 9); }
  } else if (k === 'chien') { // statue de chien géante
    b.box('#efe6d2', x, .1, z, 15, 2, 20); wall(x, z, 15, 20, 12); const c = '#d9a05b', d = '#8a5a34';
    b.box(c, x, 6, z + 1, 6, 5, 11); for (const e of [-1, 1]) for (const f of [-1, 1]) b.box(c, x + e * 2, 2.1, z + 1 + f * 4, 1.7, 4.2, 1.7); b.box(c, x, 9.5, z - 6.500, 5.4, 5, 5); b.box('#f3dfc0', x, 9.6, z - 10, 3, 2.2, 2.6); b.add(GEO.ball, '#1d2433', x, 11.8, z - 11.2, 1.5, 1.1, 1); b.box('#ff5a7a', x, 8.2, z - 10.6, 1.4, 1.6, .5);
    for (const e of [-1, 1]) { b.box(d, x + e * 3.1, 9.7, z - 6.200, 1.1, 4.4, 2.6); b.add(GEO.ball, '#1d2433', x + e * 1.4, 12.8, z - 9, .9, 1.2, .5); } b.add(GEO.box, d, x, 12.4, z + 7.6, 1.2, 5, 1.2, .7); b.box('#ff5a4e', x, 9, z - 3.900, 5.8, 1, 1); b.add(GEO.cyl, '#ffc928', x, 8.6, z - 4.6, 1.6, .4, 1.6, Math.PI / 2);
  } else { // fête foraine et grande roue
    const g = new Build(), R = 13; for (let q = 0; q < 24; q++) { const a = q * Math.PI / 12; g.add(GEO.box, q % 2 ? '#ff5a4e' : '#fff', Math.cos(a) * R, Math.sin(a) * R, 0, .7, 3.5, .7, 0, 0, a); } for (let q = 0; q < 6; q++) g.add(GEO.box, '#dfe6ee', 0, 0, 0, .3, R * 2, .3, 0, 0, q * Math.PI / 6);
    const w = g.mesh(matCity); w.position.set(x, 16, z - 8); scene.add(w); const cabs = []; for (let q = 0; q < 8; q++) { const c = new Build(), col = ['#ffc928', '#1f6fe5', '#ff5fa2', '#2fa84f'][q % 4]; c.box(col, 0, -2.6, 0, 2.6, 1.3, 2.2); c.add(GEO.cone, col, 0, .1, 0, 3.4, 1.1, 3.4); c.box('#fff', 0, -1.4, 0, .15, 1.3, .15); const m = c.mesh(matCity); scene.add(m); cabs.push(m); }
    spins.push(t => { w.rotation.z = t * .25; cabs.forEach((m, q) => { const a = t * .25 + q * Math.PI / 4; m.position.set(x + Math.cos(a) * R, 16 + Math.sin(a) * R, z - 8); }); });
    for (const e of [-1, 1]) for (const f of [-1, 1]) b.add(GEO.box, '#2f7bff', x + e * 3.5, 8, z - 8 + f * 2.2, .8, 17.5, .8, 0, 0, e * .4); wall(x, z - 8, 13, 6, 14);
    for (const [q, col] of [[-16, '#ff5a4e'], [0, '#ffc928'], [16, '#7a3cf0']]) { b.box('#fff', x + q, .1, z + 14, 6, 3, 6); b.add(GEO.cone, col, x + q, 4.9, z + 14, 9.500, 3.6, 9.5); b.box('#1d2433', x + q, 6, z + 14, .12, 2.4, .12); b.box(col, x + q + .6, 7.6, z + 14, 1.2, .8, .08); wall(x + q, z + 14, 6, 6, 5); }
  }
  for (const e of [-1, 1]) for (const f of [-1, 1]) palm(x + e * 24, z + f * 22.5);
}

function stadium(x, z, b, flat, wall, palm) {
  const { x: X, z: Z, goal: g, top: h } = PITCH; b.box('#efdfc0', x, -.1, z, STAD * 2, .22, STAD * 2); flat('#79c15f', x, z, 122, 122, .16);
  for (let q = -4; q <= 4; q += 2) flat('#6bb452', x + q * 11.1, z, 11.1, Z * 2, .17);
  for (const e of [-1, 1]) {
    const c = e < 0 ? '#1f6fe5' : '#ff5a4e'; flat('#fff', x + e * X, z, .5, Z * 2, .19); flat('#fff', x, z + e * Z, X * 2, .5, .19);
    flat('#fff', x + e * (X - 13), z, .5, 34, .19); for (const q of [-17, 17]) flat('#fff', x + e * (X - 6.5), z + q, 13, .5, .19);
    // but à la couleur de l'équipe qui le défend, avec son filet
    for (const q of [-g, g]) { b.box(c, x + e * X, .1, z + q, .6, h, .6); posts.push([x + e * X, z + q]); for (let k = 1; k <= 4; k++) b.box('#eef2f8', x + e * (X + k * 1.3), .1, z + q, .12, h, .12); b.box('#eef2f8', x + e * (X + 2.6), h * .5, z + q, 5.2, .12, .12); }
    b.box(c, x + e * X, h, z, .6, .6, g * 2 + .6); for (let q = -g; q <= g; q += 2) { b.box('#eef2f8', x + e * (X + 5.2), .1, z + q, .12, h, .12); b.box('#eef2f8', x + e * (X + 2.6), h, z + q, 5.2, .12, .12); } for (let k = 1; k < 4; k++) b.box('#eef2f8', x + e * (X + 5.2), k * h / 4, z, .12, .12, g * 2); wall(x + e * (X + 5.6), z, .5, g * 2, h);
    // tribunes et spectateurs
    for (const f of [-1, 1]) { for (let k = 0; k < 3; k++) { b.box(k % 2 ? '#fff' : f < 0 ? '#1f6fe5' : '#ff5a4e', x + f * 28, .1, z + e * (Z + 8.5 + k * 3), 34, 1.4 + k * 1.3, 3); for (let q = -15; q <= 15; q += 2.5) if (rnd() < .8) { const px = x + f * 28 + q + rnd(), pz = z + e * (Z + 8.5 + k * 3), y = 1.5 + k * 1.3; b.box(pick(['#ff5a4e', '#1f6fe5', '#ffc928', '#7a3cf0', '#fff', '#2fa84f']), px, y, pz, .9, 1.1, .7); b.box(pick(['#e9b48c', '#8a5a3b', '#f3cfae']), px, y + 1.1, pz, .6, .6, .6); } } wall(x + f * 28, z + e * (Z + 11.5), 34, 9, 6); }
    for (const f of [-1, 1]) { const px = x + e * 56, pz = z + f * 50; b.box('#5b6272', px, .1, pz, .7, 15, .7); b.box('#fff6c8', px, 15, pz, 5, 2, 1); posts.push([px, pz]); palm(x + e * 61, z + f * 20); palm(x + e * 61, z + f * 60); }
  }
  flat('#fff', x, z, .5, Z * 2, .19); for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14; b.add(GEO.box, '#fff', x + Math.cos(a) * 9, .185, z + Math.sin(a) * 9, .5, .02, 2.1, 0, -a); }
  const m = new Build(); m.add(GEO.ball, '#fff', 0, 0, 0, 4.8, 4.8, 4.8); for (const [a, c, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) m.add(GEO.rock, '#1d2433', a * 1.8, c * 1.8, d * 1.8, 1.6, 1.6, 1.6); ball.m = m.mesh(matCity); scene.add(ball.m);
}

(function city() {
  // la ville est découpée en carreaux : seuls ceux que l'on voit sont dessinés
  const palms = [], base = new Build(), tiles = {}, at = (x, z) => tiles[Math.floor((x + HALF) / S / 2) + '_' + Math.floor((z + HALF) / S / 2)] ||= new Build(); let b = base;
  const flat = (c, x, z, w, d, y) => (w > 200 ? base : at(x, z)).add(GEO.sheet, c, x, y, z, w, 1, d);
  const wall = (x, z, w, d, h) => walls.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  const palm = (x, z) => { palms.push([x, z, between(.85, 1.25), rnd() * 6.3]); posts.push([x, z]); };
  // sable, mer, bitume
  const E = HALF + ROAD / 2;
  flat('#f3dca6', 0, 0, E * 2 + 52, E * 2 + 52, -.12); flat('#606573', 0, 0, E * 2, E * 2, 0);
  for (const [r, c] of [[70, '#8fe6e4'], [90, '#3fcbd6'], [700, '#12a5bd']]) flat(c, 0, 0, (E + r) * 2, (E + r) * 2, -.2 - r / 400);
  // marquage
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) for (let k = -22; k <= 22; k += 5.5) { flat('#fff3cf', line(i), mid(j) + k, .28, 2.6, .02); flat('#fff3cf', mid(j) + k, line(i), 2.6, .28, .02); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const d of [-1, 1]) for (let k = -5; k <= 5; k += 2) {
    if (j + d >= 0 && j + d < N) flat('#eef0f2', line(i) + k, line(j) + d * 9, 1, 3, .02);
    if (i + d >= 0 && i + d < N) flat('#eef0f2', line(i) + d * 9, line(j) + k, 3, 1, .02);
  }
  const house = (x, z, face) => {
    const w = between(11, 14), d = between(9, 11), h = between(3.4, 4.6), col = pick(['#fff4e0', '#ffd9c2', '#cfeaf0', '#ffe9a8', '#f7c6cf']), roof = pick(['#d9583b', '#c8472f', '#e07b45', '#3f7f93']);
    const hz = z - face * 5;
    b.box(col, x, .1, hz, w, h, d); b.add(GEO.prism, roof, x, h + .1, hz, d + 1.6, 2.6, w + 1.4, 0, Math.PI / 2); wall(x, hz, w, d, h + 2);
    b.box('#7a4a2f', x - 2, .1, hz + face * d / 2, 1.5, 2.4, .2); b.box('#4f8fb0', x + 2.5, 1.5, hz + face * d / 2, 2.4, 1.3, .2);
    b.box('#fff', x + w * .25, h + 1.6, hz - 1, 1, 1.8, 1);
    const pz = z + face * 7;
    if (rnd() < .72) {
      const px = x + between(-2, 2); flat('#fff7e6', px, pz, 10.5, 7, .2); flat('#22c3e6', px, pz, 8.6, 5, .24); flat('#7be7f5', px - 1.5, pz + .8, 3, .35, .26); flat('#7be7f5', px + 1.8, pz - 1, 2.4, .35, .26);
      pools.push({ x0: px - 4, x1: px + 4, z0: pz - 2.3, z1: pz + 2.3 });
      b.box('#e9e4d8', px + 6.3, .1, pz, .15, 2.4, .15); b.add(GEO.cone, pick(['#ff5a4e', '#ffc928', '#fff']), px + 6.3, 2.8, pz, 3.2, .9, 3.2); b.box('#fff', px + 6.3, .15, pz + 1.6, .8, .3, 2);
    } else for (let k = 0; k < 4; k++) b.add(GEO.rock, pick(['#ff7f9f', '#ffd23f', '#3e9a45']), x + between(-5, 5), .6, pz + between(-2, 2), 1.5, 1.3, 1.5);
    palm(x + (w / 2 + 2) * pick([-1, 1]), z + face * 2);
  };
  const tower = (x, z, w, d, h) => {
    const t = new Build(), col = pick(['#f2efe6', '#ffd3b8', '#bfe3ea', '#f6e3a1', '#e8b7c0', '#dfe6ee']), glass = pick(['#3b7ea1', '#2f6f86', '#4a8fb5']);
    t.box(col, x, .1, z, w, h, d); for (let y = 2; y < h - 1.5; y += 3) t.box(glass, x, y, z, w + .14, 1.5, d + .14);
    for (const k of [-.25, .25]) { t.box(col, x + w * k, .1, z, .8, h, d + .3); t.box(col, x, .1, z + d * k, w + .3, h, .8); }
    t.box('#fff', x, h, z, w + .5, .5, d + .5); t.box('#cfc7b6', x, h + .1, z, w - .6, .45, d - .6);
    const kind = Math.floor(rnd() * 3);
    if (kind === 0) { t.box('#fff', x, h + .5, z, w * .6, .2, d * .45); t.box('#22c3e6', x, h + .55, z, w * .52, .2, d * .36); }
    else if (kind === 1) { t.add(GEO.cyl, '#5b6272', x, h + .65, z, w * .6, .2, w * .6); t.box('#fff', x - .9, h + .68, z, .4, .12, 2.8); t.box('#fff', x + .9, h + .68, z, .4, .12, 2.8); t.box('#fff', x, h + .68, z, 1.8, .12, .4); }
    else { t.box('#9aa3ad', x - w * .2, h + .5, z, 2, 1.4, 2); t.box('#9aa3ad', x + w * .2, h + .5, z + 1, 1.6, 1, 2.4); t.box('#d23f35', x, h + .5, z - d * .3, .2, 4, .2); }
    wall(x, z, w, d, h);
    { const m = t.mesh(matCity.clone()); m.material.transparent = false; scene.add(m); towers.push({ m, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h }); }
  };
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
    const x = mid(i), z = mid(j), ring = Math.min(i, j, N - 2 - i, N - 2 - j), sp = SPECIAL[i + '_' + j]; b = at(x, z);
    if (sp === 'foot') { if (i === 1 && j === 6) stadium(ball.cx, ball.cz, b, flat, wall, palm); continue; }
    b.box('#efdfc0', x, -.1, z, BLOCK, .22, BLOCK); // trottoir
    for (const k of [-19, -6.5, 6.5, 19]) for (const s of [-1, 1]) if (rnd() < .5) rnd() < .5 ? palm(x + k, z + s * 27) : palm(x + s * 27, z + k);
    if (i === GB[0] && j === GB[1]) { // garage
      flat('#d8cdb6', x, z, 50, 50, .14); b.box('#ffc928', x, .1, z - 6, 30, 8, 20); b.box('#1d2433', x, .1, z + 4.1, 24, 6, .3); b.box('#ff5a4e', x, 8, z - 6, 31, 1, 21);
      b.box('#fff', x, 9, z - 6, 20, .3, 12); b.add(GEO.cyl, '#1d2433', x, 9.4, z - 6, 9, .3, 9); b.add(GEO.cyl, '#fff', x, 9.5, z - 6, 4.5, .3, 4.5); wall(x, z - 6, 30, 20, 9);
      garage.x = x; garage.z = z + 17; for (const s of [-1, 1]) b.add(GEO.cyl, '#22252c', x + s * 19, .8, z - 2, 2, 1.6, 2);
    } else if (sp) special(sp, x, z, b, flat, wall, palm);
    else if (i === PB[0] && j === PB[1]) { // commissariat
      flat('#cfd9e6', x, z, 50, 50, .14); b.box('#f5f7fb', x, .1, z - 5, 32, 9, 20); b.box('#1f5fd0', x, 6.2, z - 5, 32.3, 1.6, 20.3); b.box('#2b3a55', x, .1, z + 5.1, 6, 4.4, .3); b.box('#1f5fd0', x, 9, z - 5, 33, .8, 21); b.box('#eef2f8', x, 9.3, z - 5, 31, .7, 19);
      for (const k of [-11, 11]) { b.box('#3b7ea1', x + k, 1.8, z + 5.05, 6, 2.6, .2); for (const q of [-2, -.7, .7, 2]) b.box('#2b3a55', x + k + q, 1.8, z + 5.2, .2, 2.6, .15); }
      b.box('#ff3b30', x - 1.4, 9.9, z + 3.5, 2.4, 1, 1.2); b.box('#2f7bff', x + 1.4, 9.9, z + 3.5, 2.4, 1, 1.2); wall(x, z - 5, 32, 20, 9);
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96; const sx = sc.getContext('2d'); sx.fillStyle = '#fff'; sx.font = '900 84px "Arial Black",Arial,sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.fillText('POLICE', 256, 52);
      const st = new T.CanvasTexture(sc); st.colorSpace = T.SRGBColorSpace; const sm = new T.MeshBasicMaterial({ map: st, transparent: true });
      const face = new T.Mesh(new T.PlaneGeometry(14, 2.6), sm); face.position.set(x, 7, z + 5.35); const top = new T.Mesh(new T.PlaneGeometry(26, 5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: st, transparent: true, color: '#1f5fd0' })); top.position.set(x, 10.06, z - 5); scene.add(face, top);
      police.x = x; police.z = z + 17;
    } else if (ring >= 3) for (const a of [-1, 1]) for (const c of [-1, 1]) tower(x + a * 12.5, z + c * 12.5, between(15, 18), between(15, 18), between(15, 25));
    else if (ring === 2 && (i + j) % 3 === 0) { // parc
      flat('#79c15f', x, z, 50, 50, .16); flat('#f0d9a4', x, z, 50, 4, .18); flat('#f0d9a4', x, z, 4, 50, .18); b.add(GEO.cyl, '#fff7e6', x, .3, z, 13, .6, 13); b.add(GEO.cyl, '#22c3e6', x, .35, z, 11, .6, 11); b.add(GEO.cone, '#e8f9fc', x, 1.8, z, 2, 3, 2); wall(x, z, 9, 9, 2);
      for (const a of [-1, 1]) for (const c of [-1, 1]) { palm(x + a * 15, z + c * 15); for (let k = 0; k < 4; k++) b.add(GEO.rock, pick(['#ff7f9f', '#ffd23f', '#3e9a45', '#fff']), x + a * between(7, 21), .6, z + c * between(7, 21), 1.4, 1.2, 1.4); }
    } else if (ring === 2) for (const a of [-1, 1]) for (const c of [-1, 1]) tower(x + a * 12.5, z + c * 12.5, between(14, 18), between(14, 18), between(6, 10));
    else { flat('#7cc662', x, z, 50, 50, .16); for (const a of [-1, 1]) for (const f of [-1, 1]) house(x + a * 12.5, z + f * 12.5, f); }
  }
  // trottoirs : objets à défoncer et promeneurs (pas devant le garage ni le commissariat)
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
    if ((i === GB[0] && j === GB[1]) || (i === PB[0] && j === PB[1]) || SPECIAL[i + '_' + j] === 'foot') continue; const x = mid(i), z = mid(j); strolls.push([x, z]);
    for (let e = 0; e < 4; e++) for (const k of [-23, -12.7, 0, 12.7, 23]) { const q = rnd(); if (q > .55) continue; const kind = k === 0 && q < .3 ? 'abri' : pick(['poubelle', 'poubelle', 'cartons', 'cartons', 'cagette', 'cone']), a = e * Math.PI / 2, c = Math.round(Math.cos(a)), t = Math.round(Math.sin(a)); props.push({ kind, x: x + c * k + t * 27.3, z: z - t * k + c * 27.3, a, off: 0 }); }
  }
  for (let k = -HALF; k <= HALF; k += 18) for (const s of [-1, 1]) { palm(k, s * (E + 6)); palm(s * (E + 6), k); }
  // tremplins, au milieu des rues
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) for (const v of [0, 1]) if ((i * 2 + j * 3 + v * 2) % 5 === 0) {
    const x = v ? line(i) : mid(j), z = v ? mid(j) : line(i); if (Math.hypot(x - garage.x, z - garage.z) < 22 || inStad(x, z)) continue;
    ramps.push({ x, z, v }); b = at(x, z);
    const put = (c, a, y, len, wd, th, t) => b.add(GEO.box, c, x + (v ? 0 : a), y, z + (v ? a : 0), v ? wd : len, th, v ? len : wd, v ? t : 0, 0, v ? 0 : -t), K = 9;
    for (const q of [-1, 1]) for (let k = 0; k < K; k++) { // lames courbes, à damier
      const u0 = k / K, u1 = (k + 1) / K, h0 = rampH(u0), h1 = rampH(u1), d = RAMP.len / K, a = q * RAMP.len * (1 - (u0 + u1) / 2), l = Math.hypot(d, h1 - h0) + .08, t = Math.atan2(h1 - h0, d) * q;
      put(k > 6 ? '#ffc928' : k % 2 ? '#fff' : '#ff5a4e', a, (h0 + h1) / 2 - .1, l, RAMP.w * 2, .22, t); if (h1 > .3) b.box('#c43c33', x + (v ? 0 : a), 0, z + (v ? a : 0), v ? RAMP.w * 1.92 : d, Math.max(.05, (h0 + h1) / 2 - .25), v ? d : RAMP.w * 1.92);
    }
    for (const e of [-1, 1]) { const px = x + (v ? e * RAMP.w : 0), pz = z + (v ? 0 : e * RAMP.w); b.box('#1d2433', px, 0, pz, .16, RAMP.h + 2, .16); b.box('#ffc928', px + (v ? e * .55 : 0), RAMP.h + 1.1, pz + (v ? 0 : e * .55), v ? 1.1 : .1, .8, v ? .1 : 1.1); }
  }
  scene.add(base.mesh(matCity)); for (const k in tiles) scene.add(tiles[k].mesh(matCity));
  // palmiers
  const p = new Build(); for (let k = 0; k < 4; k++) p.add(GEO.cyl, k % 2 ? '#a9744a' : '#b98355', .12 * k * k * .35, .9 + k * 1.75, 0, .75 - k * .1, 1.8, .75 - k * .1, 0, 0, -.05 * k);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, c = k % 2 ? '#2f9e4c' : '#48b85a'; for (const [r, y, l, t] of [[1, 7.35, 2, .12], [2.6, 6.85, 1.7, -.55]]) p.add(GEO.box, c, .4 + Math.cos(a) * r, y, -Math.sin(a) * r, l, .12, 1.05 - (r > 2 ? .4 : 0), 0, a, t); }
  for (const a of [0, 2, 4]) p.add(GEO.rock, '#7a4a2f', .4 + Math.cos(a) * .4, 6.9, Math.sin(a) * .4, .5, .5, .5);
  const o = new T.Object3D(); nearMesh(p.geo(), palms.map(([x, z, s, r]) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = r; o.updateMatrix(); return { x, z, m: o.matrix.clone() }; }), 260);
})();
const disc = new T.Mesh(new T.CylinderGeometry(4, 4, .3, 32), new T.MeshBasicMaterial({ color: '#ffc928', transparent: true, opacity: .8 }));
disc.position.set(garage.x, .2, garage.z); scene.add(disc);
const beam = new T.Mesh(new T.CylinderGeometry(4, 4, 7, 32, 1, true), new T.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false }));
beam.position.set(garage.x, 3.6, garage.z); scene.add(beam);

const deep = (x, z) => { if (inStad(x, z)) return false; const f = v => { const m = ((v + HALF) % S + S) % S; return Math.min(m, S - m); }; return Math.min(f(x), f(z)) > ROAD / 2 + 4.2 && Math.abs(x) < HALF && Math.abs(z) < HALF; }; // au-delà du trottoir
const inBlock = (x, z) => { if (inStad(x, z)) return true; const f = v => { const m = ((v + HALF) % S + S) % S; return Math.min(m, S - m) > ROAD / 2; }; return Math.abs(x) < HALF && Math.abs(z) < HALF && f(x) && f(z); };
const offRoad = (x, z) => inBlock(x, z) || Math.abs(x) > HALF + ROAD / 2 || Math.abs(z) > HALF + ROAD / 2;
function rampAt(x, z) {
  for (const r of ramps) { const a = r.v ? z - r.z : x - r.x, c = r.v ? x - r.x : z - r.z; if (Math.abs(a) < RAMP.len && Math.abs(c) < RAMP.w + .5) return { r, a, c, h: rampH(1 - Math.abs(a) / RAMP.len), slope: -Math.sign(a || -1) * RAMP.h / RAMP.len * RAMP.pow * Math.pow(1 - Math.abs(a) / RAMP.len, RAMP.pow - 1) }; }
  return null;
}

// ---------- Particules : pièces, flammes, eau ----------
const bits = [], MAXB = 220, bitMesh = new T.InstancedMesh(new T.IcosahedronGeometry(.5, 0), new T.MeshBasicMaterial(), MAXB), bo = new T.Object3D(), bc = new T.Color();
bitMesh.frustumCulled = false; for (let i = 0; i < MAXB; i++) bitMesh.setColorAt(i, bc.set('#fff')); bitMesh.count = 0; scene.add(bitMesh);
const bit = (x, y, z, vx, vy, vz, size, life, color, grav = 0) => { if (bits.length < MAXB) bits.push({ x, y, z, vx, vy, vz, size, life, t: life, color, grav }); };
function burst(x, y, z, n, colors, power = 9) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, p = power * (.4 + Math.random() * .6); bit(x, y, z, Math.cos(a) * p, 6 + Math.random() * 8, Math.sin(a) * p, .55, 1.3, colors[i % colors.length], 24); } }
function stepBits(dt) {
  let n = 0;
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t -= dt; if (b.t <= 0) { bits.splice(i, 1); continue; } b.vy -= b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.grav && b.y < .25) { b.y = .25; b.vy *= -.5; b.vx *= .7; b.vz *= .7; } }
  for (const b of bits) { const k = b.grav ? Math.min(1, b.t * 3) : b.t / b.life; bo.position.set(b.x, b.y, b.z); bo.scale.setScalar(b.size * k); bo.rotation.set(b.t * 6, b.t * 9, 0); bo.updateMatrix(); bitMesh.setMatrixAt(n, bo.matrix); bitMesh.setColorAt(n++, bc.set(b.color)); }
  bitMesh.count = n; bitMesh.instanceMatrix.needsUpdate = true; bitMesh.instanceColor.needsUpdate = true;
}

// ---------- Pièces à ramasser ----------
const coins = [], MAXC = 90, coinMesh = new T.InstancedMesh(new T.CylinderGeometry(.75, .75, .2, 14).rotateX(Math.PI / 2), new T.MeshLambertMaterial({ color: '#ffc928', emissive: '#a86a00' }), MAXC);
coinMesh.frustumCulled = false; coinMesh.castShadow = true; coinMesh.count = 0; scene.add(coinMesh);
function dropCoins(x, z, total, n, power = 8) {
  n = Math.min(n, Math.max(1, Math.floor(total)), MAXC - coins.length); if (total < 1 || n < 1) return;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .5, p = power * (.55 + Math.random() * .6); coins.push({ x, y: 1.2, z, vx: Math.cos(a) * p, vy: 7 + Math.random() * 4, vz: Math.sin(a) * p, t: 0, v: total / n }); }
}
let got = 0, gotT = 0;
function stepCoins(dt) {
  let n = 0;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i]; c.t += dt; c.vy -= 24 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; if (c.y < .95) { c.y = .95; c.vy *= -.4; c.vx *= .6; c.vz *= .6; }
    const d = Math.hypot(P.x - c.x, P.z - c.z); if (c.t > .7 && d < 7 && P.y < 3) { c.x += (P.x - c.x) / d * 16 * dt; c.z += (P.z - c.z) / d * 16 * dt; } // les pièces viennent vers toi
    if (c.t > .7 && d < 2.7 && P.y < 3) { cash(c.v); got += c.v; gotT = .5; sfx.coin(); coins.splice(i, 1); } else if (c.t > 14) coins.splice(i, 1);
  }
  if (gotT > 0 && (gotT -= dt) <= 0) { pop('+' + Math.round(got)); got = 0; }
  for (const c of coins) { bo.position.set(c.x, c.y, c.z); bo.rotation.set(0, c.t * 5, 0); bo.scale.setScalar(c.t > 11 && Math.floor(c.t * 8) % 2 ? .01 : 1); bo.updateMatrix(); coinMesh.setMatrixAt(n++, bo.matrix); }
  coinMesh.count = n; coinMesh.instanceMatrix.needsUpdate = true;
}

// ---------- Objets à défoncer ----------
const KINDS = {
  poubelle: { r: .7, gold: [6, 14], bits: ['#2f8f57', '#1f6b40', '#d8d8d0', '#8a5a34'], make: b => { b.add(GEO.cyl, '#2f8f57', 0, .85, 0, 1.15, 1.7, 1.15); b.add(GEO.cyl, '#1f6b40', 0, 1.78, 0, 1.35, .22, 1.35); b.box('#fff', 0, .8, .57, .5, .5, .08); } },
  cartons: { r: 1.1, gold: [8, 18], bits: ['#c98d4b', '#b57a3a', '#e0ab6d'], make: b => { b.box('#c98d4b', -.6, 0, 0, 1.2, 1.1, 1.2, .2); b.box('#d79d5c', .7, 0, .1, 1.1, .95, 1.1, -.3); b.box('#b57a3a', 0, 1.1, 0, 1.1, .9, 1, .5); b.box('#f1dcae', 0, 2, 0, .25, .03, 1, .5); } },
  cagette: { r: 1, gold: [8, 16], bits: ['#ff7a1a', '#ff9d3c', '#a9744a'], make: b => { b.box('#a9744a', 0, 0, 0, 1.9, .8, 1.3); for (let i = 0; i < 8; i++) b.add(GEO.rock, i % 3 ? '#ff7a1a' : '#e2352b', -.65 + i % 4 * .43, .95, i < 4 ? -.3 : .3, .5, .5, .5); } },
  cone: { r: .55, gold: [3, 7], bits: ['#ff6a1a', '#fff'], make: b => { b.box('#ff6a1a', 0, 0, 0, 1, .12, 1); b.add(GEO.cone, '#ff6a1a', 0, .85, 0, .8, 1.6, .8); b.add(GEO.cyl, '#fff', 0, .8, 0, .5, .3, .5); } },
  abri: { r: 1.7, gold: [30, 50], bits: ['#bfe9f5', '#9fdcf0', '#ff5a4e', '#5b6272'], make: b => { for (const x of [-2.2, 2.2]) for (const z of [-.7, .6]) b.box('#4a5160', x, 0, z, .16, 2.9, .16); b.box('#ff5a4e', 0, 2.9, 0, 5.2, .25, 2.1); b.box('#9fdcf0', 0, .5, -.7, 4.3, 2.1, .08); b.box('#c98d4b', -.4, .6, -.3, 2.8, .14, .6); b.box('#ffc928', 2.2, .4, 0, .2, 2, 1.2); b.box('#1f6fe5', -1.5, 3.1, .9, 1.2, .8, .1); } },
};
for (const k in KINDS) { const K = KINDS[k], b = new Build(); K.make(b); K.list = props.filter(p => p.kind === k); K.list.forEach(p => { bo.position.set(p.x, .1, p.z); bo.rotation.set(0, p.a, 0); bo.scale.setScalar(1.12); bo.updateMatrix(); p.m = bo.matrix.clone(); }); nearMesh(b.geo(), K.list, 130); }
function stepProps(dt) {
  for (const p of props) {
    const dx = P.x - p.x, dz = P.z - p.z, d2 = dx * dx + dz * dz;
    if (p.off > 0) { p.off -= dt; if (p.off <= 0) { if (d2 < 6400) p.off = 5; } continue; } // l'objet revient quand on est loin
    const K = KINDS[p.kind], R = K.r + 1.35; if (d2 > R * R || P.y > 2.2) continue; const sp = Math.hypot(P.vx, P.vz); if (sp < 3) continue;
    p.off = 45; nearT = 0; P.vx *= .9; P.vz *= .9; for (let i = 0; i < (p.kind === 'abri' ? 26 : 13); i++) bit(p.x + (Math.random() - .5) * K.r * 2, .5 + Math.random() * 1.8, p.z + (Math.random() - .5) * K.r * 2, P.vx * .5 + (Math.random() - .5) * 12, 4 + Math.random() * 9, P.vz * .5 + (Math.random() - .5) * 12, .5 + Math.random() * .7, 1.6, K.bits[i % K.bits.length], 24);
    dropCoins(p.x, p.z, Math.round(K.gold[0] + Math.random() * (K.gold[1] - K.gold[0])), p.kind === 'abri' ? 9 : 4, 6); sfx.smash(p.kind === 'abri'); shake = Math.max(shake, p.kind === 'abri' ? .35 : .15);
  }
}

// ---------- Piétons : ils sautent toujours à temps, on ne peut pas les écraser ----------
const around = s => { const e = Math.floor(s / (SIDE * 2)) % 4, k = s - e * SIDE * 2 - SIDE; return [[k, -SIDE, -Math.PI / 2], [SIDE, k, Math.PI], [-k, SIDE, Math.PI / 2], [-SIDE, -k, 0]][e]; }; // tour du pâté de maisons
const walkers = [], SIDE = 25.7, NPED = 56, FALLS_FOR_JAIL = 3;
const pedMesh = (() => {
  const a = new Build(), c = new Build();
  for (const x of [-.17, .17]) { a.box('#2f3b52', x, .1, 0, .24, .75, .28); a.box('#fff', x, 0, -.06, .26, .14, .42); a.box('#e9b48c', x * 2.5, .85, 0, .16, .62, .2); }
  a.add(GEO.ball, '#e9b48c', 0, 1.78, 0, .56, .6, .56); a.add(GEO.ball, '#5a3a22', 0, 1.9, .07, .62, .5, .6); c.box('#fff', 0, .8, 0, .62, .75, .38);
  return [a, c].map(b => { const m = new T.InstancedMesh(b.geo(), matCity.clone(), NPED); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; });
})();
for (let i = 0; i < NPED; i++) { const [x, z] = strolls[Math.floor(Math.random() * strolls.length)]; walkers.push({ bx: x, bz: z, s: Math.random() * SIDE * 8, dir: i % 2 ? 1 : -1, v: 1.3 + Math.random(), ox: 0, oz: 0, y: 0, vx: 0, vz: 0, vy: 0, st: 'walk', t: Math.random() * 9 }); pedMesh[1].setColorAt(i, bc.set(['#ff5a4e', '#1f6fe5', '#ffc928', '#7a3cf0', '#2fa84f', '#ff5fa2', '#fff', '#10b9b4'][i % 8])); }
function dogBuild(c, d, long = 1, b = new Build()) { const L = 1 * long; b.box(c, 0, .5, 0, .5, .5, L); for (const x of [-.16, .16]) for (const z of [-1, 1]) b.box(c, x, 0, z * (L / 2 - .12), .15, .55, .16); b.box(c, 0, .8, -L / 2 - .18, .48, .46, .46); b.box('#f3dfc0', 0, .82, -L / 2 - .48, .28, .2, .22); b.box('#1d2433', 0, .98, -L / 2 - .6, .14, .1, .06); for (const x of [-1, 1]) { b.box(d, x * .27, .78, -L / 2 - .16, .1, .4, .24); b.box('#1d2433', x * .13, 1.08, -L / 2 - .42, .08, .1, .04); } b.add(GEO.box, d, 0, 1.12, L / 2 + .06, .1, .5, .1, .6); b.box('#ff5a4e', 0, .74, -L / 2 + .04, .54, .3, .1); return b; }
const dogMesh = new T.InstancedMesh(dogBuild('#fff', '#d8d0c4').geo(), matCity.clone(), NPED / 4); dogMesh.frustumCulled = false; dogMesh.castShadow = true; scene.add(dogMesh); for (let i = 0; i < NPED / 4; i++) dogMesh.setColorAt(i, bc.set(['#d9a05b', '#8a5a34', '#f5efe4', '#5b5f6b', '#e8c27a'][i % 5]));
let stars = 0, calm = 0;
function starsUI() { [...$('stars').children].forEach((b, i) => b.classList.toggle('f', i < stars)); $('stars').hidden = !stars; }
function stepWalkers(dt) {
  if (stars && (calm += dt) > 25) { stars--; calm = 0; starsUI(); }
  const sp = Math.hypot(P.vx, P.vz), ux = sp ? P.vx / sp : 0, uz = sp ? P.vz / sp : 0;
  walkers.forEach((w, i) => {
    if (Math.abs(w.bx - P.x) > 170 || Math.abs(w.bz - P.z) > 170) for (let q = 0; q < 6; q++) { const [x, z] = strolls[Math.floor(Math.random() * strolls.length)], d = Math.hypot(x - P.x, z - P.z); if (d > 70 && d < 165) { w.bx = x; w.bz = z; w.ox = w.oz = w.y = 0; w.st = 'walk'; break; } }
    w.t += dt; if (w.st === 'walk') w.s = (w.s + w.dir * w.v * dt + SIDE * 8) % (SIDE * 8);
    const [px, pz, h] = around(w.s);
    if (w.st === 'back') { const b = Math.min(1, 1.5 * dt); w.ox -= w.ox * b; w.oz -= w.oz * b; if (Math.hypot(w.ox, w.oz) < .4) w.st = 'walk'; }
    const x = w.bx + px + w.ox, z = w.bz + pz + w.oz, dx = x - P.x, dz = z - P.z;
    if (w.st !== 'jump' && w.st !== 'down' && sp > 4 && P.y < 2) { // la voiture arrive : hop, saut de côté
      const f = dx * ux + dz * uz, side = dx * -uz + dz * ux; if (f > -2 && f < 3.5 + sp * .22 && Math.abs(side) < 2.1) { const q = side >= 0 ? 1 : -1; w.st = 'jump'; w.t = 0; w.vx = -uz * q * 9; w.vz = ux * q * 9; w.vy = 7.5; w.y = Math.max(w.y, .3); }
    }
    let lie = 0, face = h + (w.dir < 0 ? Math.PI : 0);
    if (w.st === 'jump') { w.ox += w.vx * dt; w.oz += w.vz * dt; w.vy -= 22 * dt; w.y += w.vy * dt; lie = Math.min(1, w.t * 3); w.face = Math.atan2(-w.vx, -w.vz); if (w.y <= 0) { w.y = 0; w.st = 'down'; w.t = 0; fell(x, z); } }
    if (w.st === 'down') { lie = w.t < 1.6 ? 1 : Math.max(0, 1 - (w.t - 1.6) * 2); if (w.t > 2.1) { w.st = 'back'; w.t = 0; } }
    if (w.st === 'jump' || w.st === 'down') face = w.face;
    const go = w.st === 'walk' || w.st === 'back'; bo.position.set(w.bx + px + w.ox, .12 + w.y + lie * .35 + (go ? Math.abs(Math.sin(w.t * 7)) * .12 : 0), w.bz + pz + w.oz); bo.rotation.set(-lie * 1.45, face, go ? Math.sin(w.t * 7) * .1 : 0, 'YXZ'); bo.scale.setScalar(1.25); bo.updateMatrix(); for (const m of pedMesh) m.setMatrixAt(i, bo.matrix);
    if (i % 4 === 0) { const q = i / 4; bo.position.x += -Math.sin(face) * 1.9 + Math.cos(face) * .5; bo.position.z += -Math.cos(face) * 1.9 - Math.sin(face) * .5; bo.position.y = .12 + w.y * .8 + (go ? Math.abs(Math.sin(w.t * 11)) * .16 : 0); bo.rotation.set(0, face, Math.sin(w.t * 11) * .05, 'YXZ'); bo.scale.setScalar(.9 + q % 3 * .22); bo.updateMatrix(); dogMesh.setMatrixAt(q, bo.matrix); }
  });
  dogMesh.instanceMatrix.needsUpdate = true;
  bo.rotation.order = 'XYZ'; for (const m of pedMesh) m.instanceMatrix.needsUpdate = true;
}
function fell(x, z) { // un piéton est tombé : on perd des pièces, et au bout de trois c'est le commissariat
  if (mode !== 'drive' || Math.hypot(x - P.x, z - P.z) > 30) return; const lost = Math.min(save.money, 10 + Math.floor(save.money * .01)); cash(-lost); loss(); calm = 0; stars++; starsUI(); sfx.bump(); pop(lost >= 1 ? 'Attention ! −' + Math.floor(lost) : 'Attention !', true); if (stars >= FALLS_FOR_JAIL) jailed = .9;
}
let jailed = 0;

// ---------- Personnages rigolos à découvrir (tous inventés pour ce jeu) ----------
const person = (b, shirt, legs, hair, x = 0, z = 0, skin = '#e9b48c') => { for (const e of [-.18, .18]) { b.box(legs, x + e, .1, z, .25, .75, .28); b.box('#1d2433', x + e, 0, z - .06, .27, .14, .42); } b.box(shirt, x, .8, z, .68, .8, .42); b.add(GEO.ball, skin, x, 1.85, z, .6, .62, .58); if (hair) b.add(GEO.ball, hair, x, 1.98, z + .08, .66, .5, .62); return b; };
const FUN = [
  { name: 'Luigino le jongleur de pizzas', at: [5, 7], make: g => { const b = person(new Build(), '#fff', '#2f8f57', null); b.add(GEO.cyl, '#fff', 0, 2.35, 0, .62, .6, .62); b.add(GEO.ball, '#fff', 0, 2.7, 0, .85, .45, .85); b.box('#3a2a20', 0, 1.68, -.3, .42, .1, .1); for (const e of [-1, 1]) b.add(GEO.box, '#fff', e * .5, 1.65, -.1, .18, .7, .18, 0, 0, e * -.5); g.add(b.mesh(matCity)); const P3 = [0, 1, 2].map(() => { const p = new Build(); p.add(GEO.cyl, '#d99a4b', 0, 0, 0, 1.15, .1, 1.15); p.add(GEO.cyl, '#ffd257', 0, .04, 0, .95, .1, .95); for (let k = 0; k < 5; k++) p.add(GEO.cyl, '#d6362b', Math.cos(k * 1.26) * .28, .08, Math.sin(k * 1.26) * .28, .2, .08, .2); const m = p.mesh(matCity); g.add(m); return m; }); return t => P3.forEach((m, k) => { const a = t * 3 + k * 2.09; m.position.set(Math.cos(a) * .95, 3.7 + Math.sin(a) * 1.1, -.2); m.rotation.set(.5, t * 7, Math.sin(a) * .5); }); } },
  { name: 'Papi Turbo', at: [3, 8], speed: 7.5, make: g => { const b = person(new Build(), '#7a3cf0', '#5b6272', null, 0, .15); b.box('#fff', 0, 1.55, -.12, .4, .4, .2); b.box('#1d2433', 0, 1.88, -.12, .5, .14, .12); b.add(GEO.cyl, '#8a5a34', 0, 2.18, .12, .95, .1, .95); b.add(GEO.cyl, '#8a5a34', 0, 2.3, .12, .55, .3, .55); b.box('#ff5a4e', 0, -.12, 0, .4, .12, 1.7); b.box('#c9ced6', 0, 0, -.8, .1, 1.5, .1); b.box('#1d2433', 0, 1.5, -.8, .8, .1, .1); for (const z of [-.8, .8]) b.add(GEO.cyl, '#1b1d23', 0, -.12, z, .4, .14, .4, 0, 0, Math.PI / 2); b.add(GEO.box, '#ffc928', 0, 1.45, .95, .35, .08, 1.3, .3); const m = b.mesh(matCity); m.position.y = .3; g.add(m); return t => { m.rotation.z = Math.sin(t * 3) * .12; }; } },
  { name: 'Mimo dans sa boîte invisible', at: [6, 5], make: g => { const b = person(new Build(), '#fff', '#1d2433', '#1d2433', 0, 0, '#fff'); for (const y of [.92, 1.16, 1.4]) b.box('#1d2433', 0, y, 0, .7, .1, .44); b.add(GEO.cyl, '#1d2433', 0, 2.25, 0, .7, .14, .7); for (const e of [-1, 1]) { b.add(GEO.box, '#fff', e * .3, 1.4, -.5, .16, .16, .8); b.box('#fff', e * .3, 1.35, -.92, .24, .3, .08); } const m = b.mesh(matCity), box = new T.Mesh(new T.BoxGeometry(2.8, 3, 2.8), new T.MeshBasicMaterial({ color: '#d9f6ff', transparent: true, opacity: .22, depthWrite: false })); box.position.y = 1.6; g.add(m, box); return t => { const k = Math.floor(t / 1.4) % 4; m.rotation.y = k * Math.PI / 2; m.position.set(0, Math.abs(Math.sin(t * 4)) * .1, 0); box.scale.setScalar(1 + Math.sin(t * 9) * .012); }; } },
  { name: 'Madame Coin-Coin et ses petits', at: [6, 7], speed: 1.8, long: 1, make: g => { const duck = (s, c, q) => { const b = new Build(); b.add(GEO.ball, c, 0, .5 * s, 0, .8 * s, .65 * s, 1.1 * s); b.add(GEO.ball, c, 0, 1.12 * s, -.42 * s, .5 * s, .5 * s, .5 * s); b.box('#ff7a1a', 0, 1.02 * s, -.75 * s, .22 * s, .1 * s, .24 * s); for (const e of [-1, 1]) b.box('#ff7a1a', e * .15 * s, 0, 0, .1 * s, .2 * s, .24 * s); if (q) { b.add(GEO.cone, '#ff5fa2', 0, 1.55, -.42, .7, .4, .7); } const m = b.mesh(matCity); g.add(m); return m; }; const L = [duck(1.5, '#fff', 1), ...[1, 2, 3, 4, 5].map(() => duck(.75, '#ffd52e'))]; L.forEach((m, i) => { m.position.z = i ? 1 + i * 1.05 : 0; }); return t => L.forEach((m, i) => { m.rotation.z = Math.sin(t * 8 + i) * .16; m.position.y = Math.abs(Math.sin(t * 8 + i)) * .1; }); } },
  { name: 'Zigomar, le chien trop long', at: [4, 2], speed: 2.4, make: g => { const m = dogBuild('#b5713a', '#7a4522', 6).mesh(matCity); m.scale.setScalar(1.25); g.add(m); return t => { m.rotation.z = Math.sin(t * 9) * .05; m.position.y = Math.abs(Math.sin(t * 9)) * .1; }; } },
  { name: 'Biscotte, chien skateur', at: [8, 5], speed: 6, make: g => { const b = dogBuild('#f5efe4', '#5b5f6b'); b.box('#1f6fe5', 0, 1.1, -.72, .56, .16, .1); b.box('#ff5a4e', 0, 1.26, -.62, .55, .16, .5); const m = b.mesh(matCity); m.scale.setScalar(1.5); m.position.y = .42; const k = new Build(); k.box('#2fa84f', 0, .28, 0, .8, .12, 2.4); for (const x of [-.3, .3]) for (const z of [-.8, .8]) k.add(GEO.cyl, '#fff', x, .16, z, .32, .14, .32, 0, 0, Math.PI / 2); g.add(m, k.mesh(matCity)); return t => { m.rotation.z = Math.sin(t * 2.6) * .2; m.rotation.y = Math.sin(t * 1.3) * .4; }; } },
  { name: 'Disco Gégé', at: [3, 4], make: g => { const f = [], b = person(new Build(), '#ffc928', '#fff', null); b.add(GEO.ball, '#3a1f14', 0, 2.15, .05, 1.25, 1.05, 1.15); b.box('#1d2433', 0, 1.82, -.3, .54, .16, .08); const m = b.mesh(matCity), arm = new Build(); arm.box('#ffc928', 0, 0, 0, .18, .95, .18); const A = [-1, 1].map(e => { const q = arm.mesh(matCity); q.position.set(e * .42, 1.45, 0); m.add(q); return q; }); m.scale.setScalar(1.15); for (let k = 0; k < 9; k++) { const q = new T.Mesh(new T.BoxGeometry(1.5, .14, 1.5), new T.MeshBasicMaterial({ color: '#fff' })); q.position.set((k % 3 - 1) * 1.55, .1, (Math.floor(k / 3) - 1) * 1.55); g.add(q); f.push(q); } m.position.y = .18; g.add(m); const C = ['#ff5fa2', '#7a3cf0', '#12a5bd', '#ffc928', '#2fa84f']; return t => { const s = Math.floor(t * 2.2); f.forEach((q, k) => q.material.color.set(C[(s + k * 2) % 5])); m.rotation.y = Math.sin(t * 4.4) * .7; m.position.x = Math.sin(t * 2.2) * .5; A[0].rotation.z = s % 2 ? 2.5 : .5; A[1].rotation.z = s % 2 ? -.5 : -2.5; }; } },
  { name: 'Marguerite, la vache qui bronze', at: [1, 9], make: g => { const b = new Build(); b.box('#ff5a4e', 0, .5, .4, 2.6, .2, 3.6); b.add(GEO.box, '#ff5a4e', 0, 1.15, -1.9, 2.6, .2, 2, -.75); for (const x of [-1.1, 1.1]) for (const z of [-1, 1.9]) b.box('#fff', x, 0, z, .2, .6, .2); b.add(GEO.ball, '#fff', 0, 1.35, .1, 2, 1.5, 2.7); for (const [x, z] of [[-.6, .2], [.5, -.5], [.3, .9]]) b.add(GEO.ball, '#2b2f3a', x, 1.8, z, .8, .7, .8); b.add(GEO.ball, '#ff9db5', 0, 1.8, 1, .8, .5, .7); b.box('#fff', 0, 1.7, -2, 1.1, 1.1, .9); b.box('#ff9db5', 0, 1.6, -1.45, .9, .55, .5); b.box('#1d2433', 0, 2.3, -1.52, 1.2, .3, .15); for (const e of [-1, 1]) { b.add(GEO.cone, '#f0d9a4', e * .5, 2.95, -2.1, .25, .5, .25); b.box('#2b2f3a', e * .8, 2.3, -2.1, .5, .28, .2); b.box('#fff', e * .7, .85, 1.7, .4, .4, 1.3); } b.box('#8a5a34', 2.1, 0, 0, .15, 4.6, .15); b.add(GEO.cone, '#ffc928', 2.1, 4.8, 0, 5, 1.2, 5); b.add(GEO.cyl, '#7fd66b', -1.8, .5, 0, .4, .9, .4); g.add(b.mesh(matCity)); g.scale.setScalar(1.2); return () => { }; } },
];
for (const f of FUN) { const [x, z] = [mid(f.at[0]), mid(f.at[1])]; f.g = new T.Group(); f.g.scale.setScalar(1.45); f.move = f.make(f.g); f.g.scale.setScalar(1.45); f.bx = x; f.bz = z; f.s = 20; f.x = x; f.z = z + 22; f.y = 0; f.vy = 0; f.g.rotation.y = Math.PI; scene.add(f.g); }
function stepFun(dt, t) {
  for (const f of FUN) {
    if (f.speed) { f.s = (f.s + f.speed * dt) % (SIDE * 8); const [px, pz, h] = around(f.s); f.x = f.bx + px; f.z = f.bz + pz; f.g.rotation.y += wrap(h - f.g.rotation.y) * Math.min(1, 8 * dt); }
    const d = Math.hypot(f.x - P.x, f.z - P.z); f.g.visible = d < 190; if (!f.g.visible) continue;
    if (d < 6.5 && f.y <= 0 && Math.hypot(P.vx, P.vz) > 3) { f.vy = 13; f.y = .01; sfx.boing(); } // personne n'est écrasé : hop, il saute par-dessus
    if (f.y > 0) { f.vy -= 20 * dt; f.y = Math.max(0, f.y + f.vy * dt); if (f.y < 4 && d < 3.5) f.y = Math.max(f.y, 4); }
    f.g.position.set(f.x, .15 + f.y, f.z); f.move(t);
    const seen = save.found ||= []; if (d < 15 && !seen.includes(f.name)) { seen.push(f.name); cash(100); pop(`${f.name} ! +100`); found(); sfx.win(); store(); }
  }
}
function found() { const n = (save.found || []).length; $('found').textContent = n + '/' + FUN.length; }
// ---------- Match de foot en voiture : les bleus (avec le joueur) contre les rouges ----------
const match = { blue: 0, red: 0, on: false, hush: 0, cars: [] }, GOALS = 5;
function kickBall(nx, nz, k, lift, mine) { const b = ball; b.vx = nx * k; b.vz = nz * k; b.vy = Math.max(b.vy, lift); b.mine = mine; b.slow = 0; if (match.on && match.hush <= 0) { match.hush = .15; sfx.bump(); } }
function goal(e) { // e = 1 : dans le but rouge, donc point pour les bleus
  const b = ball, near = match.on; b.wait = 2.6; b.vx *= .1; b.vz *= .1; e > 0 ? match.blue++ : match.red++; if (near) burst(b.x, 3, b.z, 60, e > 0 ? ['#1f6fe5', '#fff', '#ffc928'] : ['#ff5a4e', '#fff', '#ffc928'], 14);
  const over = Math.max(match.blue, match.red) >= GOALS;
  if (near) { if (e > 0) { cash(b.mine ? 100 : 25); pop(b.mine ? 'BUT ! +100' : 'But des bleus ! +25'); sfx.win(); } else pop('But des rouges !', true); if (over) { b.wait = 4.5; if (e > 0) cash(200); pop(e > 0 ? 'Les bleus gagnent ! +200' : 'Les rouges gagnent !', e < 0); if (e > 0) sfx.win(); } }
  match.over = over; scoreUI();
}
function scoreUI() { $('sb').textContent = match.blue; $('sr').textContent = match.red; }
function stepMatch(dt) {
  const b = ball, { x: X, z: Z, goal: G0, top, r: R } = PITCH, cars = match.cars, far = Math.max(Math.abs(b.cx - P.x), Math.abs(b.cz - P.z));
  const on = far < STAD + 3; if (on !== match.on) { match.on = on; $('score').hidden = !on; if (on) pop('Tu joues avec les bleus !'); }
  for (const c of cars) c.m.visible = far < 260; b.m.visible = far < 260; if (far > 200) return; match.hush -= dt;
  if (b.wait > 0 && (b.wait -= dt) <= 0) { b.wait = 0; if (match.over) { match.blue = match.red = 0; match.over = false; scoreUI(); } Object.assign(b, { x: b.cx, z: b.cz, y: 9, vx: 0, vz: 0, vy: 0, mine: false }); }
  // le ballon
  const bx = b.x - b.cx, bz = b.z - b.cz; { const dx = b.x - P.x, dz = b.z - P.z, n = Math.hypot(dx, dz) || 1, D = R + 1.4; if (n < D && P.y < 4 && !b.wait) { b.x = P.x + dx / n * D; b.z = P.z + dz / n * D; const k = clamp((P.vx * dx + P.vz * dz) / n * 1.35, 6, 48); kickBall(dx / n, dz / n, k, 3 + k * .1, true); } }
  // les voitures
  const chase = {}; for (const t of [-1, 1]) { let best = 1e9; for (const c of cars) if (c.t === t && !c.keep) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < best) { best = d; chase[t] = c; } } }
  for (const c of cars) {
    const gx = c.t * X, ux0 = gx - bx, uz0 = clamp(bz * .3, -4, 4) - bz, ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul, cx = c.x - b.cx, cz = c.z - b.cz; let tx, tz, want = 19;
    const go = !b.wait && (chase[c.t] === c || (c.keep && bx * c.t < -X + 20)); // le gardien sort quand le ballon approche
    if (b.wait) { tx = c.sx; tz = c.sz; want = 14; }
    else if (go) {
      const dx = bx + b.vx * .25 - cx, dz = bz + b.vz * .25 - cz, d = Math.hypot(dx, dz) || 1, al = (dx * ux + dz * uz) / d;
      if (al > .72 || (d < 7 && al > .45)) { tx = cx + dx; tz = cz + dz; want = 22; } else { const sd = Math.sign(dx * uz - dz * ux) || 1; tx = bx - ux * 9 + (al < 0 ? uz * 7 * sd : 0); tz = bz - uz * 9 - (al < 0 ? ux * 7 * sd : 0); }
    } else if (c.keep) { tx = -gx + c.t * 4; tz = clamp(bz * .35, -6, 6); want = 13; } else { tx = clamp(bx - c.t * 17, -X + 8, X - 8); tz = clamp(-bz * .5 + (bz > 0 ? -10 : 10), -Z + 6, Z - 6); want = 15; }
    tx = clamp(tx, -X - 2, X + 2); tz = clamp(tz, -Z - 2, Z + 2);
    const dx = tx - cx, dz = tz - cz, d = Math.hypot(dx, dz), turn = d > 1.5 ? wrap(Math.atan2(-dx, -dz) - c.h) : 0; if (!go) want = Math.min(want, d < 2 ? 0 : d * 1.6);
    c.h += clamp(turn, -3.1 * dt, 3.1 * dt); want *= Math.max(.3, 1 - Math.abs(turn) * .42); c.v += clamp(want - c.v, -34 * dt, 17 * dt);
    c.kx *= Math.exp(-3 * dt); c.kz *= Math.exp(-3 * dt); c.vx = -Math.sin(c.h) * c.v + c.kx; c.vz = -Math.cos(c.h) * c.v + c.kz; c.x += c.vx * dt; c.z += c.vz * dt;
    { const ex = b.x - c.x, ez = b.z - c.z, n = Math.hypot(ex, ez) || 1, D = R + 1.3; if (n < D && b.y < 4.2 && !b.wait) { let nx = ex / n, nz = ez / n; b.x = c.x + nx * D; b.z = c.z + nz * D; const k = clamp((c.vx * nx + c.vz * nz) * 1.3, 5, 30); if (nx * c.t > -.2) { nx = nx * .6 + ux * .4; nz = nz * .6 + uz * .4; } const l = Math.hypot(nx, nz) || 1; kickBall(nx / l, nz / l, k, 1.5 + k * .1, false); } }
    for (const o of cars) if (o !== c) { const ex = c.x - o.x, ez = c.z - o.z, n = Math.hypot(ex, ez) || 1; if (n < 3.4) { const q = (3.4 - n) / 2; c.x += ex / n * q; c.z += ez / n * q; o.x -= ex / n * q; o.z -= ez / n * q; } }
    // choc avec le joueur : on se bouscule pour rire, sans perdre de pièces
    { const ex = c.x - P.x, ez = c.z - P.z, n = Math.hypot(ex, ez) || 1; if (n < 3.3 && P.y < 1.7) { const nx = ex / n, nz = ez / n, a = (P.vx - c.vx) * nx + (P.vz - c.vz) * nz; c.x = P.x + nx * 3.3; c.z = P.z + nz * 3.3; if (a > 0) { c.kx += nx * a * .9; c.kz += nz * a * .9; P.vx -= nx * a * .3; P.vz -= nz * a * .3; if (a > 6 && match.hush <= 0) { match.hush = .25; sfx.bump(); } } } }
    c.x = clamp(c.x, b.cx - X - 4.300, b.cx + X + 4.300); c.z = clamp(c.z, b.cz - Z - 4, b.cz + Z + 4); if (Math.abs(c.x - b.cx) > X - .5 && Math.abs(c.z - b.cz) > G0 - 1.3) c.x = b.cx + Math.sign(c.x - b.cx) * (X - .5);
    c.m.position.set(c.x, .13, c.z); c.m.rotation.y = c.h;
  }
  b.vy -= 20 * dt; b.y += b.vy * dt; if (b.y < R + .15) { b.y = R + .15; b.vy = Math.abs(b.vy) > 2 ? -b.vy * .55 : 0; }
  const f = Math.exp(-.5 * dt); b.vx *= f; b.vz *= f; b.x += b.vx * dt; b.z += b.vz * dt;
  const qx = b.x - b.cx, qz = b.z - b.cz, mouth = Math.abs(qz) < G0 - 1 && b.y < top;
  if (!b.wait && Math.abs(qx) > X + 1.5 && mouth) goal(Math.sign(qx));
  if (Math.abs(qz) > Z - R) { b.z = b.cz + Math.sign(qz) * (Z - R); b.vz *= -.75; }
  if (b.wait || mouth) { if (Math.abs(qx) > X + 2.8) { b.x = b.cx + Math.sign(qx) * (X + 2.8); b.vx *= -.2; } if (Math.abs(qx) > X - 1 && Math.abs(qz) > G0 - R) { b.z = b.cz + Math.sign(qz) * (G0 - R); b.vz *= -.4; } } else if (Math.abs(qx) > X - R) { b.x = b.cx + Math.sign(qx) * (X - R); b.vx *= -.75; }
  if (!b.wait) { b.slow = Math.hypot(b.vx, b.vz) < 2.5 ? b.slow + dt : 0; if (b.slow > 5) kickBall(-(b.x - b.cx) / 60, -(b.z - b.cz) / 60, 16, 11, false); } // ballon coincé : il rebondit vers le centre
  b.m.position.set(b.x, b.y, b.z); b.m.rotation.x += b.vz / R * dt; b.m.rotation.z -= b.vx / R * dt;
}

// ---------- Circulation ----------
const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]], LANE = 3.75, traffic = [];
const nodeOk = (i, j) => i >= 0 && j >= 0 && i < N && j < N && !(i === 2 && j === 7); // ce carrefour est sous le stade
{
  const geos = [['cita', '#f5f3ec'], ['break', '#7fb7d6'], ['camion', '#e8973a'], ['quatre', '#5a7f5f'], ['sport', '#8d95a3'], ['cita', '#f2c230'], ['break', '#b8455a'], ['cita', '#5fc0a8']].map(([i, c]) => trafficGeo(i, c));
  for (let n = 0; n < 28; n++) { const m = new T.Mesh(geos[n % geos.length], matCar); m.castShadow = true; scene.add(m); const c = { m, x: 0, z: 0, h: 0, v: 0, wait: 0, cruise: between(9, 13), ox: 0, oz: 0, or: 0, kx: 0, kz: 0, kr: 0 }; placeTraffic(c); traffic.push(c); }
}
{ // deux équipes de trois : un gardien et deux joueurs
  const geo = { '-1': trafficGeo('buggy', '#ff5a4e'), 1: trafficGeo('buggy', '#1f6fe5') };
  for (const t of [1, -1]) [[-44, 0], [-14, -12], [-20, 13]].forEach(([a, sz], k) => { const m = new T.Mesh(geo[t], matCar); m.castShadow = true; m.scale.setScalar(1.12); scene.add(m); match.cars.push({ m, t, keep: k === 0, sx: a * t, sz: sz * t, x: ball.cx + a * t, z: ball.cz + sz * t, h: t > 0 ? -Math.PI / 2 : Math.PI / 2, v: 0, kx: 0, kz: 0, vx: 0, vz: 0 }); });
}
function placeTraffic(c, px = 1e4, pz = 1e4) {
  for (let t = 0; t < 40; t++) {
    const near = px < 9e3, i = near ? Math.round((px + HALF) / S + (Math.random() - .5) * 6) : Math.floor(Math.random() * N), j = near ? Math.round((pz + HALF) / S + (Math.random() - .5) * 6) : Math.floor(Math.random() * N), d = Math.floor(Math.random() * 4); if (!nodeOk(i, j) || !nodeOk(i + DIR[d][0], j + DIR[d][1])) continue;
    Object.assign(c, { i, j, d, s: 10 + Math.random() * 40, turn: null }); trafficPos(c);
    if (Math.hypot(c.x - px, c.z - pz) > 105 && traffic.every(o => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 12)) return;
  }
}
function trafficPos(c) {
  if (c.turn) { const { a, m, b } = c.turn, t = clamp(c.s / c.turn.len, 0, 1), u = 1 - t; c.x = u * u * a[0] + 2 * u * t * m[0] + t * t * b[0]; c.z = u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]; const dx = u * (m[0] - a[0]) + t * (b[0] - m[0]), dz = u * (m[1] - a[1]) + t * (b[1] - m[1]); c.h = Math.atan2(-dx, -dz); return; }
  const [dx, dz] = DIR[c.d]; c.x = line(c.i) + dx * c.s - dz * LANE; c.z = line(c.j) + dz * c.s + dx * LANE; c.h = Math.atan2(-dx, -dz);
}
function stepTraffic(dt) {
  for (const c of traffic) {
    if (Math.abs(c.x - P.x) > 225 || Math.abs(c.z - P.z) > 225) { placeTraffic(c, P.x, P.z); c.ox = c.oz = c.or = 0; }
    const fx = -Math.sin(c.h), fz = -Math.cos(c.h); let want = c.cruise;
    const ahead = (x, z, far) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz; return f > 0 && f < far && Math.abs(dx * fz - dz * fx) < 2.2; };
    if (c.wait < 2.500) for (const o of traffic) if (o !== c && ahead(o.x, o.z, 9)) want = 0;
    if (P.y < 2 && ahead(P.x, P.z, 12)) want = 0;
    c.wait = want ? Math.max(0, c.wait - dt * .7) : c.wait + dt; c.v += clamp(want - c.v, -22 * dt, 7 * dt); c.s += c.v * dt;
    if (c.turn) { if (c.s >= c.turn.len) { c.s = c.s - c.turn.len + 8; c.i = c.turn.i; c.j = c.turn.j; c.d = c.turn.d; c.turn = null; } }
    else if (c.s >= S - 8) {
      const i = c.i + DIR[c.d][0], j = c.j + DIR[c.d][1], opts = [c.d, c.d, (c.d + 1) % 4, (c.d + 3) % 4].filter(d => nodeOk(i + DIR[d][0], j + DIR[d][1])), d = opts[Math.floor(Math.random() * opts.length)];
      const at = (dd, s) => [line(i) + DIR[dd][0] * s - DIR[dd][1] * LANE, line(j) + DIR[dd][1] * s + DIR[dd][0] * LANE], a = at(c.d, -8), e = at(d, 8);
      const m = d === c.d ? [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2] : DIR[c.d][0] ? [e[0], a[1]] : [a[0], e[1]];
      c.turn = { a, m, b: e, i, j, d, len: d === c.d ? 16 : Math.hypot(e[0] - a[0], e[1] - a[1]) * 1.12 }; c.s = 0;
    }
    trafficPos(c);
    // après un choc : la voiture est poussée puis revient dans sa file
    c.ox += c.kx * dt; c.oz += c.kz * dt; c.or += c.kr * dt; const k = Math.exp(-3 * dt); c.kx *= k; c.kz *= k; c.kr *= k; const back = Math.exp(-.9 * dt); c.ox *= back; c.oz *= back; c.or *= back;
    c.m.position.set(c.x + c.ox, .02, c.z + c.oz); c.m.rotation.y = c.h + c.or; c.m.visible = Math.abs(c.x - P.x) < 150 && Math.abs(c.z - P.z) < 150;
  }
}

// ---------- Joueur ----------
const P = { x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, vy: 0, ground: true, lastUp: 0, air: 0, steer: 0, pitch: 0, roll: 0, stunt: null, done: 0, gauge: 0, boost: 0, gain: 0, safe: 0, frac: 0, camH: 0, spin: 0, wob: 0, inGarage: false, back: false, flip: false, backAxis: 'pitch', gear: 0, rpm: .1, hold: 0, shift: 0 };
const keys = { left: 0, right: 0, gas: 0, brake: 0 };
let body = null, mode = 'load';
const carNode = new T.Group(), tilt = new T.Group(); carNode.rotation.order = 'YXZ'; carNode.add(tilt); scene.add(carNode);
const flames = [0, 1].map(() => { const g = new T.Group(); for (const [c, s] of [['#ff6a00', 1], ['#ffe14a', .55]]) { const m = new T.Mesh(new T.ConeGeometry(.34 * s, 2.6 * s, 8).rotateX(Math.PI / 2).translate(0, 0, 1.3 * s), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .9 })); g.add(m); } tilt.add(g); g.visible = false; return g; });

const freeGeo = g => g?.traverse(o => { if (o.isMesh && o.geometry !== planeGeo) o.geometry.dispose(); });
function dress() {
  if (body) { tilt.remove(body); freeGeo(body); }
  body = makeVehicle(save.car, decoOf(save.car)); tilt.add(body); const s = V[save.car];
  // le véhicule pivote autour de son centre pendant les cascades
  body.position.y = -.8; tilt.position.y = .8;
  flames.forEach((f, i) => f.position.set((i ? 1 : -1) * (s.moto ? .22 : s.W * .22), (s.moto ? .5 : s.base + .08) - .8, s.L / 2 + .15));
}
function toRoad(x, z) { // point de route le plus proche
  const gx = line(clamp(Math.round((x + HALF) / S), 0, N - 1)), gz = line(clamp(Math.round((z + HALF) / S), 0, N - 1));
  const useX = Math.abs(gx - x) < Math.abs(gz - z);
  if (useX) { P.x = gx + LANE; P.z = clamp(z, -HALF, HALF); P.h = 0; } else { P.z = gz + LANE; P.x = clamp(x, -HALF, HALF); P.h = -Math.PI / 2; }
  Object.assign(P, { vx: 0, vz: 0, vy: 0, y: 0, ground: true, air: 0, lastUp: 0, stunt: null, done: 0, pitch: 0, roll: 0, safe: 1.5, back: false, flip: false });
}
const cash = n => { save.money = Math.max(0, save.money + n); $('cash').textContent = Math.floor(save.money).toLocaleString('fr-FR'); };
function pop(text, bad) { const d = document.createElement('div'); d.textContent = text; if (bad) d.className = 'bad'; const box = $('pops'); while (box.children.length > 1) box.firstChild.remove(); box.append(d); setTimeout(() => d.remove(), 1500); }
let lossT = 0; const loss = () => { $('money').classList.add('loss'); clearTimeout(lossT); lossT = setTimeout(() => $('money').classList.remove('loss'), 600); };
function gaugeUI() { [...$('gauge').children].forEach((b, i) => b.classList.toggle('f', i < P.gauge)); $('kn').classList.toggle('ready', P.gauge >= JUMPS_FOR_BOOST && !P.boost); }
function startBoost() { if (P.gauge < JUMPS_FOR_BOOST || P.boost || mode !== 'drive') return; P.gauge = 0; P.boost = BOOST_TIME; P.gain = 0; $('time').hidden = false; pop('BOOST !'); sfx.boost(); gaugeUI(); }
function endBoost(crash) { if (!P.boost) return; P.boost = 0; $('time').hidden = true; if (!crash) { pop('Boost réussi ! +' + Math.round(P.gain)); sfx.win(); } gaugeUI(); }
function doStunt() {
  // sur le dos : le bouton de cascades remet la voiture sur ses roues, sans rien perdre
  if (mode === 'drive' && P.back) { P.back = false; P.ground = false; P.vy = 7; P.air = 0; P.flip = true; P.safe = 1.9; P.stunt = { t: .31, dur: .62, axis: P.backAxis, dir: 1 }; sfx.whoosh(); return; }
  if (mode !== 'drive' || P.ground || P.stunt || P.air < .06) return; const s = keys.left - keys.right; P.stunt = { t: 0, dur: .62, axis: s ? 'roll' : 'pitch', dir: s || 1 }; sfx.whoosh();
}

function hitCar(c, nx, nz) {
  const sp = Math.hypot(P.vx, P.vz);
  c.kx = -nx * (5 + sp * .5); c.kz = -nz * (5 + sp * .5); c.kr = (Math.random() - .5) * 9; c.v = 0;
  const along = P.vx * nx + P.vz * nz; if (along < 0) { P.vx -= along * 1.35 * nx; P.vz -= along * 1.35 * nz; } P.vx *= .6; P.vz *= .6; P.x += nx * .25; P.z += nz * .25;
  if (P.safe > 0 || sp < 5) return;
  P.safe = 2; let lost;
  if (P.boost) { lost = Math.min(save.money, P.gain); endBoost(true); pop('Ramasse tes pièces !', true); } else { lost = Math.min(save.money, 12 + Math.min(150, Math.floor(save.money * .02))); pop(lost >= 1 ? 'Ramasse tes pièces !' : 'Aïe !', true); }
  cash(-lost); loss(); dropCoins(P.x, P.z, lost, 10, 10); burst(P.x, 1.6, P.z, 12, ['#ffe27a', '#fff'], 9); sfx.crash(); shake = .5;
}
function land(slam) {
  const s = V[save.car], air = P.air; P.ground = true; P.vy = 0; P.air = 0; P.lastUp = 0;
  const st = P.stunt, k = st ? st.t / st.dur : 0, bad = !!st, n = P.done; P.stunt = null; P.done = 0; $('ks').classList.remove('ready');
  if (P.flip) { P.flip = false; pop('Et hop !'); return; }
  if (k > .25 && k < .75) { P.back = true; P.backAxis = st.axis; P.vx *= .5; P.vz *= .5; $('ks').classList.add('ready'); pop('Sur le dos ! Retourne-toi'); sfx.bump(); return; }
  if (air < .4) return; sfx.land();
  for (let i = 0; i < 10; i++) bit(P.x, .3, P.z, (Math.random() - .5) * 12, 1.5, (Math.random() - .5) * 12, .8, .5, '#e8dcc3');
  const dir = Math.hypot(P.vx, P.vz) > 3 ? Math.abs(wrap(P.h - Math.atan2(-P.vx, -P.vz))) : 0;
  if (bad || dir > .5 || offRoad(P.x, P.z)) { if (bad || dir > .5) { P.vx *= .5; P.vz *= .5; P.wob = 1; } pop('Presque !'); sfx.bump(); return; }
  const win = Math.round((20 + 35 * air) * (1 + n)); cash(win); if (P.gauge < JUMPS_FOR_BOOST) P.gauge++; gaugeUI();
  pop((n > 1 ? 'Double cascade !' : n ? 'Cascade !' : 'Parfait !') + ' +' + win); sfx.win(); burst(P.x, 1, P.z, 8, ['#ffc928', '#ffe27a'], 5);
}
const GEARS = [0, .15, .31, .48, .65, .82, 9]; // 6 vitesses, réparties sur toute l'accélération
function gearbox(dt, v, gas) {
  P.hold = Math.max(0, P.hold - dt); P.shift = Math.max(0, P.shift - dt);
  if (!P.hold && P.ground) { if (v > GEARS[P.gear + 1]) { P.gear++; P.hold = .38; P.shift = .16; sfx.shift(); } else if (P.gear && v < GEARS[P.gear] - .05) { P.gear--; P.hold = .22; } }
  const g = P.gear, a = GEARS[g], b = g === 5 ? 1.2 : GEARS[g + 1], lo = g ? .4 : .08; let want = lo + (.97 - lo) * clamp((v - a) / (b - a), -.15, 1.1); if (!g && gas) want = Math.max(want, .3); if (!P.ground && gas) want = 1.08; if (P.boost) want = Math.max(want, .92) + .08; if (P.shift) want *= .6;
  P.rpm += (want - P.rpm) * Math.min(1, dt * (want < P.rpm ? 20 : 9)); if ((dialT += dt) > .07) { dialT = 0; $('gear').textContent = g + 1; $('kmh').textContent = Math.round(v * V[save.car].max * 4.2); $('rpm').style.transform = `scaleX(${clamp(P.rpm, 0, 1)})`; $('dial').classList.toggle('hot', P.rpm > .88); }
}
let shake = 0, sndN = 0, dialT = 0;
function stepPlayer(dt) {
  const s = V[save.car]; let fx = -Math.sin(P.h), fz = -Math.cos(P.h), rx = -fz, rz = fx;
  let vf = P.vx * fx + P.vz * fz, vl = P.vx * rx + P.vz * rz;
  P.steer += clamp((keys.left - keys.right) - P.steer, -7 * dt, 7 * dt); P.safe = Math.max(0, P.safe - dt); P.wob = Math.max(0, P.wob - dt * 1.4);
  if (P.boost) { P.boost = Math.max(1e-6, P.boost - dt); if (Math.abs(vf) > 8) { P.gain += BOOST_GAIN * dt; cash(BOOST_GAIN * dt); } $('time').firstChild.style.transform = `scaleX(${P.boost / BOOST_TIME})`; if (P.boost < .01) endBoost(false); }
  if (P.ground) {
    const soft = (deep(P.x, P.z) || Math.abs(P.x) > HALF + 9 || Math.abs(P.z) > HALF + 9) && !s.off, top = s.max * (P.boost ? 1.55 : 1) * (soft ? .6 : 1), acc = s.acc * (P.boost ? 2 : 1);
    if (P.back) { vf *= Math.exp(-2.5 * dt); P.safe = 1.9; } else if (keys.brake) vf -= (vf > .5 ? 38 : 12) * dt; else if (keys.gas || P.boost) { if (vf < top) vf = Math.min(top, vf + acc * .62 * (1.06 - clamp(vf / top, 0, 1)) * (P.shift > 0 ? .25 : 1) * dt); }
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 7 * dt);
    if (vf > top) vf = Math.max(top, vf - 20 * dt); vf = Math.max(-9, vf);
    vf -= vf * Math.abs(P.steer) * (P.boost ? .1 : .45) * dt; // les virages freinent un peu : on rétrograde
    vl *= Math.exp(-(s.moto ? 5.5 : 7.5) * dt);
    P.h += P.steer * 2.35 * clamp(vf / 7, -1, 1) * (1 - .32 * clamp(vf / 45, 0, 1)) * dt;
    // petite aide : sans toucher les flèches, on se remet droit dans la rue
    if (!keys.left && !keys.right && vf > 8 && !offRoad(P.x, P.z)) { const q = Math.PI / 2, d = P.h - Math.round(P.h / q) * q; if (Math.abs(d) < .32) P.h -= d * Math.min(1, 2.6 * dt); }
    fx = -Math.sin(P.h); fz = -Math.cos(P.h); rx = -fz; rz = fx; P.vx = fx * vf + rx * vl; P.vz = fz * vf + rz * vl;
    if (vf > 6) cash(1.2 * dt);
  } else if (!P.stunt) P.h += P.steer * .9 * dt;

  const ox = P.x, oz = P.z; P.x += P.vx * dt; P.z += P.vz * dt;
  // murs, palmiers, bord de mer
  const R = s.moto ? .9 : 1.25;
  for (const w of walls) {
    if (P.y > w.h) continue; const cx = clamp(P.x, w.x0, w.x1), cz = clamp(P.z, w.z0, w.z1), dx = P.x - cx, dz = P.z - cz, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
    let nx, nz, push; if (d2 > 1e-6) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = R - d; } else { const o = [P.x - w.x0, w.x1 - P.x, P.z - w.z0, w.z1 - P.z], k = o.indexOf(Math.min(...o)); nx = [-1, 1, 0, 0][k]; nz = [0, 0, -1, 1][k]; push = o[k] + R; }
    P.x += nx * push; P.z += nz * push; const a = P.vx * nx + P.vz * nz; if (a < 0) { if (a < -8) { sfx.bump(); shake = .25; } P.vx -= a * 1.25 * nx; P.vz -= a * 1.25 * nz; }
  }
  if (P.y < 5) for (const [x, z] of posts) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), r = R + .1; if (d < r && d > 0) { const nx = dx / d, nz = dz / d; P.x = x + nx * r; P.z = z + nz * r; const a = P.vx * nx + P.vz * nz; if (a < 0) { P.vx -= a * 1.1 * nx; P.vz -= a * 1.1 * nz; } } }
  const lim = HALF + 24; if (Math.abs(P.x) > lim) { P.x = clamp(P.x, -lim, lim); P.vx *= -.3; } if (Math.abs(P.z) > lim) { P.z = clamp(P.z, -lim, lim); P.vz *= -.3; }
  // hauteur : sol, tremplins, sauts
  let r = rampAt(P.x, P.z); if (r && r.h - P.y > 1 && P.ground) { P.x = ox; P.z = oz; const k = -.2; if (r.r.v) P.vx *= k; else P.vz *= k; r = rampAt(P.x, P.z); }
  const floor = Math.max(r ? r.h : 0, inBlock(P.x, P.z) ? .12 : 0), up = r ? (r.r.v ? P.vz : P.vx) * r.slope : 0;
  let pitch = 0;
  if (P.ground) {
    if ((floor < P.y - .04 || up < 0) && P.lastUp > 2.5) { P.ground = false; P.vy = Math.min(8 + Math.hypot(P.vx, P.vz) * .26, 20) * (s.jump || 1); P.air = 0; sfx.fly(); for (let k = 0; k < 12; k++) bit(P.x, P.y, P.z, -P.vx * .2 + (Math.random() - .5) * 9, Math.random() * 5, -P.vz * .2 + (Math.random() - .5) * 9, .8, .6, k % 2 ? '#fff' : '#ffe27a'); }
    else { P.y = floor; P.lastUp = up; pitch = r ? Math.atan(r.slope * ((r.r.v ? fz : fx))) : 0; }
  }
  if (!P.ground) { P.air += dt; P.vy -= (P.stunt || P.vy > 0 ? G * .82 : G) * dt; P.y += P.vy * dt; pitch = clamp(P.vy * .032, -.32, .5); $('ks').classList.toggle('ready', !P.stunt); if (P.y <= floor) { P.y = floor; land(); } }
  P.pitch += (pitch - P.pitch) * Math.min(1, 12 * dt);
  let sp = 0, sr = 0; if (P.back) { if (P.backAxis === 'roll') sr = Math.PI; else sp = Math.PI; } if (P.stunt) { P.stunt.t += dt; const k = P.stunt.t / P.stunt.dur; if (k >= 1) { P.stunt = null; P.done++; } else { const a = k * Math.PI * 2; if (P.stunt.axis === 'roll') sr = a * P.stunt.dir; else sp = a; } }
  // piscine : plouf !
  if (P.ground) for (const q of pools) if (P.x > q.x0 && P.x < q.x1 && P.z > q.z0 && P.z < q.z1) { burst(P.x, .5, P.z, 40, ['#22c3e6', '#fff', '#7be7f5'], 9); pop('Plouf !'); sfx.splash(); endBoost(true); toRoad(P.x, P.z); break; }
  // autres voitures : deux cercles par voiture
  if (P.y < 1.7) for (const c of traffic) {
    const cx = c.x + c.ox, cz = c.z + c.oz; if (Math.abs(cx - P.x) > 7 || Math.abs(cz - P.z) > 7) continue; const ch = c.h + c.or, o = s.moto ? .5 : 1.15; let done = false;
    for (const a of [-o, o]) for (const e of [-1.2, 1.2]) { if (done) continue; const dx = P.x - Math.sin(P.h) * a - cx + Math.sin(ch) * e, dz = P.z - Math.cos(P.h) * a - cz + Math.cos(ch) * e, d = Math.hypot(dx, dz); if (d < (s.moto ? 1.5 : 2)) { hitCar(c, dx / (d || 1), dz / (d || 1)); done = true; } }
  }
  // garage
  const gd = Math.hypot(P.x - garage.x, P.z - garage.z); if (P.inGarage && gd > 6) P.inGarage = false; if (!P.inGarage && gd < 4.2 && P.ground) { openShop(); return; }

  carNode.position.set(P.x, P.y, P.z); carNode.rotation.set(P.pitch, P.h, 0);
  const lean = s.moto ? P.steer * .5 * clamp(Math.abs(vf) / 15, 0, 1) : -P.steer * .07 * clamp(Math.abs(vf) / 15, 0, 1); tilt.rotation.set(sp, 0, sr + lean + Math.sin(P.wob * 22) * P.wob * .2);
  P.spin -= vf * dt / s.wr; body.userData.wheels.forEach((w, i) => { w.rotation.x = P.spin; w.rotation.y = i % 2 === 0 ? P.steer * .4 : 0; });
  carNode.visible = P.back || !(P.safe > 0 && P.safe < 2 && Math.floor(P.safe * 9) % 3 === 0);
  flames.forEach(f => { f.visible = !!P.boost; if (P.boost) f.scale.set(.9 + Math.random() * .4, .9 + Math.random() * .4, .7 + Math.random() * .7); });
  if (P.boost && Math.random() < .7) bit(P.x - fx * (s.L / 2 + 2), P.y + .6, P.z - fz * (s.L / 2 + 2), -fx * 6 + (Math.random() - .5) * 3, 1.5, -fz * 6 + (Math.random() - .5) * 3, .9, .45, Math.random() < .5 ? '#ff8a00' : '#ffd52e');
  gearbox(dt, Math.abs(vf) / s.max, keys.gas || P.boost);
  if (++sndN % 2 === 0) sfx.engine({ car: save.car, v: Math.abs(vf) / s.max, rpm: P.rpm, shift: P.shift > 0, gas: keys.gas || P.boost ? 1 : 0, slip: P.ground ? clamp((Math.abs(vl) - 2.2) / 7, 0, 1) + (keys.brake && vf > 9 ? .6 : 0) : 0, boost: P.boost ? 1 : 0, air: !P.ground });
}

// ---------- Caméra ----------
const look = new T.Vector3();
function stepCam(dt, snap) {
  const k = snap ? 1 : 1 - Math.exp(-3.2 * dt); P.camH += wrap(P.h - P.camH) * k;
  const fx = -Math.sin(P.camH), fz = -Math.cos(P.camH), sp = Math.hypot(P.vx, P.vz), up = 23 + sp * .1 + P.y * 1.05, back = 31 + sp * .12 + P.y * .7; shake = Math.max(0, shake - dt * 1.6);
  cam.position.set(P.x - fx * back + (Math.random() - .5) * shake * 1.6, up, P.z - fz * back + (Math.random() - .5) * shake * 1.6); look.set(P.x + fx * 9, P.y * .7, P.z + fz * 9); cam.up.set(0, 1, 0); cam.lookAt(look);
  const fov = P.boost ? 58 : P.ground ? 48 : 53; if (Math.abs(cam.fov - fov) > .1) { cam.fov += (fov - cam.fov) * Math.min(1, 4 * dt); cam.updateProjectionMatrix(); }
  sun.target.position.set(P.x + fx * 22, 0, P.z + fz * 22); sun.position.set(sun.target.position.x + 30, 60, sun.target.position.z + 22);
  // un immeuble devant le véhicule devient transparent
  for (const t of towers) { let hide = false; const td = Math.abs(t.x0 - P.x) + Math.abs(t.z0 - P.z); if (td < 90) for (let q = 0; q < 1 && !hide; q += .08) { const x = P.x + (cam.position.x - P.x) * q, y = P.y + 1 + (cam.position.y - P.y - 1) * q, z = P.z + (cam.position.z - P.z) * q; hide = y < t.h + 1 && x > t.x0 - 1 && x < t.x1 + 1 && z > t.z0 - 1 && z < t.z1 + 1; }
    const m = t.m.material; if (hide !== m.transparent) { m.transparent = hide; m.opacity = hide ? .28 : 1; m.depthWrite = !hide; m.needsUpdate = true; } }
}

// ---------- Petite carte ----------
const MS = .62, MW = Math.ceil((HALF * 2 + 260) * MS), mp = v => MW / 2 + v * MS, mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MW;
{ const x = mapBase.getContext('2d'), box = (c, r) => { x.fillStyle = c; x.fillRect(mp(-r), mp(-r), r * 2 * MS, r * 2 * MS); }; x.fillStyle = '#12a5bd'; x.fillRect(0, 0, MW, MW); box('#f3dca6', HALF + 32); box('#4c5260', HALF + 7);
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) { const r = Math.min(i, j, N - 2 - i, N - 2 - j); x.fillStyle = SPECIAL[i + '_' + j] ? '#ff9fc4' : r > 2 ? '#d5dbe4' : r > 1 ? '#f0d9b0' : '#8fd070'; x.fillRect(mp(mid(i) - 28), mp(mid(j) - 28), 56 * MS, 56 * MS); }
  x.fillStyle = '#5fae4a'; x.fillRect(mp(ball.cx - STAD), mp(ball.cz - STAD), STAD * 2 * MS, STAD * 2 * MS); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(mp(ball.cx - PITCH.x), mp(ball.cz - PITCH.z), PITCH.x * 2 * MS, PITCH.z * 2 * MS);
  x.fillStyle = '#ff5a4e'; for (const r of ramps) x.fillRect(mp(r.x) - 4, mp(r.z) - 4, 8, 8); }
function drawMap() {
  const x = $('map').getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#12a5bd'; x.fillRect(0, 0, 172, 172); x.drawImage(mapBase, 86 - mp(P.x), 86 - mp(P.z)); x.strokeStyle = '#1d2433'; x.lineWidth = 3;
  const to = (o, far) => { let a = (o.x - P.x) * MS, b = (o.z - P.z) * MS; const m = Math.max(Math.abs(a), Math.abs(b)); if (m > 72) { if (!far) return null; a *= 72 / m; b *= 72 / m; } return [86 + a, 86 + b]; };
  x.font = '900 22px Nunito,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const f of FUN) if (!(save.found || []).includes(f.name)) { const q = to(f); if (q) { x.fillStyle = '#7a3cf0'; x.beginPath(); x.arc(q[0], q[1], 12, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.fillText('?', q[0], q[1] + 1); } }
  let q = to(ball, 1); x.fillStyle = '#fff'; x.beginPath(); x.arc(q[0], q[1], 9, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#1d2433'; x.beginPath(); x.arc(q[0], q[1], 3.5, 0, 7); x.fill();
  q = to(police, 1); x.fillStyle = '#2f7bff'; x.beginPath(); x.rect(q[0] - 9, q[1] - 9, 18, 18); x.fill(); x.stroke(); q = to(garage, 1); x.fillStyle = '#ffc928'; x.beginPath(); x.arc(q[0], q[1], 11, 0, 7); x.fill(); x.stroke();
  x.translate(86, 86); x.rotate(-P.h); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -14); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.fill(); x.stroke();
}

// ---------- Garage et choix de départ ----------
const gscene = new T.Scene(); gscene.background = new T.Color('#ffb85c'); const gsun = lights(gscene); gsun.shadow.camera.left = gsun.shadow.camera.bottom = -14; gsun.shadow.camera.right = gsun.shadow.camera.top = 14; gsun.position.set(8, 16, 9);
const gcam = new T.PerspectiveCamera(36, 2, .5, 100);
{ const b = new Build(); b.add(GEO.cyl, '#ff9f45', 0, -.35, 0, 90, .2, 90); const f = b.mesh(matCity); gscene.add(f); }
const stands = [0, 1, 2].map(() => { const g = new T.Group(), b = new Build(); b.add(GEO.cyl, '#fff8ea', 0, -.12, 0, 6.2, .24, 6.2); b.add(GEO.cyl, '#ff5a4e', 0, -.2, 0, 6.6, .2, 6.6); g.add(b.mesh(matCity)); gscene.add(g); return g; });
const shown = [null, null, null];
function stand(i, id, deco) { if (shown[i]) { stands[i].remove(shown[i]); freeGeo(shown[i]); } shown[i] = id ? makeVehicle(id, deco) : null; if (shown[i]) stands[i].add(shown[i]); stands[i].visible = !!id; }
function frameGarage(t) {
  stands.forEach((s, i) => s.rotation.y = t * .5 + i * .5 + 2.6);
  if (mode === 'jail') { stands[0].rotation.y = 2.6 + Math.sin(t) * .25; gcam.clearViewOffset(); gcam.position.set(0, 4.5, 15); gcam.lookAt(0, .2, 0); }
  else if (mode === 'start') { gcam.clearViewOffset(); const half = Math.tan(gcam.fov * Math.PI / 360), d = Math.max(12, 11 / (half * gcam.aspect)); gcam.position.set(0, d * .5, d); gcam.lookAt(0, .3, 0); }
  else { const w = $('shop').offsetWidth; gcam.setViewOffset(VW, VH, w / 2, 0, VW, VH); const half = Math.tan(gcam.fov * Math.PI / 360), d = Math.max(9, 3.5 / (half * Math.max(.3, (VW - w) / VH))); gcam.position.set(0, d * .62, d * .85); gcam.lookAt(0, .5, 0); }
}
const show = m => { mode = m; $('hud').hidden = m !== 'drive'; $('start').hidden = m !== 'start'; $('shop').hidden = m !== 'shop'; $('jail').hidden = m !== 'jail'; $('load').hidden = true; for (const k in keys) keys[k] = 0; touches.clear(); paintKeys(); if (m !== 'drive') sfx.engine({ stop: 1 }); };
const starters = ['cita', 'break', 'camion'];
function openStart() {
  starters.forEach((id, i) => { stand(i, id, { paint: V[id].paint, stick: 0 }); stands[i].position.x = (i - 1) * 6.9; });
  $('three').replaceChildren(...starters.map(id => { const b = document.createElement('button'); b.textContent = V[id].name; b.onclick = () => { sfx.wake(); save = fresh(id); store(); drive(true); }; return b; })); show('start');
}
// ---------- Code de sauvegarde : pour emporter ses pièces d'une version à l'autre ----------
const toCode = () => btoa(unescape(encodeURIComponent(JSON.stringify(save)))), fromCode = c => { try { const s = JSON.parse(decodeURIComponent(escape(atob(c.replace(/\s/g, ''))))); return valid(s) ? s : null; } catch { return null; } };
function codeBox(read) {
  $('codeT').textContent = read ? 'Colle ton code ici' : 'Ton code pour garder tes pièces'; $('codeV').value = read ? '' : toCode(); $('codeV').readOnly = !read; $('codeOk').textContent = read ? 'Jouer' : 'Copier'; $('code').hidden = false;
  $('codeOk').onclick = async () => {
    if (read) { const s = fromCode($('codeV').value); if (!s) { $('codeT').textContent = 'Ce code ne marche pas'; return; } sfx.wake(); $('codeV').blur(); $('code').hidden = true; save = s; store(); drive(true); return; }
    let ok = false; try { await navigator.clipboard.writeText($('codeV').value); ok = true; } catch { $('codeV').focus(); $('codeV').setSelectionRange(0, 1e5); try { ok = document.execCommand('copy'); } catch { } } $('codeT').textContent = ok ? 'Code copié !' : 'Appuie sur le code pour le copier';
  };
}
$('codeNo').onclick = () => { $('codeV').blur(); $('code').hidden = true; }; $('give').onclick = () => { store(); codeBox(false); }; $('have').onclick = () => codeBox(true);
let tab = 'veh', tryOn = null;
function openShop() {
  P.inGarage = true; P.vx = P.vz = 0; endBoost(true); P.boost = 0; store(); tryOn = { car: save.car, ...decoOf(save.car) }; tab = 'veh'; stands[0].position.x = 0; stand(1); stand(2); show('shop'); shopUI(); sfx.win();
}
const chosen = () => tab === 'veh' ? { price: V[tryOn.car].price, own: save.own.includes(tryOn.car) } : tab === 'paint' ? { price: PAINTS[tryOn.paint].price, own: save.paints.includes(tryOn.paint) } : { price: STICKERS[tryOn.stick].price, own: save.sticks.includes(tryOn.stick) };
function keep() { // ce qui est possédé est gardé, le reste n'était qu'un essai
  if (!save.own.includes(tryOn.car)) return; save.car = tryOn.car; const d = { ...decoOf(save.car) }; if (save.paints.includes(tryOn.paint)) d.paint = tryOn.paint; if (save.sticks.includes(tryOn.stick)) d.stick = tryOn.stick; save.deco[save.car] = d; store();
}
function shopUI() {
  stand(0, tryOn.car, tryOn); for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === tab);
  const list = tab === 'veh' ? VEH : tab === 'paint' ? PAINTS : STICKERS, mine = tab === 'veh' ? save.own : tab === 'paint' ? save.paints : save.sticks, cur = tab === 'veh' ? tryOn.car : tab === 'paint' ? tryOn.paint : tryOn.stick, top = $('items').scrollTop;
  $('items').replaceChildren(...list.map(it => {
    const b = document.createElement('button'), own = mine.includes(it.id); b.classList.toggle('on', it.id === cur);
    if (tab === 'paint') { const s = document.createElement('span'); s.className = 'sw'; s.style.background = it.color; b.append(s); } else if (tab === 'stick') b.append(drawSticker(it.id, 92)); else b.append(icon(it));
    const n = document.createElement('span'); n.textContent = it.name; const p = document.createElement('small'); if (own) p.textContent = 'À toi'; else { const c = document.createElement('i'); c.className = 'coin'; p.append(c, it.price.toLocaleString('fr-FR')); } b.append(n, p);
    b.onclick = () => { if (tab === 'veh') tryOn = { car: it.id, ...decoOf(it.id) }; else if (tab === 'paint') tryOn.paint = it.id; else tryOn.stick = it.id; keep(); shopUI(); }; return b;
  })); $('items').scrollTop = top;
  const c = chosen(), buy = $('buy'), coin = document.createElement('i'); coin.className = 'coin'; buy.disabled = c.own || save.money < c.price;
  buy.replaceChildren(...(c.own ? [coin, Math.floor(save.money).toLocaleString('fr-FR')] : save.money < c.price ? ['Il manque ' + Math.ceil(c.price - save.money).toLocaleString('fr-FR')] : ['Acheter']));
}
function icon(s) { // petite silhouette de profil
  const c = document.createElement('canvas'); c.width = 92; c.height = 60; c.style.height = '30px'; const x = c.getContext('2d'); x.translate(46, 50); x.scale(16, -16); x.fillStyle = PAINTS[decoOf(s.id).paint].color; x.strokeStyle = '#1d2433'; x.lineWidth = .1;
  const poly = p => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.fill(); x.stroke(); };
  if (s.moto) { poly([[-1, .9], [-.2, .8], [.5, 1.3], [.8, .8], [.1, .4], [-.4, .4]]); } else { const f = s.L / 2; const col = x.fillStyle; x.fillStyle = '#bfe3ea'; poly([[s.cab[0], s.deck], [s.cab[1], s.roof], [s.cab[2], s.roof], [s.cab[3], s.hood]]); x.fillStyle = col; poly([[-f, s.base], [f, s.base], [f, s.nose], [s.cab[3], s.hood], [s.cab[0], s.deck], [-f, s.deck]]); }
  x.fillStyle = '#1d2433'; for (const k of s.moto ? [-.85, .85] : [-s.L * .31, s.L * .31]) { x.beginPath(); x.arc(k, s.wr, s.wr, 0, 7); x.fill(); } return c;
}
const JAIL_TIME = 10, JAIL_PRICE = 50; let jailT = 0;
const bars = new T.Group(); { const b = new Build(); for (let k = -9; k <= 9; k += 1.1) b.add(GEO.cyl, '#3a4358', k, 3, 4.4, .24, 8, .24); b.box('#3a4358', 0, 5.4, 4.4, 20, .35, .35); b.box('#3a4358', 0, .2, 4.4, 20, .35, .35); bars.add(b.mesh(matCity)); } bars.visible = false; gscene.add(bars);
function openJail() {
  jailed = 0; endBoost(true); P.boost = 0; P.vx = P.vz = 0; stars = 0; starsUI(); coins.length = 0; jailT = JAIL_TIME; stand(0, save.car, decoOf(save.car)); stands[0].position.x = 0; stand(1); stand(2);
  bars.visible = true; gscene.background.set('#8fa3c4'); show('jail'); $('pay').disabled = save.money < JAIL_PRICE; store(); sfx.siren();
}
function leaveJail(paid) { if (mode !== 'jail') return; if (paid) { if (save.money < JAIL_PRICE) return; save.money -= JAIL_PRICE; } bars.visible = false; gscene.background.set('#ffb85c'); store(); drive(false, police.x - 7, line(PB[1] + 1) - LANE); P.safe = 2; pop('Libre !'); sfx.win(); }
function drive(first, jx, jz) {
  dress(); if (first) { P.x = line(5) + LANE; P.z = mid(7); P.h = 0; } else { P.x = jx ?? garage.x - 7; P.z = jz ?? line(GB[1] + 1) - LANE; P.h = Math.PI / 2; P.inGarage = false; }
  Object.assign(P, { vx: 0, vz: 0, vy: 0, y: 0, ground: true, air: 0, stunt: null, done: 0, lastUp: 0, gear: 0, hold: 0, shift: 0, safe: 0, pitch: 0, back: false, flip: false }); P.camH = P.h;
  for (const c of traffic) if (Math.hypot(c.x - P.x, c.z - P.z) < 22 || Math.hypot(c.x - P.x, c.z - P.z) > 220) placeTraffic(c, P.x, P.z);
  $('time').hidden = true; $('ks').classList.remove('ready'); show('drive'); cash(0); gaugeUI(); found(); P.camH = P.h; nearT = 0; fillNear(); stepCam(1, true); if (first) pop('Trouve un tremplin rouge !');
}

// ---------- Commandes ----------
const touches = new Map();
const paintKeys = () => { const on = new Set(touches.values()); for (const b of document.querySelectorAll('.k')) b.classList.toggle('on', on.has(b.dataset.k)); for (const k in keys) keys[k] = on.has(k) || held.has(k) ? 1 : 0; };
const held = new Set();
const press = k => { if (k === 'boost') startBoost(); if (k === 'stunt') doStunt(); };
const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.k')?.dataset.k;
app.addEventListener('pointerdown', e => { sfx.wake(); if (mode !== 'drive') return; const k = under(e); if (!k) return; e.preventDefault(); touches.set(e.pointerId, k); press(k); paintKeys(); });
addEventListener('pointermove', e => { if (!touches.has(e.pointerId)) return; const k = under(e), was = touches.get(e.pointerId); if (k && k !== was) { touches.set(e.pointerId, k); press(k); paintKeys(); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (touches.delete(e.pointerId)) paintKeys(); });
app.addEventListener('contextmenu', e => e.preventDefault());
app.addEventListener('touchstart', e => { if (e.target.closest('.k')) e.preventDefault(); }, { passive: false });
const KB = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'gas', ArrowDown: 'brake', KeyQ: 'left', KeyA: 'left', KeyD: 'right', KeyZ: 'gas', KeyW: 'gas', KeyS: 'brake', Space: 'boost', KeyX: 'stunt', ShiftLeft: 'stunt' };
addEventListener('keydown', e => { const k = KB[e.code]; if (!k || mode !== 'drive') return; e.preventDefault(); if (e.repeat) return; sfx.wake(); held.add(k); press(k); paintKeys(); });
addEventListener('keyup', e => { const k = KB[e.code]; if (k) { held.delete(k); paintKeys(); } });
addEventListener('blur', () => { held.clear(); touches.clear(); paintKeys(); });
$('tabs').onclick = e => { const t = e.target.dataset.t; if (t) { tab = t; $('items').scrollTop = 0; shopUI(); } };
$('buy').onclick = () => { const c = chosen(); if (c.own || save.money < c.price) return; save.money -= c.price; if (tab === 'veh') save.own.push(tryOn.car); else if (tab === 'paint') save.paints.push(tryOn.paint); else save.sticks.push(tryOn.stick); keep(); sfx.win(); shopUI(); };
$('go').onclick = () => { keep(); drive(); };
$('pay').onclick = () => leaveJail(true);
$('snd').onclick = () => { if (!save) return; save.mute = !save.mute; $('snd').classList.toggle('off', save.mute); sfx.mute(); store(); };

// ---------- Sons, tous fabriqués ici ----------
// Un moteur = une boucle d'explosions régulières (le ton) + des demi-ordres (le grondement), jouée plus ou moins vite selon le régime.
const MOTORS = { // f : hauteur au ralenti et à fond (Hz), grr : grondement, clair : brillance
  petite: { f: [92, 245], grr: .35, clair: 1.25, vol: .5 }, grosse: { f: [72, 215], grr: .75, clair: 1.15, vol: .6 },
  sport: { f: [88, 335], grr: .55, clair: .95, vol: .55 }, course: { f: [115, 520], grr: .4, clair: .8, vol: .5 }, moto: { f: [110, 430], grr: .6, clair: .85, vol: .45 },
};
const MOTOR_OF = { cita: 'petite', break: 'petite', camion: 'grosse', buggy: 'grosse', quatre: 'grosse', sport: 'sport', super: 'course', course: 'course', moto: 'moto', motoc: 'moto' };
function makeSounds(a, dest) {
  const out = a.createGain(), comp = a.createDynamicsCompressor(); out.gain.value = .7; out.connect(comp).connect(dest);
  const rate = a.sampleRate, noiseBuf = a.createBuffer(1, rate * 2, rate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const loops = {}, BASE = 100;
  const loopOf = k => loops[k] ||= (() => { // une seconde de moteur à 100 explosions par seconde
    const { grr, clair } = MOTORS[k], b = a.createBuffer(1, rate, rate), d = b.getChannelData(0), H = [];
    for (let n = 1; n <= 56; n++) { const half = n % 4, f = n * BASE / 4, amp = (half === 0 ? 1 : half === 2 ? grr * .6 : grr * .12) / Math.pow(Math.max(1, n / 4), clair) * (n < 4 ? .7 : 1); H.push([f * 2 * Math.PI / rate, amp, (n * 2.399) % 6.283]); }
    let top = 0; for (let i = 0; i < d.length; i++) { let v = 0; for (const [w, m, q] of H) v += m * Math.sin(w * i + q); d[i] = v; top = Math.max(top, Math.abs(v)); } for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] / top * 2.4) * .8; return b;
  })();
  const gain = (v, to) => { const g = a.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filt = (type, f, q, to) => { const n = a.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const hiss = to => { const n = a.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.connect(to); n.start(); return n; };
  const motorG = gain(0, out), tone1 = filt('lowpass', 700, .6, motorG), thin = filt('highpass', 55, .5, tone1);
  const airG = gain(0, out); hiss(filt('bandpass', 420, .7, airG)); // admission et échappement
  const tyreG = gain(0, out), t2 = filt('bandpass', 1150, 9, tyreG), t3 = filt('bandpass', 1720, 11, tyreG); hiss(t2); hiss(t3); // pneus
  const windG = gain(0, out), windF = filt('lowpass', 500, .4, windG); hiss(windF);
  const jetG = gain(0, out), jetF = filt('bandpass', 900, .6, jetG); hiss(jetF); // flammes du boost
  const turboG = gain(0, out), turbo = a.createOscillator(); turbo.type = 'sine'; turbo.frequency.value = 900; turbo.connect(turboG); turbo.start();
  let src = null, kind = '';
  const to = (p, v, t, k = .05) => p.setTargetAtTime(v, t, k);
  const beep = (f0, f1, d, type, v, at = 0) => { const o = a.createOscillator(), t = a.currentTime + at, g = gain(0, out); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); o.start(t); o.stop(t + d + .02); };
  const boom = (type, f0, f1, d, v, at = 0, q = .8) => { const n = a.createBufferSource(), t = a.currentTime + at, g = gain(0, out), f = filt(type, f0, q, g); n.buffer = noiseBuf; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); n.connect(f); n.start(t, Math.random()); n.stop(t + d + .02); };
  const horn = (at = 0) => { for (const [s, d] of [[0, .13], [.2, .28]]) for (const f of [415, 523]) { const o = a.createOscillator(), t = a.currentTime + at + s, g = gain(0, filt('lowpass', 2200, .5, out)); o.type = 'sawtooth'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .015); g.gain.setValueAtTime(.09, t + d); g.gain.linearRampToValueAtTime(0, t + d + .04); o.connect(g); o.start(t); o.stop(t + d + .06); } };
  return {
    out,
    // v : vitesse / vitesse maximale
    engine({ car, v = 0, rpm = .1, shift = 0, gas = 0, slip = 0, boost = 0, air = 0, stop = 0 }) {
      const t = a.currentTime, M = MOTORS[MOTOR_OF[car] || 'petite'];
      if (stop) { for (const g of [motorG, airG, tyreG, windG, jetG, turboG]) to(g.gain, 0, t, .06); return; }
      if (kind !== MOTOR_OF[car]) { kind = MOTOR_OF[car]; src?.stop(); src = a.createBufferSource(); src.buffer = loopOf(kind); src.loop = true; src.connect(thin); src.start(); }
      const f = (M.f[0] + (M.f[1] - M.f[0]) * rpm) * (1 + Math.sin(t * 31) * .004), load = shift ? .12 : gas || boost ? 1 : .42;
      to(src.playbackRate, f / BASE, t, .025); to(tone1.frequency, 380 + rpm * 1500 + load * rpm * 3400, t, .04); to(motorG.gain, M.vol * (.2 + .42 * rpm) * (.45 + .55 * load), t, .03);
      to(airG.gain, .05 + .16 * rpm * load, t); to(tyreG.gain, clamp(slip, 0, 1) * .75, t, .04); to(t2.frequency, 1050 + slip * 260, t); to(windF.frequency, 300 + v * 900, t); to(windG.gain, clamp(v - .35, 0, 1) * .16, t, .1);
      to(jetG.gain, boost ? .5 : 0, t, .08); to(turboG.gain, boost ? .035 : gas * rpm * .008, t, .1); to(turbo.frequency, 1100 + rpm * 2600 + (boost ? 700 : 0), t, .12);
    },
    shift: () => { boom('lowpass', 1500, 220, .1, .34); beep(120, 60, .07, 'triangle', .22); },
    fly: () => { boom('bandpass', 300, 1500, .9, .6, 0, .9); beep(170, 520, .45, 'sine', .22); },
    boing: () => { beep(190, 620, .16, 'sine', .4); beep(620, 300, .22, 'sine', .28, .15); },
    coin: () => { beep(1568, 1568, .09, 'sine', .16); beep(2093, 2093, .26, 'sine', .16, .06); },
    win: () => [784, 988, 1175, 1568].forEach((f, i) => beep(f, f, .24, 'triangle', .2, i * .075)),
    crash: () => { boom('lowpass', 5200, 160, .5, .95); boom('bandpass', 2600, 1300, .2, .6, .03, 2); for (const f of [310, 467, 783, 1240, 1890]) beep(f, f * .96, .16 + 90 / f, 'triangle', .1, .01); beep(110, 42, .28, 'sine', .6); for (let i = 0; i < 5; i++) beep(3200 + Math.random() * 2600, 3000, .06, 'sine', .05, .12 + Math.random() * .35); horn(.5); },
    bump: () => { boom('lowpass', 900, 90, .22, .8); beep(95, 45, .2, 'sine', .55); },
    land: () => { boom('lowpass', 600, 80, .16, .55); boom('bandpass', 1200, 900, .22, .5, .02, 6); beep(80, 42, .18, 'sine', .5); },
    smash: big => { boom('lowpass', big ? 7000 : 3200, 300, big ? .6 : .28, .75); beep(170, 70, .16, 'triangle', .35); if (big) for (let i = 0; i < 12; i++) beep(2600 + Math.random() * 4200, 2400, .09, 'sine', .07, .03 + Math.random() * .45); },
    splash: () => { boom('lowpass', 5000, 350, .8, .8); boom('bandpass', 900, 2200, .5, .4, .1, 1.5); },
    boost: () => { boom('lowpass', 300, 4200, .5, .8); boom('lowpass', 2500, 90, .7, .8, .12); beep(70, 38, .6, 'sine', .6, .1); },
    whoosh: () => boom('bandpass', 500, 2300, .4, .55, 0, 1.6),
    siren: () => { for (let i = 0; i < 4; i++) beep(i % 2 ? 580 : 435, i % 2 ? 580 : 435, .42, 'triangle', .3, i * .42); },
  };
}
const sfx = (() => {
  let a, S; const names = ['shift', 'fly', 'boing', 'coin', 'win', 'crash', 'bump', 'land', 'smash', 'splash', 'boost', 'whoosh', 'siren'], level = () => { if (S) S.out.gain.value = save?.mute ? 0 : .7; };
  const api = { mute: level, engine: o => { if (S && a.state === 'running') S.engine(o); }, wake: () => { try { if (!a) { a = new (window.AudioContext || window.webkitAudioContext)(); S = makeSounds(a, a.destination); level(); } if (a.state !== 'running') a.resume().catch(() => { }); } catch { a = S = null; } } };
  for (const n of names) api[n] = x => { if (S && !save?.mute) S[n](x); }; return api;
})();

// ---------- Boucle ----------
let clock = 0, nearT = 0;
let last = 0, slow = 0, frames = 0, mapT = 0, saveT = 0;
function step(dt) { stepPlayer(dt); if (mode === 'drive') { stepTraffic(dt); stepProps(dt); stepWalkers(dt); stepCoins(dt); stepFun(dt, clock += dt); stepMatch(dt); for (const f of spins) f(clock); if ((nearT -= dt) <= 0) { nearT = .2; fillNear(); } stepBits(dt); if (jailed > 0 && (jailed -= dt) <= 0) openJail(); } }
function tick(now) {
  requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; if (raw > .5) return; const dt = Math.min(raw, .05), t = now / 1000;
  if (mode === 'drive') {
    const n = Math.ceil(dt / .017); for (let i = 0; i < n && mode === 'drive'; i++) step(dt / n);
    if (mode === 'drive') { stepCam(dt); beam.material.opacity = .22 + Math.sin(t * 4) * .1; if ((mapT += dt) > .1) { mapT = 0; drawMap(); } if ((saveT += dt) > 5) { saveT = 0; store(); } renderer.render(scene, cam); }
    // image qui ralentit : on allège
    frames++; if (raw > .027) slow++; if (frames >= 90) { if (slow > 45 && window.__auto !== 0) { if (ratio > 1) { ratio = Math.max(1, ratio - .35); resize(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } } frames = slow = 0; }
  }
  if (mode === 'jail') { jailT -= dt; $('wait').textContent = Math.max(1, Math.ceil(jailT)); if (jailT <= 0) leaveJail(false); }
  if (mode === 'start' || mode === 'shop' || mode === 'jail') { frameGarage(t); renderer.render(gscene, gcam); }
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); sfx.engine({ stop: 1 }); } });
addEventListener('pagehide', store);

function boot(d) { load(d?.save); resize(); $('snd').classList.toggle('off', !!save?.mute); save ? drive(true) : openStart(); window.__ok?.(); requestAnimationFrame(n => { last = n; tick(n); }); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ save })); hot?.ready ? hot.ready(boot) : boot(hot?.data);
if (location.hash === "#essai") window.__jeu = { P, keys, traffic, ramps, garage, get save() { return save; }, get mode() { return mode; }, step, stepCam, render: () => renderer.render(scene, cam), info: () => renderer.info.render, doStunt, startBoost, cash, openShop, gaugeUI, drawMap, held, paintKeys, props, walkers, coins, police, openJail, makeSounds, FUN, ball, match, stepMatch, mid, line, fillNear, gearbox, get stars() { return stars; } };
