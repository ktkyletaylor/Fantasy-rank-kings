// Moving things by hand: reorder grips, press and hold to lift, pull down, pull two rows apart, swipe a tier, edge back.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { ms, motion, cb } from '../motion.js';
import { liveRanks, releaseRanks, dragArrow, landArrow, tierTab } from '../moments.js';
import { cx, haptic, TIERDRAG } from './shared.js';

// ---------------------------------------------------------------- drag to reorder

export function useReorder(count, onCommit, live) {   // live: rank numbers follow the drag (moments.js liveRanks)
  const [st, setSt] = useState(null);
  const refs = useRef([]);
  const start = (e, idx) => {
    e.preventDefault();
    const rects = refs.current.slice(0, count).map(el => el && el.isConnected ? el.getBoundingClientRect() : null);
    const r = rects[idx]; if (!r) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSt({ idx, y0: e.clientY, dy: 0, target: idx, rects, h: r.height, ranks: liveRanks(refs.current.slice(0, count), idx, live), tab: tierTab(refs.current.slice(0, count), idx) });
  };
  const move = e => {
    if (!st) return;
    const dy = e.clientY - st.y0;
    const r = st.rects[st.idx], mid = r.top + r.height / 2 + dy;
    let target = 0;
    st.rects.forEach((q, k) => { if (k !== st.idx && q && q.top + q.height / 2 < mid) target++; });
    if (target !== st.target) st.ranks(target);
    if (target !== st.target && st.tab.pass(target)) { haptic(20); setTimeout(() => haptic(14), 60); }   // Kyle (Dec 23): entering a tier shows its name on the row
    setSt({ ...st, dy, target });
  };
  const end = () => { if (!st) return; const { idx, target, ranks, tab } = st, row = refs.current[idx], tbl = row && row.closest('.rtable'), pid = row && row.dataset.pid; setSt(null); if (idx !== target) onCommit(idx, target); requestAnimationFrame(() => { releaseRanks(); const now = (pid && tbl && tbl.querySelector(`.prow[data-pid="${pid}"]`)) || row; dragArrow(now, ranks.delta(), true); landArrow(now, ranks.delta()); tab.drop(now); }); };
  const styleFor = k => {
    if (!st) return '';
    if (k === st.idx) return `transform:translateY(${st.dy}px);z-index:5`;
    if (st.idx < k && k <= st.target) return `transform:translateY(${-st.h}px)`;
    if (st.target <= k && k < st.idx) return `transform:translateY(${st.h}px)`;
    return '';
  };
  const handle = k => html`<button class="grip" aria-label="Drag to reorder" onPointerDown=${e => start(e, k)}
    onPointerMove=${move} onPointerUp=${end} onPointerCancel=${end}><${Icon} n="grip" s=${20} w=${3} /></button>`;
  return { refs, styleFor, handle, dragging: st ? st.idx : -1 };
}

// Kyle: pull down at the top of a board to open the positions menu. It must not fire when a fling
// just reaches the top: the list has to sit still at the top for a moment before a pull can start.
// The pull resists more the further it goes, ticks (haptic) once it is far enough, and releasing
// past that point opens the menu. Pulling back above it cancels.
// 3D baseball seam (Kyle, Dec 22): the seam is a real curve on a sphere, turned each frame and projected,
// so stitches travel around the ball and foreshorten toward its edge.
const SEAM3 = (() => { const a = 0.7, b = 0.3, out = [];
  for (let i = 0; i < 120; i++) { const t = i / 120 * Math.PI * 2; let x = a * Math.cos(t) + b * Math.cos(3 * t), y = a * Math.sin(t) - b * Math.sin(3 * t), z = 2 * Math.sqrt(a * b) * Math.sin(2 * t); const l = Math.hypot(x, y, z); out.push([x / l, y / l, z / l]); }
  return out; })();
function seamPaths(deg) {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const t1 = 0.5, c1 = Math.cos(t1), s1 = Math.sin(t1), t2 = 0.9, c2 = Math.cos(t2), s2 = Math.sin(t2);   // fixed tilt: three-quarter view
  const P = SEAM3.map(([x, y, z]) => { let X = x * c2 - z * s2, Z = x * s2 + z * c2, Y = y;   // about y
    let Y2 = Y * c1 - Z * s1, Z2 = Y * s1 + Z * c1; Y = Y2; Z = Z2;   // about x (tilt)
    Y2 = Y * c - Z * s; Z2 = Y * s + Z * c;   // spin about x: rolls toward you
    return [X, Y2, Z2]; });
  const sx = p => (12 + 9.8 * p[0]).toFixed(2), sy = p => (12 - 9.8 * p[1]).toFixed(2), n = P.length;
  let seam = '', ticks = '', pen = false;
  for (let i = 0; i <= n; i++) { const p = P[i % n]; if (p[2] > 0.06) { seam += (pen ? 'L' : 'M') + sx(p) + ' ' + sy(p); pen = true; } else pen = false; }
  for (let i = 0; i < n; i += 3) { const p = P[i]; if (p[2] < 0.2) continue;
    const a = P[(i + 1) % n], b = P[(i - 1 + n) % n], tx = a[0] - b[0], ty = a[1] - b[1], tz = a[2] - b[2];
    let dx = p[1] * tz - p[2] * ty, dy = p[2] * tx - p[0] * tz, dz = p[0] * ty - p[1] * tx; const l = Math.hypot(dx, dy, dz) || 1, k = 0.13 / l;
    dx *= k; dy *= k; dz *= k;
    ticks += 'M' + sx([p[0] - dx, p[1] - dy]) + ' ' + sy([0, p[1] - dy]) + 'L' + sx([p[0] + dx, p[1] + dy]) + ' ' + sy([0, p[1] + dy]); }
  return [seam, ticks];
}
export const SEAM0 = seamPaths(0);

