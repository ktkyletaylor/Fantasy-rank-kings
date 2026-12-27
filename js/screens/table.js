// Player rows and their stats: columns, leaders, the sideways stat scroll, the row window and the row drawer.
import { html, useState, useEffect, useLayoutEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { SPORTS, PLAYERS, BY_ID } from '../data.js';
import { ms, ease } from '../motion.js';
import { nm, cx, statLabel, VLABEL, SIDE, isV, adpGap, Thumb, Meta, Marks, TIERDRAG, reduceMotion } from './shared.js';
import * as S from '../store.js';

// Kyle (Dec 25, picked "A"): list rows show a small photo again, and the name is first initial + last name
// ("P. Crow-Armstrong") so every name fits beside it and both stat columns stay. Photo view keeps full names.
const ROW_PHOTOS = true;
// Kyle (Dec 26) row views (columns sheet, s.rowView): default = 2 stat columns, "P. Crow-Armstrong", 60px photo;
// 'full' = 3 stat columns, full names, no photo; 'photo' = Leader (1 stat, full name, big photo; rankings.js).
const rowsFull = s => !!s && s.rowView === 'full';

// Stat sections for a board. A hitter or pitcher board scrolls through that
// group's stats. Overall (and mixed lists) carries a hitter section and a
// pitcher section side by side; a row shows "tap for ..." in the other section.
const CW = 52;
// Kyle (Dec 26, "How close can we get columns? Can they be specific to the stat?"): each stat column is as wide as its
// numbers need (2-digit counts narrow, rates and IP wider) instead of 52px for all. Width = longest usual value + ~12px air.
const KW = { age: 36, g: 44, gs: 38, pa: 46, ip: 52, r: 42, h: 44, hr: 38, rbi: 44, sb: 38, nsb: 40, bb: 42, so: 44, k: 44, tb: 46, xbh: 40, b2: 38, b3: 38,
  avg: 48, obp: 48, slg: 48, ops: 50, wrc: 46, w: 36, l: 36, qs: 38, sv: 38, hld: 42, svh: 56, era: 48, whip: 50, k9: 46, bb9: 44, kbb: 46, hra: 38,
  eta: 46, adp: 50, adpd: 44 };
export const kw = k => KW[k] || CW;
// Kyle (Dec 26, "when switching between hitter and pitchers. The columns maintain the same width."): the hitter and
// pitcher columns are paired by place (1st with 1st, ...) and each pair takes the wider of its two widths, so a column
// sits in the same spot and size whichever group shows (jump, or Hitters <-> Pitchers boards). Each set of pairs gets a
// class (kp-N) on its table and its own width rules; Age/ETA ('all') keep their own width.
const kwg = (pw, g, k) => (pw && pw[g] && pw[g][k]) || kw(k);
const secW = (keys, g, pw) => keys.reduce((a, k) => a + kwg(pw, g, k), 0) + 4;
const PWS = new Map(); let pwSheet = null;
export const pairUp = c => { const h = c.pk.hitters, p = c.pk.pitchers, w = { hitters: {}, pitchers: {} };
  for (let i = 0; i < Math.max(h.length, p.length); i++) { const m = Math.max(h[i] ? kw(h[i]) : 0, p[i] ? kw(p[i]) : 0); if (h[i]) w.hitters[h[i]] = m; if (p[i]) w.pitchers[p[i]] = m; }
  // Kyle (Dec 26, "Prospects two column feels tighter than the other hitters overall and pitchers"): the Prospects ETA + Age
  // pair gets the same strip as the Hitters and Pitchers boards' first two columns (52 + 48), so four-digit years have air.
  // Kyle (Dec 26, "should prospects start off with age too. So they all do?"): Age first, ETA second, like Age, AVG.
  const all = (c.sections || []).find(x => x.group === 'all'); if (all && all.keys.includes('eta') && all.keys.includes('age')) w.all = { age: 52, eta: 48 };
  const key = JSON.stringify(w); let id = PWS.get(key);
  if (!id) { id = 'kp-' + (PWS.size + 1); PWS.set(key, id);
    if (!pwSheet) { pwSheet = document.createElement('style'); pwSheet.id = 'frk-kwp'; document.head.appendChild(pwSheet); }
    pwSheet.textContent += Object.entries(w).flatMap(([g, ks]) => Object.entries(ks).map(([k, v]) =>
      `.rtable.${id} .sec[data-g="${g}"]>.cv[data-k="${k}"],.rtable.${id} .colhead .sec[data-sec="${g}"]>.cv[data-k="${k}"]{width:${v}px}`)).join(''); }
  c.pw = w; c.pwid = id; return c; };
{ const st = document.createElement('style'); st.id = 'frk-kw';
  st.textContent = Object.entries(KW).map(([k, w]) => `.rtable .sec>.cv[data-k="${k}"]{width:${w}px}`).join('');
  document.head.appendChild(st); }
export const RH = 68;                                           // Compare stat row height; keep in step with --rh in app.css
export function colsFor(s, board, adp, rankings) {   // rankings: the Rankings board (shares Age on Overall)
  const g = S.groupOfBoard(board);
  const g0 = S.groupOfBoard(board), ageOn = ['hitters', 'pitchers'].some(x => (s.cols[x] || []).includes('age')), shareAge = ageOn && (board === 'prospects' || (rankings && !g0));
  const keysOf = gg => { const chosen = (s.cols[gg] || []).filter(k => !(shareAge && k === 'age')); return [...(adp ? ['adp', 'adpd'] : []), ...chosen, ...SPORTS.baseball.groups[gg].stats.map(x => x[1]).filter(k => !chosen.includes(k) && k !== 'age'), ...(!shareAge && !chosen.includes('age') ? ['age'] : [])]; };
  const groups = g ? [g] : ['hitters', 'pitchers'];
  // Kyle (Dec 25): Age too ("Shouldn't have to double tap to see age"). Dec 26: one Age switch (columns sheet); hidden, it goes to the far end. On Overall too, when Age is one of his columns: it leads, for everyone.
  // Kyle (Dec 25): the Prospects board leads with MLB Pipeline's ETA, a column every player fills (hitters and pitchers alike).
  return pairUp({ group: g, mixed: !g, pk: { hitters: keysOf('hitters'), pitchers: keysOf('pitchers') }, sections: [...(board === 'prospects' ? [{ group: 'all', keys: [...(shareAge ? ['age'] : []), 'eta'] }] : shareAge ? [{ group: 'all', keys: ['age'] }] : []), ...groups.map(gg => ({ group: gg, keys: keysOf(gg) }))] });
}
// Kyle (Dec 22): the Compare list leads with the same columns for hitters and pitchers: ADP, +/- (your
// overall rank vs ADP, + = you have him higher than the market, as in Find), then Age; the rest follow sideways.
export function cmpCols(s, g, adp, ids) {
  const on = adp && adp.meta.id !== 'off', c = colsFor(s, g, on);
  if (on) VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  const lead = ks => [...(on ? ['adp', 'adpd'] : []), 'age', ...ks.filter(k => k !== 'age' && k !== 'adp' && k !== 'adpd')];
  c.sections = c.sections.map(x => ({ ...x, keys: lead(x.keys) }));
  c.pk = { hitters: lead(c.pk.hitters), pitchers: lead(c.pk.pitchers) }; pairUp(c);
  if (on) { c.vk = {}; ids.forEach(id => { const o = adp.rows[id], r = S.overallRank(s, id); c.vk[id] = { adp: o ? o.overall : null, adpd: r ? adpGap(o, r) : null }; }); }
  return c;
}
// Sideways position is one number, v, per table. Kyle: the name column condenses first (photo tucks behind the rank,
// name shortens to "S. Ohtani"), and only then do the stats start to scroll. So v runs 0..room on the column, then on scrollLeft.
// Kyle: one axis at a time. Vertical scrolling stays native (momentum, bounce). Sideways is turned off natively
// (overflow-x: hidden, touch-action: pan-y) and driven here, so a gesture is either up/down or sideways, never both.
const ROWSWIPE = { on: false, t: 0 };                   // a trackpad swipe that opened/closed a row drawer owns the gesture
const HX = { t: null, x0: 0, y0: 0, v0: 0, mode: null, vx: 0, lx: 0, lt: 0, raf: 0 };
// Condensed name column width. Kyle (Dec 24): was 156, which cut 32 names once a tag icon was showing; at 180 only one is cut.
const LPW = 196;   // Dec 26: +16 so P. Crow-Armstrong stays whole once stats are scrolled (Kyle: names whole)
// Kyle (Dec 26, "A lot of room next to the names."): the scrolled name column is only as wide as the short names
// ("C. Bellinger") among the rows this table holds need, plus room for one icon (lock or mark), never wider than LPW and never
// under LPW_MIN. Worked out each time a sideways swipe starts from the open position, so filters and boards count.
const LPW_MIN = 132, LPW_OVH = 44 + 8 + 4 + 16;          // rank column + name start, right air, gap + one 16px icon
const SNW = new Map(); let snCtx = null;
const shortW = p => { const k = p.first[0] + '. ' + p.last; let w = SNW.get(k);
  if (w == null) { if (!snCtx) { const f = getComputedStyle(document.querySelector('.who b') || document.body); snCtx = document.createElement('canvas').getContext('2d'); snCtx.font = `600 16px ${f.fontFamily}`; }
    w = Math.ceil(snCtx.measureText(k).width * 1.05) + 2; SNW.set(k, w); }   // canvas runs a little narrow next to Safari (Dec 24)
  return w; };
const lpwOf = t => t._lpw || LPW;
// 9 in 10 names fit at full size; the longest few step down (15, 14, then 13px while the stats are scrolled), never cut.
const sizeLpw = t => { const ws = []; for (const r of t.querySelectorAll('.prow[data-pid]')) { const p = BY_ID[r.dataset.pid]; if (p) ws.push(shortW(p)); }
  ws.sort((a, b) => a - b); const m = ws.length ? Math.max(ws[Math.floor(0.9 * (ws.length - 1))], ws[ws.length - 1] * 13 / 16) : 0;
  const w = m ? Math.max(LPW_MIN, Math.min(LPW, Math.ceil(m + LPW_OVH))) : LPW; if (w !== t._lpw) { t._lpw = w; t._room = null; } };
// Kyle: full names on one line by default; show fewer stat columns rather than cut a name.
// The widest full name (measured in the row font) decides how many columns fit: 4, 3 or at least 2.
const NAME_PAD = 32 + 12 + 22;
const PADR = 8;                                          // Kyle: a little air to the right of the stat columns (a sticky gutter covers it)                           // rank column, name padding, room for a tag icon
let nameMax = 0;
const measureNames = () => {
  const probe = document.querySelector('.who b') || document.body;
  const f = getComputedStyle(probe);
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `600 16px ${f.fontFamily}`;
  nameMax = Math.ceil(Math.max(...PLAYERS.map(p => ctx.measureText(nm(p)).width)));
};
// Kyle (Dec 21): the condense swipe shortens "Jacob Misiorowski" to "J. Misiorowski" smoothly: the rest of the first name
// closes up and the dot opens, both following the swipe (--tp, 0..1), instead of swapping the text in one frame.
const FW = {};
// Kyle (Dec 24, iPhone): "Jacok", "Yoshinobı" — a canvas measured Avenir Next narrower than Safari draws it, so the last letter
// was clipped. Measure with a real (hidden) span in the page's own font instead, and keep a little slack for kerning.
let fwEl = null;                                         // one hidden span, reused: this used to run per name
const firstW = s => { if (FW[s] == null) {
  if (!fwEl) { fwEl = document.createElement('span');
    fwEl.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-size:16px;font-weight:600;line-height:20px';
    fwEl.style.fontFamily = getComputedStyle(document.querySelector('.who b') || document.querySelector('.app') || document.body).fontFamily;
    document.body.appendChild(fwEl); }
  fwEl.textContent = s; FW[s] = Math.ceil(fwEl.getBoundingClientRect().width) + 2; } return FW[s]; };
const MorphName = ({ p }) => html`<span class="fi">${p.first[0]}</span><span class="fr" style=${`--fw:${firstW(p.first.slice(1))}px`}>${p.first.slice(1)}</span><span class="fd" aria-hidden="true">.</span> ${p.last}`;
// Kyle (Dec 23): every list starts with 2 stat columns, even when names are short enough for 3 or 4 (more stats are a sideways scroll away).
// Kyle (Dec 26): 2 stat columns with the photo rows (photo 60px, every name whole); 3 in the full-name view (table class full3).
// Held sideways (Kyle, Dec 26): every column that fits beside a whole name.
const SIDE_LP = 252;
const fitCols = (w, t) => { if (SIDE.matches && t) { let n = 2; const all = t.querySelectorAll(':scope > .colhead > .sec > .cv').length; while (n < all && leadW(t, n + 1) + PADR + SIDE_LP <= w) n++; return n; }
  return t && t.classList.contains('full3') ? 3 : 2; };
// The visible stat strip = the first fitCols columns at their own widths (plus each section's 4px start), read from the
// table's column header (data only, no layout). The table carries its own --statw, so boards with wider stats get their room.
const leadW = (t, n) => { const ks = []; let secs = 0;
  for (const sec of t.querySelectorAll(':scope > .colhead > .sec')) { if (ks.length >= n) break; secs++; for (const c of sec.querySelectorAll(':scope > .cv')) { if (ks.length >= n) break; ks.push([sec.dataset.sec, c.dataset.k]); } }
  return ks.length ? ks.reduce((a, [g, k]) => a + kwg(t._pw, g, k), 0) + 4 * secs : n * CW + 4; };
const statW = t => { const v = leadW(t, fitCols(t.clientWidth, t)) + PADR; if (t.style.getPropertyValue('--statw') !== v + 'px') t.style.setProperty('--statw', v + 'px'); syncStatW(v); return v; };
const syncStatW = v => { const r = document.documentElement.style; if (r.getPropertyValue('--statw') !== v + 'px') r.setProperty('--statw', v + 'px'); };
const resyncStatW = () => { let any = 0; document.querySelectorAll('.rtable').forEach(t => { t._room = null; if (t.clientWidth && t.querySelector(':scope > .colhead > .sec')) { statW(t); any = 1; } }); const el = document.querySelector('.screen'); if (!any && el && el.clientWidth) syncStatW(fitCols(el.clientWidth) * CW + 4 + PADR); };
addEventListener('resize', resyncStatW);
// Turning the phone: every table goes back to its first column, since the two layouts scroll different distances.
SIDE.addEventListener && SIDE.addEventListener('change', () => { cancelAnimationFrame(HX.raf); HX.t = HX.anim = null; resyncStatW(); document.querySelectorAll('.rtable').forEach(t => applyV(t, 0)); });
export const remeasure = () => { nameMax = 0; resyncStatW(); };
document.fonts && document.fonts.ready.then(remeasure);
// Figtree (devices without Avenir Next) arrives after the first screen: measure the names again in it, then redraw once.
let FONT_REV = 0, onFont = null, whenFontRefit = null; export const whenFont = f => { onFont = f; };
document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => {
  SNW.clear(); snCtx = null; for (const k in FW) delete FW[k]; if (fwEl) { fwEl.remove(); fwEl = null; } nameMax = 0; resyncStatW(); FONT_REV++; onFont && onFont(FONT_REV); whenFontRefit && whenFontRefit(); });
{ const f = document.getElementById('figtree'); if (f) f.media = 'all'; }
// Smooth scrolling: reading clientWidth after the last frame's style writes forces a full layout, every frame.
// The room only changes with the table's width, so measure it once and reuse it (refreshed on resize).
const roomOf = t => {
  if (t._room != null) return t._room;
  const w = t.clientWidth, r = Math.max(0, w - statW(t) - lpwOf(t));
  if (w) t._room = r;
  return r;
};
const getV = t => t._v || 0;
export const applyV = (t, v) => {
  if (v > 0 && !(t._v > 0)) sizeLpw(t);   // a sideways swipe starts from the open position: size the name column to these rows
  const room = roomOf(t), tuck = Math.min(Math.max(0, v), room);
  t._v = v;
  t.style.setProperty('--tuck', tuck + 'px');
  t.style.setProperty('--tk', (room ? (SIDE.matches ? 48 : 60) * tuck / room : 0) + 'px');
  t.style.setProperty('--tp', room ? (tuck / room).toFixed(3) : 0);     // 0..1 condense progress (rank column shrinks too)
  if (t._sx !== (v > 4)) { t._sx = v > 4; t.classList.toggle('sx', t._sx); t.querySelectorAll('.prow:not(.photo):not(.pic) .nmt').forEach(fitName); }
  t.style.setProperty('--sx', Math.max(0, v - tuck) + 'px');   // stats slide by transform; the table itself never scrolls sideways
};
// Kyle (Dec 19/20): scrolling up or down in pitcher stats kept snapping back to hitters, then felt buggy on iPhone.
// The sideways position used to be the table's scrollLeft, which Safari clamps while rows paint in and out, and
// writing it back during a vertical fling fights momentum. Now nothing in the table is wider than the screen: the
// stat sections slide with a transform (--sx), so vertical scrolling is untouched and there is nothing to clamp.
// Kyle: hitter and pitcher stats scroll separately. A swipe stays inside the section you're in (even over the "Double tap" cell); only a double tap on that cell switches.
const secWidths = t => {
  const h = t.querySelector('.colhead [data-sec="hitters"]'), p = t.querySelector('.colhead [data-sec="pitchers"]');
  const all = [...t.querySelectorAll('.colhead .sec')].reduce((a, x) => a + x.offsetWidth, 0);
  // H = everything before the pitcher stats, the shared Age column included (it was left out, so the last hitter column
  // was cut off at the end of the scroll, and a sliver of it stayed in view on the pitcher side)
  return { H: h && p ? all - p.offsetWidth : 0, all, mixed: !!(h && p) };
};
const vBounds = t => {
  const room = roomOf(t), cw = t.clientWidth, { H, all, mixed } = secWidths(t);
  const end = w => room + Math.max(0, w + lpwOf(t) - cw + 16);   // Kyle (Dec 20): 16px gutter after the last column so it (and its leader chip) isn't cut off
  if (!mixed) return [0, end(all)];
  if (SIDE.matches) { const cs = t.querySelector('.colhead [data-sec="hitters"]').offsetWidth; return [0, end(Math.max(H, all - cs))]; }   // sideways each row shows its own stats, one strip
  return getV(t) >= room + H - 2 ? [room + H, Math.max(room + H, end(all))] : [0, end(H)];
};
const vTarget = (t, group) => group === 'pitchers' ? roomOf(t) + secWidths(t).H : 0;
// Kyle: lock into the condensed state first. One gesture either condenses/expands the name column (and snaps),
// or scrolls the stats; it never runs from one into the other.
const phaseBounds = (t, inc) => {
  const room = roomOf(t), v = getV(t), b = vBounds(t);
  if (v < room - 1 || (v <= room + 1 && !inc && b[0] === 0)) return { b: [0, room], snap: true };
  return { b: [Math.max(room, b[0]), b[1]], snap: false };
};
const snapV = (t, vel) => { const room = roomOf(t), v = getV(t); animateV(t, Math.abs(vel) > 0.15 ? (vel > 0 ? room : 0) : (v > room / 2 ? room : 0)); };
const animateV = (t, to) => {
  cancelAnimationFrame(HX.raf);
  const from = getV(t), t0 = performance.now(), D = ms('base'), f = ease('move');
  HX.anim = { t, to };
  const step = now => { const k = Math.min(1, (now - t0) / D), e = f(k); applyV(t, from + (to - from) * e); if (k < 1) HX.raf = requestAnimationFrame(step); else HX.anim = null; };
  HX.raf = requestAnimationFrame(step);
};
// Kyle (Dec 20): a jump to hitters/pitchers (or a condense snap) that gets interrupted by a new touch used to stop
// halfway, leaving the stats stranded between the two sections. Now an interrupted jump lands at its end at once;
// only a free glide (momentum) simply stops where it is.
const stopH = () => { cancelAnimationFrame(HX.raf); const a = HX.anim; HX.anim = null; if (a && a.t.isConnected) applyV(a.t, a.to); };
document.addEventListener('touchstart', e => {
  const t = e.target.closest && e.target.closest('.rtable');
  stopH();
  if (!t || e.touches.length !== 1 || t.classList.contains('nosc') || e.target.closest('.rmain>.lp') || e.target.closest('.tier') || e.target.closest('.predcards') || e.target.closest('.chero') || TIERDRAG.on) { HX.t = null; return; }   // name column keeps its swipe drawer
  const p = e.touches[0];
  Object.assign(HX, { t, x0: p.clientX, y0: p.clientY, v0: getV(t), mode: null, vx: 0, lx: p.clientX, lt: e.timeStamp, b: vBounds(t) });
}, { capture: true, passive: true });
document.addEventListener('touchmove', e => {
  const t = HX.t; if (!t) return;
  const p = e.touches[0], dx = p.clientX - HX.x0, dy = p.clientY - HX.y0;
  if (!HX.mode) {
    // Kyle (Dec 20): one axis at a time, decided early. iPhone Safari starts its own vertical scroll after a few
    // pixels, and once it has, a sideways swipe can no longer stop it, so both axes moved together. Decide at 5px,
    // and if Safari has already taken the gesture (the event can't be cancelled), leave it as a vertical scroll.
    if (Math.abs(dx) + Math.abs(dy) < 5) return;
    HX.mode = Math.abs(dx) > Math.abs(dy) && e.cancelable ? 'x' : 'y';
    if (HX.mode === 'x') { HX.x0 = p.clientX; HX.v0 = getV(t); const ph = phaseBounds(t, dx < 0); HX.b = ph.b; HX.snap = ph.snap; }
    else { HX.t = null; return; }
  }
  if (TIERDRAG.on) { HX.t = null; return; }
  if (HX.mode === 'done') { e.cancelable && e.preventDefault(); return; }
  if (HX.mode !== 'x') return;
  if (!e.cancelable) { endH(); return; }        // the browser took over mid-swipe: settle where we are, don't fight it
  e.preventDefault();
  applyV(t, Math.max(HX.b[0], Math.min(HX.b[1], HX.v0 - (p.clientX - HX.x0))));
  const dt = Math.max(1, e.timeStamp - HX.lt); HX.vx = 0.8 * ((HX.lx - p.clientX) / dt) + 0.2 * HX.vx; HX.lx = p.clientX; HX.lt = e.timeStamp;
}, { capture: true, passive: false });
const endH = () => {
  const t = HX.t; if (!t || HX.mode !== 'x') { HX.t = null; return; }
  if (HX.snap) { snapV(t, HX.vx); HX.t = null; return; }
  let v = HX.vx * 16, last = performance.now(); const [lo, hi] = HX.b;   // px per frame, then glide to a stop inside the section
  const step = now => {
    const f = (now - last) / 16; last = now; v *= Math.pow(0.95, f);
    const nv = Math.max(lo, Math.min(hi, getV(t) + v * f));
    applyV(t, nv);
    if (Math.abs(v) > 0.3 && nv > lo && nv < hi) HX.raf = requestAnimationFrame(step);
  };
  if (Math.abs(v) > 1) HX.raf = requestAnimationFrame(step);
  HX.t = null;
};
document.addEventListener('touchend', endH, { capture: true });
document.addEventListener('touchcancel', endH, { capture: true });
document.addEventListener('wheel', e => {               // trackpads / mice: sideways only when the gesture is mostly sideways
  if (e.ctrlKey) return;                                // a trackpad pinch belongs to the tier spread
  if (e.target.closest && e.target.closest('.predcards')) return;   // locked prediction cards scroll their own stats
  if (e.target.closest && e.target.closest('.prow.drawn')) return;   // a row with its drawer open: the swipe closes the drawer
  if (ROWSWIPE.on && e.timeStamp - ROWSWIPE.t < 160) { ROWSWIPE.t = e.timeStamp; e.preventDefault(); return; }   // rest of a drawer swipe
  ROWSWIPE.on = false;
  const t = e.target.closest && e.target.closest('.rtable'); if (!t || t.classList.contains('nosc')) return;   // nosc = an empty list: nothing to scroll
  const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
  if (Math.abs(dx) > Math.abs(e.deltaY) || e.shiftKey) {
    e.preventDefault();
    // macOS keeps sending momentum events for a second after the fingers lift, with no gap. A new swipe shows up as
    // a gap, a flip in direction, or a jump in speed after the momentum tail has been fading. Detect that so a fresh
    // swipe always gets a fresh phase (it used to stay locked to the condense phase and refuse to scroll).
    const now = e.timeStamp, a = Math.abs(dx), w = t._w || (t._w = {});
    const fresh = !w.p || now - w.at > 120 || Math.sign(dx) !== Math.sign(w.dx) || (w.fade >= 3 && a > w.a * 1.4 + 2);
    w.fade = a <= w.a ? (w.fade || 0) + 1 : 0; w.a = a; w.at = now; w.dx = dx;
    if (fresh) {
      stopH();
      const room = roomOf(t), v = getV(t);
      if (v > 0.5 && v < room - 0.5) applyV(t, dx > 0 ? room : 0);   // finish a half-done condense before the next phase
      w.p = phaseBounds(t, dx > 0); w.done = false;
    }
    clearTimeout(w.t);
    w.t = setTimeout(() => { if (w.p && w.p.snap && !w.done) snapV(t, Math.sign(w.dx) * 0.2); w.p = null; }, 120);
    if (w.done) return;                                     // condense already snapped: swallow the rest of this swipe
    const b = w.p.b, nv = Math.max(b[0], Math.min(b[1], getV(t) + dx));
    applyV(t, nv);
    if (w.p.snap && (nv >= b[1] - 0.5 || nv <= b[0] + 0.5)) w.done = true;   // locked in; the next swipe scrolls the stats
  }
}, { capture: true, passive: false });
// Kyle: the "other stats" area jumps there (Dec 19-25 a double tap; Dec 26 one tap, see touchend).
// Kyle (Dec 22): "Double tap is not working as expected with the scrolls." The double tap was counted from clicks,
// and iPhone sends no click for a tap that stops a scroll that is still gliding (or lands right after one), so one
// of the two taps went missing and it needed a third. Taps are now counted from the touches themselves, which
// always arrive: two quick taps on the cue (each held under 350ms, moving under 12px, 500ms apart at most, within
// 40px of each other) jump. Clicks still count for a mouse.
let lastTap = { el: null, at: 0, x: 0, y: 0 };
const TAPT = { el: null, x: 0, y: 0, at: 0, moved: false, touchAt: 0 }, SCROLLT = { at: -1e9 };
document.addEventListener('scroll', e => { if (e.target && e.target.classList && e.target.classList.contains('rtable')) SCROLLT.at = e.timeStamp; }, { capture: true, passive: true });
document.addEventListener('touchstart', e => {
  const el = e.touches.length === 1 && e.target.closest && e.target.closest('.rtable .tapfor');
  TAPT.touchAt = e.timeStamp;
  if (!el) { TAPT.el = null; return; }
  const p = e.touches[0]; Object.assign(TAPT, { el, x: p.clientX, y: p.clientY, at: e.timeStamp, moved: false });
}, { capture: true, passive: true });
document.addEventListener('touchmove', e => {
  if (!TAPT.el) return; const p = e.touches[0];
  if (Math.hypot(p.clientX - TAPT.x, p.clientY - TAPT.y) > 12) TAPT.moved = true;
}, { capture: true, passive: true });
document.addEventListener('touchend', e => {
  const el = TAPT.el; TAPT.el = null; TAPT.touchAt = e.timeStamp;
  if (!el || TAPT.moved || e.timeStamp - TAPT.at > 350 || TIERDRAG.on) return;
  // Kyle (Dec 26, "Agreed"): ONE tap on the empty other-group spot jumps (that spot holds no stats, so a tap there means
  // nothing else). A tap that only stopped a gliding scroll doesn't count.
  if (TAPT.at - SCROLLT.at < 140) return;
  if (e.cancelable) e.preventDefault();                   // no click (and no row tap) after the jump
  const t = el.closest('.rtable'); if (t) { stopH(); animateV(t, vTarget(t, el.dataset.go)); }
}, { capture: true, passive: false });
const dblJump = (e, group) => {
  e.stopPropagation();
  if (e.timeStamp - TAPT.touchAt < 800) return;           // a touch: the touch listeners above already counted it
  jumpTo(e, group);                                       // a mouse: one click jumps too
};
const jumpTo = (e, group) => {
  e.stopPropagation();
  const t = e.currentTarget.closest('.rtable'); if (!t) return;
  animateV(t, vTarget(t, group));
};

