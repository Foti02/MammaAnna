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

// ---------- texture procedurali (rumore), generate una volta e riusate ----------
const texCache = {};
function noiseCanvas(kind) {
  if (texCache[kind]) return texCache[kind];
  const S = 256, P = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), lat = new Float32Array(P * P);
  let sd = 9;
  for (let i = 0; i < lat.length; i++) { sd = sd * 16807 % 2147483647; lat[i] = sd / 2147483647; }
  const sm = t => t * t * (3 - 2 * t);
  const vn = (x, y, f) => { // rumore di valore ripetibile ai bordi (periodo f)
    const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi), g = (a, b) => lat[(a % f) * P + (b % f)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  // [frequenza, ottave, contrasto, minimo, crateri]
  const [f0, oct, con, lo, pits] = { pori: [16, 4, 1.4, .72, 0], carne: [10, 5, 1.8, .45, 1], grinze: [6, 4, 1.3, .6, 0] }[kind];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, amp = .5, f = f0;
    for (let o = 0; o < oct; o++) { a += amp * vn(x / S * f, y / S * f, f); amp /= 2; f *= 2; }
    let v = Math.min(1, Math.max(0, (a - .47) * con + .5));
    if (pits && v < .32) v *= .55;
    v = lo + (1 - lo) * v;
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return texCache[kind] = cv;
}
function veinCanvas() { // nervature delle foglie, a raggiera dal centro
  if (texCache.vene) return texCache.vene;
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), c = S / 2;
  g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, S, S); g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU + Math.sin(i * 7) * .1;
    g.lineWidth = 7; g.beginPath(); g.moveTo(c, c);
    g.quadraticCurveTo(c + Math.cos(a + .15) * c * .5, c + Math.sin(a + .15) * c * .5, c + Math.cos(a) * c, c + Math.sin(a) * c); g.stroke();
    g.lineWidth = 2.5;
    for (let k = 1; k < 6; k++) {
      const t = k / 6, bx = c + Math.cos(a) * c * t, by = c + Math.sin(a) * c * t;
      for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + sg * .7) * S * .07, by + Math.sin(a + sg * .7) * S * .07); g.stroke(); }
    }
  }
  return texCache.vene = cv;
}
function tex(src, rx = 1, ry = rx) {
  const t = new THREE.CanvasTexture(typeof src === 'string' ? noiseCanvas(src) : src);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
}

// ---------- forme base ----------
// tipi di pane visti nelle foto: brioche lucida al sesamo, panino liscio, filone lungo (panini di mare)
const BUNS = {
  sesamo: { crust: '#96430f', side: '#db8a3c', coat: .85, rough: .5, seeds: 90, dome: .78 },
  liscio: { crust: '#ad6425', side: '#e4a85c', coat: .55, rough: .55, seeds: 0, dome: .72 },
  filone: { crust: '#b97a35', side: '#e3bb7f', coat: .05, rough: .78, seeds: 0, dome: .52, flour: true },
};
const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };

// coltello piantato in cima, come vengono serviti al tavolo
function knife() {
  const wood = new THREE.MeshPhysicalMaterial({ color: '#7b4524', roughness: .45, clearcoat: .6, bumpMap: tex('grinze', 1, 4), bumpScale: 2 });
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3e8', metalness: 1, roughness: .2 });
  const handle = mesh(new THREE.CapsuleGeometry(.065, .5, 6, 16).scale(1, 1, .55), wood); handle.position.y = 1.32;
  const bolster = mesh(new THREE.BoxGeometry(.13, .05, .075), steel); bolster.position.y = 1.02;
  const blade = mesh(new THREE.BoxGeometry(.11, .75, .012), steel); blade.position.y = .64;
  const rivets = [1.2, 1.42].map(y => { const r = mesh(new THREE.CylinderGeometry(.018, .018, .08, 12).rotateX(Math.PI / 2), steel); r.position.y = y; return r; });
  const g = grp(handle, bolster, blade, ...rivets);
  g.rotation.z = .05; g.position.x = .06;
  return g;
}