export function usePullDown(ref, onPull, enabled = true) {
  const onPullRef = useRef(onPull); onPullRef.current = onPull;
  useEffect(() => {
    const el = ref.current; if (!el || !enabled) return;
    const host = el.parentElement, MAX = 140, GO = 92, SETTLE = 220;
    let y0 = null, x0 = 0, d = 0, live = false, armed = false, raf = 0, want = 0, lastScroll = 0, ext = 0;   // ext: iOS's own rubber band (negative scrollTop)
    // Kyle (Dec 21): pinball launch. One frame loop drives the ball: it sits in the centre of the blue gap, spins
    // faster the further you pull (and keeps spinning while you hold), swells and throbs once armed, and on release
    // shoots straight up with a stretch while the list kicks back like a plunger.
    const ballEl = host.querySelector(':scope > .pullhint.ball .pbroll'), ballSvg = ballEl && ballEl.firstElementChild, seamEl = ballSvg && ballSvg.querySelector('.pbsm'), tickEl = ballSvg && ballSvg.querySelector('.pbtk');
    let bm = null, by = 0, bv = 0, ang = 0, spd = 0, sc = 1, bt = 0, braf = 0;
    const bdraw = () => {
      const st = bm === 'launch' ? 1 + Math.min(0.6, -bv * 0.25) : 1;
      ballEl.style.transform = `translate3d(0,${(by - 8.5).toFixed(2)}px,0) scale(${(sc / Math.sqrt(st)).toFixed(3)},${(sc * st).toFixed(3)})`;
      if (seamEl && tickEl) { const [a, b] = seamPaths(ang); seamEl.setAttribute('d', a); tickEl.setAttribute('d', b); }   // Kyle (Dec 22): the seams roll around the ball
    };
    const btick = t => {
      const dt = Math.min(40, bt ? t - bt : 16); bt = t; braf = 0;
      if (bm === 'pull') {
        const k = Math.min(1, d / MAX), want = 1.5 + 30 * k * k + (armed ? 8 : 0);   // degrees per 16ms
        spd += (want - spd) * Math.min(1, dt / 90); by += ((d + ext) / 2 - by) * Math.min(1, dt / 40);   // centred in the whole blue gap
        const sw = 1 + 0.3 * Math.min(1, d / GO); sc += (sw * (armed ? 1 + 0.05 * Math.sin(t / 55) : 1) - sc) * Math.min(1, dt / 60);
      } else if (bm === 'launch') {
        bv -= 0.006 * dt; by += bv * dt; spd += 1.2 * dt / 16;   // accelerates up and spins harder
        if (by < -60) { bm = null; }
      } else if (bm === 'back') {
        by += (0 - by) * Math.min(1, dt / 70); spd *= 0.9; sc += (1 - sc) * Math.min(1, dt / 70);
        if (by < 0.5) { bm = null; by = 0; }
      }
      ang = (ang + spd * dt / 16) % 360; bdraw();
      if (bm) braf = requestAnimationFrame(btick); else { bt = 0; spd = 0; sc = 1; by = 0; ballEl.style.transform = ''; ballSvg.style.transform = ''; }
    };
    const ball = m => { if (!ballEl) return; bm = m; if (!braf) { bt = 0; braf = requestAnimationFrame(btick); } };
    const spin = on => { if (on && bm !== 'pull') ball('pull'); };
    const onScroll = () => { lastScroll = performance.now();
      // Kyle (Dec 22, iPhone): on a hard pull iOS rubber-bands the list too, on top of our own offset. The list's own blue
      // (.rtable::before, above its first row) fills that gap; here the ball follows it so it stays centred in all the blue.
      if (!ballEl) return; el.classList.toggle('attop', el.scrollTop <= 0);   // at the top, iOS's own bounce is off (CSS), so our pull owns the gesture
      const e2 = Math.max(0, -el.scrollTop); if (e2 === ext) return; ext = e2;
      if (ext > 0) spin(true); else if (!live && !d && bm === 'pull') ball('back'); };
    const paint = v => {
      d = v; el.style.transform = v ? `translateY(${v}px)` : '';
      host.style.setProperty('--pull', String(Math.min(1, v / GO))); host.style.setProperty('--pullv', String(v));
      host.classList.toggle('pullready', v >= GO);
    };
    const queue = v => { want = v; if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(want); }); };
    const resist = dy => MAX * (1 - Math.exp(-dy / 190));          // rubber band: 100px of finger ≈ 58px, 200px ≈ 92px
    const start = e => {
      // Only from rest at the top: no scroll in the last SETTLE ms (a fling that just landed doesn't count).
      if (el.scrollTop > 0 || e.touches.length !== 1 || performance.now() - lastScroll < SETTLE) { y0 = null; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; live = false; armed = false;
    };
    const move = e => {
      if (y0 == null) return;
      if (e.touches.length > 1 || TIERDRAG.on) { y0 = null; settle(); return; }
      const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (!live) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || el.scrollTop > 0) { if (Math.abs(dx) + Math.abs(dy) > 8) y0 = null; return; }
        if (dy < 12) return;                                         // a little dead zone before the list follows
        live = true; y0 += 12; el.style.transition = 'none'; cancelAnimationFrame(fraf); fraf = 0;
      }
      e.cancelable && e.preventDefault();
      const v = resist(Math.max(0, e.touches[0].clientY - y0));
      if (!armed && v >= GO) { armed = true; haptic(); host.classList.add('pulltick'); setTimeout(() => host.classList.remove('pulltick'), 260); }
      else if (armed && v < GO - 10) armed = false;
      spin(true); queue(v);
    };
    // Kyle (Dec 21): the blue must never overlap the list. While the list eases back, the blue's height is read from
    // the list's live offset every frame, so the two can't drift apart (on a fast pull they used different curves).
    let fraf = 0;
    const follow = until => { cancelAnimationFrame(fraf); const f = () => { const y = new DOMMatrix(getComputedStyle(el).transform).m42 || 0;
      host.style.setProperty('--pullv', String(Math.max(0, y))); fraf = performance.now() < until ? requestAnimationFrame(f) : 0; if (!fraf) host.style.setProperty('--pullv', '0'); }; fraf = requestAnimationFrame(f); };
    const settle = () => { if (bm === 'pull') ball('back'); host.classList.add('pullback'); setTimeout(() => host.classList.remove('pullback'), ms('slow') + 40); cancelAnimationFrame(raf); raf = 0; el.style.transition = `transform ${ms('base')}ms ${cb(motion().enter)}`; const from = d; paint(0); if (from) { host.style.setProperty('--pullv', String(from)); follow(performance.now() + ms('slow') + 80); } live = false; armed = false; };
    const end = () => {
      if (y0 == null) return; y0 = null;
      const fire = live && armed;
      if (fire) { bv = -(0.35 + 0.45 * Math.min(1, (d - GO) / (MAX - GO))); ball('launch'); }   // a longer pull launches faster
      settle();
      if (fire) el.style.transition = `transform ${ms('slow')}ms cubic-bezier(.3,1.6,.6,1)`;   // plunger kick: the list springs back past its rest
      // Kyle (Dec 20): open the sheet once the list has eased back, so it slides in at the same pace as a tap on the title.
      if (fire) setTimeout(() => requestAnimationFrame(() => onPullRef.current()), ms('fast'));
    };
    el.addEventListener('scroll', onScroll, { passive: true }); if (ballEl) el.classList.toggle('attop', el.scrollTop <= 0);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    const tip = host.querySelector(':scope > .pulltip');   // the teaching bar can be pulled too
    if (tip) { tip.addEventListener('touchstart', start, { passive: true }); tip.addEventListener('touchmove', move, { passive: false }); tip.addEventListener('touchend', end); tip.addEventListener('touchcancel', end); }
    return () => { if (tip) { tip.removeEventListener('touchstart', start); tip.removeEventListener('touchmove', move); tip.removeEventListener('touchend', end); tip.removeEventListener('touchcancel', end); }
      el.removeEventListener('scroll', onScroll); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); cancelAnimationFrame(raf); cancelAnimationFrame(braf); cancelAnimationFrame(fraf); paint(0); };
  }, [enabled]);
}

