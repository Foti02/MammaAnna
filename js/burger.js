// Panino 3D: ogni ingrediente è generato via codice (nessuna immagine o modello esterno).
// createBurgerViewer(el) -> { show(item), toggle(), isOpen() }; item.layers = ingredienti dal basso.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

const TAU = Math.PI * 2;
const C = h => new THREE.Color(h);
let seed = 1;
const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------- materiali e utilità ----------
const std = (color, roughness = .6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: 1, clearcoatRoughness: .25, ...extra });
const vcol = (roughness = .6, extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra });
const vgloss = (extra = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .35, clearcoat: .8, clearcoatRoughness: .3, ...extra });

function paint(geo, fn) {
  const p = geo.attributes.position, out = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    fn(c, x, y, z, Math.hypot(x, z), Math.atan2(z, x));
    c.toArray(out, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}
function displace(geo, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, Math.hypot(v.x, v.z), Math.atan2(v.z, v.x)); p.setXYZ(i, v.x, v.y, v.z); }
  return geo;
}
const grp = (...o) => { const g = new THREE.Group(); o.forEach(x => g.add(x)); return g; };
const mesh = (g, m) => new THREE.Mesh(g, m);
const grill = (x, z, k = 2.4) => ((x + z * .35) * k % 1 + 1) % 1 < .16;

// ---------- forme base ----------
function bun(top) {
  const V = (x, y) => new THREE.Vector2(x, y), pts = [];
  if (top) {
    pts.push(V(.001, 0), V(1.1, 0), V(1.19, .04), V(1.22, .13));
    for (let i = 1; i <= 22; i++) { const a = i / 22 * Math.PI / 2; pts.push(V(Math.max(1.22 * Math.cos(a), .001), .13 + .72 * Math.sin(a) ** .85)); }
  } else pts.push(V(.001, 0), V(1.08, 0), V(1.17, .04), V(1.2, .15), V(1.18, .3), V(1.12, .38), V(1, .4), V(.001, .4));
  const geo = new THREE.LatheGeometry(pts, 72);
  const crust = C('#9c4a14'), side = C('#e0a252'), crumb = C('#f3dcae');
  paint(geo, (c, x, y) => {
    if (top ? y < .005 : y > .395) return c.copy(crumb);
    c.copy(side).lerp(crust, top ? Math.min(1, (y - .06) / .45) : .25 + (.4 - y) * .8);
  });
  geo.computeVertexNormals();
  const g = grp(mesh(geo, vgloss({ side: THREE.DoubleSide, clearcoat: top ? .6 : .2 })));
  if (top) {
    const sg = new THREE.SphereGeometry(.033, 8, 6); sg.scale(1, .42, .62);
    const n = 80, seeds = new THREE.InstancedMesh(sg, std('#f6e8c2', .45), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const a = .3 + Math.sqrt(R()) * (Math.PI / 2 - .32), f = R() * TAU, rr = 1.22 * Math.cos(a), y = .13 + .72 * Math.sin(a) ** .85;
      p.set(rr * Math.cos(f), y + .004, rr * Math.sin(f));
      nv.set(p.x / 1.49, (y - .13) / .52, p.z / 1.49).normalize();
      q.setFromUnitVectors(up, nv).multiply(q2.setFromAxisAngle(up, R() * TAU));
      seeds.setMatrixAt(i, m.compose(p, q, one));
    }
    g.add(seeds);
  }
  return g;
}