function bun(top, style = 'sesamo') {
  const S = BUNS[style] || BUNS.sesamo, D = S.dome;
  const V = (x, y) => new THREE.Vector2(x, y), pts = [];
  if (top) {
    pts.push(V(.001, 0), V(1.1, 0), V(1.19, .04), V(1.22, .13));
    for (let i = 1; i <= 22; i++) { const a = i / 22 * Math.PI / 2; pts.push(V(Math.max(1.22 * Math.cos(a), .001), .13 + D * Math.sin(a) ** .85)); }
  } else pts.push(V(.001, 0), V(1.08, 0), V(1.17, .04), V(1.2, .15), V(1.18, .3), V(1.12, .38), V(1, .4), V(.001, .4));
  const geo = new THREE.LatheGeometry(pts, 96);
  const ph = R() * 9, kf = th => 1 + .022 * Math.sin(th * 3 + ph) + .012 * Math.sin(th * 7 + ph * 2), hf = th => 1 + .05 * Math.sin(th * 2 + ph);
  displace(geo, (v, rr, th) => { const k = kf(th); v.x *= k; v.z *= k; if (top) v.y *= hf(th); });
  const crust = C(S.crust), side = C(S.side), crumb = C('#f3dcae'), flour = C('#fbf6ea');
  paint(geo, (c, x, y, z) => {
    if (top ? y < .005 : y > .395) return c.copy(crumb);
    c.copy(side).lerp(crust, top ? Math.min(1, (y - .06) / .45) : .25 + (.4 - y) * .8);
    if (S.flour && top && y > .25) c.lerp(flour, hash(x, z) > .72 ? .45 : .06); // farina sul filone
  });
  geo.computeVertexNormals();
  const g = grp(mesh(geo, new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: S.rough, bumpMap: tex('pori', 12, 3), bumpScale: 1.5,
    clearcoat: top ? S.coat : .1, clearcoatRoughness: .4, sheen: .35, sheenRoughness: .6, sheenColor: C('#c97a2c') })));
  if (top && S.seeds) {
    const sg = new THREE.SphereGeometry(.033, 8, 6); sg.scale(1, .42, .62);
    const n = S.seeds, seeds = new THREE.InstancedMesh(sg, std('#f6e8c2', .45), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const a = .3 + Math.sqrt(R()) * (Math.PI / 2 - .32), f = R() * TAU, rr = 1.22 * Math.cos(a), y = .13 + D * Math.sin(a) ** .85;
      p.set(rr * Math.cos(f) * kf(f), y * hf(f) + .004, rr * Math.sin(f) * kf(f));
      nv.set(p.x / 1.49, (y - .13) / (D * D), p.z / 1.49).normalize();
      q.setFromUnitVectors(up, nv).multiply(q2.setFromAxisAngle(up, R() * TAU));
      seeds.setMatrixAt(i, m.compose(p, q, one));
    }
    g.add(seeds);
  }
  if (top) g.add(knife());
  return g;
}

// salsa a zig-zag, come la stendono sopra la carne
function drizzle(color, { n = 6, r = .92, thick = .032 } = {}) {
  const pts = [], ph = R() * 9;
  for (let i = 0; i <= n * 8; i++) {
    const t = i / (n * 8), x = (t * 2 - 1) * r, k = Math.sqrt(Math.max(0, 1 - (x / r) ** 2));
    pts.push(new THREE.Vector3(x, .06 + .02 * Math.sin(t * 17 + ph), Math.sin(t * n * Math.PI + ph) * r * .85 * k));
  }
  const m = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 28, thick, 8, false), glossy(color));
  const g = grp(m); g.rotation.y = R() * TAU;
  return g;
}

// tagliere con carta stampata (terra) o barchetta di legno (mare)
function woodCanvas() {
  if (texCache.legno) return texCache.legno;
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#9b6639'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const y0 = Math.random() * S, a = Math.random() * .25;
    g.strokeStyle = Math.random() < .5 ? `rgba(60,30,12,${a})` : `rgba(230,180,120,${a * .6})`; g.lineWidth = 1 + Math.random() * 3;
    g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y0 + Math.sin(x / 60 + i) * 6); g.stroke();
  }
  return texCache.legno = cv;
}
function paperCanvas() {
  if (texCache.carta) return texCache.carta;
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2); g.rotate(-.35); g.fillStyle = 'rgba(70,45,30,.5)'; g.textAlign = 'center';
  for (let r = -6; r <= 6; r++) for (let c = -3; c <= 3; c++) {
    const x = c * 220 + (r % 2) * 110, y = r * 80;
    g.font = 'italic 600 26px Georgia, serif'; g.fillText("Mamm'Anna", x, y);
    g.font = '600 10px sans-serif'; g.fillText('PIZZERIA · BIRRERIA', x, y + 16);
  }
  return texCache.carta = cv;
}
const colorTex = (cv, rx, ry) => { const t = tex(cv, rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t; };
function base(long) {
  const wood = new THREE.MeshStandardMaterial({ map: colorTex(woodCanvas(), long ? 2 : 1, 1), roughness: .62 });
  const g = new THREE.Group();
  if (!long) {
    const b = mesh(new THREE.CylinderGeometry(1.8, 1.8, .14, 72), wood); b.position.y = -.095;
    const pg = new THREE.PlaneGeometry(2.9, 2.9, 24, 24).rotateX(-Math.PI / 2).rotateY(.4);
    displace(pg, (v, rr) => { v.y = .012 * Math.sin(v.x * 3) * Math.sin(v.z * 4) + Math.max(0, rr - 1.35) * .08; });
    pg.computeVertexNormals();
    const paper = mesh(pg, new THREE.MeshStandardMaterial({ map: colorTex(paperCanvas(), 1, 1), roughness: .9, side: THREE.DoubleSide }));
    paper.position.y = -.008;
    g.add(b, paper);
  } else {
    const lens = (k) => { const sh = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, z = Math.sin(a); sh[i ? 'lineTo' : 'moveTo'](2.75 * k * Math.cos(a), 1.2 * k * z * Math.abs(z) ** .25); } return sh; };
    const wall = lens(1); wall.holes.push(lens(.88));
    const walls = mesh(new THREE.ExtrudeGeometry(wall, { depth: .3, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }).rotateX(-Math.PI / 2), wood);
    const floor = mesh(new THREE.ExtrudeGeometry(lens(.9), { depth: .06, bevelEnabled: false }).rotateX(-Math.PI / 2), wood);
    walls.position.y = floor.position.y = -.16;
    g.add(walls, floor);
    const paper = mesh(new THREE.ShapeGeometry(lens(.85), 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: colorTex(paperCanvas(), .3, .3), roughness: .9 }));
    paper.position.y = -.094;
    g.add(paper);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

// filone: allunga lo strato senza deformare i pezzi piccoli (cubetti, polpette...)
const SX = 1.7, SZ = .82;
function stretchLong(node) {
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert(), m = new THREE.Matrix4(), im = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), meshes = [];
  node.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    m.multiplyMatrices(inv, o.matrixWorld);
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); im.premultiply(m).decompose(p, q, s); p.x *= SX; p.z *= SZ; o.setMatrixAt(i, im.compose(p, q, s)); }
      o.instanceMatrix.needsUpdate = true;
    } else {
      o.geometry.applyMatrix4(m).computeBoundingSphere();
      const bs = o.geometry.boundingSphere;
      if (bs.radius > .7) o.geometry.scale(SX, 1, SZ);
      else o.geometry.translate(bs.center.x * (SX - 1), 0, bs.center.z * (SZ - 1));
    }
    o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
    node.add(o);
  }
}