// Pull two players apart to open a new tier between them (Figma "List Header /
// Trigger Animation"). Touch: two fingers spreading vertically. Trackpad: pinch
// out over the gap. The seam follows the fingers (0-48px), folding from a grey
// top flap and a blue bottom flap; past 36px it snaps open into the blue
// "Typing" header, otherwise it folds shut again.
const SEAM = 48, SEAM_GO = 36;
export function useTierSpread(ref, enabled, onOpen, onLand) {
  const [seam, setSeam] = useState(null);           // { n, h, phase: 'pull' | 'name' | 'shut' }
  const sr = useRef(null); sr.current = seam;
  const cbRef = useRef(onOpen); cbRef.current = onOpen; const landRef = useRef(onLand); landRef.current = onLand;
  useEffect(() => {
    const el = ref.current; if (!el || !enabled) return;
    const boundaryAt = y => {
      const rows = [...el.querySelectorAll('.prow[data-n]')];
      for (const r of rows) { const b = r.getBoundingClientRect(); if (b.top + b.height / 2 > y) return +r.dataset.n; }
      return rows.length ? +rows[rows.length - 1].dataset.n + 1 : 0;
    };
    let g = null;
    const release = () => {
      if (!g) return; const h = g.h; g = null;
      const cur = sr.current; if (!cur || cur.phase !== 'pull') return;
      if (h >= SEAM_GO) { haptic(); if (landRef.current) landRef.current(cur.n, Math.min(SEAM, h)); else { setSeam({ ...cur, h: SEAM, phase: 'name' }); cbRef.current && cbRef.current(cur.n); } }
      else { setSeam({ ...cur, h: 0, phase: 'shut' }); setTimeout(() => setSeam(x => x && x.phase === 'shut' ? null : x), ms('base')); }
    };
    const start = e => {
      if (e.touches.length !== 2 || TIERDRAG.on || (sr.current && sr.current.phase === 'name')) return;
      const [a, b] = e.touches, d0 = Math.abs(a.clientY - b.clientY);
      g = { d0, n: boundaryAt((a.clientY + b.clientY) / 2), h: 0 };
      setSeam({ n: g.n, h: 0, phase: 'pull' });
    };
    const move = e => {
      if (!g || e.touches.length !== 2) return;
      e.cancelable && e.preventDefault();
      const [a, b] = e.touches;
      g.h = Math.max(0, Math.min(SEAM + 12, Math.abs(a.clientY - b.clientY) - g.d0));
      setSeam(x => x && { ...x, h: Math.min(SEAM, g.h), phase: 'pull' });
    };
    const end = e => { if (g && e.touches.length < 2) release(); };
    let idle = 0;
    const wheel = e => {                               // macOS trackpad pinch arrives as ctrl+wheel; pinching out = negative deltaY
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (sr.current && sr.current.phase === 'name') return;
      if (!g) { g = { n: boundaryAt(e.clientY), h: 0 }; setSeam({ n: g.n, h: 0, phase: 'pull' }); }
      g.h = Math.max(0, Math.min(SEAM + 12, g.h - e.deltaY * 2));
      setSeam(x => x && { ...x, h: Math.min(SEAM, g.h), phase: 'pull' });
      clearTimeout(idle); idle = setTimeout(release, 180);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); el.removeEventListener('wheel', wheel); clearTimeout(idle); };
  }, [enabled]);
  return [seam, setSeam];
}
// Kyle (Dec 23): dragging past the screen's edge. The list starts scrolling gently near the edge and speeds up the
// closer the finger gets to it (or past it), timed by the clock so it's the same speed on every phone.
const EDGE_Z = 84;
const edgeSpeed = (y, b) => {                            // px per ms, negative = up
  const d = y < b.top + EDGE_Z ? y - (b.top + EDGE_Z) : y > b.bottom - EDGE_Z ? y - (b.bottom - EDGE_Z) : 0;
  if (!d) return 0;
  const t = Math.min(1, Math.abs(d) / EDGE_Z);
  return Math.sign(d) * (0.05 + 0.5 * t * t);           // Kyle (Dec 24, "waaay to fast"): ~1px a frame at the zone's start, ~9 at the very edge, slow enough to read names
};
function edgeScroller(scr, getY, after) {               // returns stop()
  let raf = 0, prev = 0, acc = 0;
  const tick = now => {
    const dt = prev ? Math.min(48, now - prev) : 16; prev = now;
    const r = scr.getBoundingClientRect(), tb = document.querySelector('.tabbar'), tr = tb && tb.getBoundingClientRect();
    const v = edgeSpeed(getY(), { top: r.top, bottom: tr && tr.height && tr.top < innerHeight && tr.top > r.top ? Math.min(r.bottom, tr.top) : r.bottom });   // the list runs under the tab bar
    if (v) { acc += v * dt; const whole = Math.trunc(acc); if (whole) { acc -= whole; const s0 = scr.scrollTop; scr.scrollTop = s0 + whole; if (scr.scrollTop !== s0) after(); } }
    else acc = 0;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
// Kyle (Dec 23): hold the player with one thumb and scroll the list with another finger. The list is blocked from
// scrolling natively while something is lifted, so the second finger scrolls it by hand, with a glide after a flick.
// Lifting that finger never drops the player.
function secondFinger(scr, after) {                     // returns stop()
  let id = null, y = 0, t = 0, v = 0, raf = 0;
  const scroll = d => { const s0 = scr.scrollTop; scr.scrollTop = s0 + d; if (scr.scrollTop !== s0) after(); return scr.scrollTop !== s0; };
  const down = e => {
    if (e.touches.length < 2 || id !== null) return;
    const tc = e.changedTouches[e.changedTouches.length - 1];
    id = tc.identifier; y = tc.clientY; t = performance.now(); v = 0; cancelAnimationFrame(raf);
  };
  const move = e => {
    if (id === null) return;
    if (e.cancelable) e.preventDefault();                // the page itself must not pan or pinch under two fingers
    const tc = [...e.touches].find(x => x.identifier === id); if (!tc) return;
    const now = performance.now(), dy = tc.clientY - y, dt = Math.max(1, now - t);
    scroll(-dy); v = 0.7 * (-dy / dt) + 0.3 * v; y = tc.clientY; t = now;
  };
  const up = e => {
    if (id === null || ![...e.changedTouches].some(x => x.identifier === id)) return;
    id = null;
    if (performance.now() - t > 90 || Math.abs(v) < 0.1) return;
    let vv = Math.max(-1.6, Math.min(1.6, v)), last = performance.now();   // a flick glides at most ~500px
    const step = now => { const dt = Math.min(48, now - last); last = now; vv *= Math.exp(-dt / 325);
      if (Math.abs(vv) < 0.02 || !scroll(vv * dt)) return; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const o = { capture: true, passive: true }, om = { capture: true, passive: false };
  addEventListener('touchstart', down, o); addEventListener('touchmove', move, om); addEventListener('touchend', up, o); addEventListener('touchcancel', up, o);
  return () => { cancelAnimationFrame(raf); removeEventListener('touchstart', down, o); removeEventListener('touchmove', move, om); removeEventListener('touchend', up, o); removeEventListener('touchcancel', up, o); };
}
export function holdTierDrag(e, table, n0, onDrop) {
  if (e.button > 0 || !table || TIERDRAG.on) return;
  const el = e.currentTarget.closest('.tier'); if (!el) return;
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, dy: 0 };
  let rows = [], H = 0, top0 = 0, sc0 = 0, stops = [], lastY = e.clientY, n = n0;
  const block = ev => { if (st.on && ev.cancelable) ev.preventDefault(); };
  const place = () => {
    const dy = lastY - st.y + (table.scrollTop - sc0);
    el.style.transform = `translateY(${dy}px)`;
    const mid = top0 + H / 2 + dy;
    n = rows.filter(r => r.mid < mid).length;
    for (const r of rows) {
      const shift = r.n >= n && r.n < n0 ? H : r.n >= n0 && r.n < n ? -H : 0;
      r.el.style.transform = shift ? `translateY(${shift}px)` : '';
    }
  };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    H = el.offsetHeight; top0 = el.offsetTop; sc0 = table.scrollTop;
    rows = [...table.querySelectorAll('.prow[data-n]')].map(r => ({ el: r, n: +r.dataset.n, mid: r.offsetTop + r.offsetHeight / 2 })).sort((a, b) => a.n - b.n);
    rows.forEach(r => { r.el.style.transition = `transform var(--m-fast) var(--e-move)`; });
    el.classList.add('lifted'); el.style.transition = 'none';
    stops = [edgeScroller(table, () => lastY, place), secondFinger(table, place)];
  };
  const timer = setTimeout(start, 350);
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 8) end(null); return; }
    lastY = ev.clientY; place();
  };
  const end = ev => {
    if (ev && ev.pointerId !== st.id) return;            // a second finger lifting never drops it
    clearTimeout(timer); stops.forEach(f => f());
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    table.removeEventListener('touchmove', block);
    if (!st.on) return;
    const before = el.getBoundingClientRect().top;
    rows.forEach(r => { r.el.style.transition = 'none'; r.el.style.transform = ''; });
    el.classList.remove('lifted'); el.style.transform = '';
    const key = onDrop(n);
    setTimeout(() => { TIERDRAG.on = false; }, 0);
    requestAnimationFrame(() => {                       // settle: slide from where it was dropped into its slot
      rows.forEach(r => { r.el.style.transition = ''; });
      const ne = key ? table.querySelector(`.tier[data-key="${CSS.escape(key)}"]`) : el; if (!ne) return;
      const d = before - ne.getBoundingClientRect().top; if (Math.abs(d) < 1) return;
      ne.style.transition = 'none'; ne.style.transform = `translateY(${d}px)`; ne.offsetHeight;
      ne.style.transition = `transform var(--m-base) var(--e-move)`; ne.style.transform = '';
      setTimeout(() => { ne.style.transition = ''; }, ms('base') + 30);
    });
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  table.addEventListener('touchmove', block, { passive: false });
}