// disco con bordo irregolare: carne, pomodoro, verdure grigliate
function slab(r, h, { cap, side, wob = .03, freq = 5, bump = 0, sx = 1, rough = .7, shine = false } = {}) {
  const ph = R() * 9, k = th => 1 + wob * (Math.sin(th * freq + ph) + .6 * Math.sin(th * freq * 2.3 + ph * 2));
  const top = new THREE.RingGeometry(.0001, r, 72, 8); top.rotateX(-Math.PI / 2);
  const bot = new THREE.RingGeometry(.0001, r, 72, 8); bot.rotateX(Math.PI / 2);
  const sideG = new THREE.CylinderGeometry(r, r, h, 72, 3, true);
  const bumpy = v => bump * Math.sin(v.x * 9 + ph) * Math.sin(v.z * 11 - ph);
  const shape = (g, y) => displace(g, (v, rr, th) => { const s = k(th); v.x *= s; v.z *= s; if (y !== undefined) v.y = y + (y > 0 ? 1 : -1) * bumpy(v) * Math.min(1, rr / r * 3); });
  shape(top, h / 2); shape(bot, -h / 2); shape(sideG);
  const sc = C(side);
  paint(top, cap); paint(bot, cap); paint(sideG, (c, x, y, z) => c.copy(sc).multiplyScalar(.85 + .15 * Math.sin(x * 7 + y * 30)));
  const mat = shine ? vgloss() : vcol(rough);
  const g = grp(...[top, bot, sideG].map(x => { x.computeVertexNormals(); x.translate(0, h / 2, 0); return mesh(x, mat); }));
  g.scale.x = sx;
  return g;
}

function patty(base, dark, { h = .3, bump = .025, freq = 7 } = {}) {
  const b = C(base), d = C(dark);
  // crosta: scurisce verso il bordo + piccola variazione, niente macchie nette
  const sear = (c, x, y, z, rr) => c.copy(b).lerp(d, .25 + .3 * (rr / 1.12) ** 2 + .15 * Math.sin(x * 23 + z * 7) * Math.sin(z * 19 - x * 5));
  return slab(1.12, h, { cap: sear, side: base, wob: .035, freq, bump, rough: .82 });
}

function slice(color, { size = 2.2, droop = 1 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, 32, 32);
  geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI / 4 + R() * .4);
  displace(geo, (v, rr) => { const d = Math.max(0, rr - 1.02); v.y = .05 - d * d * droop - d * .28 + .012 * Math.sin(v.x * 4); });
  geo.computeVertexNormals();
  return grp(mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: .36, side: THREE.DoubleSide, sheen: .4, sheenColor: C('#fff3c4') })));
}

function leaf(color, { r = 1.34, freq = 9, amp = .07, layers = 2 } = {}) {
  const g = new THREE.Group(), base = C(color), light = base.clone().lerp(C('#f4ffd8'), .45);
  for (let l = 0; l < layers; l++) {
    const ph = R() * 9, rad = r * (1 - l * .07);
    const geo = new THREE.RingGeometry(.0001, rad, 120, 8); geo.rotateX(-Math.PI / 2);
    displace(geo, (v, rr, th) => {
      const s = 1 + .08 * Math.sin(th * freq + ph) + .05 * Math.sin(th * freq * 2.7 + ph), t = rr / rad;
      v.x *= s; v.z *= s; v.y = amp * Math.sin(th * freq * 1.5 + ph) * t * t - .16 * Math.max(0, t - .72);
    });
    paint(geo, (c, x, y, z, rr, th) => c.copy(light).lerp(base, Math.min(1, rr / rad * 1.3) * (.85 + .15 * Math.sin(th * freq * 3))));
    geo.computeVertexNormals();
    const m = mesh(geo, vcol(.55, { side: THREE.DoubleSide }));
    m.position.y = .04 + l * .03; m.rotation.y = l * 1.3;
    g.add(m);
  }
  return g;
}