// disco con bordo irregolare: carne, pomodoro, verdure grigliate
function slab(r, h, { cap, side, wob = .03, freq = 5, bump = 0, sx = 1, rough = .7, shine = false, material } = {}) {
  const ph = R() * 9, k = th => 1 + wob * (Math.sin(th * freq + ph) + .6 * Math.sin(th * freq * 2.3 + ph * 2));
  const top = new THREE.RingGeometry(.0001, r, 72, 8); top.rotateX(-Math.PI / 2);
  const bot = new THREE.RingGeometry(.0001, r, 72, 8); bot.rotateX(Math.PI / 2);
  const sideG = new THREE.CylinderGeometry(r, r, h, 72, 3, true);
  const bumpy = v => bump * Math.sin(v.x * 9 + ph) * Math.sin(v.z * 11 - ph);
  const shape = (g, y) => displace(g, (v, rr, th) => { const s = k(th); v.x *= s; v.z *= s; if (y !== undefined) v.y = y + (y > 0 ? 1 : -1) * bumpy(v) * Math.min(1, rr / r * 3); });
  shape(top, h / 2); shape(bot, -h / 2); shape(sideG);
  const sc = C(side);
  paint(top, cap); paint(bot, cap); paint(sideG, (c, x, y, z) => c.copy(sc).multiplyScalar(.85 + .15 * Math.sin(x * 7 + y * 30)));
  const [mat, sideMat] = [].concat(material || (shine ? vgloss() : vcol(rough)));
  const g = grp(...[top, bot, sideG].map(x => { x.computeVertexNormals(); x.translate(0, h / 2, 0); return mesh(x, x === sideG && sideMat || mat); }));
  g.scale.x = sx;
  return g;
}

function patty(base, dark, { h = .3, bump = .025, freq = 7 } = {}) {
  const b = C(base), d = C(dark);
  // crosta: scurisce verso il bordo + piccola variazione, niente macchie nette
  const sear = (c, x, y, z, rr) => c.copy(b).lerp(d, .25 + .3 * (rr / 1.12) ** 2 + .15 * Math.sin(x * 23 + z * 7) * Math.sin(z * 19 - x * 5));
  // macinato: grana e crateri; sul bordo la texture è ripetuta di più in larghezza per non allungarsi
  const mk = (rx, ry) => { const t = tex('carne', rx, ry); return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, map: t, bumpMap: t, bumpScale: 5 }); };
  return slab(1.12, h, { cap: sear, side: base, wob: .035, freq, bump, material: [mk(2, 2), mk(14, .6)] });
}

function slice(color, { size = 2.2, droop = 1 } = {}) {
  const a = Math.PI / 4 + R() * .4, geo = new THREE.PlaneGeometry(size, size, 40, 40);
  geo.rotateX(-Math.PI / 2); geo.rotateY(a);
  const yAt = rr => { const d = Math.max(0, rr - 1.02); return .05 - d * d * droop - d * .28; };
  displace(geo, (v, rr) => { v.y = yAt(rr) + .012 * Math.sin(v.x * 4); });
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: .4, clearcoatRoughness: .3, side: THREE.DoubleSide, sheen: .5, sheenColor: C('#fff3c4'), emissive: C(color), emissiveIntensity: .12 });
  const g = grp(mesh(geo, mat));
  for (let i = 0; i < 4; i++) { // gocce di formaggio fuso agli angoli
    if (R() < .3) continue;
    const th = Math.PI / 4 + i * Math.PI / 2 - a, rr = size / Math.SQRT2 * .93, len = .03 + R() * .1;
    const d = mesh(new THREE.CapsuleGeometry(.055, len, 4, 10), mat);
    d.position.set(Math.cos(th) * rr, yAt(rr) - len / 2 - .02, Math.sin(th) * rr);
    g.add(d);
  }
  return g;
}

