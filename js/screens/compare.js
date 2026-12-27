// The Compare tab, the duel, its results, and suggested sets.
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { SPORTS, BY_ID } from '../data.js';
import { tipSeen, markTip } from '../tour.js';
import { Presence, ms, motion, cb } from '../motion.js';
import { useRankRoll } from '../moments.js';
import { IMG, nm, posLabel, cx, statLabel, useAdp, PHOTOS, Thumb, Meta, Portrait, Sheet, Header, TextBtn, haptic, clickFeel, TIERDRAG } from './shared.js';
import { RH, applyV, cmpCols, LeadBtn, ColHead, isRate, rateOk, leadersOf, PlayerRow, rowActions } from './table.js';
import { holdLift } from './gestures.js';
import { sstep } from './card.js';
import { springRise } from './tabcascade.js';
import * as S from '../store.js';
import * as E from '../engine.js';

// Kyle (Dec 20): tap a stat on the player card to see what it means.
// Player card stat grid, five per row. Row 1 = the 5x5 roto categories; each row below keeps its stats under the
// category they relate to. Hitters: rates/alternates, hit types, volume and discipline. Pitchers: alternates/ratios, workload, allowed.
// Kyle (Dec 20): the card's stats come in two pages you swipe between, 5x5 row and its related row first, extras on
// page 2, with page dots. Native horizontal scroll-snap, so the card's vertical drag and scroll stay untouched.
// Kyle (Dec 20): Compare in sets. SET_SIZE players in a suggested set, at most SET_MAX in any one set.
const SET_SIZE = 6, SET_MAX = 8;   // about 10-15 calls a set
// Kyle (Dec 27): "rank both high end, mid, and lower. Right now it skews lower". Suggested sets take turns: high, mid, lower,
// then high again. Shares of the pool (your top 200 of the group; with Hide keepers on, kept players are left out first).
const BANDS = [[0, .2], [.2, .5], [.5, 1]];
const suggestPool = (s, g) => S.boardIds(s, g).filter(id => s.filters.keepers || !S.inList(s, 'keepers', id)).slice(0, 200);
const bandOf = (n, at) => Math.max(0, BANDS.findIndex(b => at < Math.round(n * b[1])));
// The turn after the set suggested last, read from where that set's middle player sits now.
function nextBand(s, g, pool) {
  const last = ((s.suggested && s.suggested[g]) || []).filter(id => BY_ID[id]);
  if (!last.length) return 0;
  const all = S.boardIds(s, g), at = new Map(all.map((id, i) => [id, i])), spots = last.map(id => at.get(id) ?? all.length).sort((a, b) => a - b), mid = spots[spots.length >> 1];
  const ahead = pool.filter(id => at.get(id) < mid).length;
  return (bandOf(pool.length, Math.min(ahead, pool.length - 1)) + 1) % BANDS.length;
}
// Players offered since the app opened, oldest first, so a new set is never the one you just passed on.
const OFFERED = new Set();
const offer = ids => ids.forEach(id => { OFFERED.delete(id); OFFERED.add(id); });
// A suggested set: SET_SIZE near neighbours from one part of the board. Players offered or settled lately sit out, and the
// ones seen longest ago come back when that part runs low, so the top never runs dry. Among the sets that fit, it picks at
// random from the better half: further from ADP for their rank, or across a tier line.
export function suggestSet(s, g, adp) {
  const pool = suggestPool(s, g), inCmp = new Set(S.listById(s, 'compare').players), band = BANDS[nextBand(s, g, pool)];
  const part = pool.slice(Math.round(pool.length * band[0]), Math.round(pool.length * band[1])).filter(id => !inCmp.has(id));
  // a short list (few players left with keepers hidden) is used whole
  const from = part.length >= SET_SIZE ? part : pool.filter(id => !inCmp.has(id));
  if (from.length <= SET_SIZE) return from.length < 2 ? [] : from;
  const seen = [...new Set([...[...OFFERED].reverse(), ...(s.settled || [])])].filter(id => from.includes(id)), out = new Set(seen);
  const spot = new Map(pool.map((id, i) => [id, i]));
  let sets = [];
  for (;;) {
    const ids = from.filter(id => !out.has(id));
    sets = ids.slice(0, Math.max(0, ids.length - SET_SIZE + 1)).map((_, i) => ids.slice(i, i + SET_SIZE)).filter(w => !out.size || spot.get(w[SET_SIZE - 1]) - spot.get(w[0]) < SET_SIZE * 2);
    if (sets.length || !out.size) break;
    seen.splice(-SET_SIZE).forEach(id => out.delete(id));
  }
  const tiers = (s.tiers[s.sport] || {})[g] || (s.tiers[s.sport] || {}).overall || [], all = S.boardIds(s, g), lines = new Set(tiers.map(t => all[t[0]]).filter(Boolean));
  const unsure = id => { const o = adp && adp.rows && adp.rows[id], r = S.overallRank(s, id); return o && o.overall ? Math.min(1, Math.abs(o.overall - r) / (r + 10)) : .1; };
  const score = w => w.reduce((a, id) => a + unsure(id), 0) + (w.slice(1).some(id => lines.has(id)) ? .5 : 0);
  const best = sets.map(w => [score(w), w]).sort((a, b) => b[0] - a[0]).slice(0, Math.ceil(sets.length / 2));
  return best[Math.floor(Math.random() * best.length)][1];
}
// Which players in Compare came from a suggestion. Sets from before this was saved count when they are six in a row on the board.
function suggestedIn(s, g, ids) {
  const l = s.suggested && s.suggested[g];
  if (Array.isArray(l)) return ids.filter(id => l.includes(id));
  if (ids.length !== SET_SIZE) return [];
  const b = S.boardIds(s, g), at = b.indexOf(ids[0]);
  return ids.every((id, i) => b[at + i] === id) ? ids : [];
}
// Kyle (Dec 20): the Compare hero starts ranking on a tap or a swipe up (no button over the faces).
const heroSwipe = { y: null, t: 0 };

// ---------------------------------------------------------------- Compare landing

// Kyle: press and hold a player in Compare and it lifts; throw it into the trash circle to take it off the list.
// Kyle (Dec 23): once the player is in the circle, the circle turns into his photo. The row shrinks away behind it (so
// nothing covers it) and a red ring says letting go removes him; pulling back out brings the row and the trash back.
// A flick toward the circle counts too. Anywhere else, the player settles back into its row.
function holdThrow(e, screen, id, onTrash, setTrash) {
  if (e.button > 0 || TIERDRAG.on) return;
  const el = e.currentTarget;
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, vx: 0, vy: 0, hot: false };
  let fly = null, home = null, q = 0, raf = 0, last = 0;  // q = how far the row has gone into the circle (0..1)
  const block = ev => { if (st.on && ev.cancelable) ev.preventDefault(); };
  const bin = () => { const c = screen.querySelector('.trashdrop'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  // The row under the finger, blended into the circle by q: it slides to the middle, shrinks and rounds off.
  const pose = () => {
    const b = q > 0 && bin(), k = sstep(q), dx = st.lx - st.x, dy = st.ly - st.y;
    const bx = b ? b.x - home.left - home.width / 2 : 0, by = b ? b.y - home.top - home.height / 2 : 0, end = b ? b.r * 1.5 / home.width : .96;
    fly.style.transform = `translate(${dx + (bx - dx) * k}px, ${dy + (by - dy) * k}px) scale(${.96 + (end - .96) * k})`;
    fly.style.borderRadius = k ? `${40 * k}px` : '';
    fly.style.zIndex = k > .35 ? 19 : '';                 // from here it is behind the circle
  };
  const step = now => {
    const d = Math.max(0, now - last) / Math.max(1, ms('fast') * 1.2); last = now; raf = 0;
    q = st.hot ? Math.min(1, q + d) : Math.max(0, q - d); pose();
    if (q !== (st.hot ? 1 : 0)) raf = requestAnimationFrame(step);
  };
  const blend = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const heat = hot => { st.hot = hot; setTrash({ id, hot }); haptic(hot ? 16 : 8); blend(); };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    const r = home = el.getBoundingClientRect(), sr = screen.getBoundingClientRect();
    fly = el.cloneNode(true);
    fly.classList.add('lifting', 'flying');
    Object.assign(fly.style, { position: 'absolute', left: r.left - sr.left + 'px', top: r.top - sr.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, transition: 'none', transform: 'scale(.96)' });
    screen.appendChild(fly);
    el.style.visibility = 'hidden';
    setTrash({ id, hot: false });
  };
  const timer = setTimeout(start, 380);
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 8) end(); return; }
    const dt = Math.max(1, ev.timeStamp - st.lt);
    st.vx = 0.7 * ((ev.clientX - st.lx) / dt) + 0.3 * st.vx; st.vy = 0.7 * ((ev.clientY - st.ly) / dt) + 0.3 * st.vy;
    st.lx = ev.clientX; st.ly = ev.clientY; st.lt = ev.timeStamp;
    if (!raf) pose();
    const b = bin(), hot = !!b && Math.hypot(ev.clientX - b.x, ev.clientY - b.y) < b.r + (st.hot ? 36 : 18);   // a little further to leave than to enter, so it never flickers at the edge
    if (hot !== st.hot) heat(hot);
  };
  const end = () => {
    clearTimeout(timer);
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    screen.removeEventListener('touchmove', block);
    if (!st.on) return;
    TIERDRAG.until = performance.now() + 400;
    const b = bin();
    // A throw: project 180ms ahead along the flick and see whether it lands on the circle.
    const px = st.lx + st.vx * 180, py = st.ly + st.vy * 180;
    const thrown = b && (st.hot || (Math.hypot(st.vx, st.vy) > 0.6 && Math.hypot(px - b.x, py - b.y) < b.r + 60));
    const done = () => { cancelAnimationFrame(raf); fly.remove(); el.style.visibility = ''; TIERDRAG.on = false; };
    if (thrown) {
      const flick = !st.hot; if (flick) heat(true);
      // His photo sinks away with the circle while the rows below close the gap.
      setTimeout(() => {
        const D = ms('base'); fly.style.visibility = 'hidden'; setTrash(null);
        el.style.minHeight = 0; el.style.overflow = 'hidden';
        el.animate([{ height: home.height + 'px' }, { height: '0px' }], { duration: D, easing: cb(motion().move), fill: 'forwards' });
        setTimeout(() => { onTrash(); done(); }, D);
      }, flick || q < 1 ? ms('fast') * 1.2 + 140 : 0);
    } else {
      cancelAnimationFrame(raf); raf = 0;
      fly.style.zIndex = ''; fly.style.transition = `transform var(--m-base) var(--e-move), border-radius var(--m-base) var(--e-move)`; fly.style.transform = ''; fly.style.borderRadius = '';
      setTrash(null);
      setTimeout(done, ms('base'));
    }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  screen.addEventListener('touchmove', block, { passive: false });
}
// The circle itself. The trash slides up out of it as the photo slides in from below; both go back the other way.
// It keeps what it last showed while it leaves.
function TrashCircle({ trash }) {
  const was = useRef(null); if (trash) was.current = trash;
  const t = was.current;
  return html`<${Presence} show=${!!trash} render=${m => html`<div class=${cx('trashdrop', m, t && t.hot && 'hot')} aria-hidden="true"><span class="tdin">
    <i class="tdic"><${Icon} n="trash" s=${30} /></i>${t && html`<i class="tdph" style=${`--tc:${S.teamColor(BY_ID[t.id].team)}`}><${Thumb} p=${BY_ID[t.id]} size=${72} /></i>`}</span></div>`} />`;
}
const PIC = 42;                                           // photo width in the Compare list: the most that still leaves room for the longest name in full

// Kyle (Dec 24): "Let's start the compare with the first 6 hitters." "By default." Opening Compare with nobody in it starts it
// with the top of your own hitters board. compareStart = the players the app put there; until you change them they follow your
// rankings, and claudecopy.js doesn't count them as your own work. Anyone you added yourself is never touched.
export function startCompare(s) {
  const has = S.listById(s, 'compare').players, was = Array.isArray(s.compareStart) ? s.compareStart : [];
  const ours = has.length === was.length && has.every(id => was.includes(id));
  if (has.length && (!ours || E.keptSet('hitters', has, id => !!BY_ID[id]))) return s;
  const top = suggestPool(s, 'hitters').slice(0, SET_SIZE);   // hidden keepers are left out, like in suggested sets
  if (top.length < 2 || (has.length === top.length && top.every(id => has.includes(id)))) return s;
  return S.update(s, x => { S.listById(x, 'compare').players = top.slice(); x.compareStart = top; x.suggested = { ...x.suggested, hitters: top }; if (!has.length) x.compareGroup = 'hitters'; });
}

