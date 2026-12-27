// Small moments (Kyle, Dec 23: he picked ideas 15, 16 and 17): rank numbers roll to their new value, a dragged player
// carries the name of the tier it enters, and the crown drops onto Profile after the first saved Compare set.
// Everything reads the motion tokens, and none of it runs with Reduce Motion on.
import { html, useEffect, useLayoutEffect, useRef } from './vendor/preact-htm.js';
import { Icon } from './icons.js';
import { ms, ease, motion, cb } from './motion.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- rolling numbers ----------
// Like an odometer: number n sits at (n - v) lines, so climbing the board brings the smaller numbers down from above.
// One value v per element: a second tap mid-roll carries on from wherever the number is now.
const LIVE = new Map();
let raf = 0;
const draw = st => {
  const n = Math.floor(st.v + 1e-6), f = st.v - n;
  if (n !== st.n) { st.n = n; st.a.textContent = n; st.b.textContent = n + 1; }
  st.a.style.translate = `0 ${-f * st.h}px`; st.b.style.translate = `0 ${(1 - f) * st.h}px`;
};
const stop = (el, st) => { st.box.remove(); el.classList.remove('rolling'); LIVE.delete(el); };
// A finished roll goes once the text under it shows the same number; after a drop that can take the redraw a frame or two.
const finish = (el, st) => {
  if (el.firstChild && +el.firstChild.nodeValue === st.to) return stop(el, st);
  if (!st.wait) st.wait = setTimeout(() => { st.wait = 0; if (LIVE.get(el) === st && !st.hold && st.v === st.to) stop(el, st); }, 600);
};
const tick = now => {
  raf = 0; let busy = false;
  for (const [el, st] of LIVE) {
    if (!el.isConnected) { stop(el, st); continue; }
    const t = Math.min(1, Math.max(0, (now - st.t0) / st.dur));
    if (t >= 1) { if (st.v !== st.to) { st.v = st.to; draw(st); } if (!st.hold) finish(el, st); continue; }   // held: a drag is still on
    busy = true;
    st.v = st.from + (st.to - st.from) * st.ease(t); draw(st);
  }
  if (busy) raf = requestAnimationFrame(tick);
};
// el already shows the new number; the roll plays over it. delay holds the old number (a dragged row lands first).
// hold keeps the rolled number showing after it lands, for a drag that hasn't been dropped yet (releaseRanks ends it).
// snap: no roll, the new number is simply there (held the same way).
export function rollNumber(el, from, to, delay = 0, hold = false, snap = false) {
  if (!el || !(from > 0) || !(to > 0)) return;
  let st = LIVE.get(el);
  if (st) { delay = 0; if (!hold && st.v === to) return stop(el, st); if (st.to === to) { st.hold = hold; return; } }
  else if (from === to || (still() && !hold)) return;
  if (!st) {
    const cs = getComputedStyle(el), h = el.offsetHeight; if (!h) return;
    const box = document.createElement('span'), a = document.createElement('i'), b = document.createElement('i');
    box.className = 'rroll'; box.setAttribute('aria-hidden', 'true'); box.style.color = cs.color; box.style.lineHeight = h + 'px';
    if (cs.textAlign === 'right' || cs.textAlign === 'end') box.classList.add('r');
    box.append(a, b); el.append(box); el.classList.add('rolling');
    LIVE.set(el, st = { box, a, b, h, v: from, n: null });
  }
  const steps = Math.abs(to - st.v);
  Object.assign(st, { from: st.v, to, hold, t0: performance.now() + delay, dur: still() ? 1 : hold ? ms('fast') * 1.4 : steps <= 1 ? ms('base') : Math.min(ms('slow') * 1.8, ms('slow') + steps * 45), ease: ease(steps <= 1 ? 'move' : 'enter') });
  if (snap) st.v = st.from = to;
  draw(st);
  if (snap) return;
  if (!raf) raf = requestAnimationFrame(tick);
}
// Kyle (Dec 23): the ranks change while you drag, each time the player passes someone. els = every row in order (tiers
// too), from = the dragged one, live = { rank(id), group(id) }: a board's places keep their numbers and the players trade
// them, within one position when the board shows position ranks. Returns a function to call with the new place.
// Only the dragged player's number rolls. The player he passes just has the new number, switched while his row is hidden
// behind the dragged one (PEND holds it until then), so he comes out already showing it.
const PEND = new Map(); let pendRaf = 0;                 // row -> { n, was, me, t0, side }; side = where it ends up: -1 above the dragged row, 1 below
const mid = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
const swap = (row, p) => { PEND.delete(row); rollNumber(row.querySelector('.rk .rkn'), p.was, p.n, 0, true, true); };
const flushRanks = () => { cancelAnimationFrame(pendRaf); pendRaf = 0; for (const [row, p] of [...PEND]) swap(row, p); };
const watch = () => {
  pendRaf = 0;
  for (const [row, p] of [...PEND]) {
    const d = mid(row) - mid(p.me);
    if (Math.abs(d) < row.offsetHeight / 2 - 12 || Math.sign(d) === p.side || performance.now() - p.t0 > 600) swap(row, p);   // covered, or already past it (a quick flick)
  }
  if (PEND.size) pendRaf = requestAnimationFrame(watch);
};
let DRAG = null, dragT = 0;                              // player id -> { el, n }: what each row shows right now, kept until the drop has settled
export function liveRanks(els, from, live) {
  const is = el => !!el && el.classList.contains('prow'), me = els[from];
  if (!live || !is(me)) return Object.assign(() => {}, { delta: () => 0 });
  const others = els.filter((_, i) => i !== from), slots = {}, shown = new Map(), grp = el => live.group ? live.group(el.dataset.pid) : '';
  els.filter(is).forEach(el => { const n = live.rank(el.dataset.pid); (slots[grp(el)] = slots[grp(el)] || []).push(n); shown.set(el, n); });
  const mine = shown.get(me); let last = null; clearTimeout(dragT); DRAG = new Map();
  // real.climbed: how far he moved, when the numbers alone can't tell (a list split in groups starts at 1 again in every round)
  const gone = () => last && last.climbed != null ? last.climbed : mine - shown.get(me);
  return Object.assign(to => {
    const at = {}, rows = [...others.slice(0, to), me, ...others.slice(to)].filter(is);
    // live.after(ids, id): the numbers the rows will really have after the drop (a move can shift players in between, Dec 24)
    const real = live.after ? live.after(rows.map(el => el.dataset.pid), me.dataset.pid, to) : null; last = real;
    rows.forEach(el => {
      const g = grp(el), n = real ? real(el.dataset.pid) : slots[g][at[g] = (at[g] == null ? 0 : at[g] + 1)], was = shown.get(el);
      if (n === was) return;
      shown.set(el, n); DRAG.set(el.dataset.pid, { el, n });
      if (el === me) rollNumber(el.querySelector('.rk .rkn'), was, n, 0, true);
      else { const p = PEND.get(el); PEND.set(el, { n, was: p ? p.was : was, me, t0: performance.now(), side: others.indexOf(el) < to ? -1 : 1 }); }
    });
    if (!live.marks) dragArrow(me, gone());
    cancelAnimationFrame(pendRaf); watch();
  }, { delta: () => live.marks ? 0 : gone() });             // places climbed so far (negative = dropped)
}
// Kyle (Dec 23): when the dragged player lands, a small green arrow shows briefly above the number, or a red one below it.
const OFF = k => `translateY(${k * 9}px) scale(0)`, ON = 'translateY(0) scale(1)';   // it grows out of the number and goes back into it (no fade)
const newArrow = (row, up) => {
  const n = row && row.querySelector('.rk .rkn'); if (!n) return null;
  const a = document.createElement('i'); a.className = 'rkarr ' + (up ? 'up' : 'dn'); a.setAttribute('aria-hidden', 'true'); n.parentElement.append(a); return a;
};
// Kyle (Dec 23): "show the appropriate arrow while moving it too". Against where the drag started: green up above, red down
// below, nothing back at the start. carry = the row was rebuilt by the drop, so the arrow is simply there already.
export function dragArrow(row, delta, carry) {
  if (carry) document.querySelectorAll('.rkarr.live').forEach(x => x.remove());
  const cur = row && row.querySelector('.rkarr.live'), want = delta > 0 ? 'up' : delta < 0 ? 'dn' : '';
  if (cur && cur.classList.contains(want || '-')) return;
  if (cur) { cur.classList.remove('live'); cur.animate([{ transform: ON }, { transform: OFF(cur.classList.contains('up') ? 1 : -1) }], { duration: ms('fast'), easing: cb(motion().exit), fill: 'forwards' }).onfinish = () => cur.remove(); }
  const a = want && newArrow(row, delta > 0); if (!a) return;
  a.classList.add('live');
  if (!carry && !still()) a.animate([{ transform: OFF(delta > 0 ? 1 : -1) }, { transform: ON }], { duration: ms('base') * .7, easing: cb([.34, 1.56, .64, 1]) });
}
// On landing the arrow gives a small nudge, stays a moment, then goes back into the number.
export function landArrow(row, delta) {
  const held = !!row && !!row.querySelector('.rkarr.live'); if (!delta || !row) return;
  row.querySelectorAll('.rkarr').forEach(x => x.remove());
  const a = newArrow(row, delta > 0); if (!a) return;
  const k = delta > 0 ? 1 : -1, nudge = [{ transform: `translateY(${-k * 3}px) scale(1)`, offset: .3, easing: cb(motion().move) }, { transform: ON, offset: .42 }, { transform: ON, offset: .84, easing: cb(motion().exit) }, { transform: OFF(k) }];
  a.animate(still() ? [{ transform: ON }, { transform: ON }] : held ? [{ transform: ON }, { transform: ON, offset: .12, easing: cb(motion().move) }, ...nudge]
    : [{ transform: OFF(k), easing: cb([.34, 1.56, .64, 1]) }, { transform: ON, offset: .17 }, ...nudge], { duration: still() ? 1100 : 1500, fill: 'both' }).onfinish = () => a.remove();
}
// The drag is over and the rows show their real numbers: let every held number finish and go.
export function releaseRanks() { flushRanks(); clearTimeout(dragT); dragT = setTimeout(() => { DRAG = null; }, 500); for (const [el, st] of LIVE) if (st.hold) { st.hold = false; if (st.v === st.to) finish(el, st); } }
// Rows on screen roll when their rank changes because players moved. sig = what the numbers mean (board, rank mode...):
// when that changes the numbers just switch. key = the order they come from; rankOf(id) = the number shown.
export function useRankRoll(ref, sig, key, rankOf, delay = 150) {
  const was = useRef(null);
  useLayoutEffect(() => {
    if (PEND.size) flushRanks();
    const old = was.current, root = ref.current; was.current = { sig, key, rankOf };
    if (!old || !root || old.sig !== sig || old.key === key || still()) return;
    const top = [...document.querySelectorAll('.pushed')].pop(); if (top && !top.contains(root)) return;   // a card or list is over it
    const t = root.getBoundingClientRect();
    root.querySelectorAll('.prow[data-pid]').forEach(row => {
      const id = row.dataset.pid, a = old.rankOf(id), b = rankOf(id); if (a === b) return;
      const r = row.getBoundingClientRect(); if (r.bottom < t.top || r.top > t.bottom) return;
      const n = row.querySelector('.rk .rkn'), d = DRAG && DRAG.get(id);
      if (!d) return rollNumber(n, a, b, delay);
      const st = LIVE.get(d.el), v = st ? st.v : d.n;     // already rolled during the drag: carry on from there, even in a rebuilt row
      if (d.el !== n && st) stop(d.el, st);
      rollNumber(n, v, b);
    });
  });
}
// The player card: its rank and every tile in the ranks bar.
export function useCardRoll(ref, sig) {
  const was = useRef(null);
  useLayoutEffect(() => {
    const root = ref.current; if (!root) return;
    const els = [...root.querySelectorAll('.pcrkt>.rkn,.ranksbar b[data-rr]')], n = els.map(e => +(e.firstChild && e.firstChild.nodeValue)), old = was.current;
    was.current = { sig, n };
    if (old && old.sig === sig && old.n.length === n.length) els.forEach((e, i) => rollNumber(e, old.n[i], n[i]));
  });
}