function leaf(color, { r = 1.34, freq = 9, amp = .07, layers = 2 } = {}) {
  const g = new THREE.Group(), base = C(color), light = base.clone().lerp(C('#f4ffd8'), .45);
  for (let l = 0; l < layers; l++) {
    const ph = R() * 9, rad = r * (1 - l * .07);
    const geo = new THREE.RingGeometry(.0001, rad, 120, 8); geo.rotateX(-Math.PI / 2);
    displace(geo, (v, rr, th) => {
      const s = 1 + .08 * Math.sin(th * freq + ph) + .05 * Math.sin(th * freq * 2.7 + ph), t = rr / rad;
      v.x *= s; v.z *= s; v.y = amp * Math.sin(th * freq * 1.5 + ph) * t * t - .16 * Math.max(0, t - .72) + .018 * Math.sin(rr * 28 + th * 3) * t;
    });
    paint(geo, (c, x, y, z, rr, th) => c.copy(light).lerp(base, Math.min(1, rr / rad * 1.3) * (.85 + .15 * Math.sin(th * freq * 3))));
    geo.computeVertexNormals();
    const vt = tex(veinCanvas());
    const m = mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .45, map: vt, bumpMap: vt, bumpScale: 3, sheen: .25, sheenColor: base, clearcoat: .3, clearcoatRoughness: .4 }));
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
    const th = R() * TAU, len = .03 + R() * .08, d = mesh(new THREE.CapsuleGeometry(.05, len, 4, 10), mat);
    d.position.set(Math.cos(th) * r * 1.02, .02 - len / 2, -Math.sin(th) * r * 1.02);
    g.add(d);
  }
  return g;
}

function blobs(color, n, { size = .3, spread = .7, squash = .6, bump = .12, rough = .45, stretch = 1, shine = false } = {}) {
  const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color, roughness: shine ? .28 : rough, clearcoat: shine ? .6 : 0, sheen: .4, sheenColor: C('#ffffff'), bumpMap: tex('pori', 3), bumpScale: .8 });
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
    const m = mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .42, clearcoat: .6, clearcoatRoughness: .35, bumpMap: tex('grinze', 4, 1), bumpScale: 4 }));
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
// tranci di pesce: due pezzi spessi invece di un disco unico, come nelle foto
const steak = (light, darkC, r = .58) => {
  const a = C(light), d = C(darkC), g = new THREE.Group();
  for (const sgn of [-1, 1]) {
    const p = slab(r, .2, { cap: (c, x, y, z) => c.copy(a).lerp(d, grill(x, z, 4) ? .85 : .1 * Math.sin(x * 9) ** 2), side: light, sx: 1.3, wob: .08, rough: .6 });
    p.position.set(sgn * .48, 0, sgn * .12); p.rotation.y = sgn * .3 + R() * .3;
    g.add(p);
  }
  return g;
};
const crumbs = (color, color2, n = 40, size = .08) => pieces(color, n, { size, color2, spread: .9, h: .06 });