// Kyle (Dec 27): "The pull is a little odd. We can do better." The page used to slide down as a block and leave a white gap.
// Now the two photos stay under the Hitters/Pitchers switch and grow with the finger, as if the duel is opening. Past the
// mark (the same 120px as moving a player in the duel) letting go opens the duel right from there; before it, they ease back.
const PULL_GO = 120, PULL_W = .7, PULL_EXTRA = 70, PULL_AT = PULL_GO * PULL_W;
const pullGrow = f => f <= PULL_GO ? f * PULL_W : PULL_AT + PULL_EXTRA * (1 - Math.exp(-(f - PULL_GO) * PULL_W / PULL_EXTRA));   // follows the finger at 70%, then gets heavy
function stretchHero(h, v, rest) {
  h.style.height = v ? `${rest + v}px` : ''; h.style.setProperty('--pp', Math.min(1, v / PULL_AT).toFixed(3)); h.classList.toggle('pulling', v > 0);
  if (!v) { h.classList.remove('pullgo'); h.style.removeProperty('--pp'); }
}
function usePullOpen(ref, onOpen, enabled) {
  const openRef = useRef(onOpen); openRef.current = onOpen;
  useEffect(() => {
    const el = ref.current; if (!el || !enabled) return;
    let y0 = null, x0 = 0, live = false, go = false, v = 0, rest = 0, raf = 0, lastScroll = 0, t = 0;
    const hero = () => el.querySelector('.chero');
    const paint = n => { v = n; const h = hero(); if (h) stretchHero(h, n, rest); };
    const arm = on => { if (go === on) return; go = on; const h = hero(); if (h) h.classList.toggle('pullgo', on); if (on) clickFeel('down'); };
    const back = () => { cancelAnimationFrame(raf); live = false; const from = v, D = ms('base'), t0 = performance.now(); if (!from) return; arm(false);
      const step = now => { const p = D > 1 ? Math.min(1, Math.max(0, now - t0) / D) : 1; paint(p < 1 ? from * (1 - p) ** 3 : 0); if (p < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
    const top = () => el.classList.toggle('attop', el.scrollTop <= 0);
    const scrolled = () => { lastScroll = performance.now(); top(); };
    const start = e => {                                   // only from rest at the top, so a fling that just landed doesn't count
      if (live) { y0 = null; return back(); }               // a second finger calls it off
      if (el.scrollTop > 0 || e.touches.length !== 1 || performance.now() - lastScroll < 220) { y0 = null; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
    };
    const move = e => {
      if (y0 == null) return;
      if (TIERDRAG.on) { y0 = null; return back(); }        // a player was picked up by a hold
      const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (!live) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || el.scrollTop > 0) { if (Math.abs(dx) + Math.abs(dy) > 8) y0 = null; return; }
        if (dy > 4 && e.cancelable) e.preventDefault();    // claimed early, before iOS starts its own bounce
        if (dy < 10) return;
        cancelAnimationFrame(raf); clearTimeout(t); if (!v) rest = hero().getBoundingClientRect().height;
        live = true; y0 += 10 - Math.min(PULL_GO, v / PULL_W);   // caught on its way back: carries on from where it is
      }
      if (e.cancelable) e.preventDefault();
      const f = Math.max(0, e.touches[0].clientY - y0); arm(go ? f > PULL_GO - 14 : f >= PULL_GO);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(pullGrow(f)));
    };
    const end = e => {
      if (y0 == null) return; y0 = null; if (!live) return;
      if (!go || e.type === 'touchcancel') return back();
      live = go = false; cancelAnimationFrame(raf);
      openRef.current();                                    // the duel grows from the photos as they are now (openDuel)
      t = setTimeout(() => paint(0), opening() + 500);      // back to size behind it, if openDuel hasn't done that yet
    };
    const on = { touchstart: start, touchmove: move, touchend: end, touchcancel: end };
    top(); el.addEventListener('scroll', scrolled, { passive: true });
    for (const n in on) el.addEventListener(n, on[n], { passive: n !== 'touchmove' });
    return () => { el.removeEventListener('scroll', scrolled); for (const n in on) el.removeEventListener(n, on[n]); cancelAnimationFrame(raf); clearTimeout(t); paint(0); };
  }, [enabled]);
}

export function CompareHome({ s, set, ui }) {
  const g = s.compareGroup;
  const [edit, setEdit] = useState(false), [find, setFind] = useState(null), findRef = useRef(null);
  const bucket = S.listById(s, 'compare').players;
  const count = gg => bucket.filter(id => BY_ID[id].group === gg).length;
  const ids = s.order[s.sport].filter(id => bucket.includes(id) && BY_ID[id].group === g);
  const adpC = useAdp(s), c = cmpCols(s, g, adpC, ids);
  // Kyle (Dec 20): Compare runs in sets. A set is up to SET_MAX players from the bucket (board order); when it's saved
  // they clear out of Compare and the next set is whoever is left.
  // Kyle (Dec 23): a set you left partway waits here. The hero shows the matchup you were on, and starting picks it up.
  const kept = E.keptSet(g, bucket, id => !!BY_ID[id]), keptDone = kept && E.done(kept.sess);
  const setIds = kept ? kept.ids : ids.slice(0, SET_MAX);
  const hero = !kept ? setIds.slice(0, 2) : keptDone ? (kept.order || kept.sess.sorted).slice(0, 2)
    : kept.candSide === 'right' ? [E.opponent(kept.sess), kept.sess.cand] : [kept.sess.cand, E.opponent(kept.sess)];
  const begin = () => { if (ids.length >= 2 && !findRef.current) ui.startDuel(g, setIds, heroFrom(), kept); }, beginRef = useRef(null); beginRef.current = begin;
  const adpS = useAdp(s);
  const scr = useRef(null), sRef = useRef(s); sRef.current = s;
  const [trash, setTrash] = useState(null);
  // Kyle (Dec 19): a strong pull down on Compare starts ranking (usePullOpen).
  const tblRef = useRef(null), idsRef = useRef(ids); idsRef.current = ids;
  // Kyle (744272a3): the duel grows out of the hero, so the first two players carry straight into it.
  const heroFrom = () => { const h = scr.current && scr.current.querySelector('.chero'); if (!h) return undefined;
    // The tab bar is taken off the page the moment the duel opens, so a copy of it is kept to slide away (openDuel).
    const nav = document.querySelector('nav.tabbar'), tabs = nav && document.createElement('div');
    if (tabs) { tabs.className = 'tabbar'; tabs.setAttribute('aria-hidden', 'true'); tabs.inert = true; tabs.append(...nav.cloneNode(true).childNodes); }
    return { hero: true, tabs }; };
  // Kyle (Dec 21): swipe the hero sideways to change group (hitters, pitchers, more later). The pair follows the finger,
  // slides out, and the other group's pair slides in from the far side. The tabs above do the same slide.
  const GROUPS = ['hitters', 'pitchers'];
  const cpRef = useRef(null), slideIn = useRef(0);
  const goGroup = dir => {
    const ni = GROUPS.indexOf(g) + dir, el = cpRef.current;
    const back = () => { if (el && el.style.transform) { const from = el.style.transform; el.style.transform = ''; el.animate([{ transform: from }, { transform: 'none' }], { duration: ms('base'), easing: cb(motion().move) }); } };
    if (ni < 0 || ni >= GROUPS.length) return back();
    if (!el) { set(S.update(sRef.current, y => { y.compareGroup = GROUPS[ni]; })); return; }
    const a = el.animate([{ transform: el.style.transform || 'none' }, { transform: `translateX(${-dir * el.offsetWidth}px)` }], { duration: ms('fast'), easing: cb(motion().exit), fill: 'forwards' });
    a.onfinish = () => { slideIn.current = dir; set(S.update(sRef.current, y => { y.compareGroup = GROUPS[ni]; })); };
  };
  useLayoutEffect(() => { const d = slideIn.current; slideIn.current = 0; const el = cpRef.current; if (!el) return;
    el.getAnimations().forEach(a => a.cancel()); el.style.transform = '';
    if (d) el.animate([{ transform: `translateX(${d * el.offsetWidth}px)` }, { transform: 'none' }], { duration: ms('base'), easing: cb(motion().enter) }); }, [g]);
  const hDown = e => { if (findRef.current) return; Object.assign(heroSwipe, { x: e.clientX, y: e.clientY, ax: null }); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} };
  const hMove = e => { if (heroSwipe.x == null) return; const dx = e.clientX - heroSwipe.x, dy = e.clientY - heroSwipe.y;
    if (!heroSwipe.ax) { if (Math.hypot(dx, dy) < 8) return; heroSwipe.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
    if (heroSwipe.ax !== 'x' || !cpRef.current) return;
    const edge = (dx > 0 && g === GROUPS[0]) || (dx < 0 && g === GROUPS[GROUPS.length - 1]);
    cpRef.current.style.transform = `translateX(${edge ? dx / 3 : dx}px)`; };
  const hUp = e => { if (heroSwipe.x == null) return; const dx = e.clientX - heroSwipe.x, dy = e.clientY - heroSwipe.y, ax = heroSwipe.ax;
    heroSwipe.x = heroSwipe.y = null;
    if (ax === 'x') { heroSwipe.t = Date.now(); if (Math.abs(dx) > 50) goGroup(dx < 0 ? 1 : -1); else goGroup(0); return; }
    if (-dy > 40 && ids.length >= 2) { heroSwipe.t = Date.now(); begin(); } };
  useLayoutEffect(() => { if (!ids.length && tblRef.current) { applyV(tblRef.current, 0); tblRef.current.scrollTop = 0; } }, [!ids.length, g]);   // Kyle (Dec 23): an empty list doesn't scroll
  usePullOpen(tblRef, () => beginRef.current(), !edit && !find && ids.length >= 2);
  // Kyle (Dec 23): "What if we want a new set? A little refresh icon?" swap = the suggested players that leave; ones added by hand stay.
  const swapIds = kept ? [] : suggestedIn(s, g, ids);
  const suggest = (swap = []) => { if (findRef.current) return; const pick = suggestSet(sRef.current, g, adpS); if (!pick.length) { ui.toast(`Not enough ${g} left to suggest a set.`); return; }
    // Kyle (Dec 23): "a little bit of a loader to make it seem like we are finding a good set", then the players animate in
    // like the other lists. The two halves of the hero spin through faces and stop on the first matchup; the rows rise after.
    offer(swap); offer(pick);
    const stay = ids.filter(id => !swap.includes(id)), s1 = sRef.current, final = s1.order[s1.sport].filter(id => (stay.includes(id) || pick.includes(id)) && BY_ID[id].group === g).slice(0, 2);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, near = suggestPool(s1, g).slice(0, 60).filter(id => !final.includes(id));
    const deal = () => near.splice(Math.floor(Math.random() * near.length), 1)[0];
    const reels = calm ? null : [0, 1].map(k => ids[k] === final[k] ? [final[k]] : [ids[k] || null, ...Array.from({ length: 4 + k }, deal).filter(Boolean), final[k]]);
    const run = findRef.current = { timers: [], anims: [], had: stay };
    const wait = (fn, d) => run.timers.push(setTimeout(() => { if (findRef.current === run) fn(); }, d));
    haptic(); setFind({ reels, swap: swap.length > 0 });
    const land = () => {
      const rowTop = n => n.getBoundingClientRect().top;
      run.tops = new Map([...tblRef.current.querySelectorAll('.prow')].map((n, i) => [ids[i], rowTop(n)]));
      set(S.update(S.toggleInList(S.toggleInList(sRef.current, 'compare', swap, false), 'compare', pick, true), y => { y.suggested = { ...y.suggested, [g]: pick }; })); haptic(16); ui.toast(`Suggested set: ${pick.length} ${g} near each other`);
      run.landed = !calm;
      wait(() => { findRef.current = null; setFind(null); }, calm ? 0 : 160);   // the real photos sit under the reels before those go
    };
    if (calm) return wait(land, 700);
    const spin = () => {
      if (findRef.current !== run || run.spun) return; run.spun = true;
      const D = ms('base') * 3.2, el = scr.current, strips = [...el.querySelectorAll('.creel')];
      const go = (n, kf, o) => { if (n) run.anims.push(n.animate(kf, { fill: 'both', ...o })); };
      strips.forEach((n, k) => go(n, [{ transform: 'none' }, { transform: `translateY(${-100 * (n.children.length - 1)}%)` }], { duration: D + k * ms('fast'), easing: 'cubic-bezier(.35,0,.12,1)' }));
      const end = D + ms('fast');
      go(el.querySelector('.csdesc'), [{ transform: 'none', clipPath: 'inset(0)' }, { transform: 'translateY(100%)', clipPath: 'inset(0 0 100% 0)' }], { duration: ms('base'), easing: cb(motion().exit) });
      go(el.querySelector('.csug'), [{ transform: 'none' }, { transform: 'translateY(150px)' }], { duration: ms('base'), delay: end - ms('base'), easing: cb(motion().exit) });
      // The old set drops out of its rows one after another while the faces spin.
      if (swap.length) [...tblRef.current.querySelectorAll('.prow')].forEach((n, i) => { if (!swap.includes(ids[i])) return; const h = n.offsetHeight;
        go(n, [{ transform: 'none', clipPath: 'inset(0)' }, { transform: `translateY(${h}px)`, clipPath: `inset(0 0 ${h}px 0)` }], { duration: Math.min(280, ms('base')), delay: i * 45, easing: cb(motion().exit) }); });
      wait(land, end);
    };
    // Give the photos a moment to arrive so the reels don't spin through blanks.
    wait(() => { const im = [...scr.current.querySelectorAll('.creels img')]; Promise.all(im.map(i => i.decode ? i.decode().catch(() => { }) : 0)).then(spin); wait(spin, 900); }, ms('base'));
  };
  // Leaving (another group, Edit, another tab) calls the search off.
  useEffect(() => () => { const f = findRef.current; if (!f) return; findRef.current = null; f.timers.forEach(clearTimeout); f.anims.forEach(a => a.cancel()); setFind(null); }, [g, edit]);
  useLayoutEffect(() => { const f = findRef.current; if (!f || !f.landed || f.rose) return; f.rose = true;
    const all = [...tblRef.current.querySelectorAll('.prow')];
    all.forEach((n, i) => { const was = f.had.includes(ids[i]) && f.tops.get(ids[i]), dy = was ? was - n.getBoundingClientRect().top : 0;   // a player you added yourself slides to his new row
      if (dy) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: ms('base'), easing: cb(motion().move) }); });
    all.filter((n, i) => !f.had.includes(ids[i])).slice(0, SET_MAX).forEach((n, i) => springRise(n, i * 60, Math.min(280, ms('base'))));
    const p = tblRef.current.querySelector('.cplay'); if (p) p.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%)' }], { duration: ms('base'), delay: 160, easing: cb(motion().enter), fill: 'backwards' });
  }, [ids.join()]);
  // Kyle: in Edit, "Clear all" for this group covers the hero.
  const clearAll = () => ui.confirm({ text: ids.length === 1 ? `Remove this ${g.slice(0, -1)} from Compare? They stay in your rankings.` : `Remove all ${ids.length} ${g} from Compare? They stay in your rankings.`, action: `${ids.length === 1 ? 'Clear 1 ' + g[0].toUpperCase() + g.slice(1, -1) : `Clear all ${ids.length} ${g[0].toUpperCase() + g.slice(1)}`}`, danger: true,
    onYes: () => { set(S.toggleInList(sRef.current, 'compare', ids, false)); setEdit(false); } });
  // Kyle (Dec 27): "Have the overlay appear with the text. Slightly transparent to see the bg of the players still." The hero
  // stays where it is; the overlay opens from its own middle with the text already in it, and Done closes it the same way.
  const clearText = useRef(''); if (edit) clearText.current = ids.length === 1 ? 'Clear 1 ' + g[0].toUpperCase() + g.slice(1, -1) : `Clear all ${ids.length} ${g[0].toUpperCase() + g.slice(1)}`;
  const toss = id => e => { if (edit || e.target.closest('button, .ractions')) return; holdThrow(e, scr.current, id, () => {
    set(S.toggleInList(sRef.current, 'compare', [id], false));
    ui.toast(`${BY_ID[id].last} removed from Compare`);
  }, setTrash); };
  return html`<div class="screen" ref=${scr}>
    <${Header} title="Compare" right=${html`<${TextBtn} onClick=${() => setEdit(!edit)}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`}
      sub=${html`<div class="seg in">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => { if (x !== g) goGroup(GROUPS.indexOf(x) - GROUPS.indexOf(g)); }}>${S.boardLabel(x)} (${count(x)})</button>`)}</div>`} />
    <div class=${cx('scroll body rtable picl', edit && 'editing', !ids.length && 'nosc')} ref=${tblRef}>
      <div class=${cx('cmain', find && 'finding', edit && 'cedit')}><button class="chero" inert=${edit} aria-disabled=${ids.length < 2} onClick=${() => { if (ids.length >= 2 && Date.now() - (heroSwipe.t || 0) > 600) begin(); }} aria-label=${kept ? 'Pick up your set where you left off' : ids.length >= 2 ? `Start ranking a set of ${setIds.length} ${g}` : `No ${g} to rank yet. Swipe sideways to change group.`}
        onPointerDown=${hDown} onPointerMove=${hMove} onPointerUp=${hUp} onPointerCancel=${hUp}>
        <div class="cpair" ref=${cpRef}>${hero.length === 2 ? hero.map(id => html`<div style=${`--tc:${S.teamColor(BY_ID[id].team)}`}><${Portrait} p=${BY_ID[id]} /></div>`)
          : html`${[0, 1].map(k => ids[k] ? html`<div style=${`--tc:${S.teamColor(BY_ID[ids[k]].team)}`}><${Portrait} p=${BY_ID[ids[k]]} /></div>`
            : html`<div class=${`cghost g${k}`}><img class="cutout" src=${`img/sil/sil${k ? 3 : 1}.webp`} alt="" draggable="false" /></div>`)}`}
        ${hero.length === 2 && html`<span class="cplay" aria-hidden="true"><${Icon} n="play" s=${20} /></span>`}
        ${kept && html`<span class="ckept">${keptDone ? 'Set done · not saved yet' : `Continue · ${E.placedCount(kept.sess)} of ${kept.sess.total} placed`}</span>`}</div>
        ${find && find.reels && html`<div class="creels" aria-hidden="true">${find.reels.map((l, k) => html`<div class="crwin"><div class="creel">${l.map(id => id
          ? html`<div style=${`--tc:${S.teamColor(BY_ID[id].team)}`}><${Portrait} p=${BY_ID[id]} /></div>`
          : html`<div class=${`cghost g${k}`}><img class="cutout" src=${`img/sil/sil${k ? 3 : 1}.webp`} alt="" /></div>`)}</div></div>`)}${find.swap && html`<span class="cplay out"><${Icon} n="play" s=${20} /></span>`}</div>`}
        ${ids.length >= 2 && html`<span class="cpull" aria-hidden="true"><i><b>${kept ? 'Pull to continue' : 'Pull to rank'}</b><b>${kept ? 'Let go to continue' : 'Let go to start'}</b></i></span>`}
        <span class="cdots" aria-hidden="true">${GROUPS.map(x => html`<i class=${cx(x === g && 'on')}></i>`)}</span>
      </button>${ids.length < 2 && html`<button inert=${edit} class=${cx('primary csug', ids.length && 'solo')} onClick=${() => suggest()}><${Icon} n="sparkle" s=${18} /><span class="cslab" aria-live="polite"><span>Suggest a set</span><span aria-hidden=${!find}>Finding a set</span></span></button>`}
        ${(swapIds.length > 0 || (find && find.swap)) && html`<button class="cnew" inert=${edit} aria-label="Suggest a new set" onClick=${() => suggest(swapIds)}><i><${Icon} n="refresh" s=${18} /></i></button>`}
        <${Presence} show=${edit} render=${m => html`<button class=${cx('cclear', m)} inert=${!edit} disabled=${edit && !ids.length} onClick=${clearAll}><${Icon} n="trash" s=${24} /><b>${clearText.current}</b></button>`} /></div>
      <${ColHead} s=${s} c=${edit ? null : c} onCols=${() => ui.sheet({ type: 'cols', group: g })} />
      ${ids.map(id => html`<${PlayerRow} key=${id} s=${s} id=${id} pic=${PIC} rank=${S.overallRank(s, id)} onOpen=${x => ui.push({ type: 'player', id: x, seq: ids })}
        rowRef=${el => { if (el) el.onpointerdown = edit ? null : toss(id); }} actions=${edit ? null : rowActions(s, set, ui)}
        c=${edit ? null : c} trailing=${edit && html`<button class="ibtn sm rmx" aria-label="Remove from Compare" onClick=${e => { e.stopPropagation(); set(S.toggleInList(s, 'compare', [id], false)); }}><${Icon} n="closec" s=${28} /></button>`} />`)}
      ${!edit && ids.length < 2 && html`<p class="csdesc">${ids.length ? `Add one more ${g.slice(0, -1)}` : `Add at least two ${g}`} to start ranking.</p>`}
      <div class="fabspace"></div>
    </div>
    <${Presence} show=${!edit && !trash} render=${m => html`<button class=${cx('fab', m)} aria-label=${`Add ${g}`} onClick=${() => ui.sheet({ type: 'pick', listId: 'compare', group: g })}><${Icon} n="plus" s=${28} /></button>`} />
    <${TrashCircle} trash=${trash} />
  </div>`;
}

// ---------------------------------------------------------------- Compare duel

// Which panel sinks during a drag, and by how much (never up: the winner holds still).

// Kyle (Dec 22): one numbered spot per player in the set. A spot fills only once that rank can no longer
// change (E.locked): the photo slams down into it; undo lifts it back out the same way.
const LOCK = '#lock';                                     // stands in for a player: the winner's finish panel (Duel, lock)
function DSpots({ sess, onOpen, full }) {   // Kyle (Dec 23): tap the row for Compare details (the Set button is gone)
  const spots = E.locked(sess);
  const prev = useRef(null), [gone, setGone] = useState([]);
  useLayoutEffect(() => {
    const was = prev.current; prev.current = spots;
    if (!was) return;
    const out = [];
    was.forEach((id, i) => { if (id && spots[i] !== id) out.push({ i, id, k: id + ':' + Date.now() }); });
    if (spots.some((id, i) => id && was[i] !== id)) { haptic(24); setTimeout(() => haptic(12), 220); }
    if (out.length) { setGone(g => [...g, ...out]); setTimeout(() => setGone(g => g.filter(x => !out.includes(x))), ms('base') + 60); }
  }, [spots.join()]);
  const fresh = prev.current;
  return html`<div class=${cx('dspots', full && 'full')} role="button" tabindex="0" onClick=${onOpen} onKeyDown=${e => { if (e.key === 'Enter') onOpen(); }} style=${`--n:${spots.length}`} aria-label=${`${spots.filter(Boolean).length} of ${spots.length} spots locked in. Open details`}>
    ${spots.map((id, i) => html`<span class=${cx('dspot', id && 'on')} key=${i} aria-label=${id ? `#${i + 1} ${BY_ID[id].last}` : `#${i + 1} open`}>
      <b>${i + 1}</b>
      ${id && html`<i class=${cx('dsp', fresh && fresh[i] !== id && 'in')} key=${id} style=${`--tc:${S.teamColor(BY_ID[id].team)}`}><${Thumb} p=${BY_ID[id]} size=${34} /></i>`}
      ${gone.filter(x => x.i === i).map(x => html`<i class="dsp out" key=${x.k} style=${`--tc:${S.teamColor(BY_ID[x.id].team)}`}><${Thumb} p=${BY_ID[x.id]} size=${34} /></i>`)}
      ${id ? html`<em key=${'n' + id}>${BY_ID[id].last}</em>` : gone.filter(x => x.i === i).slice(-1).map(x => html`<em class="out" key=${'o' + x.k}>${BY_ID[x.id].last}</em>`)}
    </span>`)}
  </div>`;
}

// Kyle (Dec 22, "mimic what to do on top of the actual first rank screen"): the first duel teaches on the real screen.
// Kyle (Dec 23): no tip card over the duel. Like the player card (option B), the duel teaches itself: the real duel plays
// each gesture while ONE line slides over the spots row, one tip at a time, and each tip goes once you do it.
// 0: the left face rides up (swipe up the one you'd rather have) -> ends on the first call. 1: the middle bar scrolls ->
// ends when you touch the bar, or on the next call. 2: the spots bounce -> ends on the next call, or after a few seconds.
const DUELTIP = 'duel2';
const DUEL_LINES = [['Swipe up the one you’d rather have', 'Swipe down to drop a player'],
  ['Drag the middle bar for more stats', 'Both players’ stats move with it'], ['Spots fill as ranks lock in', 'Tap them to see the details']];
function DuelHint({ arena, pill, setDrag, onDone, calls, wait }) {
  const [step, setStep] = useState(0), [on, setOn] = useState(false), [box, setBox] = useState(null);
  const fRef = useRef(null), c0 = useRef(calls), stepRef = useRef(0);
  const done = () => { setOn(false); setTimeout(onDone, ms('base') + 60); };
  const next = () => { if (stepRef.current >= DUEL_LINES.length - 1) return done(); stepRef.current += 1; setStep(stepRef.current); };
  useEffect(() => { markTip(DUELTIP); const t = setTimeout(() => setOn(true), wait); return () => clearTimeout(t); }, []);
  useEffect(() => { if (calls > c0.current) { c0.current = calls; next(); } }, [calls]);   // a call (pick, Skip or Toss-up) finishes the current tip
  useEffect(() => {   // the line sits exactly over the spots row
    const ar = arena.current, root = ar && ar.parentElement, sp = root && root.querySelector('.dspots'); if (!sp) return;
    const fit = () => { const a = root.getBoundingClientRect(), b = sp.getBoundingClientRect(); setBox({ top: b.top - a.top, h: b.height }); };
    fit(); const t = setTimeout(fit, Math.max(ms('slow') + 100, wait - 60)); addEventListener('resize', fit); return () => { clearTimeout(t); removeEventListener('resize', fit); };
  }, []);
  useEffect(() => {
    if (step !== 1 || !pill.current) return; const el = pill.current;
    const mine = () => next(); el.addEventListener('pointerdown', mine); el.addEventListener('touchstart', mine, { passive: true });
    return () => { el.removeEventListener('pointerdown', mine); el.removeEventListener('touchstart', mine); };
  }, [step]);
  useEffect(() => {
    if (!on) return;
    const ar = arena.current, root = ar && ar.parentElement, f = fRef.current;
    if (!ar || !root || !f) return;
    let rr = root.getBoundingClientRect();
    const finger = (x, y, sc) => { f.style.transform = `translate(${x - rr.left - 20}px,${y - rr.top - 20}px) scale(${sc})`; };
    const ramp = (p, a, b) => p <= a ? 0 : p >= b ? 1 : sstep((p - a) / (b - a));
    let raf, t0 = performance.now(), lastDy = 0;
    const hl = step === 2 ? root.querySelector('.dspots') : null;
    if (hl) hl.classList.add('hl');
    const T = 3200, LOOPS = 2;   // plays twice, then the line alone stays
    const tick = now => {
      const n = (now - t0) / T, p = n % 1, live = n < LOOPS;
      rr = root.getBoundingClientRect();
      if (live && step === 1 && pill.current) {
        const el = pill.current, r = el.getBoundingClientRect(), max = Math.min(2 * RH, el.scrollHeight - el.clientHeight);
        const y = max * (ramp(p, .12, .42) - ramp(p, .6, .9));
        el.scrollTop = y; el.dataset.demo = performance.now();   // the tip's own scrolling makes no clicks
        finger(r.left + r.width / 2, r.top + r.height / 2 + 50 - y * .6, p < .06 || (p > .46 && p < .56) || p > .94 ? 0 : 1);
      } else if (live && step === 0) {
        const r = ar.getBoundingClientRect(), dy = Math.round(-124 * (ramp(p, .12, .45) - ramp(p, .58, .88)));
        if (dy !== lastDy) { lastDy = dy; setDrag({ side: dy ? 'left' : null, dy }); }
        finger(r.left + r.width / 4, r.bottom - r.height * .16 + dy, p < .06 || p > .92 ? 0 : 1);
      } else { finger(rr.left + rr.width / 2, rr.bottom, 0); if (!live && step === 2) { done(); return; } }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); if (hl) hl.classList.remove('hl');
      if (step === 1 && pill.current) pill.current.scrollTo({ top: 0, behavior: 'smooth' });
      if (step === 0 && lastDy) setDrag({ side: null, dy: 0 }); };
  }, [step, on]);
  const [t, d] = DUEL_LINES[step];
  return html`<i class=${cx('dhf', on && step < 2 && 'on')} ref=${fRef} aria-hidden="true"></i>
    ${box && html`<div class=${cx('dcoach', on && 'in')} style=${`top:${box.top}px;height:${box.h}px`} role="status" aria-live="polite"><div class="dcin"><p key=${step}><b>${t}</b><span>${d}</span></p></div></div>`}`;
}