// ---------- the tier tab ----------
// Kyle (Dec 23): bumping the header a player passes pointed at the tier he was leaving, and the one he enters can be off
// screen. So the dragged row carries it: crossing into a tier slides a tab with that tier's name up from behind the row.
// It stays up while you drag, the name rolls at the next crossing, and it slides back down when the player lands.
const nameOf = t => { const n = t && t.querySelector('input,span'); return n ? (n.value != null ? n.value : n.textContent) : ''; };
const tabIn = (row, name, below) => {
  const t = document.createElement('div'), b = document.createElement('b'); t.className = 'ttab' + (below ? ' below' : ''); t.setAttribute('aria-hidden', 'true');
  b.textContent = name; t.append(b); row.append(t); return t;
};
const DOWN = t => `translateY(${t.classList.contains('below') ? '-105%' : '105%'})`;
// els = every row in order (tiers too), from = the dragged one. pass(to) returns true when it entered another tier.
export function tierTab(els, from) {
  const me = els[from], ok = me && me.classList.contains('prow'), others = els.filter((_, i) => i !== from);
  const at = to => { let t = null; for (let i = 0; i < to; i++) if (others[i] && others[i].classList.contains('tier')) t = others[i]; return t; };
  let now = at(from), last = from, tab = null, name = '';
  return {
    pass(to) {
      const t = at(to), dir = to > last ? 1 : -1; last = to; if (!ok || t === now) return false;
      now = t; name = nameOf(t);
      if (!name) { this.drop(); return true; }
      if (!tab) {
        const scr = me.closest('.rtable'), below = scr && me.getBoundingClientRect().top - scr.getBoundingClientRect().top < 52;
        tab = tabIn(me, name, below);
        still() || tab.animate([{ transform: DOWN(tab) }, { transform: 'none' }], { duration: ms('base'), easing: cb([.34, 1.4, .64, 1]) });
      } else {                                            // next tier: the new name rolls in the way the player is going
        const old = tab.lastElementChild, w0 = tab.offsetWidth, b = document.createElement('b'); b.textContent = name;
        [...tab.children].forEach(x => x !== old && x.remove()); tab.append(b); old.classList.add('was');
        const w1 = tab.offsetWidth, o = { duration: still() ? 1 : ms('base'), easing: cb(motion().move) };
        tab.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], o);
        b.animate([{ transform: `translateY(${dir * 100}%)` }, { transform: 'none' }], o);
        old.animate([{ transform: 'none' }, { transform: `translateY(${-dir * 100}%)` }], { ...o, fill: 'forwards' }).onfinish = () => old.remove();
      }
      return true;
    },
    drop(row) {                                           // row = where the player landed (it may have been rebuilt)
      if (!tab) return; const below = tab.classList.contains('below');
      if (row && row !== me) { tab.remove(); tab = tabIn(row, name, below); }
      const t = tab; tab = null;
      t.animate([{ transform: 'none' }, { transform: DOWN(t) }], { duration: still() ? 1 : ms('base'), delay: row ? 260 : 0, easing: cb(motion().exit), fill: 'forwards' }).onfinish = () => t.remove();
    }
  };
}

