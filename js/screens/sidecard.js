// The player card with the phone held sideways (Kyle, Dec 26: "Maybe profiles swipe side to side in list view landscape").
// Photo and details on the left, everything else on the right, and the neighbours' faces waiting at both edges.
// Sideways always changes player; the right side scrolls up and down for the second page of stats.
import { html, useState, useEffect, useLayoutEffect, useRef } from '../vendor/preact-htm.js';
import { BY_ID } from '../data.js';
import { ms, motion, bezier, cb } from '../motion.js';
import { nm, cx, Thumb, reduceMotion, haptic } from './shared.js';

const GAP = 8, FACE = 74;   // FACE: how much of a neighbour shows inside the safe area; keep in step with --face in landscape.css
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), late = k => Math.max(0, k * 2 - 1);

// Face: the shared card face (card.js); rankOf(id): the number on the card; markOf(id): 't' Target, 'a' Avoid; shades(p): its colours. Passed in so this file
// never imports card.js back. still: the card was already open (the phone was just turned), so it doesn't slide up again.
export function SideCard({ id, order, setId, Face, faceProps, rankOf, markOf, shades, ui, still }) {
  const wrap = useRef(null), units = useRef({}), L = useRef({ pos: 0, raf: 0, g: null, from: {} }).current;
  const [live, setLive] = useState(false);   // while cards move, the ones two away are needed too
  const list = order && order.includes(id) ? order : [id], at = list.indexOf(id);
  const near = list.slice(Math.max(0, at - 2), at + 3);
  const now = useRef(); now.current = { at, list };

  const draw = () => {
    const w = wrap.current; if (!w) return;
    const W = w.clientWidth, step = W + GAP, li = now.current.list;
    for (const [pid, el] of Object.entries(units.current)) {
      const i = li.indexOf(pid); if (!el || i < 0) continue;
      const d = (L.from[pid] != null ? L.from[pid] : i) - L.pos, k = Math.min(1, Math.abs(d)), r = d > 0 ? k : 0, l = d < 0 ? k : 0;
      const q = el._q || (el._q = { ph: el.querySelector('.pcphoto'), txt: el.querySelector('.pcid'), badge: el.querySelector.bind(el, '.pcbadges'), cap: el.querySelector('.scap.next'), strip: el.querySelector('.sstrip') });
      el.style.visibility = Math.abs(d) < 2 ? '' : 'hidden';
      el.style.transform = d ? `translateX(${(d * step).toFixed(2)}px)` : '';
      // Next player: his photo shrinks into the strip on the card's left edge, his name wipes down to rank + last name.
      // Previous player: the card just leaves, and a strip with his face slides over its right edge.
      q.ph.style.transform = r ? `translate(${((FACE / 2 - q.ph.offsetLeft - q.ph.offsetWidth / 2) * r).toFixed(2)}px,${(L.drop * r).toFixed(2)}px) scale(${(1 - (1 - L.small) * r).toFixed(4)})` : '';
      const wipe = r ? `inset(-20px ${(Math.min(1, r * 2) * 100).toFixed(1)}% -20px 0)` : '', b = q.badge();
      q.txt.style.clipPath = wipe; if (b) b.style.clipPath = wipe;
      q.cap.style.clipPath = `inset(0 0 ${((1 - late(r)) * 100).toFixed(1)}% 0)`;
      q.strip.style.transform = `translateX(${((1 - late(l)) * 102).toFixed(1)}%)`;
      el.style.zIndex = i === now.current.at && !live ? 3 : '';
    }
  };
  // The small face is 78px wide and stands at the same height on both edges (.sface in landscape.css).
  const measure = () => {
    const w = wrap.current; if (!w) return;
    const ph = w.querySelector('.sc.main .pcphoto'), sf = w.querySelector('.sc.main .sface'); if (!ph || !sf) return;
    const th = ph.querySelector('.thumb'), pic = n => Math.min(n.offsetWidth, n.offsetHeight * 432 / 342);   // the headshots are all 432x342
    L.small = pic(sf) / pic(th);
    L.drop = (sf.offsetTop + sf.offsetHeight) - (ph.offsetTop + ph.offsetHeight);
  };
  const glide = (to, D, ease, done) => {
    cancelAnimationFrame(L.raf); const a = L.pos, t0 = performance.now(); D = reduceMotion() ? 1 : D;
    const f = t => { const k = clamp((t - t0) / D, 0, 1); L.pos = k < 1 ? a + (to - a) * ease(k) : to; draw(); if (k < 1) L.raf = requestAnimationFrame(f); else { L.raf = 0; done && done(); } };
    L.raf = requestAnimationFrame(f);
  };
  const land = to => { setLive(false); const li = now.current.list; if (li[to] && li[to] !== li[now.current.at]) setId(li[to]); };
  const goTo = to => { if (to < 0 || to >= now.current.list.length) return; setLive(true); haptic(6); glide(to, ms('slow') * 1.1, bezier(motion().move), () => land(to)); };

  useLayoutEffect(() => { measure(); if (!L.g && !L.raf) { L.pos = at; } draw(); });
  // Up / Down: he keeps his place in the middle; the player he passed goes behind him to the other side.
  const was = useRef(null);
  useLayoutEffect(() => {
    const p = was.current; was.current = { id, list: list.join() };
    if (!p || p.id !== id || p.list === list.join() || reduceMotion()) return;
    const old = p.list.split(','), a0 = old.indexOf(id); if (a0 < 0) return;
    cancelAnimationFrame(L.raf); L.raf = 0; L.pos = at;
    const mv = near.filter(x => x !== id && old.includes(x) && old.indexOf(x) - a0 !== list.indexOf(x) - at).map(x => [x, clamp(old.indexOf(x) - a0, -2, 2), list.indexOf(x) - at]);
    const t0 = performance.now(), D = ms('slow'), ease = bezier(motion().move);
    const f = t => { const k = clamp((t - t0) / D, 0, 1), e = ease(k); L.from = {};
      if (k < 1) mv.forEach(([x, a, b]) => { L.from[x] = at + a + (b - a) * e; }); draw(); L.raf = k < 1 ? requestAnimationFrame(f) : 0; };
    f(t0);
  }, [id, list.join()]);
  useEffect(() => { const w = wrap.current, ro = new ResizeObserver(() => { measure(); draw(); }); ro.observe(w); return () => { ro.disconnect(); cancelAnimationFrame(L.raf); }; }, []);
  useEffect(() => { const key = e => { if (e.target.closest && e.target.closest('input,select,textarea')) return; if (document.querySelector('.layer>*')) return;
      if (e.key === 'ArrowRight') goTo(now.current.at + 1); if (e.key === 'ArrowLeft') goTo(now.current.at - 1); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);

  // One finger: sideways follows the finger to the next or previous player; down from the photo side or the top bars closes.
  useEffect(() => {
    const w = wrap.current; let g = null;
    const down = e => {
      if (g || e.button > 0 || e.target.closest('select,input,textarea')) return;
      const u = e.target.closest('.sc'); if (!u) return;
      g = L.g = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, lt: e.timeStamp, v: 0, mode: '', u, from: now.current.at, pull: !!e.target.closest('.pchead,.ranksbar,.ptabs') };
    };
    const move = e => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.mode) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) { if (now.current.list.length < 2) { g = L.g = null; return; } g.mode = 'x'; g.x = e.clientX; cancelAnimationFrame(L.raf); L.raf = 0; L.from = {}; g.p = L.pos; setLive(true); }
        else if (g.pull && dy > 0 && g.u.classList.contains('main')) { g.mode = 'y'; g.y = e.clientY; w.style.transition = 'none'; }
        else { g = L.g = null; return; }
        try { w.setPointerCapture(e.pointerId); } catch (er) { }
      }
      if (g.mode === 'y') { g.d = Math.max(0, e.clientY - g.y); g.v = .7 * (e.clientY - (g.ly || g.y)) / Math.max(1, e.timeStamp - g.lt) + .3 * g.v; g.ly = e.clientY; g.lt = e.timeStamp; w.style.transform = `translateY(${g.d}px)`; return; }
      g.v = .7 * (e.clientX - g.lx) / Math.max(1, e.timeStamp - g.lt) + .3 * g.v; g.lx = e.clientX; g.lt = e.timeStamp;
      const hi = now.current.list.length - 1; let p = clamp(g.p - (e.clientX - g.x) / (w.clientWidth + GAP), g.from - 1, g.from + 1);
      if (p < 0) p *= .3; if (p > hi) p = hi + (p - hi) * .3;
      L.pos = p; draw();
    };
    const up = e => {
      if (!g || e.pointerId !== g.id) return; const k = g; g = L.g = null;
      if (!k.mode) { if (e.type === 'pointerup' && !k.u.classList.contains('main')) goTo(now.current.list.indexOf(k.u.dataset.pid)); return; }
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };   // a drag's release is not a tap
      addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
      if (k.mode === 'y') {
        if (k.d > 90 || (k.v > .5 && k.d > 24)) { w.style.setProperty('--dy', k.d + 'px'); w.style.transform = ''; ui.pop(); }
        else { w.style.transition = `transform ${ms('base')}ms ${cb(motion().enter)}`; w.style.transform = ''; }
        return;
      }
      const m = L.pos - k.from, hi = now.current.list.length - 1;
      const to = clamp(k.from + (e.type === 'pointercancel' ? Math.round(m) : m > .22 && k.v < .3 || m > 0 && k.v < -.3 ? 1 : m < -.22 && k.v > -.3 || m < 0 && k.v > .3 ? -1 : 0), 0, hi);
      if (to !== k.from) haptic(6);
      glide(to, ms('slow') * clamp(Math.abs(to - L.pos), .45, 1), bezier(motion().enter), () => land(to));
    };
    w.addEventListener('pointerdown', down); w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    return () => { w.removeEventListener('pointerdown', down); w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); };
  }, []);

  return html`<div class=${cx('sidewrap', still && 'still', live && 'live')} ref=${wrap}>
    ${near.map(pid => { const q = BY_ID[pid], main = pid === id, rk = rankOf(pid);
      return html`<div class=${cx('screen pcard cu sc settled', main && 'main')} key=${'sc-' + pid} data-pid=${pid} style=${shades(q)} ref=${el => { if (el) units.current[pid] = el; else delete units.current[pid]; }}
        aria-hidden=${!main} role=${main ? null : 'button'} aria-label=${main ? null : `Show ${nm(q)}`}>
        <${Face} ...${faceProps} id=${pid} main=${main} />
        <div class="scap next" aria-hidden="true"><b>${rk}</b><span>${q.last}</span></div>
        <div class="sstrip" aria-hidden="true"><div class=${cx('sface', markOf(pid) && 'mk' + markOf(pid))}><${Thumb} p=${q} size=${78} /></div><div class="scap"><b>${rk}</b><span>${q.last}</span></div></div>
      </div>`; })}
  </div>`;
}