// Kyle: press and hold a player (or a tier) to lift it with a deeper shadow and drop it somewhere else in the
// rankings. Works on every row and tier header in the table (each carries data-k, its place in the list).
// onDrop(from, to) commits the move and returns the moved item's data-key so it can settle into its slot.
const LIFT = 1.03;
export function holdLift(e, table, onDrop, range, live) {   // range(from) = [lo, hi]: optional, keeps the drop inside a section
  if (e.button > 0 || !table || TIERDRAG.on) return;
  const el = e.currentTarget; const from = +el.dataset.k;
  const scr = table.classList.contains('sub') ? table.parentElement : table;   // Compare list sections: the page scrolls, not the section
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  let lastOT = null, items = [], H = 0, top0 = 0, sc0 = 0, stops = [], lastY = e.clientY, to = from, tickAt = from, ranks = null, tab = null;
  const block = ev => { if (st.on && ev.cancelable) ev.preventDefault(); };
  const place = () => {
    const dy = lastY - st.y + (scr.scrollTop - sc0);
    // rows above that fill in late (content-visibility) can shift this row's own slot: follow the thumb, not the slot
    const ot = el.offsetTop;
    el.style.transform = `translateY(${dy - (ot - top0)}px) scale(${LIFT})`;
    // when rows fill in late the whole list's layout shifts: measure the other rows again so the drop spot matches what you see
    if (ot !== lastOT) { lastOT = ot; items.forEach(r => { r.mid = r.el.offsetTop + r.el.offsetHeight / 2; }); }
    const mid = ot + H / 2 + dy - (ot - top0);
    to = items.filter(r => r.k !== from && r.mid < mid).length;
    if (range) { const [lo, hi] = range(from); to = Math.max(lo, Math.min(hi, to)); }
    if (to !== tickAt) {                                 // Kyle (Dec 22): a tick as you pass each player
      // Kyle (Dec 23): entering a tier is a bigger moment: the row shows the tier's name and the tap is a firm double
      const tier = tab.pass(to);
      ranks(to);
      tickAt = to; haptic(tier ? 20 : 6); if (tier) setTimeout(() => haptic(14), 60);
    }
    for (const r of items) {
      if (r.k === from) continue;
      const shift = from < r.k && r.k <= to ? -H : to <= r.k && r.k < from ? H : 0;
      r.el.style.transform = shift ? `translateY(${shift}px)` : '';
    }
  };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    H = el.offsetHeight; top0 = el.offsetTop; sc0 = scr.scrollTop;
    items = [...table.querySelectorAll(':scope > [data-k]')].map(r => ({ el: r, k: +r.dataset.k, mid: r.offsetTop + r.offsetHeight / 2 })).sort((a, b) => a.k - b.k);
    ranks = liveRanks(items.map(r => r.el), items.findIndex(r => r.el === el), live);
    tab = tierTab(items.map(r => r.el), items.findIndex(r => r.el === el));
    items.forEach(r => { if (r.el !== el) r.el.style.transition = `transform var(--m-fast) var(--e-move)`; });
    el.style.transition = 'transform var(--m-fast) var(--e-move), box-shadow var(--m-fast) var(--e-move)';
    el.style.transform = `scale(${LIFT})`; el.classList.add('lifting');
    setTimeout(() => { if (st.on) el.style.transition = 'none'; }, ms('fast'));
    const onScr = () => place();                         // the browser can shift the scroll itself (rows above filling in): keep him under the thumb
    scr.addEventListener('scroll', onScr, { passive: true });
    stops = [edgeScroller(scr, () => lastY, place), secondFinger(scr, place), () => scr.removeEventListener('scroll', onScr)];
  };
  // Kyle (Dec 22): the row starts rising while you hold (grows a little, shadow deepens), so the lift isn't on/off.
  // It waits a moment first so a tap or a scroll never makes it wobble, and eases back if you let go early.
  const pre = setTimeout(() => { el.style.transition = 'transform 270ms var(--e-move), box-shadow 270ms var(--e-move)'; el.classList.add('pressing'); }, 110);
  const timer = setTimeout(start, 380);
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 8) end(null); return; }
    lastY = ev.clientY; place();
  };
  const end = ev => {
    if (ev && ev.pointerId !== st.id) return;            // a second finger lifting never drops it
    clearTimeout(timer); clearTimeout(pre); stops.forEach(f => f());
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    table.removeEventListener('touchmove', block);
    if (!st.on) {
      if (el.classList.contains('pressing')) { el.style.transition = 'transform var(--m-fast) var(--e-move), box-shadow var(--m-fast) var(--e-move)'; el.classList.remove('pressing'); setTimeout(() => { if (!el.classList.contains('pressing')) el.style.transition = ''; }, ms('fast') + 30); }
      return;
    }
    TIERDRAG.until = performance.now() + 400;            // swallow the click that follows the release
    const rb = el.getBoundingClientRect(), before = rb.top + (rb.height - H) / 2;
    items.forEach(r => { r.el.style.transition = 'none'; r.el.style.transform = ''; });
    el.classList.remove('lifting', 'pressing');
    const key = from !== to ? onDrop(from, to) : el.dataset.key;
    setTimeout(() => { TIERDRAG.on = false; }, 0);
    requestAnimationFrame(() => {
      releaseRanks();
      items.forEach(r => { r.el.style.transition = ''; });
      const ne = (key && table.querySelector(`[data-key="${CSS.escape(key)}"]`)) || el;
      tab.drop(ne); dragArrow(ne, ranks.delta(), true);
      const d = before - ne.getBoundingClientRect().top;
      // Kyle (Dec 22): drop = a slam. It drops fast into its slot (speeding up), lands slightly squashed with a
      // thud, the rows beside it jolt, then it settles back to size.
      const SLAM = 150, SETTLE = 220;
      ne.style.transition = 'none'; ne.style.transform = `translateY(${d}px) scale(${LIFT})`; ne.classList.add('lifting'); ne.offsetHeight;
      ne.style.transition = `transform ${SLAM}ms cubic-bezier(.55,0,.9,.5), box-shadow ${SLAM}ms cubic-bezier(.55,0,.9,.5)`;
      ne.style.transform = 'scale(.985)'; ne.classList.remove('lifting');
      setTimeout(() => {
        haptic(24); setTimeout(() => haptic(12), 70);    // the thud (two quick ticks on iPhone)
        landArrow(ne, ranks.delta());
        const prev = ne.previousElementSibling, next = ne.nextElementSibling;
        const jolt = (r, y) => { if (!r || !r.classList.contains('prow')) return; r.style.transition = 'transform 70ms ease-out'; r.style.transform = `translateY(${y}px)`;
          setTimeout(() => { r.style.transition = 'transform 180ms cubic-bezier(.2,.8,.3,1)'; r.style.transform = ''; setTimeout(() => { r.style.transition = ''; }, 200); }, 70); };
        jolt(prev, -2); jolt(next, 2);
        ne.style.transition = `transform ${SETTLE}ms cubic-bezier(.2,.8,.3,1)`; ne.style.transform = '';
        setTimeout(() => { ne.style.transition = ''; }, SETTLE + 30);
      }, SLAM);
    });
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  table.addEventListener('touchmove', block, { passive: false });
}