// ---------- the crown ----------
// Before the first saved set the circle holds an empty crown-shaped spot. The first Profile visit after it, the crown
// falls from the top of the screen, squashes, hops and settles. Tapping it plays the drop again.
export function CrownSpot({ earned, seen, onSeen, haptic }) {
  const spot = useRef(null), gold = useRef(null), busy = useRef(null);
  const play = delay => {
    const el = spot.current, g = gold.current, scr = el && el.closest('.screen'); if (!g || !scr || busy.current) return;
    if (still()) { onSeen && onSeen(); return; }
    const S = scr.getBoundingClientRect(), R = g.getBoundingClientRect(), y = R.top - S.top, fly = g.cloneNode(true);
    fly.className = 'crfly'; Object.assign(fly.style, { left: R.left - S.left + 'px', top: y + 'px', width: R.width + 'px', height: R.height + 'px' });
    g.style.visibility = 'hidden'; el.classList.remove('home'); scr.append(fly);
    const fall = cb([.5, 0, .9, .6]), hop = cb([.2, .6, .4, 1]), D = ms('slow') * 2.1, LAND = .42;
    const a = fly.animate([
      { transform: `translateY(${-y - 60}px) rotate(-38deg)`, easing: fall },
      { transform: 'translateY(0) rotate(0deg) scale(1,1)', offset: LAND, easing: 'ease-out' },
      { transform: 'translateY(5px) scale(1.28,.66)', offset: LAND + .07, easing: hop },
      { transform: 'translateY(-20px) rotate(9deg) scale(.94,1.08)', offset: LAND + .26, easing: fall },
      { transform: 'translateY(2px) rotate(0deg) scale(1.12,.86)', offset: LAND + .42, easing: hop },
      { transform: 'none' }], { duration: D, delay, fill: 'both' });
    const land = setTimeout(() => {
      haptic(24); setTimeout(() => haptic(12), 90);
      el.animate([{ transform: 'none' }, { transform: 'scale(1.1,.9)', offset: .25 }, { transform: 'scale(.97,1.04)', offset: .6 }, { transform: 'none' }], { duration: ms('slow'), easing: 'ease-out' });
      el.querySelectorAll('.crray').forEach((r, i) => { const at = `rotate(${i * 45}deg)`;   // gold ticks shoot out and shrink away (no fade)
        r.animate([{ transform: `${at} translateY(-30px) scaleY(0)` }, { transform: `${at} translateY(-39px) scaleY(1)`, offset: .4 }, { transform: `${at} translateY(-50px) scaleY(0)` }], { duration: ms('slow') * 1.1, easing: cb(motion().enter) }); });
    }, delay + D * LAND);
    const box = el.closest('.scroll');
    const end = left => { if (!busy.current) return; busy.current = null; clearTimeout(land); box && box.removeEventListener('scroll', end); a.cancel(); fly.remove(); g.style.visibility = ''; el.classList.add('home'); left !== true && onSeen && onSeen(); };   // left Profile mid-drop: it plays next time
    busy.current = end; a.onfinish = end; box && box.addEventListener('scroll', end, { passive: true });
  };
  useEffect(() => { if (earned && !seen) play(ms('base') + 160); return () => { busy.current && busy.current(true); }; }, []);   // waits for the tab slide
  const tap = () => { if (earned) return play(0);
    still() || spot.current.querySelector('.crslot').animate([{ transform: 'none' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'none' }], { duration: ms('slow'), easing: 'ease-in-out' }); };
  return html`<button class=${'avatar crspot' + (earned ? ' won' : '') + (earned && seen ? ' home' : '')} ref=${spot} onClick=${tap} aria-label=${earned ? 'Your crown. Tap to drop it again.' : 'No crown yet. Save a Compare set to earn it.'}>
    <span class="crslot"><${Icon} n="crown" s=${30} /></span>${earned && html`<span class="crgold" ref=${gold}><${Icon} n="crown" s=${32} /></span>`}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => html`<i class="crray" key=${i} aria-hidden="true"></i>`)}</button>`;
}

