// Kyle (Dec 23, picked "A" in the transition lab): when a new position is picked, the list behind the positions panel
// cascades instead of changing in one cut. The old rows hold still for a moment, then, as the panel slides away, they
// sink out of their own row one after another and the new rows rise in. Nothing fades: each row moves inside its own band
// (transform + clip-path), so it never covers a neighbour. Lab with the other options: /mnt/project-files/frk-lab/transitions/.
// BoardsSheet calls snapBoard() just before the board changes; Rankings' layout effect calls swapBoard() before the new list paints.
import { ms } from '../motion.js';
import { springRise } from './tabcascade.js';

let pending = null;
const rowsOn = (t, top, bot) => [...t.children].filter(el => (el.classList.contains('prow') || el.classList.contains('tier')) && (() => { const r = el.getBoundingClientRect(); return r.bottom > top && r.top < bot && r.height > 0; })());
const below = t => { const tr = t.getBoundingClientRect(), ch = t.querySelector(':scope > .colhead'); return { tr, top: ch ? ch.getBoundingClientRect().bottom : tr.top }; };

export function snapBoard() {
  pending = null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t = document.querySelector('.app .screen > .rtable'); if (!t) return;
  const { tr, top } = below(t);
  pending = { tr, top, rows: rowsOn(t, top, tr.bottom).map(el => { const c = el.cloneNode(true); delete c.dataset.pid; delete c.dataset.n; return { el: c, r: el.getBoundingClientRect() }; }) };
}

export function swapBoard(t) {
  const p = pending; pending = null;
  if (!p || !t || !p.rows.length) return false;
  const screen = t.parentElement, sr = screen.getBoundingClientRect();
  // The old rows, copied into a see-through layer over the list, clipped below the column header.
  const ghost = document.createElement('div'), inner = document.createElement('div');
  ghost.className = 'bghost'; ghost.setAttribute('aria-hidden', 'true');
  inner.className = t.className.replace(/\bscroll\b/, '') + ' bghin';
  Object.assign(ghost.style, { position: 'absolute', left: p.tr.left - sr.left + 'px', top: p.top - sr.top + 'px', width: p.tr.width + 'px', height: p.tr.bottom - p.top + 'px', overflow: 'hidden', pointerEvents: 'none', zIndex: 3 });
  Object.assign(inner.style, { position: 'absolute', inset: 0, overflow: 'visible', background: 'transparent' });
  ghost.appendChild(inner); screen.appendChild(ghost);
  const olds = p.rows.map(o => { Object.assign(o.el.style, { position: 'absolute', left: 0, top: o.r.top - p.top + 'px', width: o.r.width + 'px', height: o.r.height + 'px', margin: 0, transform: 'none', translate: 'none', contentVisibility: 'visible' }); inner.appendChild(o.el); return o.el; });
  const { tr, top } = below(t), news = rowsOn(t, top, tr.bottom);
  const cs = getComputedStyle(t), IN = cs.getPropertyValue('--e-enter').trim() || 'ease-out', OUT = cs.getPropertyValue('--e-exit').trim() || 'ease-in';
  const D = Math.min(280, ms('base')), HOLD = Math.round(ms('base') * 0.35), step = 28, cap = 12, anims = [];
  const band = (el, a, b, delay, dur, easing, fill) => { const h = el.offsetHeight || 60, f = y => ({ transform: y ? `translateY(${y}px)` : 'none', clipPath: `inset(0 0 ${y}px 0)` });
    const an = el.animate([f(a * h), f(b * h)], { duration: dur, delay, easing, fill }); anims.push(an); return an; };
  // Kyle: "delay it just a bit, just as the position sheet slides out".
  const gone = olds.map((el, i) => band(el, 0, 1, HOLD + Math.min(i, cap) * step, D * 0.8, OUT, 'both'));
  const lead = HOLD + Math.min(olds.length, 4) * step + D * 0.5;
  news.forEach((el, i) => anims.push(springRise(el, lead + Math.min(i, cap) * step, D)));
  // The copied rows leave as soon as the last old row is out; the new rows finish on their own.
  Promise.all(gone.map(a => a.finished.catch(() => { }))).then(() => ghost.remove());
  return true;
}