// iOS only opens the keyboard for a focus() made inside the tap itself. A tap that shows a name field a moment later
// focuses this hidden stand-in right away, then the real field takes the focus over (the keyboard stays up).
const KBD = { px: null };
function kbdHold() {
  kbdDrop(); const px = document.createElement('input');
  px.setAttribute('aria-hidden', 'true'); px.tabIndex = -1;
  px.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
  document.body.appendChild(px); try { px.focus({ preventScroll: true }); } catch (e) { } KBD.px = px;
}
function kbdDrop() { if (KBD.px) { KBD.px.remove(); KBD.px = null; } }
function kbdTake(el) { if (!el) return; el.focus({ preventScroll: true }); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { } kbdDrop(); }

// Kyle (Dec 22): swipe a tier header left, like an iPhone list row. A short swipe uncovers a red Remove to tap;
// a long one removes the tier on release. el = the .tier; open = { key, el } of the tier that is open now.
const TIER_OPEN = 88;
export function tierSwipe(e, key, open, setOpen, onRemove) {
  if (e.button > 0 || TIERDRAG.on) return;
  const el = e.currentTarget, face = el.querySelector(':scope>.tface'), del = el.querySelector(':scope>.tdel'); if (!face || !del) return;
  const W = el.offsetWidth, base = open.current && open.current.el === el ? -TIER_OPEN : 0;
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false, dx: base };
  const put = dx => { face.style.transform = dx ? `translateX(${dx}px)` : ''; del.style.width = Math.max(0, -dx) + 'px'; };
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    const dx = ev.clientX - st.x, dy = ev.clientY - st.y;
    if (!st.drag) {
      if (TIERDRAG.on) return stop();
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return stop();
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { st.drag = true; el.classList.add('swiping'); try { el.setPointerCapture(st.id); } catch (_) { } } else return;
    }
    const raw = base + dx; st.dx = raw > 0 ? raw * 0.3 : raw; put(st.dx);
  };
  const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  const up = () => {
    stop(); if (!st.drag) return;
    el.classList.remove('swiping'); TIERDRAG.until = performance.now() + 400;
    if (st.dx < -W * 0.55) { haptic(); onRemove(key, el); return; }
    if (st.dx < -TIER_OPEN / 2) { put(-TIER_OPEN); open.current = { key, el, put }; setOpen(key); }
    else { put(0); if (open.current && open.current.el === el) { open.current = null; setOpen(null); } }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}