export function Duel({ s, set, ui, group, ids, from, kept }) {
  const g = SPORTS.baseball.groups[group];
  const [sess, setSess] = useState(() => kept ? kept.sess : E.createSession(ids));
  const [hist, setHist] = useState(() => kept ? kept.hist : []);
  // Who stands on which side. A player who stays on keeps their side (layoutAfter); see the two lanes below.
  const pairOf = (x, cs) => E.done(x) ? { left: null, right: null } : cs === 'right' ? { left: E.opponent(x), right: x.cand } : { left: x.cand, right: E.opponent(x) };
  const [cur, setCur] = useState(() => pairOf(sess, kept ? kept.candSide : 'right'));
  // Kyle (Dec 23): two new players at once must look intentional. It only happens when the winner's final spot is locked, so
  // that gets a short finish: the panel behind the loser is his ("Locked in, #4"), his face travels down into spot 4, and
  // the next two come in together. lock = the finish on screen: { id, n, side, ns, prev }.
  const [lock, setLock] = useState(null);
  // Kyle (Dec 23, "a weird transition to the final ranked list"): the row of spots he has been filling becomes the list.
  // The last two faces drop into their spots while the panels sink (`full` = every spot filled), then the row and the
  // bottom bar are handed over (tail) to the results screen, where each face travels up into its row (flight).
  // Undo there plays it backwards, then `rise` brings the last two players back up out of their spots.
  const [full, setFull] = useState(null), [rise, setRise] = useState(null), tail = useRef(null);
  const candSide = (lock ? lock.ns : cur).left === sess.cand && sess.cand ? 'left' : 'right';
  // Kyle (Dec 23): every call is kept on the phone as you make it, so a set survives the app closing (engine.js, keptSet).
  const resOrder = useRef(kept && kept.order), saved = useRef(false), firstKeep = useRef(true);
  const keep = open => { if (saved.current) return; if (hist.length) E.keepSet(group, { ids, from: typeof from === 'string' ? from : null, sess, hist, candSide, order: E.done(sess) ? resOrder.current : null, open }); else E.dropSet(group); };
  useEffect(() => { if (!E.done(sess)) resOrder.current = null; if (firstKeep.current && !hist.length) { firstKeep.current = false; return; } firstKeep.current = false; keep(true); }, [sess, hist]);
  useEffect(() => () => E.closeSet(group), []);
  const throwAway = () => { saved.current = true; E.dropSet(group); ui.pop(); };
  const leave = () => {
    if (!hist.length) return ui.pop();
    ui.confirm({ text: `Leave this set? You've made ${hist.length === 1 ? '1 call' : `${hist.length} calls`}.`, action: 'Finish it later', onYes: ui.pop,
      alt: { label: 'Throw away my calls', danger: true, onYes: throwAway }, cancel: 'Keep going' });
  };
  // Load and unpack every photo in this set up front (and hold on to them), so no player arrives without a face.
  const warm = useRef([]);
  useEffect(() => { warm.current = ids.filter(id => BY_ID[id] && BY_ID[id].img && !PHOTOS[id]).map(id => { const im = new Image(); im.src = IMG(id); im.decode && im.decode().catch(() => {}); return im; }); }, []);
  const [tip, setTip] = useState(() => !tipSeen(DUELTIP));   // Kyle (Dec 22): new walkthrough; everyone sees it once, and again after replaying onboarding
  const [manage, setManage] = useState(false);
  const busy = useRef(false);
  const pill = useRef(null);
  const arena = useRef(null);
  const before = useMemo(() => s.order[s.sport].filter(id => ids.includes(id)), []);


  useEffect(() => {
    const a = arena.current; if (!a) return;
    const fit = () => {
      const v = a.querySelector('.panel.cur .pvals'); if (!v) return;
      // Layout position, not the on-screen one: measured mid-entrance (the duel grows in, panels slide) a transformed
      // rect put the stat pill far too high and allowed too many rows, so the photo covered the lower stats (Kyle, Dec 22 iPhone).
      let top = 0, e = v; for (; e && e !== a; e = e.offsetParent) top += e.offsetTop;
      if (e !== a) top = v.getBoundingClientRect().top - a.getBoundingClientRect().top;
      // Kyle: taller stat rows, and the list runs on behind the player cutout, fading into the team colour.
      const portrait = (Math.min(a.clientHeight * .30, 220) + 22) * .7 + 34;      // Kyle: drop the extra stat so it all fits easily
      const rows = Math.max(3, Math.min(g.compare.length, Math.floor((a.clientHeight - top - portrait) / RH)));
      a.style.setProperty('--rows', rows);
      a.style.setProperty('--ptop', top + 'px');
    };
    fit();
    const ro2 = new ResizeObserver(fit); ro2.observe(a);
    // fit again once the entrance has settled (fonts, safe-area insets and the grow-in can all land after the first frame)
    const t2 = [setTimeout(fit, ms('slow') + 60), setTimeout(fit, 1200)];
    return () => { ro2.disconnect(); t2.forEach(clearTimeout); };
  }, [E.done(sess)]);

  // Settle a hand-scrolled stat list on a whole row.
  const snapPill = () => { const el = pill.current; if (el) el.scrollTo({ top: Math.round(el.scrollTop / RH) * RH, behavior: 'smooth' }); };
  const onPanelWheel = e => { if (!e.ctrlKey && pill.current) { pill.current.scrollTop += e.deltaY; e.preventDefault(); } };
  const statAt = useRef(0);
  const onPill = () => {
    if (!pill.current || !arena.current) return;   // a last scroll event can land after the set ends
    const y = pill.current.scrollTop, n = Math.max(0, Math.round(y / RH));
    if (n !== statAt.current) { statAt.current = n; if (performance.now() - (pill.current.dataset.demo || -1e4) > 600) clickFeel(); }   // Kyle (Dec 27): a click as each stat goes by
    arena.current.style.setProperty('--so', `${-y}px`);
    arena.current.classList.toggle('scrolled', y > 4);
  };

  // ---- Kyle (Dec 23): "smooth in, smooth out" ----
  // Each half is a lane: one strip holding the player on screen and, exactly one screen above, the player who comes next if
  // this one loses. The finger moves the strip itself (no redraw while dragging), so the next player is always attached
  // behind the one leaving. Letting go carries on from the finger's own speed, and only once the strip has landed is the call made.
  const OTHER = { left: 'right', right: 'left' }, COMMIT = 120, WEIGHT = .7;
  // Kyle (Dec 26): "I want it to feel like you are dragging the player up or down and past a certain threshold to then whip in the
  // next option", then "Make drag longer and have to wait til I let go." COMMIT = finger px (120 is his number). Past
  // it there is a buzz; letting go makes the call, dragging back first takes it back. WEIGHT = how much of the finger's travel a player follows.
  // "The guy not getting pulled should stay put. Until he full swipe and commit": while dragging only the pulled side moves.
  const pull = d => WEIGHT * (d <= COMMIT ? d : COMMIT + (d - COMMIT) * .35);
  const lanes = useRef({}), off = useRef({ left: 0, right: 0 }), anims = useRef([]), armed = useRef(false), finish = useRef(null);
  const [go, setGo] = useState(null);                    // a call being played: { next, ns, hist, dir, mode, up, down, v }
  // w won, so the other side sinks and always gets someone new. The winner stays if the next question still has them;
  // if it needs the loser instead, he comes back in on the winner's side.
  const layoutAfter = (next, w) => {
    if (E.done(next)) return { ns: { left: null, right: null } };
    const l = OTHER[w], q = [E.opponent(next), next.cand], id = cur[w];
    if (q.includes(id)) return { ns: { [w]: id, [l]: q.find(x => x !== id) } };
    const a = q.includes(cur[l]) ? cur[l] : q[0], n = E.locked(next).indexOf(id) + 1, pair = { [w]: a, [l]: q.find(x => x !== a) };
    return n ? { ns: { [w]: id, [l]: LOCK }, lock: { id, n, side: w, ns: pair, prev: sess } } : { ns: pair };
  };
  // What each side's loss would lead to, ready before the finger moves. During a finish: the next two, waiting above.
  const out = useMemo(() => {
    if (E.done(sess)) return {};
    if (lock) return { left: { next: sess, ns: lock.ns }, right: { next: sess, ns: lock.ns } };
    const o = l => { const next = E.choose(sess, cur[OTHER[l]]); return { next, ...layoutAfter(next, OTHER[l]) }; };
    return { left: o('left'), right: o('right') };
  }, [sess, cur, lock]);

  // The words and arrow (Kyle: "a simple fade in of the text"; the arrow by the name moved here) fade in over the second half of the pull, solid at the mark.
  const words = sd => { const el = lanes.current[sd]; return el ? [el.querySelector('.panel.cur>.mvup'), el.querySelector('.dcurt>.mvdn')] : []; };
  const show = (sd, up, down) => words(sd).forEach((w, i) => { if (w) w.style.opacity = (i ? down : up) || ''; });
  const fadeOut = (sd, D) => words(sd).forEach(w => { const o = w && +getComputedStyle(w).opacity; if (o) keepAnim(sd, w.animate([{ opacity: o }, { opacity: 0 }], { duration: Math.max(1, D), easing: 'linear', fill: 'forwards' })); });
  const keepAnim = (sd, a) => { a.side = sd; anims.current.push(a); };   // each side can be caught on its own while the other finishes
  // Kyle (Dec 26, on "Move down"): "Don't love how it animated in. And you barely see it." So it works like "Move up": it stands
  // still at the top of his side while he slides off it. .dcurt is his own colour above his name; its lower edge moves with him and
  // uncovers the words. The next player waits out of sight (held back by as much as the lane has moved) and whips in on release.
  const kids = sd => { const el = lanes.current[sd]; return el ? [el.querySelector(':scope>.panel.next'), el.querySelector('.dcurt>.mvdn')] : []; };
  const setOff = (sd, y) => { off.current[sd] = y; const el = lanes.current[sd]; if (!el) return; el.style.transform = y ? `translate3d(0,${y}px,0)` : ''; kids(sd).forEach(k => { if (k) k.style.translate = y > 0 ? `0 ${-y}px` : ''; }); };
  // Kyle (Dec 26): "As I pull a player up should I be pulling his image up, but the drawer stays pinned down and as he slides
  // up. It reveals a move up. To make it feel like you are flicking him up." Only his photo follows the finger; the panel stays, and "Move up" is what he was standing in front of.
  const pic = useRef({ left: 0, right: 0 });             // how far each photo is pulled up, px
  // Later that day: "Make it feel heavier. Not go up so much. Come back down hard. Like you drop it from 56-64 pixels." So he
  // lags the finger, is 62px up at the mark and never gets past 64, and letting go is a fall, not an ease.
  const LIFT = 62, lift = d => Math.min(64, d * LIFT / COMMIT);
  const picEl = sd => { const p = lanes.current[sd] && lanes.current[sd].querySelector('.panel.cur'); return p && p.querySelector('.cutout'); };
  const setPic = (sd, y) => {
    const im = picEl(sd); pic.current[sd] = y; if (im) im.style.translate = y ? `0 ${-y}px` : '';
  };
  // Let go: he falls back over the words, speeding up all the way, and lands with a thud (a small squash, one low bounce, a
  // buzz). up = the call is made: a quick flick that let go low is carried up to the full height first, so every call lands hard.
  const thud = useRef(0);
  const dropPic = (sd, up) => {
    const y = pic.current[sd], im = picEl(sd); if (!im || !y) return;
    const top = up ? Math.max(y, 60) : y, k = Math.min(1, ms('slow') / 545), a = top > y + 1 ? 90 * k : 0, b = 175 * k * Math.sqrt(top / 60), c = 130 * k * Math.sqrt(top / 60), all = a + b + c, fall = 'cubic-bezier(.5,0,.95,.55)';
    const at = (px, sq, ms, easing) => ({ translate: `0 ${-px}px`, scale: `1 ${sq}`, offset: Math.min(1, ms / all), easing });
    fadeOut(sd, a + b);   // gone by the time he is back in front of it
    im.style.transformOrigin = '50% 100%';
    keepAnim(sd, im.animate([at(y, 1, 0, 'cubic-bezier(.2,.7,.4,1)'), ...(a ? [at(top, 1, a, fall)] : []), at(0, 1 - .05 * top / 60, a + b, 'cubic-bezier(.1,.6,.5,1)'), at(4 * top / 60, 1, a + b + c * .45, 'cubic-bezier(.5,0,.9,.5)'), at(0, 1, all, 'linear')].map((f, i) => i || a ? f : { ...f, easing: fall }), { duration: all, fill: 'forwards' }));
    clearTimeout(thud.current); if (k > .1 && top > 20) { const quick = up && !armed.current; thud.current = setTimeout(() => quick ? clickFeel('up') : haptic(up ? 22 : 12), a + b); }   // a quick flick never reached the mark, so its click comes on landing
  };
  const halt = sd => { const mine = a => !sd || !a.side || a.side === sd; anims.current.filter(mine).forEach(a => a.cancel()); anims.current = anims.current.filter(a => !mine(a)); };
  const applyDrag = (side, dy) => {
    const d = side ? Math.abs(dy) : 0, seen = sstep((d / COMMIT - .5) * 2);
    for (const sd of side ? [side] : ['left', 'right']) {   // the other side stays put
      const o = dy > 0 && side ? pull(d) : 0, y = dy < 0 && side ? lift(d) : 0;
      if (off.current[sd] !== o) setOff(sd, o);
      if (y || pic.current[sd]) setPic(sd, y);
      show(sd, dy < 0 ? seen : 0, dy > 0 ? seen : 0);
    }
    if (d >= COMMIT !== armed.current) { armed.current = d >= COMMIT; if (gs.current.on) clickFeel(armed.current && (dy < 0 ? 'up' : 'down')); }   // Kyle (Dec 27): a full click once letting go makes the call, a light one when you back out
  };
  const demo = useRef(null);
  const demoDrag = x => { if (!busy.current && !gs.current.side) { demo.current = x.side; applyDrag(x.side, x.dy); } };   // the first-time tip shows the same move
  // Slide a lane from where it is. v = the finger's speed (px/ms): the curve starts at that speed and eases to a stop.
  const slide = (sd, to, D, v = 0, whip = false) => {
    const el = lanes.current[sd], from = off.current[sd]; if (!el || from === to) return;
    const k = Math.max(0, Math.min(2.6, v * D / Math.max(1, Math.abs(to - from))));
    keepAnim(sd, el.animate([{ transform: `translate3d(0,${from}px,0)` }, { transform: `translate3d(0,${to}px,0)` }], { duration: D, easing: cb(whip ? [.18, .72, .2, 1] : [.32, +(.32 * k).toFixed(3), .36, 1]), fill: 'forwards' }));
    // Eased back: the words and the one waiting keep still on screen. Sent away: the one waiting catches up and lands with the lane.
    const ease = to ? cb([.2, .8, .3, 1]) : cb([.32, +(.32 * k).toFixed(3), .36, 1]);
    if (from > 0) kids(sd).forEach((n, i) => { if (n && !(to && i)) keepAnim(sd, n.animate([{ translate: `0 ${-from}px` }, { translate: '0 0px' }], { duration: to ? D * .5 : D, easing: ease, fill: 'forwards' })); });
  };
  const settle = sd => {                                 // let go early: he eases back
    const D = ms('base'); armed.current = false;
    if (off.current[sd]) fadeOut(sd, D * .6); slide(sd, 0, D); dropPic(sd);
  };
  // Catch a side that is still easing back: carry on from exactly where it is. side = only that one; the other finishes by itself.
  const grab = side => {
    const at = (side ? [side] : ['left', 'right']).filter(sd => lanes.current[sd]).map(sd => {
      const im = picEl(sd), busyNow = anims.current.some(a => a.side === sd);
      return { sd, y: busyNow ? new DOMMatrix(getComputedStyle(lanes.current[sd]).transform).m42 : off.current[sd],
        up: im && pic.current[sd] && busyNow ? Math.max(0, -parseFloat(getComputedStyle(im).translate.split(' ')[1]) || 0) : pic.current[sd],
        seen: words(sd).map(w => w ? +getComputedStyle(w).opacity : 0) }; });
    clearTimeout(thud.current); halt(side); for (const { sd, y, up, seen } of at) { setOff(sd, y); setPic(sd, up); show(sd, ...seen); }
  };
  // A touch during the finish hurries it along, so it never holds up a fast swiper.
  const hurry = () => { const f = finish.current; if (!f) return; if (f.skip) return f.skip(); f.fast = true; if (f.start) f.start(); else anims.current.forEach(a => a.updatePlaybackRate(2.6)); };
  const play = x => { if (busy.current) return; busy.current = true; grab(); setHold(null); setGo(x); };
  useLayoutEffect(() => {
    if (!go || !arena.current) return;
    const H = arena.current.clientHeight, { ns, dir, up, down, v, whip } = go;
    const moves = ['left', 'right'].filter(sd => ns[sd] !== cur[sd] || E.done(go.next));
    const rem = Math.max(...moves.map(sd => H - Math.abs(off.current[sd])), 1), still = ms('slow') <= 1;
    let D = ms('slow') * (.6 + .4 * rem / H); if (v > 0) D = Math.max(D * .6, Math.min(D, 2.4 * rem / v)); if (whip) D = ms('slow') * .64; if (still) D = 1; else if (E.done(go.next)) D = Math.min(D, ms('slow') * .85);
    for (const sd of ['left', 'right']) {
      const goes = moves.includes(sd);
      slide(sd, goes ? dir * H : 0, D, sd === down ? v : 0, whip); if (!pic.current[sd]) fadeOut(sd, D * .35); dropPic(sd, up === sd);
    }
    const land = () => { setHist(go.hist); setSess(go.next); setCur(ns); setLock(go.lock || null); setGo(null); setFull(null); };
    if (E.done(go.next) && !still) {                     // the last call: see `full` above
      const was = E.locked(sess), flys = ['left', 'right'].map(sd => { const n = go.next.sorted.indexOf(cur[sd]); return n >= 0 && go.next.total === sess.total && !was.includes(cur[sd]) ? flyFace(sd, n, D * .9) : null; }).filter(Boolean);
      chrome(D); let t, over = false, copied = false;
      // The row and the bar get a copy to carry over. It waits behind the duel while the row is full, so its photos are painted.
      const copy = () => {
        flys.forEach(f => f.end()); const root = arena.current && arena.current.parentElement; if (copied || !root) return; copied = true;
        const box = e => { const q = root.querySelector(e); return q && q.getBoundingClientRect(); }, el = document.createElement('div');
        el.className = 'duel dtail'; el.setAttribute('aria-hidden', 'true'); el.append(root.querySelector('.dspots').cloneNode(true), root.querySelector('.dock').cloneNode(true));
        el.querySelectorAll('img').forEach(im => { im.loading = 'eager'; im.decoding = 'sync'; });
        root.parentElement.insertBefore(el, root); tail.current = { el, undo: box('.dtop [aria-label=Undo]'), x: box('.dtop .xclose') };
      };
      const hand = skip => {                             // skip: a tap goes straight to the list
        if (over) return; over = true; clearTimeout(t); finish.current = null; flys.forEach(f => f.end());
        if (skip === true) { if (tail.current && tail.current.el) tail.current.el.remove(); tail.current = { skip }; } else copy();
        land();
      };
      finish.current = { skip: () => hand(true) };
      t = setTimeout(() => { setFull(go.next); requestAnimationFrame(() => requestAnimationFrame(() => { if (!over) copy(); })); t = setTimeout(hand, ms('fast') * .6); }, D);
      return () => { over = true; clearTimeout(t); finish.current = null; };
    }
    // Pulled down there is no photo to fall, so the one who whips in lands with the buzz.
    const t = setTimeout(land, D), quick = !armed.current, b = whip && !still && !pic.current[up] ? setTimeout(() => quick ? clickFeel('down') : haptic(22), D * .55) : 0;
    return () => { clearTimeout(t); clearTimeout(b); };
  }, [go]);
  // Landed: the player who slid in is now the one on screen, at the same spot, so nothing moves here.
  useLayoutEffect(() => {
    halt(); setOff('left', 0); setOff('right', 0); setPic('left', 0); setPic('right', 0); armed.current = false; busy.current = !!lock;
    if (arena.current) {
      arena.current.querySelectorAll('.dlane>.panel').forEach(p => { p.style.translate = ''; });
      arena.current.querySelectorAll('.mvup,.mvdn').forEach(e => { e.style.opacity = ''; });
    }
  }, [cur]);
  // A copy of a player's cutout that travels between his panel and spot n. up = from the spot to the panel (Undo).
  const flyFace = (sd, n, D, up) => {
    const root = arena.current.parentElement, face = lanes.current[sd].querySelector('.panel.cur .cutout'), spot = root.querySelectorAll('.dspot')[n];
    if (!face || !spot) return null;
    const o = root.getBoundingClientRect(), a = face.getBoundingClientRect(), b = spot.getBoundingClientRect(), k = 34 / a.width;
    const fly = face.cloneNode(true); fly.className = 'dfly'; fly.style.cssText = `left:${a.left - o.left}px;top:${a.top - o.top}px;width:${a.width}px;height:${a.height}px`;
    // Seen through a window as tall as the panels whose lower edge opens over the spots row on the way: a face that is
    // half off the panel (the loser) doesn't jump out over the bar. The window moves, its content moves back by as much.
    const win = document.createElement('div'), hold = document.createElement('div'), HH = arena.current.clientHeight; win.className = 'dflyw'; win.style.height = HH + 'px';
    hold.append(fly); win.append(hold); root.append(win); face.style.visibility = 'hidden';
    const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + 17 - a.top - a.height / 2, fr = [{ transform: 'none' }, { transform: `translate(${x}px,${y}px) scale(${k})` }];
    const open = b.top + 34 - o.top - HH, tl = (e, k) => anims.current.push(e.animate(up ? k.reverse() : k, { duration: D, easing: cb([.5, 0, .3, 1]), fill: 'both' }));
    tl(fly, fr); tl(win, [{ transform: 'none' }, { transform: `translateY(${open}px)` }]); tl(hold, [{ transform: 'none' }, { transform: `translateY(${-open}px)` }]);
    return { end: () => { face.style.visibility = ''; win.remove(); } };
  };
  // The middle bar and the leaders button leave with the panels, and come back with them.
  const chrome = (D, back) => {
    const H = arena.current.clientHeight, go2 = (el, to) => { if (!el) return; const fr = [{ transform: 'translate(-50%,0)' }, { transform: `translate(-50%,${to}px)` }];
      anims.current.push(el.animate(back ? fr.reverse() : fr, { duration: D, easing: cb(back ? motion().enter : [.32, 0, .36, 1]), fill: 'both' })); };
    go2(pwRef.current, H); go2(arena.current.querySelector('.dtop .dmid'), -90);
  };
  // The finish. A beat on the locked spot, then his face goes down into it while the next two drop in.
  useLayoutEffect(() => {
    if (!lock || !arena.current) return;
    const f = finish.current = {}, still = ms('slow') <= 1, D = ms('slow') * 1.1; let t = 0, fly = null, dead = false;
    const end = () => { if (dead) return; dead = true; clearTimeout(t); finish.current = null; setCur(lock.ns); setLock(null); };
    f.start = () => {
      f.start = null; clearTimeout(t); if (still) return end();
      const H = arena.current.clientHeight; fly = flyFace(lock.side, lock.n - 1, D * .8);
      slide('left', H, D); slide('right', H, D);
      if (f.fast) anims.current.forEach(a => a.updatePlaybackRate(2.6));
      Promise.all(anims.current.map(a => a.finished)).then(end, () => {});
      t = setTimeout(end, D * 1.5);
    };
    t = setTimeout(() => f.start && f.start(), still ? 700 : ms('fast') * 1.4);
    return () => { dead = true; clearTimeout(t); finish.current = null; if (fly) fly.end(); };
  }, [lock]);
  // Undo from the results: the panels ride back up while the last two faces come out of their spots.
  useLayoutEffect(() => {
    if (!rise || !arena.current) return;
    if (tail.current) { tail.current.el.remove(); tail.current = null; }
    arena.current.parentElement.querySelectorAll('.dspot em').forEach(e => { e.style.animation = 'none'; });   // the names were already there
    if (ms('slow') <= 1) { setRise(null); return; }
    busy.current = true; const H = arena.current.clientHeight, D = ms('slow') * .9;
    const flys = ['left', 'right'].map(sd => { const n = rise.sorted.indexOf(cur[sd]); return n >= 0 && rise.total === sess.total && !E.locked(sess).includes(cur[sd]) ? flyFace(sd, n, D, true) : null; }).filter(Boolean);
    for (const sd of ['left', 'right']) { setOff(sd, H); slide(sd, 0, D); }
    chrome(D, true); let dead = false;
    const end = () => { if (dead) return; dead = true; clearTimeout(t); finish.current = null; flys.forEach(f => f.end()); halt(); setOff('left', 0); setOff('right', 0); busy.current = false; setRise(null); };
    finish.current = { skip: end }; const t = setTimeout(end, D);
    return end;
  }, [rise]);
  const restart = () => { const n = E.createSession(ids); setSess(n); setCur(pairOf(n, 'right')); setHist([]); setGo(null); setLock(null); };

  // Kyle (Dec 20): Toss-up keeps them in your current order; Skip sets this player aside until a later set.
  const tossUp = () => { if (!cur.left || !cur.right) return; decide(before.indexOf(cur.left) <= before.indexOf(cur.right) ? 'left' : 'right', 'toss'); };
  const skipOne = () => {
    if (busy.current || E.done(sess)) return;
    const next = E.skip(sess), sd = candSide;
    play({ next, ...layoutAfter(next, OTHER[sd]), hist: [...hist, { sess, candSide }], dir: 1, mode: 'skip', down: sd, v: 0 });
  };
  function decide(side, mode = 'pick', v = 0, whip = false) {
    if (busy.current || E.done(sess)) return;
    play({ ...out[OTHER[side]], hist: [...hist, { sess, candSide }], dir: 1, mode, up: side, down: OTHER[side], v, whip });
  }
  // Undo plays the same move backwards: the players rise away and the ones before them come back up from below.
  const undo = () => {
    if (!hist.length || busy.current) return;
    const last = hist[hist.length - 1], ns = pairOf(last.sess, last.candSide), h = hist.slice(0, -1);
    if (E.done(sess)) { setHist(h); setSess(last.sess); setCur(ns); setLock(null); setRise(sess); return; }
    play({ next: last.sess, ns, hist: h, dir: -1, mode: 'undo', v: 0 });
  };

  // Swipe a whole side up (rank higher) or down (rank lower).
  const gs = useRef({});
  // Kyle (Dec 24): the green progress line around the stats is gone; the numbered spots show how far along the set is.
  const pwRef = useRef(null);
  // Kyle (Dec 21): press and hold a face to tag that player (Avoid / Target / Add) without leaving the duel.
  const [hold, setHold] = useState(null);
  const holdT = useRef(0);
  const acts = rowActions(s, set, ui);
  // Kyle (Dec 23): level with the middle bar (or above it) a drag scrolls the stats; below the bar it pulls the player to
  // rank him. GAP px between the two do nothing, so a touch near the edge never does the wrong one.
  const GAP = 10;
  const zone = e => { const w = pwRef.current; if (!w) return 'rank'; const d = e.clientY - w.getBoundingClientRect().bottom; return d <= 0 ? 'stats' : d < GAP ? 'gap' : 'rank'; };
  const pdown = (side, e) => {
    if (e.target.closest('.dhold')) return;
    hurry();
    const z = zone(e); if (z === 'gap') { gs.current = {}; return; }
    if (z === 'stats') { if (pill.current) gs.current = { stats: true, y: e.clientY, top: pill.current.scrollTop, id: e.pointerId, on: false, name: !busy.current && e.target.closest('.pname') ? cur[side] : null }; return; }
    const st = gs.current = { side, y: e.clientY, x: e.clientX, id: e.pointerId, on: false, base: 0, v: 0, ly: e.clientY, lt: e.timeStamp };
    if (hold) setHold(null); clearTimeout(holdT.current);
    holdT.current = setTimeout(() => { if (gs.current === st && !st.on && !busy.current) { st.held = true; haptic(); setHold({ side, id: cur[side] }); } }, 450);
  };
  const pmove = e => {
    const st = gs.current;
    if (st.id !== e.pointerId) return;
    if (st.stats) {
      const dy = e.clientY - st.y;
      if (!st.on && Math.abs(dy) > 4) { st.on = true; e.currentTarget.setPointerCapture(st.id); }
      if (st.on && pill.current) pill.current.scrollTop = st.top - dy;
      return;
    }
    if (!st.side || st.held) return;
    if (busy.current) { st.y = st.ly = e.clientY; st.x = e.clientX; st.lt = e.timeStamp; return; }   // the last call is still landing: this swipe starts the moment it has
    const dy = e.clientY - st.y;
    if (!st.on && Math.hypot(e.clientX - st.x, dy) > 8) clearTimeout(holdT.current);
    if (!st.on) {
      if (Math.abs(dy) <= 8) return;
      st.on = true; e.currentTarget.setPointerCapture(st.id); grab(st.side);
      st.y += Math.sign(dy) * 8;                         // start from zero, not 8px in
      if (demo.current) { applyDrag(demo.current, 0); demo.current = null; }   // the tip was showing the move: that side goes back to rest first
      st.base = off.current[st.side] ? off.current[st.side] / WEIGHT : -pic.current[st.side] * COMMIT / LIFT;
    }
    const dt = e.timeStamp - st.lt; if (dt > 0) { st.v = .6 * (e.clientY - st.ly) / dt + .4 * st.v; st.ly = e.clientY; st.lt = e.timeStamp; }
    st.d = st.base + e.clientY - st.y;
    applyDrag(st.side, st.d);
  };
  const pup = e => {
    const st = gs.current; if (st.id !== e.pointerId) return; gs.current = {}; clearTimeout(holdT.current);
    // Kyle (Dec 22): tap a player's name to open their full player card over the duel; closing it comes back here
    if (st.stats) { if (!st.on && st.name && e.type === 'pointerup') {   // the tap's own click must not land on the card that just opened (it would close it)
        const eat = ev => { ev.stopPropagation(); ev.preventDefault(); removeEventListener('click', eat, true); };
        addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 600);
        ui.push({ type: 'player', id: st.name, seq: before }); } snapPill(); return; }   // Kyle (Dec 22): full card view with peeks (this set, board order)
    if (!st.side || st.held || !st.on || busy.current) return;
    // Past the mark, or a clear flick, makes the call; heading back the other way takes it back.
    const sg = Math.sign(st.d), d = Math.abs(st.d), v = e.timeStamp - st.lt > 70 ? 0 : st.v * sg;
    if (e.type === 'pointerup' && v > -.3 && (d >= COMMIT || (d > 40 && v > .9))) decide(sg < 0 ? st.side : OTHER[st.side], 'pick', Math.max(0, v), true);
    else settle(st.side);
  };
  useEffect(() => {
    const k = e => {
      if (manage) return;
      if (e.key === 'ArrowLeft') decide('left');
      if (e.key === 'ArrowRight') decide('right');
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') undo();
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const hl = (key, side, cur) => {                       // cur = the two players this panel is shown with
    if (!s.highlight || !cur || !BY_ID[cur.left] || !BY_ID[cur.right]) return '';
    const a = parseFloat(BY_ID[cur[side]].s[key]), b = parseFloat(BY_ID[cur[side === 'left' ? 'right' : 'left']].s[key]);
    if (a === b) return '';
    const better = (key === 'age' || g.lowerBetter.includes(key)) ? a < b : a > b;   // younger wins Age, as in Figma
    if (better && isRate(group, key) && !rateOk(BY_ID[cur[side]], BY_ID[cur[side === 'left' ? 'right' : 'left']])) return '';   // Kyle (Dec 22): small samples don't win rate stats
    return better ? 'lead' : '';
  };

  // One player's half. role: cur = on screen, next = one screen above, back = one screen below (Undo).
  const panel = (id, side, role, pair) => {
    if (!id) return html`<div class=${cx('panel pdone', role)} key="done" style="--tc:#03102E"></div>`;   // the last call: plain, the colour of the results screen
    if (id === LOCK) { const k = lock || out[side].lock || (go && go.lock); return html`<div class=${cx('panel plock', role)} key="lock" style=${`--tc:${k ? S.teamColor(BY_ID[k.id].team) : '#03102E'}`}>${k && html`<span>Locked in</span><b>#${k.n}</b>`}</div>`; }
    const p = BY_ID[id], ghost = role !== 'cur';
    const mode = go && go.mode;
    return html`<div class=${cx('panel', side, role)} key=${id} aria-hidden=${ghost ? 'true' : null} style=${`--tc:${S.teamColor(p.team)}`}>
      <div class="pname"><small>${p.first}</small><b style=${`font-size:${p.last.length > 11 ? 17 : p.last.length > 8 ? 19 : 22}px`}>${p.last}</b><span>${p.team}<i class="sp"></i>${posLabel(p)}</span></div>
      <div class="pvals"><div class="pvin">${g.compare.map(k => html`<span class=${hl(k, side, pair)}><em>${p.s[k]}</em></span>`)}</div></div>
      ${!ghost && html`<div class="mvup" aria-hidden="true"><svg viewBox="0 0 14 12"><path d="M7 1 13 11H1Z" /></svg>Move up</div>`}
      <${Portrait} p=${p} />
      <div class="pull"></div>
      ${!ghost && hold && hold.side === side && hold.id === id && html`<div class="dhold" onPointerDown=${e => e.stopPropagation()}>
        <button class=${cx('ra', S.inList(s, 'avoid', id) && 'on avd')} aria-label="Avoid" onClick=${() => { acts.avoid(id); setHold(null); }}><${Icon} n="avoid" s=${28} /><small>Avoid</small></button>
        <button class=${cx('ra', S.inList(s, 'target', id) && 'on tgt')} aria-label="Target" onClick=${() => { acts.target(id); setHold(null); }}><${Icon} n="target" s=${28} /><small>Target</small></button>
        <button class="ra" aria-label="Add to list" onClick=${() => { acts.add(id); setHold(null); }}><${Icon} n="plusc" s=${28} /><small>Add</small></button></div>`}
      ${!ghost && html`<button class="sr" onClick=${() => decide(side)}>Rank ${nm(p)} higher</button>`}
    </div>`;
  };

  if (E.done(sess)) return html`<${Results} s=${s} set=${set} ui=${ui} group=${group} sess=${sess} before=${before} from=${from}
    onAgain=${() => { saved.current = false; resOrder.current = null; restart(); }} tail=${tail} onUndo=${hist.length ? undo : null}
    first=${resOrder.current} onOrder=${o => { resOrder.current = o; keep(true); }} onSaved=${() => { saved.current = true; E.dropSet(group); }} onDrop=${throwAway} />`;

  const progress = E.placedCount(sess);
  return html`<div class="duel">
    <div class="arena" ref=${arena}>
      ${['left', 'right'].map(sd => {
        const o = go && (go.ns[sd] !== cur[sd] || E.done(go.next)) ? go : out[sd];
        return html`<div class=${cx('dlane', sd)} key=${sd} ref=${el => { lanes.current[sd] = el; }} onPointerDown=${e => pdown(sd, e)} onPointerMove=${pmove} onPointerUp=${pup} onPointerCancel=${pup} onWheel=${onPanelWheel}>
          ${panel(cur[sd], sd, 'cur', cur)}${BY_ID[cur[sd]] && html`<div class="dcurt" key="curt" aria-hidden="true" style=${`--tc:${S.teamColor(BY_ID[cur[sd]].team)}`}><div class="mvdn">Move down<svg viewBox="0 0 14 12"><path d="M7 11 1 1H13Z" /></svg></div></div>`}${panel(o.ns[sd], sd, o === go && go.dir < 0 ? 'back' : 'next', o.ns)}</div>`; })}
      <div class="dbar" role="progressbar" aria-label="Set progress" aria-valuemin="0" aria-valuemax=${sess.total} aria-valuenow=${progress}><i style=${`width:${100 * progress / Math.max(1, sess.total)}%`}></i></div>
      <div class="dtop">
        <button class="dbtn" aria-label="Undo" disabled=${!hist.length} onClick=${undo}><${Icon} n="undo" s=${18} /></button>
        <div class="dmid">
          <button class=${cx('dbtn', 'dstar', s.highlight && 'lit')} aria-pressed=${!!s.highlight} aria-label="Highlight category leaders" title="Highlight leaders" onClick=${() => set(S.update(s, x => { x.highlight = !x.highlight; }))}><${Icon} n="leadstar" s=${32} /></button>
        </div>
        <button class="dbtn xclose" aria-label="Close Compare" onClick=${leave}><${Icon} n="close" s=${30} /></button>
      </div>
      <div class="pillwrap" ref=${pwRef}><i class="ptri up"><${Icon} n="up" s=${24} /></i>
        <div class="pill" ref=${pill} onScroll=${onPill} aria-label="Stat categories">${g.compare.map(k => html`<span>${statLabel(group, k)}</span>`)}</div>
        <i class="ptri down"><${Icon} n="down" s=${24} /></i></div>
    </div>
    <${DSpots} sess=${full || (lock ? lock.prev : sess)} full=${!!full} onOpen=${() => setManage(true)} />
    <div class="dock dset">
      <button class="dact" onClick=${skipOne} aria-label="Skip this player for now">Skip</button>
      <button class="dact ask" onClick=${() => { if (BY_ID[cur.left] && BY_ID[cur.right]) ui.sheet({ type: 'share', poll: true, ids: [cur.left, cur.right] }); }} aria-label="Ask friends: share these two as a poll"><${Icon} n="share" s=${22} />Ask</button>
      <button class="dact" onClick=${tossUp} aria-label="Too close to call: keep your current order">Toss-up</button>
    </div>
    ${tip && html`<${DuelHint} arena=${arena} pill=${pill} setDrag=${demoDrag} calls=${sess.asked} wait=${from && from.hero ? opening() + 160 : 450} onDone=${() => setTip(false)} />`}
    ${manage && html`<${Sheet} full title="Compare details" onClose=${() => setManage(false)}>${close => html`
      <div class="shead light"><span></span><b>${typeof from === 'string' ? from : S.boardLabel(group)} · ${sess.asked} calls</b><button class="tbtn" onClick=${close}>Done</button></div>
      <div class="scroll pick">
        <h3 class="sect">Ranked so far</h3>
        ${sess.sorted.map((id, i) => html`<div class="srow static"><span class="rk">${i + 1}</span><${Thumb} p=${BY_ID[id]} size=${48} /><span class="who"><b>${nm(BY_ID[id])}</b><${Meta} p=${BY_ID[id]} /></span></div>`)}
        <h3 class="sect">Still to place</h3>
        ${[sess.cand, ...sess.queue].filter(Boolean).map(id => html`<div class="srow static"><span class="rk">–</span><${Thumb} p=${BY_ID[id]} size=${48} /><span class="who"><b>${nm(BY_ID[id])}</b><${Meta} p=${BY_ID[id]} /></span></div>`)}
        <p class="foot">${sess.inferred} matchups were settled automatically by your earlier calls.</p>
      </div>
      <div class="btnrow pad"><button class="ghost" onClick=${() => { restart(); close(); }}>Restart</button>
        <button class="ghost danger" onClick=${() => { close(); setTimeout(leave, 230); }}>Exit Compare</button></div>`}
    </${Sheet}>`}
  </div>`;
}

// ---------------------------------------------------------------- into the duel and back
// Kyle (Dec 26): "a smoother transition to go into the compare. Maybe kind of like a continuation of the random animation,
// but it grows and lands in the full compare mode as well the elements transition out." The two halves of the hero spin
// through the faces of the set while the hero grows to the whole screen, and stop on the first matchup. The edges of the
// growing box push the page away: what is above it goes up, what is below it goes down. The duel's own pieces (middle bar,
// top buttons, spots, bottom bar) slide in from the edges near the end. Leaving plays it the other way, without the spin.
// The faces roll down the way the next player always comes in: the real panel is the top of the strip, so nothing is swapped at the end.
const opening = () => ms('slow') * 1.6 + ms('fast') * .4;
const page = () => { const h = document.querySelector('.stage>.screen .chero'); return h && { hero: h, scr: h.closest('.screen') }; };
// Everything on the Compare page around the hero, split by the side it leaves on.
function around({ hero, scr }) {
  const list = hero.closest('.scroll'), main = hero.closest('.cmain'), kids = [...scr.children], at = kids.indexOf(list), rows = [...list.children];
  return { up: kids.slice(0, at), down: [...rows.slice(rows.indexOf(main) + 1), ...kids.slice(at + 1)] };
}
// A copy of one player's half of the hero, for the spin. Only players with a photo are used.
function faceCell(id) {
  const d = document.createElement('div'), im = new Image(); d.style.setProperty('--tc', S.teamColor(BY_ID[id].team));
  im.alt = ''; im.decoding = 'sync'; im.src = PHOTOS[id] || IMG(id);
  if (PHOTOS[id]) { const w = document.createElement('div'); w.className = 'cutout ownwrap'; im.className = 'own'; w.append(im); d.append(w); } else { im.className = 'cutout'; d.append(im); }
  return d;
}
export function morphRef(el, v) {
  if (!el || !(v.from && v.from.hero)) return;
  if (!el._mIn) { el._mIn = true; if (ms('base') > 1) openDuel(el, v); }
  else if (v.leaving && !el._mOut) { el._mOut = true; queueMicrotask(() => closeDuel(el)); }   // after this redraw, so the tab bar is back on the page
}
const inView = (H, E) => H.bottom > E.top && H.top < E.bottom;
const boxOf = (H, E) => `inset(${Math.max(0, H.top - E.top)}px ${Math.max(0, E.right - H.right)}px ${Math.max(0, E.bottom - H.bottom)}px ${Math.max(0, H.left - E.left)}px)`, OPENBOX = 'inset(0px 0px 0px 0px)';
// The duel's own pieces and where each one waits off screen.
function pieces(el, H) {
  const q = s => el.querySelector(s), spots = q('.dspots'), dock = q('.dock'), low = (spots ? spots.offsetHeight : 0) + (dock ? dock.offsetHeight : 0);
  const [undo, mid, x] = q('.dtop') ? q('.dtop').children : [];
  return { bar: [[spots, `translateY(${low}px)`], [dock, `translateY(${low}px)`]],
    rest: [[undo, 'translateY(-110px)'], [x, 'translateY(-110px)'], [mid, 'translate(-50%,-110px)', 'translate(-50%,0)']] };
}
// Play, the two dots, the refresh icon and the Continue label sit on the hero, which the duel covers: copies on top of it shrink away, or grow back in.
function controls(el, pg, H, E, play) {
  const lay = document.createElement('div'); lay.className = `${pg.hero.className} dopen`; lay.style.cssText = `--pp:${pg.hero.style.getPropertyValue('--pp') || 0};left:${H.left - E.left}px;top:${H.top - E.top}px;width:${H.width}px;height:${H.height}px`;
  pg.hero.closest('.cmain').querySelectorAll('.cplay,.cdots,.cnew,.ckept,.cpull').forEach(n => { const c = n.cloneNode(true), base = getComputedStyle(n).transform.replace('none', ''); lay.append(c); play(c, base + ' scale(1)', base + ' scale(0)'); });
  el.append(lay); return lay;
}
// Kyle (Dec 26): "Have the stat scroll wheel stay centered from the start", then "grow from within itself center mask reveal".
// It never moves or scales: a mask opens from its own center, to a dot as wide as the wheel and then up and down. Leaving closes it.
const WHEEL = [{ clipPath: 'inset(50% 50% 50% 50% round 21px)' }, { clipPath: 'inset(calc(50% - 21px) 0% calc(50% - 21px) 0% round 21px)', offset: .3 }, { clipPath: 'inset(0% 0% 0% 0% round 21px)' }];
function openDuel(el, v) {
  const slideUp = () => el.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: ms('slow'), easing: cb(motion().enter) });
  const pg = page(), arena = el.querySelector('.arena'), lanes = [...el.querySelectorAll('.dlane')]; if (!pg || !arena || lanes.length < 2) return slideUp();
  const H = pg.hero.getBoundingClientRect(), E = el.getBoundingClientRect(), R = arena.getBoundingClientRect(); if (!inView(H, E)) return slideUp();
  const { enter, move } = motion(), A = [], bin = [], G = ms('slow') * 1.25, T = opening(), D = ms('slow') * 1.6;
  const add = (e, from, to, dur, delay = 0, ease = move) => { if (e) A.push(e.animate([from, to], { duration: dur, delay, easing: cb(ease), fill: 'both' })); };
  const tr = (e, a, b, ...r) => add(e, { transform: a }, { transform: b }, ...r);
  add(el, { clipPath: boxOf(H, E) }, { clipPath: OPENBOX }, G);
  const { up, down } = around(pg), dyU = Math.min(0, E.top - H.top), dyD = Math.max(0, E.bottom - H.bottom);
  up.forEach(e => tr(e, 'none', `translateY(${dyU}px)`, G)); down.forEach(e => tr(e, 'none', `translateY(${dyD}px)`, G));
  const tabs = v.from.tabs; if (tabs) { el.closest('.app').append(tabs); bin.push(tabs); tr(tabs, 'none', `translateY(${dyD}px)`, G); }
  bin.push(controls(el, pg, H, E, (c, on, off) => tr(c, on, off, ms('fast'), 0, motion().exit)));
  const w = el.querySelector('.pillwrap'); if (w) A.push(w.animate(WHEEL, { duration: ms('slow'), delay: ms('fast') * .5, easing: cb(move), fill: 'both' }));
  // The strips. Below the real panel (as tall as the arena) hang the hero's halves: a few faces from the set, then the one showing now.
  const showing = [...pg.hero.querySelectorAll('.cpair>div')], pool = v.ids.filter(id => PHOTOS[id] || BY_ID[id].img), W = R.height, P = H.height;
  const spin = !v.kept && pool.length > 2;
  const cut = el.querySelector('.panel.cur .cutout'), dy = cut ? H.bottom - cut.getBoundingClientRect().bottom : 0;   // a set picked up again: no spin, the bar follows the faces
  lanes.forEach((ln, k) => {
    if (!spin) return settle(ln, H, (e, a, b) => tr(e, b, a, G));
    const cur = ln.querySelector('.panel.cur .pname b'), reel = document.createElement('div'); reel.className = 'dreel'; reel.style.setProperty('--p', P + 'px');
    // Neighbours are never the same face, on a strip or side by side.
    const faces = Array.from({ length: 3 + k }, (_, i) => pool[(i * 2 + 2 + k * 3) % pool.length]).filter((id, i, a) => id !== a[i - 1]);
    reel.append(...faces.map(faceCell), showing[k].cloneNode(true)); ln.append(reel); bin.push(reel);
    tr(ln, `translate3d(0,${H.top - R.top - W - P * faces.length}px,0)`, 'translate3d(0,0,0)', D + k * (T - D), 0, [.4, 0, .14, 1]);
  });
  const p = pieces(el, W);
  p.bar.forEach(([e, off]) => spin ? tr(e, off, 'none', T - G * .5, G * .5, enter) : tr(e, `translateY(${dy}px)`, 'none', G)); p.rest.forEach(([e, off, on = 'none'], i) => tr(e, off, on, T * .5, T * .5, enter));
  // A tap skips to the end. The glass also keeps early taps off buttons that are still arriving.
  let over = false; const g = guard(el.closest('.app'), () => end()); g.style.zIndex = 99;
  const end = () => { if (over) return; over = true; A.forEach(a => a.cancel()); bin.forEach(n => n.remove()); stretchHero(pg.hero, 0); haptic(); g.done(); };
  Promise.all(A.map(a => a.finished)).then(end, () => {}); setTimeout(end, T + 400);
}
// The hero's look for one lane: its face standing on the hero's lower edge at the hero's size, its names and stats gone up.
function settle(ln, H, tr) {
  const cut = ln.querySelector('.panel.cur .cutout'); if (!cut) return;
  const c = cut.getBoundingClientRect(); tr(ln, 'translate3d(0,0,0)', `translate3d(0,${H.bottom - c.bottom}px,0)`);
  cut.style.transformOrigin = '50% 100%'; tr(cut, 'translateX(-50%)', `translateX(-50%) scale(${(H.height - 12) / Math.max(1, cut.offsetHeight)})`);
  tr(ln.querySelector('.panel.cur .pvals'), 'none', 'translateY(-240px)');
}
function closeDuel(el) {
  const D = ms('base'), o = { duration: D, easing: cb(motion().exit), fill: 'forwards' }, tr = (e, a, b) => e && e.animate([{ transform: a }, { transform: b }], o);
  const pg = page(), E = el.getBoundingClientRect(), H = pg && pg.hero.getBoundingClientRect(), nav = document.querySelector('nav.tabbar');
  if (!pg || !inView(H, E)) { tr(el, 'none', 'translateY(100%)'); return; }
  const { up, down } = around(pg), dyU = Math.min(0, E.top - H.top), dyD = Math.max(0, E.bottom - H.bottom), back = (e, dy) => e && e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: D, easing: cb(motion().exit), fill: 'backwards' });
  up.forEach(e => back(e, dyU)); down.forEach(e => back(e, dyD)); back(nav, dyD);
  const arena = el.querySelector('.arena');
  if (!arena) {                                          // from the finished list: it closes down into the hero as one piece
    const dy = H.bottom - E.bottom; el.animate([{ transform: 'translateY(0px)', clipPath: OPENBOX }, { transform: `translateY(${dy}px)`, clipPath: `inset(${Math.max(0, H.top - dy - E.top)}px 0px 0px 0px)` }], o); return; }
  el.animate([{ clipPath: OPENBOX }, { clipPath: boxOf(H, E) }], o);
  // The spots and the bottom bar stay right under the faces, so the list closes over them with no gap.
  const cut = el.querySelector('.panel.cur .cutout'), dy = cut ? H.bottom - cut.getBoundingClientRect().bottom : 0;
  el.querySelectorAll('.dlane').forEach(ln => settle(ln, H, tr));
  const p = pieces(el, arena.clientHeight); p.bar.forEach(([e]) => tr(e, 'none', `translateY(${dy}px)`)); p.rest.forEach(([e, off, on = 'none']) => tr(e, on, off));
  const w = el.querySelector('.pillwrap'); if (w) w.animate(WHEEL, { duration: D - ms('fast') * .4, easing: cb(motion().move), fill: 'both', direction: 'reverse' });
  controls(el, pg, H, E, (c, on, off) => c.animate([{ transform: off }, { transform: on }], { duration: ms('fast'), delay: D - ms('fast'), easing: cb(motion().enter), fill: 'both' }));
}