function sauce(color, { r = 1.02, opacity = 1, drips = 4 } = {}) {
  const ph = R() * 9, s = new THREE.Shape();
  for (let i = 0; i <= 90; i++) {
    const th = i / 90 * TAU, rr = r * (1 + .07 * Math.sin(5 * th + ph) + .04 * Math.sin(11 * th + ph * 2));
    i ? s.lineTo(rr * Math.cos(th), rr * Math.sin(th)) : s.moveTo(rr * Math.cos(th), rr * Math.sin(th));
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: .015, bevelEnabled: true, bevelThickness: .022, bevelSize: .03, bevelSegments: 4, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, .022, 0);
  const mat = glossy(color, { transparent: opacity < 1, opacity });
  const g = grp(mesh(geo, mat));
  for (let i = 0; i < drips; i++) {
    const th = R() * TAU, len = .08 + R() * .16, d = mesh(new THREE.CapsuleGeometry(.045, len, 4, 10), mat);
    d.position.set(Math.cos(th) * r * 1.02, .02 - len / 2, -Math.sin(th) * r * 1.02);
    g.add(d);
  }
  return g;
}

function blobs(color, n, { size = .3, spread = .7, squash = .6, bump = .12, rough = .45, stretch = 1, shine = false } = {}) {
  const g = new THREE.Group(), mat = shine ? glossy(color) : std(color, rough);
  for (let i = 0; i < n; i++) {
    const s = size * (.75 + R() * .5), ph = R() * 9, geo = new THREE.IcosahedronGeometry(s, 3);
    displace(geo, v => v.multiplyScalar(1 + bump * Math.sin(v.x * 9 / s * .3 + ph) * Math.sin(v.y * 7 / s * .3 + ph) * Math.sin(v.z * 8 / s * .3)));
    geo.scale(stretch, squash, 1);
    const m = mesh(geo, mat), a = n === 1 ? 0 : i / n * TAU + R() * .5, d = n === 1 ? 0 : spread * (.35 + .65 * Math.sqrt(R()));
    m.position.set(Math.cos(a) * d, s * squash, Math.sin(a) * d);
    m.rotation.y = R() * TAU;
    g.add(m);
  }
  return g;
}

function pieces(color, n, { geo, size = .11, spread = .95, h = .16, color2, rough = .45, shine = false, flat = false } = {}) {
  geo = geo || new THREE.BoxGeometry(size, size, size);
  const im = new THREE.InstancedMesh(geo, shine ? glossy('#fff') : std('#fff', rough), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), a = C(color), b = C(color2 || color);
  for (let i = 0; i < n; i++) {
    const ang = R() * TAU, d = spread * Math.sqrt(R()), k = .75 + R() * .5;
    p.set(Math.cos(ang) * d, size * .5 + R() * h, Math.sin(ang) * d);
    e.set(flat ? 0 : R() * TAU, R() * TAU, flat ? 0 : R() * TAU);
    im.setMatrixAt(i, m.compose(p, q.setFromEuler(e), s.set(k, k, k)));
    im.setColorAt(i, c.copy(a).lerp(b, R()));
  }
  return grp(im);
}

function folds(color, color2, n = 3, r = .78) {
  const g = new THREE.Group(), a = C(color), b = C(color2);
  for (let i = 0; i < n; i++) {
    const ph = R() * 9, geo = new THREE.RingGeometry(.0001, r, 56, 8); geo.rotateX(-Math.PI / 2);
    displace(geo, v => { v.y = .1 * Math.sin(v.x * 2.4 + ph) + .05 * Math.sin(v.z * 3 + ph); });
    paint(geo, (c, x, y, z) => c.copy(a).lerp(b, Math.max(0, Math.sin(x * 19 + ph) * Math.sin(z * 15) - .45) * 1.8));
    geo.computeVertexNormals();
    const m = mesh(geo, vcol(.5, { side: THREE.DoubleSide })), ang = i / n * TAU + R();
    m.position.set(Math.cos(ang) * .38, .12 + i * .04, Math.sin(ang) * .38); m.rotation.y = R() * TAU;
    g.add(m);
  }
  return g;
}

