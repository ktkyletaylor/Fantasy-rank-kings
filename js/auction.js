// Auction mode (Kyle, Dec 20). League format "Auction" sorts boards by each player's price instead of rank, and
// tapping a price opens "Set Auction Value" (Figma 10 - Player Detail: "10.0 - Player Detail Auction - Set Price
// Value"): a blue sheet with a sideways number wheel, the big centre value with a small $, and a dot over the old price.
import { html, useRef, useLayoutEffect, useState } from './vendor/preact-htm.js';
import { ms, cb, motion } from './motion.js';
import * as S from './store.js';

export const isAuction = s => s.format === 'Auction';
export const PRICE_MIN = 1, PRICE_MAX = 99;

// Default value from overall rank: a smooth curve that spends about one 12-team, $260 league (~$3,100 over ~276
// roster spots). #1 ≈ $52, #10 ≈ $45, #30 ≈ $32, #60 ≈ $20, #100 ≈ $10, #150 ≈ $4. Prices you set override it.
export const defaultPrice = rank => rank > 0 ? Math.max(1, Math.round(52 * Math.exp(-0.0165 * (rank - 1)))) : 1;
export const isSetPrice = (s, id) => s.prices?.[s.sport]?.[id] != null;
export const priceOf = (s, id) => isSetPrice(s, id) ? s.prices[s.sport][id] : defaultPrice(S.overallRank(s, id));

// Highest price first; a tie keeps the rank order.
export const byPrice = (s, ids) => ids.map((id, i) => [id, priceOf(s, id), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);

export const writePrice = (s0, id, v) => S.update(s0, s => {
  s.prices = s.prices || {}; const m = s.prices[s.sport] = { ...(s.prices[s.sport] || {}) };
  if (v == null) delete m[id]; else m[id] = Math.max(PRICE_MIN, Math.min(PRICE_MAX, Math.round(v)));
});

// Rows slide to their new place when a price moves them (Kyle: nothing jumps or vanishes). Take a snapshot of the
// rows just before the change; the board plays it on its next layout.
let SNAP = null;
export function snapRows() {
  SNAP = {};
  document.querySelectorAll('.rtable .prow[data-pid]').forEach(el => { SNAP[el.dataset.pid] = el.getBoundingClientRect().top; });
}
export function playRows(root) {
  if (!SNAP || !root) return; const snap = SNAP; SNAP = null;
  const m = motion(), dur = ms('slow'), vh = root.clientHeight;
  root.querySelectorAll('.prow[data-pid]').forEach(el => {
    const y0 = snap[el.dataset.pid]; if (y0 == null) return;
    const r = el.getBoundingClientRect(), dy = y0 - r.top;
    if (Math.abs(dy) < 1) return;
    // A row coming from far away starts just past the visible edge, so it still glides in rather than teleports.
    const from = Math.max(-vh, Math.min(vh, dy));
    el.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: dur, easing: cb(m.move) });
  });
}

const W = 72, PUSH = 34;   // cell width, and how far the neighbours step aside from the big centre value
function PriceWheel({ value, was, onPick }) {
  const ref = useRef(null), cur = useRef(value);
  const vals = []; for (let v = PRICE_MIN; v <= PRICE_MAX; v++) vals.push(v);
  const raf = useRef(0);
  // Once the wheel has come to rest, make sure it rests on a whole dollar (snapping alone can stop a hair off).
  const idle = useRef(0);
  const settle = () => { const el = ref.current; if (!el) return; const x = (cur.current - PRICE_MIN) * W; if (Math.abs(el.scrollLeft - x) > 0.5) el.scrollTo({ left: x, behavior: 'smooth' }); };
  const onScroll = () => {
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; paint(); });
    clearTimeout(idle.current); idle.current = setTimeout(settle, 180);
  };
  const paint = () => {
    const el = ref.current; if (!el) return;
    const c = el.scrollLeft / W;
    el.querySelectorAll('.pwn').forEach((n, i) => {
      const d = i - c, a = Math.min(1, Math.abs(d));
      n.style.setProperty('--c', (1 - a).toFixed(3));
      n.style.setProperty('--dx', (Math.sign(d) * PUSH * a).toFixed(1) + 'px');
    });
    const v = Math.max(PRICE_MIN, Math.min(PRICE_MAX, Math.round(c) + PRICE_MIN));
    if (v !== cur.current) { cur.current = v; onPick(v); }
  };
  useLayoutEffect(() => { const el = ref.current; el.scrollLeft = (value - PRICE_MIN) * W; paint(); }, []);
  const go = v => { const el = ref.current; v = Math.max(PRICE_MIN, Math.min(PRICE_MAX, v)); el.scrollTo({ left: (v - PRICE_MIN) * W, behavior: 'smooth' }); };
  // Mouse wheels scroll up/down: one notch = one dollar, glided with scrollTo (writing scrollLeft directly fought
  // scroll snapping and made the wheel jitter, Kyle Dec 20). Sideways trackpad swipes stay native.
  const acc = useRef({ sum: 0, t: 0, to: null });
  const wheel = e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    const a = acc.current; if (e.timeStamp - a.t > 200) a.sum = 0; a.t = e.timeStamp; a.sum += e.deltaY;
    const steps = Math.trunc(a.sum / 40); if (!steps) return; a.sum -= steps * 40;
    a.to = Math.max(PRICE_MIN, Math.min(PRICE_MAX, (e.timeStamp - (a.last || 0) < 300 && a.to != null ? a.to : cur.current) + steps)); a.last = e.timeStamp;
    go(a.to);
  };
  const key = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); go(cur.current - 1); } if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); go(cur.current + 1); } };
  return html`<div class="pwheel" ref=${ref} onScroll=${onScroll} onWheel=${wheel} onKeyDown=${key} tabindex="0" role="slider"
      aria-label="Auction value" aria-valuemin=${PRICE_MIN} aria-valuemax=${PRICE_MAX} aria-valuenow=${value} aria-valuetext=${'$' + value}>
    ${vals.map(v => html`<button class="pwn" key=${v} tabindex="-1" onClick=${() => go(v)}>${v === was && html`<i class="pwdot" aria-hidden="true"></i>`}<span class="pwv"><sup>$</sup>${v}</span></button>`)}
  </div>`;
}

// Sheet is the app's own bottom sheet (passed in, so this file doesn't import app.js).
export function PriceSheet({ Sheet, s, set, ui, id, name, fromBoard, onClose }) {
  const was = priceOf(s, id);
  const [v, setV] = useState(was);
  const commit = () => {
    if (v === was && isSetPrice(s, id)) return;
    if (fromBoard) snapRows();
    set(writePrice(s, id, v));
    ui.toast(v === was ? `${name} kept at $${v}` : `${name} ${v > was ? 'up' : 'down'} to $${v}`, v > was ? 'green' : v < was ? 'red' : '');
  };
  return html`<${Sheet} blue title="Set Auction Value" onClose=${onClose} cls="pricesheet">${close => html`
    <h3 class="pstitle">Set Auction Value</h3>
    <p class="psname">${name}</p>
    <${PriceWheel} value=${was} was=${was} onPick=${setV} />
    <button class="psset" onClick=${() => { close(); setTimeout(commit, ms('base')); }}>Set Price</button>
    ${isSetPrice(s, id) && html`<button class="psreset" onClick=${() => { close(); setTimeout(() => { if (fromBoard) snapRows(); set(writePrice(s, id, null)); ui.toast(`${name} back to $${defaultPrice(S.overallRank(s, id))} (from rank)`); }, ms('base')); }}>Use value from rank</button>`}`}
  </${Sheet}>`;
}