// ---------- tap the current tab: glide back to the top ----------
// A long way down, the glide starts a few screens from the top, so it always takes the same short time.
export function glideTop(el) {
  if (!el || el.scrollTop <= 0) return;
  if (still()) { el.scrollTop = 0; return; }
  const y0 = Math.min(el.scrollTop, el.clientHeight * 3), t0 = performance.now(), D = ms('slow') + 120, E = ease('move');
  let on = true; const off = () => { on = false; };
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, off, { passive: true, once: true });
  const step = now => {
    if (!on || !el.isConnected) return;
    const t = Math.min(1, Math.max(0, (now - t0) / D)); el.scrollTop = Math.round(y0 * (1 - E(t)));
    if (t < 1) requestAnimationFrame(step);
  };
  el.scrollTop = y0; requestAnimationFrame(step);
}

// ---------- filter chips: tap one to take only that filter off ----------
// The chip slides up out of the bar and the rest close the gap. The last chip leaves with the bar itself.
export function FilterChips({ chips, onDrop }) {
  const last = useRef(chips); if (chips.length) last.current = chips;
  const busy = useRef(false);
  let r = 0;
  return last.current.map(([k, label]) => { const n = k === 'range' ? r++ : 0;
    const drop = e => {
      if (busy.current || !chips.length) return;
      const el = e.currentTarget;
      if (chips.length < 2 || still()) return onDrop(k, n);
      busy.current = true;
      const w = el.offsetWidth, a = el.animate([{ transform: 'none', width: w + 'px', marginRight: '0px' }, { transform: 'translateY(-44px)', width: w + 'px', marginRight: '0px', offset: .5 },
        { transform: 'translateY(-44px)', width: w + 'px', marginRight: `${-w - 6}px` }], { duration: ms('base'), easing: cb(motion().exit), fill: 'forwards' });
      a.onfinish = () => { busy.current = false; onDrop(k, n); };
    };
    return html`<button class="chip fchip" key=${k + label} aria-label=${`Remove filter: ${label}`} onClick=${drop}>${label}<${Icon} n="x" s=${16} /></button>`; });
}