function bacon(n = 3) {
  const g = new THREE.Group(), meat = C('#a3341f'), dark = C('#5e170c'), fat = C('#f0c3a4');
  for (let i = 0; i < n; i++) {
    const ph = R() * 9, geo = new THREE.PlaneGeometry(2.3, .34, 64, 6); geo.rotateX(-Math.PI / 2);
    paint(geo, (c, x, y, z) => { const t = (z / .34 + .5) * 3 % 1; c.copy(t < .3 ? fat : meat).lerp(dark, Math.max(0, Math.sin(x * 6 + ph)) * .45); });
    displace(geo, v => { v.y = .055 * Math.sin(v.x * 4.2 + ph) + .02 * Math.sin(v.x * 9 + ph); });
    geo.computeVertexNormals();
    const m = mesh(geo, vcol(.5, { side: THREE.DoubleSide }));
    m.position.y = .07 + i * .03; m.rotation.y = (i - (n - 1) / 2) * .6 + R() * .2;
    g.add(m);
  }
  return g;
}

function rings(color, n = 12, tube = .035) {
  const g = new THREE.Group(), mat = glossy(color);
  for (let i = 0; i < n; i++) {
    const m = mesh(new THREE.TorusGeometry(.13 + R() * .17, tube, 8, 28), mat), a = R() * TAU, d = .85 * Math.sqrt(R());
    m.rotation.x = Math.PI / 2 + (R() - .5) * .5; m.position.set(Math.cos(a) * d, .04 + R() * .05, Math.sin(a) * d);
    g.add(m);
  }
  return g;
}

function tentacles(n = 4) {
  const g = new THREE.Group(), mat = vgloss(), base = C('#b4505f'), tip = C('#4c1a22'), belly = C('#f1c9c0');
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + R() * .4, pts = [];
    for (let j = 0; j <= 14; j++) { const t = j / 14, a = a0 + t * 1.4 + t ** 3 * 3.2, d = .15 + .95 * Math.sin(t * Math.PI * .55) - t ** 4 * .5; pts.push(new THREE.Vector3(Math.cos(a) * d, .13 + .04 * Math.sin(t * 7), Math.sin(a) * d)); }
    const curve = new THREE.CatmullRomCurve3(pts), T = 60, RS = 12, geo = new THREE.TubeGeometry(curve, T, .11, RS, false), p = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let j = 0; j <= T; j++) { curve.getPointAt(j / T, c); for (let k = 0; k <= RS; k++) { const idx = j * (RS + 1) + k; v.fromBufferAttribute(p, idx).sub(c).multiplyScalar(1 - .78 * j / T).add(c); p.setXYZ(idx, v.x, v.y, v.z); } }
    paint(geo, (col, x, y, z) => col.copy(y < .11 ? belly : base).lerp(tip, Math.max(0, Math.sin(x * 11) * Math.sin(z * 9)) * .7));
    geo.computeVertexNormals();
    g.add(mesh(geo, mat));
  }
  return g;
}

function shrimps(n = 5, { fried = false } = {}) {
  const g = new THREE.Group(), a = C(fried ? '#d8933a' : '#f07a4a'), b = C(fried ? '#b06a22' : '#ffc29c');
  const mat = fried ? vcol(.75) : vgloss();
  for (let i = 0; i < n; i++) {
    const geo = new THREE.TorusGeometry(.24, .09, 12, 32, Math.PI * 1.35);
    paint(geo, (c, x, y) => c.copy(a).lerp(b, (Math.sin(Math.atan2(y, x) * 9) * .5 + .5) * .6));
    if (fried) displace(geo, v => v.multiplyScalar(1 + .06 * Math.sin(v.x * 40) * Math.sin(v.y * 37)));
    geo.rotateX(-Math.PI / 2);
    const m = mesh(geo, mat), ang = i / n * TAU + R() * .3;
    m.position.set(Math.cos(ang) * .55, .1, Math.sin(ang) * .55); m.rotation.y = -ang + R();
    g.add(m);
  }
  return g;
}

function egg() {
  const g = sauce('#fbf8ef', { r: 1, drips: 0 }), yolk = new THREE.SphereGeometry(.36, 32, 16, 0, TAU, 0, Math.PI / 2);
  yolk.scale(1, .62, 1);
  const y = mesh(yolk, glossy('#f4a012')); y.position.set(.12, .04, -.05);
  g.add(y);
  return g;
}