// ---------- ingredienti ----------
// h = spessore nel panino chiuso (unità 3D)
const INGR = {
  'pane-sotto': { label: 'Pane', h: .4, make: it => bun(false, it.bunStyle) },
  'pane-sopra': { label: it => ({ sesamo: 'Pane al sesamo', liscio: 'Pane morbido', filone: 'Filone di pane' })[it.bunStyle] || 'Pane', h: .85, make: it => bun(true, it.bunStyle) },
  scottona: { label: 'Burger di scottona 200 g', h: .3, make: () => patty('#4f2a17', '#1f0d06') },
  angus: { label: 'Burger di Angus 200 g', h: .3, make: () => patty('#43220f', '#170904') },
  'pollo-fritto': { label: 'Pollo fritto', h: .3, make: () => patty('#cf8c34', '#8a4c12', { bump: .05, freq: 11 }) },
  polpette: { label: 'Polpette della nonna', h: .66, make: () => blobs('#5c2c15', 4, { size: .42, spread: .5, squash: .85, bump: .1, rough: .85 }) },
  'pulled-pork': { label: 'Pulled pork', h: .3, make: () => pieces('#7c3a1b', 90, { geo: new THREE.BoxGeometry(.06, .06, .34), spread: 1, h: .16, color2: '#4a1e0c', rough: .6 }) },
  bacon: { label: 'Bacon croccante', h: .14, make: () => bacon() },
  cheddar: { label: 'Cheddar', h: .04, make: () => slice('#f29d1c') },
  scamorza: { label: 'Scamorza affumicata', h: .04, make: () => slice('#e7bf78', { droop: .7 }) },
  mozzarella: { label: 'Mozzarella fior di latte', h: .2, make: () => blobs('#fbf7ee', 3, { size: .45, spread: .55, squash: .36, bump: .05 }) },
  'mozzarella-bufala': { label: 'Mozzarella di bufala', h: .28, make: () => blobs('#fffdf6', 2, { size: .56, spread: .45, squash: .45, bump: .05, shine: true }) },
  stracciatella: { label: 'Stracciatella pugliese', h: .16, make: () => blobs('#fffaf0', 24, { size: .15, spread: .95, squash: .55, bump: .25, shine: true }) },
  burrata: { label: 'Burratina pugliese', h: .5, make: () => blobs('#fbf6ea', 1, { size: .62, squash: .7, bump: .06, shine: true }) },
  'burrata-affumicata': { label: 'Burrata affumicata', h: .5, make: () => blobs('#ecd5b0', 1, { size: .62, squash: .7, bump: .06, shine: true }) },
  'salsa-cheddar': { label: 'Salsa cheddar', h: .08, make: () => grp(sauce('#f3a11f', { r: .85 }), drizzle('#f5a822')) },
  'salsa-mammanna': { label: "Salsa Mamm'Anna", h: .08, make: () => grp(sauce('#e99a62', { r: .85 }), drizzle('#eea56c')) },
  bbq: { label: 'Salsa BBQ', h: .08, make: () => grp(sauce('#5a190b', { r: .8 }), drizzle('#6e2110')) },
  maionese: { label: 'Maionese', h: .08, make: () => grp(sauce('#f6edcb', { r: .8, drips: 3 }), drizzle('#faf3da')) },
  tartara: { label: 'Salsa tartara', h: .05, make: () => grp(sauce('#efe6c4'), crumbs('#5f7f3a', '#8aa65a', 25, .04)) },
  'pepe-nero': { label: 'Salsa al pepe nero', h: .05, make: () => grp(sauce('#dccdb0'), crumbs('#1d1712', '#3a2e24', 50, .03), drizzle('#ece2ca', { thick: .04 })) },
  pesto: { label: 'Pesto al basilico', h: .05, make: () => sauce('#4d8a2c', { drips: 3 }) },
  pistacchio: { label: 'Crema di pistacchio', h: .08, make: () => grp(sauce('#a7b84a'), crumbs('#6f9a2c', '#c2b265', 30, .07)) },
  'olio-peperoncino': { label: 'Olio al peperoncino', h: .04, make: () => sauce('#d9401a', { opacity: .8, drips: 5 }) },
  'cipolla-caramellata': { label: 'Cipolla caramellata', h: .12, make: () => rings('#b8661f', 22, .045) },
  pomodoro: { label: 'Pomodoro fresco', h: .13, make: () => {
    const skin = C('#c42a1c'), flesh = C('#df3d2b'), gel = C('#f58a62');
    const g = slab(.98, .13, { cap: (c, x, y, z, rr, th) => c.copy(rr > .85 ? skin : rr > .28 && Math.sin(th * 5) > .15 && rr < .74 ? gel : flesh), side: '#b82416',
      material: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .16, clearcoat: 1, clearcoatRoughness: .1, emissive: C('#6a0a00'), emissiveIntensity: .35 }) });
    // semi nelle logge
    const sg = new THREE.SphereGeometry(.03, 8, 6); sg.scale(1, .35, .7);
    const n = 36, seeds = new THREE.InstancedMesh(sg, glossy('#f4dc94'), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const lobe = Math.floor(R() * 5), th = lobe * TAU / 5 + .08 + R() * .5, rr = .38 + R() * .3;
      seeds.setMatrixAt(i, m.compose(p.set(Math.cos(th) * rr, .132, Math.sin(th) * rr), q.setFromEuler(e.set(0, R() * TAU, 0)), one));
    }
    g.add(seeds);
    return g;
  } },
  pomodorini: { label: 'Pomodorini', h: .2, make: () => pieces('#d8261a', 7, { geo: new THREE.SphereGeometry(.22, 20, 10, 0, TAU, 0, Math.PI / 2), size: .0, spread: .75, h: 0, color2: '#f0402a', shine: true, flat: true }) },
  'pomodori-secchi': { label: 'Pomodori secchi', h: .2, make: () => folds('#8a1a10', '#c2401f', 4, .4) },
  rucola: { label: 'Rucola', h: .1, make: () => leaf('#3b7a26', { freq: 17, amp: .06 }) },
  iceberg: { label: 'Iceberg', h: .12, make: () => leaf('#a9d672', { freq: 7, amp: .1, layers: 3 }) },
  insalata: { label: 'Insalata', h: .1, make: () => leaf('#6fb33c', { freq: 11 }) },
  'patata-dolce': { label: 'Stick di patata dolce', h: .2, make: () => pieces('#e57a2a', 12, { geo: new THREE.BoxGeometry(.13, .13, 1), size: .13, spread: .5, h: .1, color2: '#c9601b', flat: true, rough: .7 }) },
  crocchette: { label: 'Crocchette di patate', h: .4, make: () => blobs('#d99a3c', 5, { size: .2, spread: .55, squash: .9, bump: .25, rough: .9 }) },
  'patate-rondelle': { label: 'Patate al forno', h: .14, make: () => { const g = new THREE.Group(), a = C('#ecc062'), b = C('#c58a35'); for (let i = 0; i < 6; i++) { const s = slab(.34, .07, { cap: (c, x, y, z, rr) => c.copy(rr > .3 ? b : a), side: '#b9802f' }), ang = i / 6 * TAU; s.position.set(Math.cos(ang) * .6, (i % 2) * .05, Math.sin(ang) * .6); g.add(s); } return g; } },
  mortadella: { label: 'Mortadella', h: .22, make: () => folds('#f2a6a3', '#fff0ea', 3) },
  capocollo: { label: 'Capocollo di Martina Franca', h: .22, make: () => folds('#a73a43', '#f3d7cf', 3) },
  uovo: { label: 'Uovo', h: .16, make: () => egg() },
  'fiori-zucca': { label: 'Fiori di zucca in pastella', h: .55, make: () => blobs('#c99a3f', 3, { size: .3, spread: .5, squash: .9, bump: .3, rough: .9 }) },
  polpo: { label: 'Polpo alla griglia', h: .26, make: () => tentacles() },
  gamberi: { label: 'Gamberi alla griglia', h: .22, make: () => shrimps(5) },
  'gamberetti-fritti': { label: 'Gamberetti fritti', h: .22, make: () => shrimps(6, { fried: true }) },
  'tonno-tartare': { label: 'Tartare di tonno', h: .22, make: () => pieces('#9c1430', 70, { size: .14, h: .1, color2: '#c32a45', shine: true }) },
  'salmone-tartare': { label: 'Tartare di salmone', h: .22, make: () => pieces('#f2804f', 70, { size: .14, h: .1, color2: '#ffab80', shine: true }) },
  'tonno-grigliato': { label: 'Tonno grigliato', h: .2, make: () => steak('#b8646a', '#4b2219') },
  'pesce-spada': { label: 'Pesce spada grigliato', h: .2, make: () => steak('#ecdcc6', '#6b4426') },
  zucchine: { label: 'Zucchine grigliate', h: .1, make: () => ovals('#3e7a25', '#e4e8b7') },
  melanzane: { label: 'Melanzane grigliate', h: .1, make: () => ovals('#3a1c3f', '#dcc493') },
  olive: { label: 'Olive taggiasche', h: .1, make: () => pieces('#3b2830', 22, { geo: new THREE.SphereGeometry(.07, 10, 8), size: .1, h: .03, color2: '#5b4a2a', shine: true }) },
  tarallo: { label: 'Tarallo sbriciolato', h: .08, make: () => crumbs('#e2b46a', '#b9853d', 45, .09) },
};
export const ingredientLabel = (k, item) => { const l = INGR[k]?.label ?? k; return typeof l === 'function' ? l(typeof item === 'object' ? item : {}) : l; };