// A sheet of glass over the results while they arrive, and a moment longer, so a tap or swipe meant for the duel can't
// press a button that has just turned up under the finger. A touch on it calls onTap (skip to the end).
function guard(root, onTap, hold = 450) {
  const g = document.createElement('div'); g.className = 'rguard'; root.append(g);
  if (onTap) g.addEventListener('pointerdown', onTap);
  g.done = () => setTimeout(() => g.remove(), hold); if (!onTap) g.done(); return g;
}
// The move from the duel to the list, and back again for Undo. Kyle (Dec 26): "Not so sure I love the movement of the circles
// going from horizontal and moving to the vertical." So nothing travels between the two any more: the numbered row and the
// buttons drop away as one piece, and the rows come up one after another, first place first, like a suggested set does.
function flight(root, t, back, done) {
  const { el } = t, tbl = root.querySelector('.rflist'), rows = [...tbl.querySelectorAll('.prow')], o = root.getBoundingClientRect();
  root.append(el);
  const D = ms('base') * 1.15, GAP = ms('fast') * .24, IN = ms('fast') * .8, T = IN + D + GAP * rows.length, A = [];
  const { enter, exit } = motion();
  const add = (e, from, to, delay = 0, dur = D, ease = enter) => { if (e) A.push(e.animate([{ transform: from }, { transform: to }], { duration: dur, delay, endDelay: Math.max(0, T - delay - dur), easing: cb(ease), fill: 'both' })); };
  const flip = (e, r) => { if (!e || !r) return; const q = e.getBoundingClientRect(); add(e, `translate(${r.left + r.width / 2 - q.left - q.width / 2}px,${r.top + r.height / 2 - q.top - q.height / 2}px) scale(${r.width / q.width})`, 'none'); };
  flip(root.querySelector('.rfu'), t.undo); flip(root.querySelector('.rfx'), t.x);
  const box = tbl.getBoundingClientRect(), under = o.bottom - box.top + 10, list = [tbl.querySelector('.colhead'), ...rows].filter(Boolean);
  const tops = list.map(e => e.getBoundingClientRect().top - box.top);   // measure everything first, then move
  tbl.classList.add('flying');
  list.forEach((e, i) => add(e, `translateY(${Math.max(80, under - tops[i])}px)`, 'none', IN + GAP * Math.max(0, i - 1)));
  const head = [...root.querySelectorAll('.lhead, .rstat')], up = head[head.length - 1].getBoundingClientRect().bottom - head[0].getBoundingClientRect().top + 20;
  head.forEach(e => add(e, `translateY(${-up}px)`, 'none', IN));
  add([...root.querySelectorAll('.hicons>*')].find(e => !e.matches('.rfu,.rfx')), 'translateY(-100px)', 'none', IN);
  const bar = [...el.querySelectorAll('.dspots,.dock')], down = bar.length ? o.bottom - bar[0].getBoundingClientRect().top + 20 : 0;
  bar.forEach(e => add(e, 'none', `translateY(${down}px)`, 0, D * .75, exit));
  const btns = root.querySelector('.ractions2'); add(btns, `translateY(${btns.offsetHeight + 10}px)`, 'none', T - D);
  if (back) A.forEach(a => a.reverse());
  let over = false; const g = guard(root, () => end());
  const end = () => {
    if (over) return; over = true; g.done();
    if (back) { done(); return; }
    tbl.classList.remove('flying'); A.forEach(a => a.cancel()); el.remove();
  };
  Promise.all(A.map(a => a.finished)).then(end, () => {}); setTimeout(end, T + 400);
}