const ovals = (rim, flesh, n = 3) => {
  const g = new THREE.Group(), a = C(rim), b = C(flesh), d = C('#4a2c18');
  for (let i = 0; i < n; i++) {
    const s = slab(.42, .07, { cap: (c, x, y, z, rr) => c.copy(rr > .36 ? a : b).lerp(d, grill(x, z, 3) ? .7 : 0), side: rim, sx: 2.3, rough: .55 });
    s.position.set(0, i * .035, (i - (n - 1) / 2) * .62); s.rotation.y = (R() - .5) * .3;
    g.add(s);
  }
  return g;
};
const steak = (light, darkC, r = 1.02) => { const a = C(light), d = C(darkC); return slab(r, .16, { cap: (c, x, y, z) => c.copy(a).lerp(d, grill(x, z) ? .85 : .1 * Math.sin(x * 9) ** 2), side: light, sx: 1.12, rough: .6 }); };
const crumbs = (color, color2, n = 40, size = .08) => pieces(color, n, { size, color2, spread: .9, h: .06 });

// ---------- ingredienti ----------
// h = spessore nel panino chiuso (unità 3D)
const INGR = {
  'pane-sotto': { label: 'Pane', h: .4, make: () => bun(false) },
  'pane-sopra': { label: 'Pane al sesamo', h: .85, make: () => bun(true) },
  scottona: { label: 'Burger di scottona 200 g', h: .3, make: () => patty('#4f2a17', '#1f0d06') },
  angus: { label: 'Burger di Angus 200 g', h: .3, make: () => patty('#43220f', '#170904') },
  'pollo-fritto': { label: 'Pollo fritto', h: .3, make: () => patty('#cf8c34', '#8a4c12', { bump: .05, freq: 11 }) },
  polpette: { label: 'Polpette della nonna', h: .5, make: () => blobs('#6a3518', 5, { size: .36, spread: .62, squash: .78, bump: .08, rough: .8 }) },
  'pulled-pork': { label: 'Pulled pork', h: .3, make: () => pieces('#7c3a1b', 90, { geo: new THREE.BoxGeometry(.06, .06, .34), spread: 1, h: .16, color2: '#4a1e0c', rough: .6 }) },
  bacon: { label: 'Bacon croccante', h: .14, make: () => bacon() },
  cheddar: { label: 'Cheddar', h: .04, make: () => slice('#f29d1c') },
  scamorza: { label: 'Scamorza affumicata', h: .04, make: () => slice('#e7bf78', { droop: .7 }) },
  mozzarella: { label: 'Mozzarella fior di latte', h: .2, make: () => blobs('#fbf7ee', 3, { size: .45, spread: .55, squash: .36, bump: .05 }) },
  'mozzarella-bufala': { label: 'Mozzarella di bufala', h: .28, make: () => blobs('#fffdf6', 2, { size: .56, spread: .45, squash: .45, bump: .05, shine: true }) },
  stracciatella: { label: 'Stracciatella pugliese', h: .16, make: () => blobs('#fffaf0', 24, { size: .15, spread: .95, squash: .55, bump: .25, shine: true }) },
  burrata: { label: 'Burratina pugliese', h: .5, make: () => blobs('#fbf6ea', 1, { size: .62, squash: .7, bump: .06, shine: true }) },
  'burrata-affumicata': { label: 'Burrata affumicata', h: .5, make: () => blobs('#ecd5b0', 1, { size: .62, squash: .7, bump: .06, shine: true }) },
  'salsa-cheddar': { label: 'Salsa cheddar', h: .05, make: () => sauce('#f3a11f') },
  'salsa-mammanna': { label: "Salsa Mamm'Anna", h: .05, make: () => sauce('#e99a62') },
  bbq: { label: 'Salsa BBQ', h: .05, make: () => sauce('#5a190b') },
  maionese: { label: 'Maionese', h: .05, make: () => sauce('#f6edcb') },
  tartara: { label: 'Salsa tartara', h: .05, make: () => grp(sauce('#efe6c4'), crumbs('#5f7f3a', '#8aa65a', 25, .04)) },
  'pepe-nero': { label: 'Salsa al pepe nero', h: .05, make: () => grp(sauce('#dccdb0'), crumbs('#1d1712', '#3a2e24', 50, .03)) },
  pesto: { label: 'Pesto al basilico', h: .05, make: () => sauce('#4d8a2c', { drips: 3 }) },
  pistacchio: { label: 'Crema di pistacchio', h: .08, make: () => grp(sauce('#a7b84a'), crumbs('#6f9a2c', '#c2b265', 30, .07)) },
  'olio-peperoncino': { label: 'Olio al peperoncino', h: .04, make: () => sauce('#d9401a', { opacity: .8, drips: 5 }) },
  'cipolla-caramellata': { label: 'Cipolla caramellata', h: .12, make: () => rings('#b8661f', 22, .045) },
  pomodoro: { label: 'Pomodoro fresco', h: .13, make: () => {
    const skin = C('#c42a1c'), flesh = C('#df3d2b'), gel = C('#f58a62');
    return slab(.98, .13, { cap: (c, x, y, z, rr, th) => c.copy(rr > .85 ? skin : rr > .28 && Math.sin(th * 5) > .15 && rr < .74 ? gel : flesh), side: '#b82416', shine: true });
  } },
  pomodorini: { label: 'Pomodorini', h: .2, make: () => pieces('#d8261a', 7, { geo: new THREE.SphereGeometry(.22, 20, 10, 0, TAU, 0, Math.PI / 2), size: .0, spread: .75, h: 0, color2: '#f0402a', shine: true, flat: true }) },
  'pomodori-secchi': { label: 'Pomodori secchi', h: .2, make: () => folds('#8a1a10', '#c2401f', 4, .4) },
  rucola: { label: 'Rucola', h: .1, make: () => leaf('#3b7a26', { freq: 17, amp: .06 }) },
  iceberg: { label: 'Iceberg', h: .12, make: () => leaf('#a9d672', { freq: 7, amp: .1, layers: 3 }) },
  insalata: { label: 'Insalata', h: .1, make: () => leaf('#6fb33c', { freq: 11 }) },
  'patata-dolce': { label: 'Stick di patata dolce', h: .2, make: () => pieces('#e57a2a', 12, { geo: new THREE.BoxGeometry(.13, .13, 1), size: .13, spread: .5, h: .1, color2: '#c9601b', flat: true, rough: .7 }) },
  crocchette: { label: 'Crocchette di patate', h: .32, make: () => pieces('#d9993b', 4, { geo: new THREE.CapsuleGeometry(.16, .55, 6, 14).rotateZ(Math.PI / 2), size: .32, spread: .55, h: 0, color2: '#c27a24', flat: true, rough: .85 }) },
  'patate-rondelle': { label: 'Patate al forno', h: .14, make: () => { const g = new THREE.Group(), a = C('#ecc062'), b = C('#c58a35'); for (let i = 0; i < 6; i++) { const s = slab(.34, .07, { cap: (c, x, y, z, rr) => c.copy(rr > .3 ? b : a), side: '#b9802f' }), ang = i / 6 * TAU; s.position.set(Math.cos(ang) * .6, (i % 2) * .05, Math.sin(ang) * .6); g.add(s); } return g; } },
  mortadella: { label: 'Mortadella', h: .22, make: () => folds('#f2a6a3', '#fff0ea', 3) },
  capocollo: { label: 'Capocollo di Martina Franca', h: .22, make: () => folds('#a73a43', '#f3d7cf', 3) },
  uovo: { label: 'Uovo', h: .16, make: () => egg() },
  'fiori-zucca': { label: 'Fiori di zucca in pastella', h: .3, make: () => blobs('#e2a648', 3, { size: .3, spread: .5, squash: .6, bump: .2, stretch: 2.2, rough: .85 }) },
  polpo: { label: 'Polpo alla griglia', h: .26, make: () => tentacles() },
  gamberi: { label: 'Gamberi alla griglia', h: .22, make: () => shrimps(5) },
  'gamberetti-fritti': { label: 'Gamberetti fritti', h: .22, make: () => shrimps(6, { fried: true }) },
  'tonno-tartare': { label: 'Tartare di tonno', h: .22, make: () => pieces('#9c1430', 70, { size: .14, h: .1, color2: '#c32a45', shine: true }) },
  'salmone-tartare': { label: 'Tartare di salmone', h: .22, make: () => pieces('#f2804f', 70, { size: .14, h: .1, color2: '#ffab80', shine: true }) },
  'tonno-grigliato': { label: 'Tonno grigliato', h: .16, make: () => steak('#b8646a', '#4b2219', .95) },
  'pesce-spada': { label: 'Pesce spada grigliato', h: .16, make: () => steak('#ecdcc6', '#6b4426') },
  zucchine: { label: 'Zucchine grigliate', h: .1, make: () => ovals('#3e7a25', '#e4e8b7') },
  melanzane: { label: 'Melanzane grigliate', h: .1, make: () => ovals('#3a1c3f', '#dcc493') },
  olive: { label: 'Olive taggiasche', h: .1, make: () => pieces('#3b2830', 22, { geo: new THREE.SphereGeometry(.07, 10, 8), size: .1, h: .03, color2: '#5b4a2a', shine: true }) },
  tarallo: { label: 'Tarallo sbriciolato', h: .08, make: () => crumbs('#e2b46a', '#b9853d', 45, .09) },
};
export const ingredientLabel = k => INGR[k]?.label ?? k;