// ---------- viewer ----------
const ease = {
  outBack: t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  bounce: t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; },
};
const clamp01 = t => Math.min(1, Math.max(0, t));
const GAP = .42;

// Le animazioni avviate da un tocco restano attive anche con "riduci movimento";
// si spengono solo la rotazione automatica e la striscia scorrevole (CSS).
export function createBurgerViewer(host, { onToggle, onFocus } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
  const key = new THREE.DirectionalLight('#fff1dc', 2.8); key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 6, bottom: -4, near: .5, far: 25 });
  key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  const rim = new THREE.DirectionalLight('#ff8a2a', 4); rim.position.set(2.5, 2, -4);
  const fill = new THREE.DirectionalLight('#9fb8ff', .6); fill.position.set(4, 1, 3);
  scene.add(key, rim, fill);

  // ombra morbida a terra
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(.55, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadow = mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.y = -.17;
  scene.add(shadow);

  // briciole che saltano fuori quando il panino si apre
  const NB = 70, crumbsFx = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.035, 1), new THREE.MeshStandardMaterial({ roughness: .6 }), NB);
  const bits = Array.from({ length: NB }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 1 }));
  const fxCols = ['#f6e8c2', '#f6e8c2', '#e0a252', '#3b7a26', '#d8261a', '#f29d1c'].map(C);
  bits.forEach((b, i) => crumbsFx.setColorAt(i, fxCols[i % fxCols.length]));
  crumbsFx.frustumCulled = false;
  scene.add(crumbsFx);
  function burst(y) {
    for (const b of bits) {
      const a = Math.random() * TAU, sp = 1.5 + Math.random() * 2.5;
      b.p.set(Math.cos(a) * .6, y + (Math.random() - .5) * .6, Math.sin(a) * .6);
      b.v.set(Math.cos(a) * sp, 2 + Math.random() * 3.5, Math.sin(a) * sp);
      b.life = .9 + Math.random() * .7; b.s = .6 + Math.random() * 1.2;
    }
  }

  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(0, 2.4, 6);
  const controls = new OrbitControls(camera, canvas);
  // dopo OrbitControls, che altrimenti blocca lo scorrimento su tutto il riquadro:
  // fuori dal panino il dito scorre la pagina, sul panino lo blocca touchstart più sotto
  canvas.style.touchAction = 'pan-y';
  Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, autoRotate: !reduced, autoRotateSpeed: 1.2, minPolarAngle: .35, maxPolarAngle: 1.75 });

  let stack = null, outgoing = [], open = 0, openTarget = 0, openFrom = 0, openStart = 0, focus = -1;
  const clock = new THREE.Clock();
  const narrow = () => host.clientWidth < 640;

  function dispose(root) {
    root.traverse(o => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => { ['map', 'bumpMap', 'roughnessMap'].forEach(k => m[k]?.dispose()); m.dispose(); });
    });
    scene.remove(root);
  }

  function build(item) {
    seed = [...item.name].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 2147483646 + 1;
    const root = new THREE.Group(), keys = ['pane-sotto', ...item.layers, 'pane-sopra'];
    item.bunStyle = item.bun || (item.cat === 'panini-mare' ? 'filone' : 'sesamo');
    const long = item.bunStyle === 'filone';
    root.add(base(long));
    shadow.scale.set(long ? 1.75 : 1.2, 1, long ? 1 : 1.2);
    let y = 0;
    const nodes = keys.map((k, i) => {
      const d = INGR[k], node = new THREE.Group();
      node.add(d.make(item));
      if (long) stretchLong(node);
      node.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      node.userData = { rest: y, h: d.h, i, spin: (R() - .5) * .8, sc: 1, f: 0, yaw: 0 };
      y += d.h;
      root.add(node);
      const tag = document.createElement('span');
      node.userData.side = narrow() || i % 2 === 0 ? 1 : -1; // schermo stretto: tutte a destra
      tag.className = 'tag ' + (node.userData.side > 0 ? 'r' : 'l');
      tag.textContent = ingredientLabel(k, item);
      tags.append(tag);
      node.userData.tag = tag;
      return node;
    });
    scene.add(root);
    return { root, nodes, height: y, long, born: clock.elapsedTime };
  }

  function show(item) {
    if (stack) { stack.dying = clock.elapsedTime; outgoing.push(stack); }
    tags.replaceChildren();
    focus = -1;
    stack = build(item);
    canvas.setAttribute('aria-label', `Panino ${item.name} in 3D: ${item.layers.map(ingredientLabel).join(', ')}`);
    setOpen(false, true);
  }

  function setFocus(i) {
    focus = i;
    stack?.nodes.forEach((n, k) => n.userData.tag.classList.toggle('on', k === i));
    onFocus?.(i);
  }

  function setOpen(v, instant) {
    openFrom = open; openTarget = v ? 1 : 0; openStart = clock.elapsedTime;
    if (instant) open = openFrom = openTarget;
    else if (v) burst(stack.height * .5);
    if (!v) setFocus(-1);
    onToggle?.(!!openTarget);
  }

  // tocco senza trascinamento: chiuso -> apre; aperto -> mette a fuoco l'ingrediente toccato
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function aim(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function pick(e) {
    aim(e);
    let o = ray.intersectObjects(stack.nodes, true)[0]?.object;
    while (o && !stack.nodes.includes(o)) o = o.parent;
    return o ? stack.nodes.indexOf(o) : -1;
  }
  // "area del panino": un cilindro attorno agli strati (bordi del pane e spazi tra gli strati aperti compresi),
  // più qualunque strato colpito davvero (quello in primo piano esce dal cilindro). Il tagliere non conta.
  function onArea(e) {
    if (!stack) return false;
    aim(e);
    const o = ray.ray.origin, d = ray.ray.direction, kx = stack.long ? 1 / SX : 1, kz = stack.long ? 1 / SZ : 1;
    const ox = o.x * kx, oz = o.z * kz, dx = d.x * kx, dz = d.z * kz, R = 1.25;
    const a = dx * dx + dz * dz, b = 2 * (ox * dx + oz * dz), c = ox * ox + oz * oz - R * R, disc = b * b - 4 * a * c;
    let inside = false;
    if (disc >= 0 && a > 1e-9) {
      const q = Math.sqrt(disc), t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a);
      let y0 = Infinity, y1 = -Infinity;
      for (const n of stack.nodes) { y0 = Math.min(y0, n.position.y); y1 = Math.max(y1, n.position.y + n.userData.h * n.scale.y); }
      let ta = (y0 - o.y) / d.y, tb = (y1 - o.y) / d.y;
      if (ta > tb) [ta, tb] = [tb, ta];
      inside = Math.max(t1, ta) <= Math.min(t2, tb);
    }
    return inside || pick(e) >= 0;
  }
  // il tocco agisce solo sul panino: sul panino gira e non scorre la pagina, fuori scorre la pagina
  let down = null, onBurger = false;
  canvas.addEventListener('pointerdown', e => {
    onBurger = onArea(e);
    controls.enabled = onBurger; // in cattura: prima di OrbitControls
    down = [e.clientX, e.clientY];
  }, { capture: true });
  // controllo anche qui (alcuni browser mandano touchstart prima di pointerdown): sul panino la pagina non scorre
  canvas.addEventListener('touchstart', e => {
    if (e.touches.length === 1 && onArea(e.touches[0])) { onBurger = true; e.preventDefault(); }
  }, { passive: false });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !e.buttons && stack) canvas.style.cursor = onArea(e) ? 'grab' : openTarget ? 'zoom-out' : '';
  });
  canvas.addEventListener('pointerup', e => {
    const tap = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6;
    down = null;
    if (!tap) return;
    if (!onBurger) { if (openTarget) setOpen(false); return; } // tocco nel vuoto: si richiude
    if (!openTarget) return setOpen(true);
    const i = pick(e);
    if (i >= 0) setFocus(i === focus ? -1 : i);
  });

  const size = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(host);
  size();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

  const v = new THREE.Vector3(), right = new THREE.Vector3(), off = new THREE.Vector3(), toCam = new THREE.Vector3();
  const qT = new THREE.Quaternion(), qY = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
  let last = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || !stack) return;
    const now = clock.getElapsedTime(), dt = Math.min(.05, now - last);
    last = now;

    const dur = .9, p = clamp01((now - openStart) / dur);
    open = openFrom + (openTarget - openFrom) * p;
    const n = stack.nodes.length;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    toCam.subVectors(camera.position, controls.target).setY(0).normalize();

    stack.nodes.forEach((node, i) => {
      const u = node.userData;
      // ogni strato parte un attimo dopo quello sotto
      const lp = clamp01(open * (1 + n * .05) - i * .05);
      const e = openTarget ? ease.outBack(lp) : ease.inOut(lp);
      const drop = clamp01((now - stack.born - i * .07) / .7);
      // messa a fuoco: lo strato toccato si avvicina, cresce e gira; gli altri si rimpiccioliscono
      const isF = focus === i;
      u.f += ((isF ? 1 : 0) - u.f) * Math.min(1, dt * 9);
      u.sc += ((focus < 0 ? 1 : isF ? 1.2 : .9) - u.sc) * Math.min(1, dt * 9);
      u.yaw += dt * 1.6 * u.f;
      const y = u.rest + i * GAP * e + (1 - ease.bounce(drop)) * (3 + i * .25);
      v.copy(controls.target).addScaledVector(toCam, 2.6).y -= u.h / 2;
      node.position.set(0, y, 0).lerp(v, u.f);
      node.scale.setScalar(u.sc);
      // inclinati verso chi guarda, per vedere cosa c'è sopra; il pane in cima si apre come un coperchio
      // il pane sotto resta piatto: inclinandolo, il bordo entrerebbe nel piatto
      const tilt = i === 0 ? .4 * u.f : (i === n - 1 ? .55 : .28) * e + .4 * u.f + Math.sin(now * 1.5 + i) * .03 * e;
      node.quaternion.copy(qT.setFromAxisAngle(right, tilt)).multiply(qY.setFromAxisAngle(up, u.spin * e + u.yaw));

      const tag = u.tag;
      if (e > .02) {
        v.copy(node.position).setY(node.position.y + u.h / 2).addScaledVector(right, u.side * (narrow() ? 1.25 : 1.45) * (stack.long ? 1.45 : 1) * u.sc).project(camera);
        // l'etichetta resta sempre dentro il riquadro
        const W = host.clientWidth, Hh = host.clientHeight, tw = tag.offsetWidth * 1.15 + 24;
        let x = (v.x * .5 + .5) * W;
        x = u.side > 0 ? Math.min(Math.max(x, 8), W - tw) : Math.max(Math.min(x, W - 8), tw);
        const yy = Math.min(Math.max((-v.y * .5 + .5) * Hh, 22), Hh - 22);
        tag.style.transform = `translate(${x}px, ${yy}px)`;
        tag.style.zIndex = isF ? 2 : 1;
        tag.style.opacity = focus >= 0 && !isF ? .35 : clamp01(e * 1.2 - .2);
      } else tag.style.opacity = 0;
    });

    // chiudendo, il panino "atterra" schiacciandosi un attimo
    const sq = openTarget ? 0 : .08 * Math.sin(clamp01((p - .7) / .3) * Math.PI);
    stack.root.scale.set(1 + sq * .6, 1 - sq, 1 + sq * .6);

    outgoing = outgoing.filter(s => {
      const t = clamp01((now - s.dying) / .35);
      s.root.scale.setScalar(1 - ease.inOut(t)); s.root.position.y = t * 1.5;
      if (t >= 1) { dispose(s.root); return false; }
      return true;
    });

    bits.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0) { b.p.y = 0; b.v.multiplyScalar(.3); } }
      const s = b.life > 0 ? b.s * Math.min(1, b.life * 2.5) : 0;
      crumbsFx.setMatrixAt(i, m4.makeScale(s, s * .6, s).setPosition(b.p));
    });
    crumbsFx.instanceMatrix.needsUpdate = true;

    // inquadratura: si allarga quando il panino si apre
    const eo = ease.inOut(open), H = stack.height + .55 + (n - 1) * GAP * eo; // +.55: manico del coltello
    const fov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const dist = Math.max(H * (.8 - .14 * eo) / Math.tan(fov), 1.9 * (stack.long ? 1.45 : 1) / (Math.tan(fov) * Math.min(camera.aspect, 1.2)) * (1 + eo * .45), 7);
    controls.target.set(0, H * .43 - .12, 0);
    off.subVectors(camera.position, controls.target).setLength(dist);
    camera.position.copy(controls.target).add(off);
    controls.autoRotate = !reduced && focus < 0;
    controls.autoRotateSpeed = 1.2 - eo * .8;
    controls.update();
    // su schermo stretto il panino aperto scivola a sinistra per lasciare spazio alle etichette
    const w = host.clientWidth, h = host.clientHeight;
    if (narrow() && eo > 0) camera.setViewOffset(w, h, w * .2 * eo, 0, w, h); else camera.clearViewOffset();
    renderer.render(scene, camera);
  }
  frame();

  return { show, toggle: () => setOpen(!openTarget), isOpen: () => !!openTarget, focus: setFocus };
}