// Kyle (Dec 22): the Compare list header has one Rank button (no count). Hitters and pitchers are never compared with
// each other, so with both groups rankable it opens into a Hitters / Pitchers choice (sliding out from the button);
// with one group it starts that one straight away.
export const CmpRank = ({ groups, go }) => {
  const [ask, setAsk] = useState(false);
  const ok = ['hitters', 'pitchers'].filter(g => groups[g].length > 1);
  if (!ok.length) return null;
  const tap = () => ok.length === 1 ? go(ok[0]) : setAsk(!ask);
  return html`<div class=${cx('cmprk', ask && 'open')}>
    <div class="cmpask" aria-hidden=${!ask}>${ok.map(g => html`<button tabindex=${ask ? 0 : -1} onClick=${() => { setAsk(false); go(g); }}>${g === 'hitters' ? 'Hitters' : 'Pitchers'}</button>`)}</div>
    <button class="cmprank" aria-expanded=${ok.length > 1 ? ask : undefined} onClick=${tap}>${ask ? html`<${Icon} n="close" s=${18} />` : "Rank"}</button>
  </div>`;
};

// Kyle (Dec 22): the stat leaders highlight is a switch right on the list (the header row), not in the Filter sheet.
const LeadTog = ({ s, set }) => { const on = s.highlight !== false;
  return html`<button class=${cx('leadtog', on && 'on')} role="switch" aria-checked=${on} aria-label="Highlight stat leaders"
    onClick=${() => set(S.update(s, x => { x.highlight = !on; }))}><${Icon} n="star" s=${12} />Leaders</button>`; };
