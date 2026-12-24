// Slide to select (Kyle, Dec 23-24): put a finger on a selection circle and drag up or down. Every row between the
// first and the finger takes the first row's new state (picked, or unpicked if it started picked), like Mail's edit
// mode. It starts at once from the circles, with no hold; a drag anywhere else on the row still scrolls. Near the top
// and bottom edges the list scrolls by itself at a calm speed. Used by Add players, Rankings Edit and Find Select.
import { useEffect, useRef } from '../vendor/preact-htm.js';
import { haptic } from './shared.js';

const MAXV = 7;   // px per frame at the very edge (calm)

// ref: the scrolling list. on: whether selecting is possible now. rowSel: CSS selector of a row. idOf(row): its id.
// getSel(): the current selection. setSel(list): replace it.
export function useSlideSelect(ref, { on = true, rowSel, idOf, getSel, setSel }) {
  const opts = useRef(); opts.current = { rowSel, idOf, getSel, setSel };
  useEffect(() => {
    const el = ref.current; if (!el || !on) return;
    const P = {}, O = () => opts.current;
    const rows = () => [...el.querySelectorAll(O().rowSel)];
    const rowAt = y => { const r = el.getBoundingClientRect(), yy = Math.max(r.top + 2, Math.min(r.bottom - 2, y));
      const t = document.elementFromPoint(r.left + r.width / 2, yy); return t && t.closest(O().rowSel); };
    const apply = () => { const rs = rows(), a = rs.indexOf(P.first), b = rs.indexOf(P.last); if (a < 0 || b < 0) return;
      const ids = new Set(rs.slice(Math.min(a, b), Math.max(a, b) + 1).map(O().idOf));
      const base = P.base.filter(id => !ids.has(id)); O().setSel(P.add ? [...base, ...ids] : base); };
    const tick = () => { if (!P.on) return; const r = el.getBoundingClientRect(), E = 72;
      const d = P.y < r.top + E ? -(r.top + E - P.y) : P.y > r.bottom - E ? P.y - (r.bottom - E) : 0;
      if (d) { el.scrollTop += Math.sign(d) * Math.min(MAXV, Math.ceil(Math.abs(d) / 10)); const row = rowAt(P.y); if (row && row !== P.last) { P.last = row; apply(); } }
      P.raf = requestAnimationFrame(tick); };
    const start = e => { P.armed = false; const c = e.target.closest('.selc'); if (!c || e.touches.length > 1) return;
      const row = c.closest(O().rowSel); if (!row) return; const t = e.touches[0];
      e.stopPropagation();   // a touch on a circle belongs to selecting: no row hold, drawer swipe, pull-down or sheet drag
      Object.assign(P, { armed: true, on: false, x0: t.clientX, y0: t.clientY, y: t.clientY, row }); };
    const move = e => {
      if (!P.armed) return; const t = e.touches[0];
      if (!P.on) { const dx = t.clientX - P.x0, dy = t.clientY - P.y0;
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (Math.abs(dx) > Math.abs(dy)) { P.armed = false; return; }
        const id = O().idOf(P.row), cur = O().getSel();
        Object.assign(P, { on: true, first: P.row, last: P.row, base: cur.slice(), add: !cur.includes(id) });
        P.row.classList.add('painting'); haptic(8); apply(); P.raf = requestAnimationFrame(tick); }
      e.preventDefault(); e.stopPropagation(); P.y = t.clientY;   // the list and the row's own gestures don't see it
      const row = rowAt(t.clientY); if (row && row !== P.last) { P.last = row; apply(); haptic(4); } };
    const end = e => { if (P.on) { e.stopPropagation(); P.ate = Date.now(); P.first && P.first.classList.remove('painting'); }
      P.on = false; P.armed = false; cancelAnimationFrame(P.raf); };
    // the tap that ends a slide must not also toggle the circle under the finger
    const click = e => { if (P.ate && Date.now() - P.ate < 400 && e.target.closest(O().rowSel)) { e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener('touchstart', start, { capture: true, passive: true });
    el.addEventListener('touchmove', move, { capture: true, passive: false });
    el.addEventListener('touchend', end, true); el.addEventListener('touchcancel', end, true);
    el.addEventListener('click', click, true);
    return () => { P.on = false; cancelAnimationFrame(P.raf);
      el.removeEventListener('touchstart', start, true); el.removeEventListener('touchmove', move, true);
      el.removeEventListener('touchend', end, true); el.removeEventListener('touchcancel', end, true); el.removeEventListener('click', click, true); };
  }, [on]);
}