function Results({ s, set, ui, group, sess, before, from, onAgain, onUndo, first, onOrder, onSaved, onDrop, tail }) {
  // Kyle (Dec 22): the result arrives as a final list in the app's own rows (Night look on the dark screen): rank, name,
  // team and position, the Compare columns. Hold and drag to adjust it right here; the ▲/▼ marks follow against the order
  // before the duel. Whatever order is on screen is what Save and Share use. Rows rise into place, last rank first.
  // Kyle (Dec 27, on "Set done" turning into "Rankings updated"): "Should it be just the next actions options?" So the title
  // stays, the line under it ticks off the boards that changed, and only the buttons trade places.
  const [saved, setSaved] = useState(false);
  const [order, setOrder] = useState(() => (first || sess.sorted).slice());
  const tblRef = useRef(null), rootRef = useRef(null), leaving = useRef(false);
  const [flown] = useState(() => !!(tail && tail.current));   // arrived from the duel (not reopened later)
  useLayoutEffect(() => { const t = tail && tail.current; if (t && t.el) flight(rootRef.current, t, false); else { if (tail) tail.current = null; if (t) guard(rootRef.current); } }, []);
  const back = () => { if (leaving.current) return; leaving.current = true; const t = tail && tail.current; if (t && t.el && ms('base') > 1) flight(rootRef.current, t, true, onUndo); else onUndo(); };
  const adpR = useAdp(s), c = { ...cmpCols(s, group, adpR, order) };
  c.leaders = s.highlight !== false ? leadersOf(order, c) : null;   // gold leaders within this set, like a list
  const left = useMemo(() => { const b = S.listById(s, 'compare').players; return S.boardIds(s, group).filter(id => b.includes(id) && !order.includes(id)); }, [saved]);
  // Kyle (Dec 23): after saving, clear next steps. A new set = whoever is still waiting in Compare, or a suggested one.
  const again = () => {
    const ids = left.length >= 2 ? left.slice(0, SET_MAX) : suggestSet(s, group, adpR);
    if (ids.length < 2) { ui.toast('Every player near the top has been compared recently.'); return; }
    if (left.length < 2) set(S.update(s, x => { x.suggested = { ...x.suggested, [group]: ids }; }));   // so the next one comes from another part of the board
    ui.pop(); ui.goCompare(group, ids);
  };
  const boards = ['Overall', S.boardLabel(group), ...new Set(order.flatMap(id => BY_ID[id].pos))];
  const prior = before.filter(x => order.includes(x));   // skipped players don't count
  const save = () => {
    if (saved) return;
    let ns = S.writeBoardOrder(s, 'overall', order);
    // Kyle (Dec 20): a finished set clears out of Compare (skipped players stay for a later set), and is remembered
    // so suggested sets move on to players you haven't settled yet.
    ns = S.toggleInList(ns, 'compare', order, false);
    ns = S.update(ns, x => { x.rankedCount = (x.rankedCount || 0) + 1; x.settled = [...order, ...(x.settled || []).filter(id => !order.includes(id))].slice(0, 300); });
    set(ns); setSaved(true); onSaved && onSaved(); if (!s.rankedCount) ui.toast('You earned your crown. See it in Profile.', 'green');   // Kyle (Dec 23): first saved set = the crown. After that the line under the title says it, so nothing covers the next steps
  };
  const move = (from, to) => { const n = order.slice(); const [m] = n.splice(from, 1); n.splice(to, 0, m); setOrder(n); onOrder && onOrder(n); };
  // Kyle (Dec 23): closing a finished set asks first, so the X can't lose it.
  const shut = () => saved ? ui.pop() : ui.confirm({ text: 'Save this set to your rankings?', action: 'Save', onYes: () => { save(); ui.pop(); },
    alt: { label: 'Leave without saving', danger: true, onYes: onDrop || ui.pop }, cancel: 'Cancel' });
  useRankRoll(tblRef, 'set', order.join(), id => order.indexOf(id) + 1);
  const lift = e => { if (saved || e.target.closest('.ractions, button:not(.tapfor)')) return; holdLift(e, tblRef.current, (from, to) => { const pid = order[from]; move(from, to); return pid; }, null, { rank: id => order.indexOf(id) + 1, marks: true }); };
  const rankCell = (id, k) => { const mv = prior.indexOf(id) - k;
    return html`<span class="rrk"><span class="rkn">${k + 1}</span><i class=${cx('mv', mv > 0 && 'up', mv < 0 && 'down')}>${mv > 0 ? `▲${mv}` : mv < 0 ? `▼${-mv}` : '–'}</i></span>`; };
  return html`<div class=${cx('results rfinal', flown && 'flown')} ref=${rootRef}>
    <${Header} right=${html`${onUndo && html`<${Presence} show=${!saved} render=${m => html`<button class=${cx('dbtn rfu', m)} aria-label="Undo last call" onClick=${back}><${Icon} n="undo" s=${18} /></button>`} />`}<${LeadBtn} s=${s} set=${set} /><button class="dbtn xclose rfx" aria-label="Close" onClick=${shut}><${Icon} n="close" s=${30} /></button>`}
      sub=${html`<div class="lhead"><span class="rcrown"><${Icon} n="crown" s=${32} w=${1.8} /></span><b>Set done</b><span class="cnt">${order.length}</span></div>
        <div class=${cx('rstat', saved && 'on')} role="status"><b><span aria-hidden=${saved}>Will update</span><span aria-hidden=${!saved}>Updated</span></b><div>${boards.map((b, i) => html`<span key=${b} style=${`--i:${i}`}><i><${Icon} n="check" s=${14} w=${3} /></i>${b}</span>`)}</div></div>`} />
    <div class="scroll body rtable rflist" ref=${tblRef}>
      <${ColHead} s=${s} c=${c} onCols=${() => ui.sheet({ type: 'cols', group })} />
      ${order.map((id, k) => html`<${PlayerRow} key=${id} n=${k} s=${s} id=${id} rank=${rankCell(id, k)} c=${c} pic=${PIC} style=${`--i:${order.length - 1 - k}`}
        rowRef=${el => { if (el) { el.dataset.k = k; el.dataset.key = id; el.onpointerdown = lift; } }}
        onOpen=${x => ui.push({ type: 'player', id: x, seq: order })} actions=${rowActions(s, set, ui)} />`)}
    </div>
    <div class="ractions2">
      <${Presence} show=${!saved} render=${m => html`<div class=${cx('rnow', m)}><button class="primary wide" onClick=${save}>Save and clear this set</button>
      <div class="btnrow"><button class="ghost onDark" onClick=${() => ui.sheet({ type: 'share', poll: true, ids: order.slice(0, 2) })}><${Icon} n="share" s=${17} />Share as poll</button>
        <button class="ghost onDark" onClick=${onAgain}><${Icon} n="undo" s=${17} />Rank again</button></div></div>`} />
      ${saved && html`<div class="rnext" key="next"><button class="primary wide" onClick=${again}><b>Rank a new set</b><small>${left.length >= 2 ? `${Math.min(left.length, SET_MAX)} ${group} waiting in Compare` : `Picks ${SET_SIZE} ${group} close together on your board`}</small></button>
        <div class="btnrow">
          <button class="ghost onDark" onClick=${() => { ui.pop(); ui.sheet({ type: 'pick', listId: 'compare', group }); }}><${Icon} n="plus" s=${20} />Add players</button>
          <button class="ghost onDark" onClick=${() => { ui.pop(); ui.tab('rankings'); }}><${Icon} n="rankings" s=${20} />My rankings</button>
          <button class="ghost onDark" onClick=${() => ui.sheet({ type: 'share', title: `My ${group} ranking`, ids: order })}><${Icon} n="share" s=${20} />Share</button></div></div>`}
    </div>
  </div>`;
}