// Kyle (Dec 22, later): icon only, in the header right next to Filter. Gold filled star = on, outline = off.
export const LeadBtn = ({ s, set }) => { const on = s.highlight !== false;
  return html`<button class=${cx('ibtn', 'leadbtn', on && 'on')} role="switch" aria-checked=${on} aria-label="Highlight stat leaders" title="Highlight stat leaders"
    onClick=${() => set(S.update(s, x => { x.highlight = !on; }))}><${Icon} n="leadstar" s=${32} /></button>`; };
export function ColHead({ s, c, onCols, label = 'Player', sort, onSort, right, lead, quiet }) {   // quiet: the stat labels are in the Hitters / Pitchers bars instead
  // Columns changed (board, categories, Age switch): the table measures its stat strip and name room again.
  const ref = useRef(null), sig = c ? c.sections.map(x => x.group + ':' + x.keys.slice(0, 4).join(',')).join('|') + (c.pwid || '') : '';
  useLayoutEffect(() => { const t = ref.current && ref.current.parentElement; if (!t || !t.classList.contains('rtable') || !c) return;
    t.classList.toggle('full3', rowsFull(s));
    if (t._pwid !== c.pwid || (c.pwid && !t.classList.contains(c.pwid))) {   /* a list that turns Split rewrites its class */  if (t._pwid) t.classList.remove(t._pwid); if (c.pwid) t.classList.add(c.pwid); t._pwid = c.pwid; } t._pw = c.pw;
    t._room = null; statW(t); if (t._v) applyV(t, t._v); }, [sig, rowsFull(s)]);
  return html`<div class=${cx('colhead', quiet && 'quiet')} ref=${ref}>
    <div class=${cx('lp', !c && 'full')}><button class="colbtn" onClick=${onCols} aria-label="Choose categories"><svg class="ic" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="4" width="15" height="12" rx="2.5" /><path d="M7.5 4V16M12.5 4V16" /></svg></button><span>${label}</span>${!c && right}${c && lead}</div>
    ${c && c.sections.map(sec => html`<div class="sec" data-sec=${sec.group}>
      ${c.mixed && sec.group !== 'all' && html`<button class="secname" onClick=${e => jumpTo(e, sec.group)}>${S.boardLabel(sec.group)}</button>`}
      ${sec.keys.map(k => onSort
        ? html`<button class=${cx('cv', 'sortable', sort && sort.key === k && sort.group === sec.group && 'on')} aria-pressed=${!!(sort && sort.key === k && sort.group === sec.group)}
            aria-label=${`Sort by ${statLabel(sec.group, k)}`} data-k=${k} onClick=${() => onSort(sec.group, k)}>${statLabel(sec.group, k)}</button>`
        : html`<span class="cv" data-k=${k}>${statLabel(sec.group, k)}</span>`)}</div>`)}
  </div>`;
}