export function TierSeam({ seam, suggest, text, onSave, onCancel, onGrip }) {
  const inp = useRef(null), done = useRef(false);
  // The suggestion arrives filled in and selected: keep it with Done, or just start typing to replace it.
  // Kyle (Dec 21): no raw text selection; the caret sits at the end of the suggested name.
  useEffect(() => { const el = inp.current; if (seam.phase === 'name' && el) kbdTake(el); }, [seam.phase]);
  if (seam.phase === 'name') {
    const save = () => { if (done.current || !inp.current || TIERDRAG.on) return; done.current = true; onSave(inp.current.value.trim() || suggest); };
    return html`<div class="tier typing" role="group" aria-label="New tier">
      <input ref=${inp} class="tiername" value=${text.current ?? suggest} onInput=${e => { text.current = e.target.value; }} placeholder="Tier name…" aria-label="Tier name" enterkeyhint="done"
        onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { done.current = true; onCancel(); } }} onBlur=${e => { if (!e.relatedTarget || !e.relatedTarget.closest('.typing')) save(); }} />
      <button class="ibtn" aria-label="Discard tier" onMouseDown=${e => e.preventDefault()} onPointerDown=${() => { done.current = true; }} onClick=${onCancel}><${Icon} n="trash" s=${32} /></button>
      <span class="tgrip" aria-label="Press and hold to move" onMouseDown=${e => e.preventDefault()} onPointerDown=${onGrip}><${Icon} n="grip" s=${24} /></span>
    </div>`;
  }
  const p = Math.min(1, seam.h / SEAM), k = 8.3 + p * 0.3 - (p > 0.6 ? (p - 0.6) * 7 : 0);
  return html`<div class=${cx('tierseam', seam.phase === 'shut' && 'shut', seam.auto && 'auto', seam.lit && 'lit')} style=${`height:${seam.h}px;--k:${k}px`} aria-hidden="true"><i class="flap top"></i><i class="flap bot"></i></div>`;
}

