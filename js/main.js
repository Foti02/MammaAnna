import { menu, panini } from './menu.js';
import { photos } from './photos.js';

const $ = s => document.querySelector(s);
const photo = (src, alt, cls) => Object.assign(document.createElement('img'), { src, alt, className: cls, loading: 'lazy', decoding: 'async', width: 360, height: 360 });
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
$('#year').textContent = new Date().getFullYear();

// ---------- tema giorno / notte ----------
const root = document.documentElement, themeBtn = $('#theme');
function applyTheme(t) {
  root.dataset.theme = t;
  themeBtn.setAttribute('aria-label', t === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro');
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#140d09' : '#f6eee2';
}
applyTheme(root.dataset.theme || 'light');
themeBtn.onclick = () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(t);
  try { localStorage.setItem('tema', t); } catch {}
};

// ---------- piatti scelti per "Prendo…" (solo in questo browser) ----------
const KEY = 'prendo';
let order = {};
try { order = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const allItems = new Map(menu.flatMap(c => c.items.map(it => [`${c.id}/${it.name}`, { ...it, cat: c.title }])));
for (const k of Object.keys(order)) if (!allItems.has(k) || !(order[k] > 0)) delete order[k];

// ---------- foto ingrandita ----------
const zoomDlg = $('#zoom');
function zoom(src, name) {
  $('#zoom-img').src = src.replace('/piatti/', '/piatti/grandi/');
  $('#zoom-img').alt = `Foto: ${name}`;
  $('#zoom-cap').textContent = name;
  zoomDlg.showModal();
}
zoomDlg.addEventListener('click', () => zoomDlg.close()); // un tocco ovunque chiude

// ---------- panini 3D ----------
let viewer = null, labelOf = k => k, current = null, cat = 'panini-terra';
const toggleBtn = $('#p-toggle');

function setToggle(open) {
  toggleBtn.textContent = open ? 'Richiudi il panino' : 'Apri il panino';
  toggleBtn.setAttribute('aria-pressed', open);
  $('#stage').classList.toggle('is-open', open);
  $('#stage-hint').textContent = open ? 'Tocca un ingrediente per guardarlo da vicino · tocca fuori per richiudere' : 'Tocca il panino per aprirlo · trascina per girarlo';
}

function renderChips() {
  const list = $('#panino-list');
  list.replaceChildren(...panini.filter(p => p.cat === cat).map(p => {
    const b = el('button', 'chip', p.name);
    b.setAttribute('aria-pressed', p === current);
    b.onclick = () => select(p);
    return b;
  }));
  document.querySelectorAll('.tabs [role=tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.cat === cat));
}

function select(p) {
  current = p;
  if (p.cat !== cat) cat = p.cat;
  renderChips();
  $('#p-name').textContent = p.name;
  $('#p-price').textContent = p.price ?? 'Prezzo in sala';
  $('#p-desc').textContent = p.desc;
  const pc = $('#p-pick');
  pc.value = `${p.cat}/${p.name}`;
  pc.checked = !!order[pc.value];
  const src = photos[`${p.cat}/${p.name}`], img = $('#p-photo'), zb = $('#p-photo-btn');
  zb.hidden = !src;
  if (src) { img.src = src; img.alt = `Foto del panino ${p.name}`; zb.onclick = () => zoom(src, p.name); zb.setAttribute('aria-label', `Ingrandisci la foto di ${p.name}`); }
  $('#p-inside').replaceChildren(...['pane-sotto', ...p.layers, 'pane-sopra'].map(k => el('li', null, labelOf(k, { ...p, bunStyle: p.bun || (p.cat === 'panini-mare' ? 'filone' : 'sesamo') }))));
  viewer?.show(p);
  setToggle(false);
}

document.querySelectorAll('.tabs [role=tab]').forEach(t => t.onclick = () => {
  cat = t.dataset.cat;
  select(panini.find(p => p.cat === cat));
});
toggleBtn.onclick = () => viewer?.toggle();

try {
  const { createBurgerViewer, ingredientLabel } = await import('./burger.js');
  labelOf = ingredientLabel;
  viewer = createBurgerViewer($('#stage'), {
    onToggle: setToggle,
    onFocus: i => $('#p-inside').querySelectorAll('li').forEach((li, k) => li.classList.toggle('on', k === i)),
  });
} catch (err) {
  console.error(err);
  $('#stage').classList.add('no-3d');
  $('#stage-hint').textContent = 'Il 3D non è disponibile su questo dispositivo: qui accanto trovi cosa c\'è dentro.';
  toggleBtn.hidden = true;
}
select(panini.find(p => p.name === 'Zio Michele'));

// ---------- "Prendo…": piatti spuntati, salvati solo in questo browser ----------
const euro = s => { const m = /€\s*(\d+(?:,\d+)?)/.exec(s || ''); return m ? +m[1].replace(',', '.') : 0; }; // primo prezzo (es. il singolo)
function saveOrder() {
  try { localStorage.setItem(KEY, JSON.stringify(order)); } catch {}
  const n = Object.values(order).reduce((a, b) => a + b, 0);
  document.querySelectorAll('.count').forEach(c => { c.textContent = n; c.hidden = !n; });
  document.querySelectorAll('.pick input').forEach(i => { i.checked = !!order[i.value]; });
  renderOrder();
}
function renderOrder() {
  const keys = Object.keys(order);
  $('#order-empty').hidden = keys.length > 0;
  $('#order-foot').hidden = !keys.length;
  let tot = 0;
  $('#order-list').replaceChildren(...keys.map(k => {
    const it = allItems.get(k), q = order[k];
    tot += euro(it.price) * q;
    const li = el('li', 'order-item'), info = el('div'), qty = el('div', 'qty');
    info.append(el('strong', null, it.name), el('span', 'muted', ` · ${it.cat}`));
    const minus = el('button', null, '−'), plus = el('button', null, '+');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', `Uno in meno: ${it.name}`);
    plus.setAttribute('aria-label', `Uno in più: ${it.name}`);
    minus.onclick = () => { if (--order[k] <= 0) delete order[k]; saveOrder(); };
    plus.onclick = () => { order[k]++; saveOrder(); };
    qty.append(minus, el('span', null, String(q)), plus);
    li.append(info, qty, el('span', 'dish-price', it.price || ''));
    return li;
  }));
  $('#order-total').textContent = '€' + tot.toFixed(2).replace('.', ',');
}
const dlg = $('#order');
document.querySelectorAll('[data-open-order]').forEach(b => b.onclick = () => dlg.showModal());
dlg.querySelector('[data-close]').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // tocco sullo sfondo
$('#p-pick').onchange = e => { const k = e.target.value; if (e.target.checked) order[k] = 1; else delete order[k]; saveOrder(); };
$('#order-clear').onclick = () => { order = {}; saveOrder(); };

// ---------- menù ----------
const nav = $('#menu-nav'), body = $('#menu-body');

for (const c of menu) {
  nav.append(Object.assign(el('a', null, c.title), { href: '#' + c.id }));
  const sec = el('section', 'menu-cat');
  sec.id = c.id;
  const head = el('div', 'cat-head');
  head.append(Object.assign(photo(`assets/foto/categorie/${c.id}.webp`, '', 'cat-img'), { width: 1400, height: 560 }), el('h3', null, c.title));
  sec.append(head);
  if (c.note) sec.append(el('p', 'menu-note', c.note));
  const ul = el('ul', 'dishes');
  for (const it of c.items) {
    const li = el('li', 'dish'), src = photos[`${c.id}/${it.name}`];
    if (src) {
      li.classList.add('has-photo');
      const zb = el('button', 'zoom-btn');
      zb.type = 'button';
      zb.setAttribute('aria-label', `Ingrandisci la foto: ${it.name}`);
      zb.onclick = () => zoom(src, it.name);
      zb.append(photo(src, `Foto: ${it.name}`, 'dish-img'));
      li.append(zb);
    }
    const txt = el('div', 'dish-txt');
    const row = el('div', 'dish-row');
    const key = `${c.id}/${it.name}`, pick = el('label', 'pick');
    const cb = Object.assign(document.createElement('input'), { type: 'checkbox', value: key });
    cb.onchange = () => { if (cb.checked) order[key] = 1; else delete order[key]; saveOrder(); };
    pick.append(cb, el('span', 'dish-name', it.name + (it.frozen ? '*' : '')));
    row.append(pick, el('span', 'dots'), el('span', 'dish-price', it.price ?? '—'));
    txt.append(row);
    if (it.star) txt.append(el('span', 'badge', it.star));
    if (it.desc) txt.append(el('p', 'dish-desc', it.desc));
    li.append(txt);
    if (it.layers) {
      const b = el('button', 'see3d', 'Guardalo aperto in 3D');
      b.onclick = () => { select(panini.find(p => p.name === it.name)); $('#panini').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => viewer?.isOpen() || viewer?.toggle(), 700); };
      txt.append(b);
    }
    ul.append(li);
  }
  sec.append(ul);
  body.append(sec);
}

saveOrder();


// categoria attiva evidenziata nella barra
const links = [...nav.querySelectorAll('a')];
const spy = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  links.forEach(a => a.classList.toggle('on', a.hash === '#' + e.target.id));
  const on = nav.querySelector('.on');
  if (on) nav.scrollTo({ left: on.offsetLeft - nav.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
}), { rootMargin: '-45% 0px -50% 0px' });
body.querySelectorAll('.menu-cat').forEach(s => spy.observe(s));