// Kyle: mark the leader in each stat column with a yellow star tile. Best = highest, except Age (youngest) and
// lower-is-better stats like ERA. Computed over the players on screen; ties all get the star.
// Kyle (Dec 22): rate stats only crown qualified players (MLB title rules): 502 PA for hitters, 162 IP for pitchers.
// Counting stats need no minimum. When too few qualify (a reliever board, a short list), step the bar down:
// hitters 502 > 300 > 150 PA, pitchers 162 > 100 > 50 > 20 IP; the highest bar that keeps a quarter of the players (at least 2) wins.
const RATE = { hitters: ['avg', 'obp', 'slg', 'ops', 'wrc'], pitchers: ['era', 'whip', 'k9', 'bb9', 'kbb'] };
const QBARS = { hitters: [502, 300, 150], pitchers: [162, 100, 50, 20] };
const ipOuts = v => { const x = parseFloat(v); return isNaN(x) ? 0 : Math.floor(x) + Math.round((x % 1) * 10) / 3; };
const sampleOf = p => p.group === 'pitchers' ? ipOuts(p.s.ip) : (parseFloat(p.s.pa) || 0);
export const isRate = (group, k) => (RATE[group] || []).includes(k);
function qualPool(pl) {
  const bars = QBARS[pl[0] && pl[0].group] || [0], need = Math.max(2, Math.ceil(pl.length * 0.25));
  for (const bar of bars) { const q = pl.filter(p => sampleOf(p) >= bar); if (q.length >= need) return q; }
  const last = pl.filter(p => sampleOf(p) >= bars[bars.length - 1]);
  return last.length ? last : pl;
}
// Head to head (Compare): the better rate stat only counts if that player has the full bar, or at least as big a sample as the other.
export const rateOk = (w, o) => { const b = QBARS[w.group][0], sw = sampleOf(w); return sw >= b || (sw >= QBARS[w.group][QBARS[w.group].length - 1] && sw >= sampleOf(o)); };
export function leadersOf(ids, c) {
  const L = {};
  for (const sec of c.sections) {
    if (!SPORTS.baseball.groups[sec.group]) continue;   // 'all' (Prospects' ETA, Find's ADP): no leaders
    const low = SPORTS.baseball.groups[sec.group].lowerBetter || [];
    const pl = ids.map(id => BY_ID[id]).filter(p => p && p.group === sec.group);
    L[sec.group] = {};
    let qp = null;
    for (const k of sec.keys) {
      const vals = (isRate(sec.group, k) ? (qp = qp || qualPool(pl.filter(p => !isNaN(parseFloat(p.s[k]))))) : pl).map(p => parseFloat(p.s[k])).filter(v => !isNaN(v));
      if (vals.length < 2) continue;
      const best = (k === 'age' || low.includes(k)) ? Math.min(...vals) : Math.max(...vals);
      if (vals.filter(v => v === best).length <= 2) L[sec.group][k] = best;   // a crowd tied at the top (162 games) isn't a leader
    }
  }
  return L;
}