// Kyle (744272a3): Compare's hero opens into the duel. The duel starts clipped to the hero's box, its cutouts
// sitting where the hero's are, then grows to full screen; leaving shrinks it back into the hero (exit mirrors entry).
function morphBox(el) {
  const hero = document.querySelector('.stage>.screen .chero');
  if (!hero) return null;
  const H = hero.getBoundingClientRect(), E = el.getBoundingClientRect();
  if (H.bottom <= E.top || H.top >= E.bottom) return null;   // hero scrolled away: plain slide instead
  const cut = el.querySelector('.panel.cur .cutout');
  const cb = cut ? Math.min(E.bottom, cut.getBoundingClientRect().bottom) : E.bottom;
  const dy = H.bottom - cb;
  const t = Math.max(0, H.top - dy - E.top), b = Math.max(0, E.bottom - (H.bottom - dy));
  const l = Math.max(0, H.left - E.left), r = Math.max(0, E.right - H.right);
  return { transform: `translateY(${dy}px)`, clipPath: `inset(${t}px ${r}px ${b}px ${l}px)` };
}
const FULL = { transform: 'translateY(0px)', clipPath: 'inset(0px 0px 0px 0px)' };
// Kyle (Dec 21): swipe in from the left edge of a pushed screen (a list etc.) to go back, like iOS.
// The screen follows the finger; let go past a third (or flick) and it slides out, else it eases back.
export function edgeBack(el, ui) {
  if (!el) return;
  el._ui = ui;
  if (el._eb) return;
  el._eb = true;
  let x0 = 0, y0 = 0, t0 = 0, dx = 0, on = 0;   // on: 0 idle, 1 armed (touch began at the edge), 2 dragging
  const ease = () => cb(motion().move);
  el.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || el.classList.contains('leaving')) return;
    const r = el.getBoundingClientRect(), t = e.touches[0];
    if (t.clientX - r.left > 24) return;
    x0 = t.clientX; y0 = t.clientY; t0 = e.timeStamp; dx = 0; on = 1;
    e.stopPropagation();
  }, { capture: true, passive: true });
  el.addEventListener('touchmove', e => {
    if (!on) return;
    const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (on === 1) {
      if (Math.abs(mx) < 6 && Math.abs(my) < 6) return;
      if (mx <= 0 || Math.abs(my) > mx || !e.cancelable) { on = 0; return; }
      on = 2; el.style.animation = 'none';
    }
    e.stopPropagation(); e.preventDefault();
    dx = Math.max(0, mx); el.style.transform = `translateX(${dx}px)`;
  }, { capture: true, passive: false });
  const end = e => {
    if (on !== 2) { on = 0; return; }
    on = 0; e.stopPropagation();
    const w = el.offsetWidth, v = dx / Math.max(1, e.timeStamp - t0), go = dx > w / 3 || v > 0.5;
    const from = `translateX(${dx}px)`, to = go ? 'translateX(100%)' : 'none';
    el.style.transform = to;
    el.animate([{ transform: from }, { transform: to }], { duration: ms('base'), easing: ease() });
    if (go) setTimeout(() => el._ui.pop(), ms('base') - 20);
  };
  el.addEventListener('touchend', end, { capture: true });
  el.addEventListener('touchcancel', end, { capture: true });
}
export function morphRef(el, v) {
  if (!el || !(v.from && v.from.hero)) return;
  if (!el._mIn) {
    el._mIn = true;
    const box = morphBox(el);
    if (!box) { el.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: ms('slow'), easing: cb(motion().enter) }); return; }
    el.animate([box, FULL], { duration: ms('slow'), easing: cb(motion().move) });
  } else if (v.leaving && !el._mOut) {
    el._mOut = true;
    const box = morphBox(el);
    el.animate(box ? [FULL, box] : [{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: ms('base'), easing: cb(motion().exit), fill: 'forwards' });
  }
}
