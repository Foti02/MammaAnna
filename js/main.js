import { menu, panini } from './menu.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
$('#year').textContent = new Date().getFullYear();

// ---------- tema giorno / notte ----------
const root = document.documentElement, themeBtn = $('#theme');
function applyTheme(t) {
  root.dataset.theme = t;
  themeBtn.setAttribute('aria-label', t === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro');
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#140d09' : '#f6eee2';
}
applyTheme(root.dataset.theme || 'dark');
themeBtn.onclick = () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(t);
  try { localStorage.setItem('tema', t); } catch {}
};

// ---------- panini 3D ----------
let viewer = null, labelOf = k => k, current = null, cat = 'panini-terra';
const toggleBtn = $('#p-toggle');

function setToggle(open) {
  toggleBtn.textContent = open ? 'Richiudi il panino' : 'Apri il panino';
  toggleBtn.setAttribute('aria-pressed', open);
  $('#stage').classList.toggle('is-open', open);
  $('#stage-hint').textContent = open ? 'Tocca un ingrediente per guardarlo da vicino' : 'Tocca il panino per aprirlo · trascina per girarlo';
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
  $('#p-inside').replaceChildren(...['pane-sotto', ...p.layers, 'pane-sopra'].map(k => el('li', null, labelOf(k))));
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

// ---------- menù ----------
const nav = $('#menu-nav'), body = $('#menu-body');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

for (const c of menu) {
  nav.append(Object.assign(el('a', null, c.title), { href: '#' + c.id }));
  const sec = el('section', 'menu-cat');
  sec.id = c.id;
  sec.append(el('h3', null, c.title));
  if (c.note) sec.append(el('p', 'menu-note', c.note));
  const ul = el('ul', 'dishes');
  for (const it of c.items) {
    const li = el('li', 'dish');
    li.dataset.q = norm(`${it.name} ${it.desc ?? ''} ${c.title}`);
    const row = el('div', 'dish-row');
    row.append(el('span', 'dish-name', it.name + (it.frozen ? '*' : '')), el('span', 'dots'), el('span', 'dish-price', it.price ?? '—'));
    li.append(row);
    if (it.star) li.append(el('span', 'badge', it.star));
    if (it.desc) li.append(el('p', 'dish-desc', it.desc));
    if (it.layers) {
      const b = el('button', 'see3d', 'Guardalo aperto in 3D');
      b.onclick = () => { select(panini.find(p => p.name === it.name)); $('#panini').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => viewer?.isOpen() || viewer?.toggle(), 700); };
      li.append(b);
    }
    ul.append(li);
  }
  sec.append(ul);
  body.append(sec);
}

$('#menu-search').addEventListener('input', e => {
  const q = norm(e.target.value.trim());
  let any = false;
  body.querySelectorAll('.menu-cat').forEach(sec => {
    let n = 0;
    sec.querySelectorAll('.dish').forEach(d => { const ok = !q || d.dataset.q.includes(q); d.hidden = !ok; n += ok; });
    sec.hidden = !n; any ||= n > 0;
  });
  $('#menu-empty').hidden = any;
});

// categoria attiva evidenziata nella barra
const links = [...nav.querySelectorAll('a')];
const spy = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  links.forEach(a => a.classList.toggle('on', a.hash === '#' + e.target.id));
  const on = nav.querySelector('.on');
  if (on) nav.scrollTo({ left: on.offsetLeft - nav.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
}), { rootMargin: '-45% 0px -50% 0px' });
body.querySelectorAll('.menu-cat').forEach(s => spy.observe(s));