// ---------- viewer ----------
const ease = {
  outBack: t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  bounce: t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; },
};
const clamp01 = t => Math.min(1, Math.max(0, t));
const GAP = .42;

export function createBurgerViewer(host, { onToggle } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  host.prepend(canvas);
  const tags = document.createElement('div');
  tags.className = 'tags'; tags.setAttribute('aria-hidden', 'true');
  host.append(tags);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const key = new THREE.DirectionalLight('#fff1dc', 2.6); key.position.set(-3, 5, 4);
  const rim = new THREE.DirectionalLight('#ff8a2a', 4); rim.position.set(2.5, 2, -4);
  const fill = new THREE.DirectionalLight('#9fb8ff', .6); fill.position.set(4, 1, 3);
  scene.add(key, rim, fill);

  // ombra morbida finta: costa meno di una shadow map
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(.55, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadow = mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.y = -.01;
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(0, 2.4, 6);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, autoRotate: !reduced, autoRotateSpeed: 1.2, minPolarAngle: .75, maxPolarAngle: 1.5 });
  canvas.style.touchAction = 'pan-y'; // il dito in verticale scorre la pagina, in orizzontale gira il panino

  let stack = null, outgoing = [], open = 0, openTarget = 0, openFrom = 0, openStart = 0;
  const clock = new THREE.Clock();

  function dispose(root) {
    root.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose(); }); });
    scene.remove(root);
  }

  function build(item) {
    seed = [...item.name].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 2147483646 + 1;
    const root = new THREE.Group(), keys = ['pane-sotto', ...item.layers, 'pane-sopra'];
    let y = 0;
    const nodes = keys.map((k, i) => {
      const d = INGR[k], node = new THREE.Group();
      node.add(d.make());
      node.userData = { rest: y, h: d.h, i, spin: (R() - .5) * .8 };
      y += d.h;
      root.add(node);
      const tag = document.createElement('span');
      node.userData.side = narrow() || i % 2 === 0 ? 1 : -1; // schermo stretto: tutte a destra
      tag.className = 'tag ' + (node.userData.side > 0 ? 'r' : 'l');
      tag.textContent = d.label;
      tags.append(tag);
      node.userData.tag = tag;
      return node;
    });
    scene.add(root);
    return { root, nodes, height: y, born: clock.elapsedTime };
  }

  function show(item) {
    if (stack) { stack.dying = clock.elapsedTime; outgoing.push(stack); }
    tags.replaceChildren();
    stack = build(item);
    canvas.setAttribute('aria-label', `Panino ${item.name} in 3D: ${item.layers.map(ingredientLabel).join(', ')}`);
    setOpen(false, true);
  }

  function setOpen(v, instant) {
    openFrom = open; openTarget = v ? 1 : 0; openStart = clock.elapsedTime;
    if (instant || reduced) open = openFrom = openTarget;
    onToggle?.(!!openTarget);
  }

  // tocco senza trascinamento = apri/chiudi
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) setOpen(!openTarget); down = null; });

  const size = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(host);
  size();

  const narrow = () => host.clientWidth < 640;
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

  const v = new THREE.Vector3(), right = new THREE.Vector3(), off = new THREE.Vector3();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || !stack) return;
    const now = clock.getElapsedTime();

    const dur = .9, p = clamp01((now - openStart) / dur);
    if (!reduced) open = openFrom + (openTarget - openFrom) * p;
    const n = stack.nodes.length;
    stack.nodes.forEach((node, i) => {
      const u = node.userData;
      // ogni strato parte un attimo dopo quello sotto
      const lp = clamp01((open * (1 + n * .05) - i * .05));
      const e = openTarget ? ease.outBack(lp) : ease.inOut(lp);
      let y = u.rest + i * GAP * e;
      const drop = reduced ? 1 : clamp01((now - stack.born - i * .07) / .7);
      y += (1 - ease.bounce(drop)) * (3 + i * .25);
      node.position.y = y;
      node.rotation.y = u.spin * e;
      node.rotation.z = Math.sin(now * 1.5 + i) * .03 * e;
      const tag = u.tag;
      if (e > .02) {
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        v.set(0, y + u.h / 2, 0).addScaledVector(right, u.side * (narrow() ? 1.25 : 1.45)).project(camera);
        const x = Math.min((v.x * .5 + .5) * host.clientWidth, host.clientWidth - tag.offsetWidth - 22);
        tag.style.transform = `translate(${x}px, ${(-v.y * .5 + .5) * host.clientHeight}px)`;
        tag.style.opacity = clamp01(e * 1.2 - .2);
      } else tag.style.opacity = 0;
    });
    outgoing = outgoing.filter(s => {
      const t = clamp01((now - s.dying) / .35);
      s.root.scale.setScalar(1 - ease.inOut(t)); s.root.position.y = t * 1.5;
      if (t >= 1) { dispose(s.root); return false; }
      return true;
    });

    // inquadratura: si allarga quando il panino si apre
    const eo = ease.inOut(open), H = stack.height + (n - 1) * GAP * eo;
    const fov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const dist = Math.max(H * (.8 - .22 * eo) / Math.tan(fov), 1.9 / (Math.tan(fov) * Math.min(camera.aspect, 1.2)) * (1 + eo * .45), 7);
    controls.target.set(0, H * .47, 0);
    off.subVectors(camera.position, controls.target).setLength(dist);
    camera.position.copy(controls.target).add(off);
    controls.autoRotateSpeed = 1.2 - eo * .8;
    controls.update();
    // su schermo stretto il panino aperto scivola a sinistra per lasciare spazio alle etichette
    const w = host.clientWidth, h = host.clientHeight;
    if (narrow() && eo > 0) camera.setViewOffset(w, h, w * .2 * eo, 0, w, h); else camera.clearViewOffset();
    renderer.render(scene, camera);
  }
  frame();

  return { show, toggle: () => setOpen(!openTarget), isOpen: () => !!openTarget };
}