const vCell = (c, id, k) => {
  const v = c.vk && c.vk[id];
  if (k === 'adp') return html`<span class="cv adpv" data-k=${k}>${v && v.adp != null ? v.adp.toFixed(1) : '–'}</span>`;
  if (k === 'eta') return html`<span class="cv adpv" data-k=${k}>${v && v.eta ? v.eta : '–'}</span>`;
  const d = v && v.adpd;
  return html`<span class=${cx('cv', 'adpv', d >= 1 && 'up', d <= -1 && 'dn')} data-k=${k}>${d == null ? '–' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0'}</span>`;
};
// ADP sorts: earliest ADP first; +/- puts the players you like most above the market first. Missing values follow.
export function sortByV(ids, key, vk) {
  const val = id => { const v = vk[id]; return v ? v[key] : null; };
  const has = ids.filter(id => val(id) != null), rest = ids.filter(id => val(id) == null);
  return [...has.map((id, i) => [id, val(id), i]).sort((a, b) => (key === 'adp' || key === 'eta' ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map(x => x[0]), ...rest];
}

function StatCells({ s, p, c }) {
  const lead = k => { const b = c.leaders && c.leaders[p.group] && c.leaders[p.group][k]; return b != null && parseFloat(p.s[k]) === b; };
  let st = 0;   // where each section starts in the stat strip (the "Double tap" cue uses it to stay in view)
  return c.sections.map(sec => { const at = st, sw = secW(sec.keys, sec.group, c.pw); st += sw; return sec.group === p.group || sec.group === 'all'   // 'all': columns every player fills (Find's ADP)
    ? html`<div class="sec" data-g=${sec.group}>${sec.keys.map(k => isV(k) ? vCell(c, p.id, k) : lead(k) ? html`<span class="cv lead" data-k=${k} data-l=${statLabel(p.group, k)}><em>${p.s[k]}</em></span>` : html`<span class="cv" data-k=${k} data-l=${statLabel(p.group, k)}>${p.s[k] ?? '–'}</span>`)}</div>`
    : html`<div class="sec other" style=${`width:${sw}px;--st:${at}px;--sw:${sw}px`}>
        <button class=${cx('tapfor', p.group === 'pitchers' && 'fwd')} data-go=${p.group} aria-label=${`Tap for ${p.group === 'pitchers' ? 'pitcher' : 'hitter'} stats`} onClick=${e => dblJump(e, p.group)}>
          ${p.group === 'pitchers'
            ? html`<span>Tap</span><${Icon} n="dblr" s=${20} />`
            : html`<${Icon} n="dbll" s=${20} /><span>Tap</span>`}</button></div>`; });
}

// Long tables keep every row's box in the page (so heights, scrolling, tier lines and dragging work as before) but only
// fill in the rows near the screen: about 30 above and below it, plus the first 24 so a jump to the top is never blank.
// 300+ full rows were ~15,000 elements, and every sideways swipe or re-rank had to restyle all of them.
// Rows opt in with lazy=${index in the table} and win=${useRowWindow(tableRef)}.
const WIN_HEAD = 24, WIN_PAD = 30, WIN_STEP = 120;
const inWin = (w, i) => i < WIN_HEAD || (i >= w.lo && i <= w.hi);
export function useRowWindow(ref) {
  const w = useRef(null);
  if (!w.current) w.current = { lo: 0, hi: WIN_HEAD, at: 0, rows: new Set() };
  const sync = useRef(null);
  if (!sync.current) sync.current = () => {
    const el = ref.current, st = w.current; if (!el) return;
    const rows = el.querySelectorAll(':scope > .prow[data-w]'), top = st.at = el.scrollTop, end = top + el.clientHeight;
    if (!rows.length) return;
    const firstBelow = y => { let a = 0, b = rows.length - 1; while (a < b) { const m = (a + b) >> 1; if (rows[m].offsetTop + rows[m].offsetHeight > y) b = m; else a = m + 1; } return +rows[a].dataset.w; };
    st.lo = firstBelow(top) - WIN_PAD; st.hi = firstBelow(end) + WIN_PAD;
    st.rows.forEach(f => f());
  };
  w.current.sync = sync.current;                         // for changes of height that aren't a scroll (a tier folding)
  useEffect(() => {
    const el = ref.current; if (!el) return;
    // Reads only, never writes a scroll position. Rows left behind are emptied once scrolling rests, not during it.
    let rest = 0;
    const onScroll = () => { const st = w.current; st.moving = true; if (Math.abs(el.scrollTop - st.at) >= WIN_STEP) sync.current();
      clearTimeout(rest); rest = setTimeout(() => { st.moving = false; sync.current(); }, 400); };
    const onSize = () => sync.current();
    el.addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onSize);
    return () => { clearTimeout(rest); el.removeEventListener('scroll', onScroll); removeEventListener('resize', onSize); };
  }, []);
  useLayoutEffect(() => sync.current());                 // filters, sorts and moves can put other rows on screen
  return w.current;
}

// Kyle (Dec 27): a list in Split view. The bar over a round's hitters or pitchers, with that group's own stat labels.
export const splitCols = (c, g) => ({ ...c, group: g, mixed: false, sections: c.sections.filter(x => x.group === 'all' || x.group === g) });
export const GroupHead = ({ g, n, c, k, id }) => html`<div class="ghead" data-pid=${id} data-key=${id} data-k=${k}>
  <div class="lp"><span>${g === 'hitters' ? 'Hitters' : 'Pitchers'}</span><small>${n}</small></div>
  ${c.sections.map(sec => html`<div class="sec" data-g=${sec.group}>${sec.keys.map(x => html`<span class="cv" data-k=${x}>${statLabel(sec.group, x)}</span>`)}</div>`)}
</div>`;

// One player row (Figma "Player List Full"): rank, photo, name, then stats that
// scroll sideways. Pull the name area to the right for Avoid / Target / Add.
// Kyle (Dec 19): on position rank, the player's primary position sits under the number.
// Kyle (Dec 20): in position-rank mode, tapping the position under the rank cycles through the player's positions.
export const rkCell = (n, pos, cyc) => pos ? html`<span class="rkn">${n}</span><small class=${cx('rkp', cyc && 'cyc')} onClick=${cyc ? e => { e.stopPropagation(); cyc(); } : null}>${pos}</small>` : html`<span class="rkn">${n}</span>`;
// Kyle (Dec 20): Roto vs Points. A points rank estimated from 2026 stats with ESPN standard scoring
// (hitters TB, R, RBI, BB, SB +1, K -1; pitchers IP x3, K +1, W +2, L -2, SV +5, HLD +2, H -1, ER -2, BB -1).
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const outsIp = v => { const n = num(v), w = Math.trunc(n); return w + Math.round((n - w) * 10) / 3; };
const ptsOf = p => { const x = p.s || {};
  if (p.group === 'hitters') return num(x.tb) + num(x.r) + num(x.rbi) + num(x.bb) + num(x.sb) - num(x.so);
  const ip = outsIp(x.ip), er = num(x.era) * ip / 9, h = Math.max(0, num(x.whip) * ip - num(x.bb));
  return ip * 3 + num(x.k) + num(x.w) * 2 - num(x.l) * 2 + num(x.sv) * 5 + num(x.hld) * 2 - h - er * 2 - num(x.bb); };
// A league's own point values (My leagues). Hits and earned runs against aren't stats of their own here, so they come from WHIP and ERA.
const ptsIn = (p, v) => { const x = p.s || {}, ip = outsIp(x.ip), of = p.group === 'hitters' ? { R: x.r, TB: x.tb, RBI: x.rbi, BB: x.bb, SB: x.sb, K: x.so, H: x.h, HR: x.hr }
    : { IP: ip, K: x.k, W: x.w, L: x.l, SV: x.sv, HLD: x.hld, QS: x.qs, BB: x.bb, H: Math.max(0, num(x.whip) * ip - num(x.bb)), ER: num(x.era) * ip / 9 };
  return v[p.group === 'hitters' ? 'hit' : 'pit'].reduce((n, [k, w]) => n + num(of[k]) * w, 0); };
let PTS_RANK = null, PTS_FOR = null;
export const pointsRank = (id, v) => { const key = v ? JSON.stringify(v) : ''; if (key !== PTS_FOR) { PTS_FOR = key; PTS_RANK = null; } if (!PTS_RANK) { PTS_RANK = {}; PLAYERS.filter(p => p.sport === 'baseball').map(p => [p.id, v ? ptsIn(p, v) : ptsOf(p)]).sort((a, b) => b[1] - a[1]).forEach(([k], i) => { PTS_RANK[k] = i + 1; }); } return PTS_RANK[id]; };
export const posPick = (s, id) => { const ps = BY_ID[id].pos, k = s.posPick && s.posPick[id]; return ps.includes(k) ? k : ps[0]; };
export const posCycler = (s, set, id) => BY_ID[id].pos.length > 1 ? () => set(S.update(s, x => { const ps = BY_ID[id].pos; x.posPick = { ...(x.posPick || {}), [id]: ps[(ps.indexOf(posPick(x, id)) + 1) % ps.length] }; })) : null;

// Kyle (Dec 19): swipe the Photo view stat sideways to step through the stats one by one.
let ONEDIR = 0, ONET = 0;   // slide direction only right after a swipe, so rows never slide in on first paint
function OneStat({ one, onSwipe }) {
  const g = useRef({}), wh = useRef({ sum: 0, t: 0 });
  const go = dir => { ONEDIR = dir; clearTimeout(ONET); ONET = setTimeout(() => { ONEDIR = 0; }, ms('base') + 80); onSwipe(dir); };
  const down = e => { if (!onSwipe) return; e.stopPropagation(); g.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
  const move = e => { const st = g.current; if (st.x == null) return; e.stopPropagation();
    if (!st.on && Math.abs(e.clientX - st.x) > 8 && Math.abs(e.clientX - st.x) > Math.abs(e.clientY - st.y)) { st.on = true; e.currentTarget.setPointerCapture(st.id); } };
  const up = e => { const st = g.current; g.current = {}; if (!st.on) return; e.stopPropagation();
    const dx = e.clientX - st.x; if (Math.abs(dx) > 24) { st.swallow = true; go(dx < 0 ? 1 : -1); } };
  const wheel = e => { if (!onSwipe || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.stopPropagation();
    const w = wh.current; if (e.timeStamp - w.t > 200) w.sum = 0; w.t = e.timeStamp; w.sum += e.deltaX;
    if (Math.abs(w.sum) > 40) { go(w.sum > 0 ? 1 : -1); w.sum = w.sum > 0 ? -9999 : 9999; } };
  return html`<span class=${cx('one', one.lead && 'lead', onSwipe && 'swipe')} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${() => { g.current = {}; }}
    onClick=${e => { if (e.detail === 0) return; }} onWheel=${wheel}>
    <span class=${cx('onev', ONEDIR > 0 && 'fr', ONEDIR < 0 && 'fl')} key=${one.key}><em>${one.v ?? '–'}</em>${one.k && html`<small>${one.k}</small>`}</span></span>`;
}

// Kyle (3 columns): a short name that still doesn't fit steps down to 15, then 14px before it is cut with "…" (like long names
// on the card). The name's ref queues it on every render; names are batched into one frame: read every name first, then write, then read the few that changed (no layout thrash).
const FITQ = new Set();
const fitName = n => { if (!n) return; if (!FITQ.size) requestAnimationFrame(runFits); FITQ.add(n); };
const refitNames = () => document.querySelectorAll('.rtable .prow:not(.photo):not(.pic) .nmt').forEach(fitName);
addEventListener('resize', refitNames); whenFontRefit = refitNames;
// Kyle (Dec 26): once stats are scrolled the name column is narrower (LPW, photo tucked), so a name is fitted to that room
// too while the table is scrolled sideways (refitted when it scrolls back).
const over = n => { const b = n.parentElement, lp = n.closest('.lp'), t = lp && lp.closest('.rtable');
  let slack = 0;
  if (t && t.classList.contains('sx') && !lp.classList.contains('full')) { const th = lp.querySelector(':scope > .thumb'); slack = Math.max(0, lp.clientWidth - lpwOf(t) - (th ? th.offsetWidth : 0) - 6); }
  // the name's own width plus whatever sits beside it (lock, marks) and the 4px gaps; b itself stretches, so its scrollWidth
  // is just its box (Dec 26: that made every name drop to 14px as soon as the stats scrolled)
  let need = n.scrollWidth; for (const ch of b.children) if (ch !== n && ch.offsetWidth) need += ch.offsetWidth + (parseFloat(getComputedStyle(b).columnGap) || 0);
  return need > b.clientWidth - slack + .5; };
function runFits() {
  let todo = [...FITQ].filter(n => n.isConnected); FITQ.clear();
  todo = todo.filter(n => n.style.fontSize || over(n));
  todo.forEach(n => { n.style.fontSize = ''; }); todo = todo.filter(over);
  for (const fs of [15, 14, 13]) { if (fs === 13) todo = todo.filter(n => { const t = n.closest('.rtable'); return t && t.classList.contains('sx'); }); todo.forEach(n => { n.style.fontSize = fs + 'px'; }); todo = todo.filter(over); }
}
export function PlayerRow({ s, id, n, rank, c, onOpen, actions, trailing, lead, dragging, style, rowRef, photo, pic, one, onOne, lazy, win, tag }) {
  const p = BY_ID[id];
  const [off, setOff] = useState(0), [held, setHeld] = useState(false);
  const [wash, setWash] = useState('');   // Kyle (Dec 22): a new Target/Avoid wash waits for the drawer to close, then reveals left to right
  // full = filled in; otherwise just the row's box (see useRowWindow). A row being dragged or with its drawer open stays full.
  const [, redraw] = useState(0), full = useRef(false), at = useRef(lazy); at.current = lazy;
  full.current = !win || inWin(win, lazy) || !!off || held || !!dragging || (TIERDRAG.on && full.current);
  useEffect(() => {
    if (!win) return;
    const check = () => { const want = inWin(win, at.current); if (want !== full.current && (want || !(win.moving || TIERDRAG.on))) redraw(x => x + 1); };
    win.rows.add(check); return () => { win.rows.delete(check); };
  }, [win]);
  const g = useRef({}), swallow = useRef(false), wh = useRef({ sum: 0, t: 0 });
  const ACT = 144;
  // Kyle: pulling the name snaps the drawer open (or shut). Follow the finger while dragging, then snap with the
  // move curve; a quick flick counts even if it's short.
  const down = e => {
    if (!actions || e.button > 0) return;
    g.current = { x: e.clientX, y: e.clientY, base: off, drag: false, id: e.pointerId, lx: e.clientX, lt: e.timeStamp, vx: 0 };
  };
  const move = e => {
    const st = g.current; if (st.x == null) return;
    if (TIERDRAG.on) { g.current = {}; return; }
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { st.drag = true; st.el = e.currentTarget; st.x = e.clientX - (dx > 0 ? 8 : -8); setHeld(true); e.currentTarget.setPointerCapture(st.id); pullPaint(e.currentTarget, st.base, 'none'); }
    if (!st.drag) return;
    const dt = Math.max(1, e.timeStamp - st.lt); st.vx = 0.7 * ((e.clientX - st.lx) / dt) + 0.3 * st.vx; st.lx = e.clientX; st.lt = e.timeStamp;
    // Kyle (Dec 22): smoother pull. The finger moves the row straight on the page (no re-render per frame), with a
    // soft resistance past the drawer; the drawer's icons grow in one after another as it opens (--pull 0..1).
    const raw = st.base + dx, v = raw < 0 ? -Math.min(14, Math.sqrt(-raw) * 2) : raw > ACT ? ACT + Math.sqrt(raw - ACT) * 5 : raw;
    st.v = v; pullPaint(e.currentTarget, v, null);
  };
  const pullPaint = (lp, v, tr) => {
    const rm = lp.closest('.rmain'), ra = rm && rm.parentNode.querySelector(':scope>.ractions'); if (!rm) return;
    if (tr != null) { rm.style.transition = tr; if (ra) ra.style.setProperty('--pulltr', tr ? '1' : '0'); }
    rm.style.transform = `translateX(${v}px)`;
    if (ra) ra.style.setProperty('--pull', Math.max(0, Math.min(1, v / ACT)).toFixed(3));
  };
  const up = () => {
    const st = g.current; g.current = {};
    if (!st.drag) return;
    swallow.current = true; setTimeout(() => { swallow.current = false; }, 80);
    const at = st.v == null ? st.base : st.v, to = st.vx > 0.35 ? ACT : st.vx < -0.35 ? 0 : at > ACT / 2.4 ? ACT : 0;
    // Release: the snap carries the finger's speed. Opening settles with a small overshoot (it lands, like a drawer
    // hitting its stop); closing slides straight home. Faster flicks finish sooner.
    const D = Math.round(Math.max(ms('fast'), Math.min(ms('base') * 1.15, ms('base') * 1.15 - Math.abs(st.vx) * 60)));
    const curve = to ? 'cubic-bezier(.22,1.5,.36,1)' : 'cubic-bezier(.32,.72,.24,1)';
    const el = st.el;
    if (el) { el.classList.remove('held'); pullPaint(el, to, `transform ${D}ms ${curve}`); setTimeout(() => { const rm = el.closest('.rmain'); if (rm && !rm.classList.contains('held')) rm.style.transition = ''; }, D + 30); }
    setHeld(false); setOff(to);
  };
  // Mac trackpad: a two-finger swipe right on the name opens the drawer, left closes it.
  const wheel = e => {
    if (!actions || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    const t = e.currentTarget.closest('.rtable'); if (t && getV(t) > 0.5 && !off) return;   // stats are scrolled: leave it to them
    const w = wh.current; if (e.timeStamp - w.t > 160) w.sum = 0; w.t = e.timeStamp; w.sum += e.deltaX;
    if (w.sum < -30 && !off) { setOff(ACT); w.sum = -9999; ROWSWIPE.on = true; ROWSWIPE.t = e.timeStamp; }
    else if (w.sum > 30 && off) { setOff(0); w.sum = 9999; ROWSWIPE.on = true; ROWSWIPE.t = e.timeStamp; }
  };
  const click = e => {
    if (swallow.current || TIERDRAG.on || (TIERDRAG.until || 0) > performance.now()) return;
    if (off) { setOff(0); return; }
    if (e.target.closest('button') || !e.currentTarget.isConnected) return;   // a row button (or a row that just went away) never opens the card
    if (photo && !e.target.closest('.thumb,.who')) return;   // Kyle (Dec 23): in the photo view only the photo and name open the card; the stat side is for swiping
    onOpen && onOpen(id);
  };
  const act = fn => () => { setOff(0); fn(id); };
  // Kyle (Dec 21): tapping Target/Avoid on springs the drawer icon up and back, and the tag beside the name springs
  // in from nothing at the same moment; the drawer closes once the spring has played.
  // Kyle (Dec 22): however a mark goes away (the drawer, the card, a toast's Undo), its wash wipes out; a mark added
  // somewhere else (not through this row's drawer) sweeps in. The drawer path sets its own timing below.
  const swapRef = useRef(false);   // the drawer path runs its own swap timing
  const markNow = S.inList(s, 'target', id) ? 't' : S.inList(s, 'avoid', id) ? 'a' : '', markWas = useRef(markNow);
  useLayoutEffect(() => {
    const was = markWas.current; markWas.current = markNow;
    if (was === markNow || reduceMotion() || !full.current) return;
    const WD = ms('base') + ms('fast');
    if (was && !markNow) { setWash(w => w && w.startsWith('out') ? w : 'out-' + was); setTimeout(() => setWash(w => w && w.startsWith('out') ? '' : w), WD + 40); }
    else if (was && markNow) {   // Kyle (Dec 22): Avoid <-> Target swap: the new colour sweeps in over the old one, one motion
      if (!swapRef.current) { setWash('sw' + was); setTimeout(() => setWash(x => x === 'sw' + was ? '' : x), WD + 40); }
    }
    else if (markNow) setWash(w => { if (w) return w; setTimeout(() => setWash(x => x === 'in' ? '' : x), WD + 40); return 'in'; });
  }, [markNow]);
  const actMark = (fn, kind) => e => {
    // Kyle (Dec 22): the wash sweeps in with the drawer as it slides shut (one motion, soft leading edge) and settles just
    // after the row lands; taking the mark off mirrors it, sweeping back out as the drawer closes.
    const WD = ms('base') + ms('fast');
    if (reduceMotion()) { setOff(0); fn(id); return; }
    if (S.inList(s, kind, id)) { setWash('out-' + kind[0]); setOff(0); fn(id); setTimeout(() => setWash(w => w && w.startsWith('out') ? '' : w), WD + 40); return; }
    const btn = e.currentTarget, row = btn.closest('.prow');
    btn.classList.remove('spring'); void btn.offsetWidth; btn.classList.add('spring');
    fn(id);
    const lab = kind === 'target' ? 'Target' : 'Avoid';
    requestAnimationFrame(() => { if (!row) return; const b2 = row.querySelector(`.ractions .ra[aria-label="${lab}"]`); if (b2) b2.classList.add('spring'); });
    const other = S.inList(s, kind === 'target' ? 'avoid' : 'target', id) ? (kind === 'target' ? 'a' : 't') : '';
    swapRef.current = !!other;
    if (other) {   // switching Avoid <-> Target: the old wash holds while the drawer is open, then the new one sweeps in over it as it closes
      setWash('sw' + other + '-hold');
      setTimeout(() => { row && row.querySelectorAll('.ra.spring').forEach(x => x.classList.remove('spring')); setOff(0); setWash('sw' + other);
        setTimeout(() => { swapRef.current = false; setWash(w => w === 'sw' + other ? '' : w); }, WD + 40); }, 520);
      return;
    }
    setWash('hold');
    setTimeout(() => { row && row.querySelectorAll('.ra.spring').forEach(x => x.classList.remove('spring')); setOff(0);
      setWash('in'); setTimeout(() => setWash(w => w === 'in' ? '' : w), WD + 40); }, 520);
  };
  // Kyle (Dec 23): a new Target/Avoid tag waits until the drawer has closed and the wash has swept in, then springs in.
  const washWas = useRef(wash);
  useLayoutEffect(() => {
    const w = washWas.current; washWas.current = wash;
    if (wash || !(w === 'in' || /^sw[ta]$/.test(w)) || !markNow) return;
    const lab = markNow === 't' ? 'Target' : 'Avoid';
    document.querySelectorAll(`.prow[data-pid="${id}"] .rmain .tiny.tag[aria-label="${lab}"]`).forEach(t => { if (t.closest('.tagout')) return; t.classList.remove('spring'); void t.getBoundingClientRect(); t.classList.add('spring'); });
  }, [wash]);
  // pic (the Compare list): the marks sit on the team line, so the photo never costs a name its last letters.
  const marks = () => html`<${Marks} s=${s} id=${id} gone=${wash && wash.startsWith('out') ? wash.slice(4) : wash && wash.startsWith('sw') ? wash[2] : ''} />`;
  return html`<div class=${cx('prow', dragging && 'lifted', off && 'drawn', photo && 'photo', pic && 'pic', S.inList(s, 'target', id) && 'istgt', S.inList(s, 'avoid', id) && 'isavd', wash && 'wash-' + wash)} style=${style} ref=${rowRef} data-n=${n} data-pid=${id} data-w=${lazy} onWheel=${wheel}>
    ${full.current && actions && html`<div class="ractions" aria-hidden=${off ? 'false' : 'true'} style=${`--pull:${off ? 1 : 0}`}>
      ${/* Kyle (Dec 27, "Maybe this defaults to prospect watch?"): on the Prospects board, Prospect Watch takes Avoid's spot. */ ''}
      ${actions.watch ? html`<button class=${cx('ra watch', S.inList(s, 'prospects', id) && 'on')} onClick=${act(actions.watch)} aria-label="Prospect Watch"><${Icon} n="binoculars" s=${26} /></button>`
        : html`<button class=${cx('ra', S.inList(s, 'avoid', id) && 'on avd')} onClick=${actMark(actions.avoid, 'avoid')} aria-label="Avoid"><${Icon} n="avoid" s=${32} /></button>`}
      <button class=${cx('ra', S.inList(s, 'target', id) && 'on tgt')} onClick=${actMark(actions.target, 'target')} aria-label="Target"><${Icon} n="target" s=${32} /></button>
      <button class="ra add" onClick=${act(actions.add)} aria-label="Add to list"><${Icon} n="plusc" s=${32} /></button>
    </div>`}
    <div class=${cx('rmain', held && 'held')} style=${{ transform: `translateX(${off}px)` }} onClick=${click}>
      <div class=${cx('lp', !c && 'full')} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
        ${full.current && html`${lead}
        <span class="rk">${rank}</span>
        ${((ROW_PHOTOS && !rowsFull(s)) || photo || pic) && html`<${Thumb} p=${p} size=${photo ? 64 : pic || 60} />`}
        <span class="who"><b><span class="nmt" ref=${!photo && !pic ? fitName : null}>${ROW_PHOTOS && !rowsFull(s) && !photo && !pic ? `${p.first[0]}. ${p.last}` : html`<${MorphName} p=${p} />`}</span>${!pic && marks()}</b>${pic ? html`<span class="tmline"><${Meta} p=${p} tag=${tag} />${marks()}</span>` : html`<${Meta} p=${p} tag=${tag} />`}</span>
        ${!c && one && html`<${OneStat} one=${one} onSwipe=${onOne} />`}
        ${!c && trailing}`}
      </div>
      ${c && full.current && html`<${StatCells} s=${s} p=${p} c=${c} />`}
    </div>
  </div>`;
}

// Best first: highest for counting stats, lowest for ERA/WHIP/BB9, youngest for Age. Players without the stat
// (the other group on Overall) follow in ranking order.
// Photo view in order: each group by its own stat, mixed boards merged by percentile (the best hitter and the best pitcher both lead).
export function sortByPct(ids, keyOf) {
  const pct = {};
  for (const g of ['hitters', 'pitchers']) {
    const k = keyOf(g), gi = ids.filter(id => BY_ID[id].group === g);
    sortByStat(gi, { group: g, key: k }).forEach((id, i, a) => { pct[id] = isNaN(parseFloat(BY_ID[id].s[k])) ? 2 : i / Math.max(1, a.length - 1); });
  }
  return ids.map((id, i) => [id, pct[id] ?? 2, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
}
export function sortByStat(ids, { group, key }) {
  const low = key === 'age' || ((SPORTS.baseball.groups[group] || {}).lowerBetter || []).includes(key);
  const val = id => { const p = BY_ID[id]; if (group !== 'all' && p.group !== group) return null; const v = parseFloat(p.s[key]); return isNaN(v) ? null : v; };
  const has = ids.filter(id => val(id) != null), rest = ids.filter(id => val(id) == null);
  return [...has.map((id, i) => [id, val(id), i]).sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map(x => x[0]), ...rest];
}

export function rowActions(s, set, ui, watch) {   // watch: the Prospects board, where Prospect Watch takes Avoid's spot
  return {
    ...(watch ? { watch: id => { const on = !S.inList(s, 'prospects', id); set(S.toggleInList(s, 'prospects', [id], on)); ui.toast(on ? `${BY_ID[id].last} added to Prospect Watch` : `${BY_ID[id].last} removed from Prospect Watch`, on ? 'green' : ''); } } : {}),
    avoid: id => { const on = !S.inList(s, 'avoid', id); set(S.toggleInList(s, 'avoid', [id], on)); ui.toast(on ? `${BY_ID[id].last} added to Avoid` : `${BY_ID[id].last} removed from Avoid`, on ? 'red' : ''); },
    target: id => { const on = !S.inList(s, 'target', id); set(S.toggleInList(s, 'target', [id], on)); ui.toast(on ? `${BY_ID[id].last} added to Target` : `${BY_ID[id].last} removed from Target`, on ? 'green' : ''); },
    add: id => ui.sheet({ type: 'addto', ids: [id] })
  };
}

// Kyle (Dec 19): the stat order is yours to edit, hidden categories included. s.statOrder[g] = keys in order;
// stats it doesn't name yet keep their default place at the end.
export const statKeys = (s, g) => { const all = SPORTS.baseball.groups[g].stats.map(x => x[1]), o = ((s.statOrder || {})[g] || []).filter(k => all.includes(k));
  return [...o, ...all.filter(k => !o.includes(k))]; };
export { FONT_REV };
