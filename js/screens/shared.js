// Small parts every screen uses: names, photos, marks, badges, sheets, confirms, headers and the haptic tick.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon, awardIcon, TinyLock, TinyNote, TinyTarget, TinyAvoid } from '../icons.js';
import { SPORTS, LIST_ICONS, NA_IDS } from '../data.js';
import { ms, motion, cb } from '../motion.js';
import { loadAdp, adpMeta } from '../sources/adp.js';
import * as S from '../store.js';

export const IMG = id => `img/p/${id}.webp`;
export const nm = p => `${p.first} ${p.last}`;
export const posLabel = p => p.pos.join('/');
export const cx = (...a) => a.filter(Boolean).join(' ');
export const statLabel = (group, key) => VLABEL[key] || SPORTS.baseball.groups[group]?.stats.find(x => x[1] === key)?.[0] || key.toUpperCase();

// ---------------------------------------------------------------- ADP + news (swappable sources in js/sources/)
// ADP is market data, not a stat: the optional Rankings column uses two virtual keys that live outside p.s.
// adp = the source's overall ADP; adpd = ADP minus your overall rank (positive = you rank him earlier than the market).
export const VLABEL = { adp: 'ADP', adpd: '+/−', eta: 'ETA' };
export const isV = k => k === 'adp' || k === 'adpd' || k === 'eta';   // eta: Prospects board only (MLB Pipeline ETA)
const ADPC = {};
loadAdp('sample').then(r => { ADPC.sample = r; });
export function useAdp(s) {
  const id = s.adpSource || 'sample';
  const [, bump] = useState(0);
  const got = ADPC[id];                                  // missing when this was drawn: redraw once it lands, even if another screen loaded it
  useEffect(() => { if (!got) loadAdp(id).then(r => { ADPC[id] = r; bump(x => x + 1); }); }, [id]);
  return got || { meta: adpMeta(id), rows: {} };
}
export const adpGap = (o, mine) => o ? Math.round(o.overall - mine) : null;
export const gapText = d => d == null ? '' : d >= 1 ? `You rank ${d} ${d === 1 ? 'pick' : 'picks'} earlier` : d <= -1 ? `You rank ${-d} ${d === -1 ? 'pick' : 'picks'} later` : 'In line with ADP';

// ---------------------------------------------------------------- shared bits

// Square player photo, as Figma's "Image Player" (60x60, cut-out sits on the bottom edge).
// Your own player photos (Kyle: "Add photo"). Kept on this device only, under their own storage key.
const PKEY = 'frk:photos:v1';
export let PHOTOS = {};
try { PHOTOS = JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { PHOTOS = {}; }
export let PHOTO_REV = 0;                                       // bumps when your own photos change, so a kept screen knows to redraw
export const savePhotos = () => { PHOTO_REV++; try { localStorage.setItem(PKEY, JSON.stringify(PHOTOS)); return true; } catch (e) { return false; } };
export const shrinkImage = file => new Promise((res, rej) => {
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const S2 = 320, c = document.createElement('canvas'), k = Math.min(1, S2 / Math.min(im.width, im.height));
    const w = Math.round(im.width * k), h = Math.round(im.height * k), side = Math.min(w, h, S2);
    c.width = c.height = side;
    c.getContext('2d').drawImage(im, (side - w) / 2, Math.min(0, (side - h) / 2 * 0.4), w, h);   // square, biased to the top (faces)
    URL.revokeObjectURL(url);
    res(c.toDataURL('image/webp', 0.82));
  };
  im.onerror = e => { URL.revokeObjectURL(url); rej(e); };
  im.src = url;
});

// Kyle's three cap silhouettes stand in for players with no photo; each player always gets the same one.
export const silOf = p => { let h = 0; for (const ch of String(p.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `img/sil/sil${h % 3 + 1}.webp`; };
const Sil = ({ p, cls }) => html`<img class=${cx('silimg', cls)} src=${silOf(p)} alt="" draggable="false" />`;

export function Thumb({ p, size = 60, round }) {
  const [err, setErr] = useState(false);
  const own = PHOTOS[p.id];
  return html`<span class=${cx('thumb', round && 'round')} style=${`--sz:${size}px;--tc:${S.teamColor(p.team)}`}>
    ${own ? html`<img class="own" src=${own} alt="" loading="lazy" />` : p.img && !err ? html`<img src=${IMG(p.id)} alt="" loading="lazy" onError=${() => setErr(true)} />` : html`<${Sil} p=${p} />`}
  </span>`;
}
// tag: a short extra after the positions, e.g. a prospect rank "MIL No. 1" on Prospect Watch rows (Kyle, Dec 24).
// Kyle (Dec 24): NA = can sit in a Yahoo NA slot (data.js NA_IDS). Kyle ("slide this down... after the team name and positions"):
// it sits after team and position, not after the name.
export const NaTag = ({ id }) => NA_IDS.has(id) ? html`<span class="natag" title="NA: in the minors, not on a 40-man roster" aria-label="NA">NA</span>` : null;
export const Meta = ({ p, sep = 'dot', tag }) => html`<small class="meta">${p.team}${sep === 'dot' ? html`<i class="sp"></i>` : ' - '}${posLabel(p)}<${NaTag} id=${p.id} />${tag && html`<i class="sp"></i><span class="ptag">${tag}</span>`}</small>`;

export function Portrait({ p }) {
  const [err, setErr] = useState(false);
  if (PHOTOS[p.id]) return html`<div class="cutout ownwrap"><img class="own" src=${PHOTOS[p.id]} alt="" draggable="false" /></div>`;
  return p.img && !err
    ? html`<img class="cutout" src=${IMG(p.id)} alt="" draggable="false" onError=${() => setErr(true)} />`
    : html`<${Sil} p=${p} cls="cutout" />`;
}

// Lists show their Figma icon on its own (lock, target, bolt, avoid, compare);
// custom lists get a filled circle in their colour, as Figma's "List Name 05".
// Kyle (Dec 19): more list icons for player traits: power, speed, youth, injury, value, sleepers, veterans.
export const AV_ICONS = [...LIST_ICONS.map(i => i === 'shield' ? 'shieldfull' : i), 'dumbbell', 'speed', 'stopwatch', 'sprout', 'binoculars', 'u25', 'bandage', 'medcross', 'hourglass', 'dollar', 'dice', 'eye', 'brain', 'calendar'];
export const PLAIN = new Set(['lock', 'target', 'avoid', 'bolt', 'flame', 'clist', 'swap', 'zzz']);
export function ListBadge({ l, size = 32 }) {
  const icon = l.icon === 'compare' ? 'clist' : l.icon === 'shield' ? 'shieldfull' : l.icon === 'trophy' && l.kind === 'prediction' ? awardIcon(l.predict) : l.icon;   // Kyle: predictions get a real gold trophy   // Kyle: a complete shield
  // Kyle (Dec 19): every list icon is icon only, in its colour; no circle backgrounds.
  return html`<span class=${cx('lbadge plain', icon === 'lock' && 'grey')} style=${`--lc:${l.color};--sz:${size}px`}><${Icon} n=${icon} s=${size} /></span>`;
}

// Kyle: tap a keeper's lock for a tooltip naming the team that keeps him.
function keeperTip(e, s, id) {
  e.stopPropagation(); e.preventDefault();
  const t = S.keeperTeam(s, id), k = s.keeperOf?.[id];
  const text = t ? `Kept by ${t.name}${t.mine ? ' (you)' : ''}${k.na ? ' · NA' : ''}${(s.leagues || []).length > 1 ? ` · ${S.activeLeague(s).name}` : ''}` : 'Keeper · no team yet';
  const host = e.currentTarget.closest('.screen') || document.body;
  host.querySelectorAll('.ktip').forEach(n => n.remove());
  const r = e.currentTarget.getBoundingClientRect(), hr = host.getBoundingClientRect();
  const tip = document.createElement('div');
  tip.className = 'ktip'; tip.textContent = text; tip.setAttribute('role', 'status');
  host.appendChild(tip);
  const w = tip.offsetWidth, cx0 = r.left + r.width / 2 - hr.left;
  const left = Math.max(8, Math.min(hr.width - w - 8, cx0 - w / 2));
  tip.style.left = left + 'px'; tip.style.top = (r.top - hr.top - tip.offsetHeight - 8) + 'px';
  tip.style.setProperty('--ax', (cx0 - left) + 'px');
  const bye = () => { if (!tip.isConnected) return; tip.classList.add('out'); setTimeout(() => tip.remove(), ms('fast')); removeEventListener('pointerdown', bye, true); };
  setTimeout(() => addEventListener('pointerdown', bye, true), 0);
  setTimeout(bye, 2400);
}
const KeeperLock = ({ s, id }) => html`<span class="klock" role="button" tabindex="0" aria-label=${'Keeper: ' + (S.keeperTeam(s, id)?.name || 'no team')}
  onClick=${e => keeperTip(e, s, id)}><${TinyLock} /></span>`;   // Kyle (Dec 25): no stopPropagation on press, so holding a row on its lock still lifts the player (names are shorter now, the lock sits mid-row); a tap still shows the tip

export function Marks({ s, id, nokeep, gone, card }) {
  // card: the player card shows Target/Avoid as the big mark behind the photo and the lit button, so its name gets no tag
  // (Kyle, Dec 22: marking a player must never re-wrap the name and push the card's lines down)
  const t = !card && S.inList(s, 'target', id), a = !card && S.inList(s, 'avoid', id), w = S.inList(s, 'watchlist', id), k = !nokeep && S.inList(s, 'keepers', id);
  // gone: a mark just taken off keeps its tag for the wipe-out, shrinking away (Kyle, Dec 22)
  // NA: rows show it after team and position (Meta); the card keeps it after the name, where its sizes are measured with it.
  // On the card the lock comes right after the name, then the Watchlist note (Kyle, Dec 25: "it should go behind the keeper icon").
  return html`${k && !card && html`<${KeeperLock} s=${s} id=${id} />`}${card && html`<${NaTag} id=${id} />`}${k && card && html`<${KeeperLock} s=${s} id=${id} />`}${w && html`<${TinyNote} />`}${t && html`<${TinyTarget} />`}${a && html`<${TinyAvoid} />`}${gone === 't' && !t && html`<span class="tagout"><${TinyTarget} /></span>`}${gone === 'a' && !a && html`<span class="tagout"><${TinyAvoid} /></span>`}`;
}

export function Sheet({ onClose, dark, blue, title, children, full, cls, expand }) {
  const [closing, setClosing] = useState(false);
  const close = () => { setClosing(true); setTimeout(onClose, ms('base')); };
  useEffect(() => {
    const k = e => e.key === 'Escape' && close();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  // Kyle: pull a sheet down to dismiss it (when its content is scrolled to the top).
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let y0 = null, x0 = 0, t0 = 0, d = 0, live = false;
    const paint = v => { el.style.transform = v ? `translateY(${v}px)` : ''; };
    const scrolledDown = target => { for (let n = target; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) return true; return false; };
    const start = e => {
      if (e.touches.length !== 1 || e.target.closest('input:not([type=checkbox]),textarea,.grip,.pwheel') || scrolledDown(e.target) || el.scrollTop > 0) { y0 = null; return; }   // a sheet that scrolls itself (Categories) closes only from its top
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = e.timeStamp; d = 0; live = false;
    };
    const move = e => {
      if (y0 == null) return;
      if (TIERDRAG.on) { y0 = null; paint(0); return; }
      if (e.touches.length > 1) { y0 = null; el.style.transition = `transform ${ms('fast')}ms ${cb(motion().exit)}`; paint(0); live = false; return; }
      const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (!live) {
        if (Math.abs(dy) + Math.abs(dx) < 8) return;
        // Kyle: a sheet with room to grow slides up to the top when pulled up.
        if (expand && dy < 0 && Math.abs(dy) > Math.abs(dx) && !el.classList.contains('expanded')) { e.cancelable && e.preventDefault(); y0 = null; grow(); return; }
        if (dy <= 0 || Math.abs(dx) > dy) { y0 = null; return; } live = true;
      }
      e.cancelable && e.preventDefault();
      d = Math.max(0, dy); el.style.transition = 'none'; el.style.transform = `translateY(${d}px)`;
    };
    // Grow from the sheet's own height to the full screen, then let it size itself.
    const grow = () => {
      const h0 = el.offsetHeight; el.dataset.h0 = h0; el.style.height = h0 + 'px'; el.style.maxHeight = 'none';
      el.classList.add('expanded');
      const h1 = el.parentElement.clientHeight - (parseFloat(getComputedStyle(el).getPropertyValue('--sat')) || 0) - 8;
      el.style.transition = `height ${ms('base')}ms ${cb(motion().enter)}`;
      requestAnimationFrame(() => { el.style.height = h1 + 'px'; });
      setTimeout(() => { el.style.transition = ''; }, ms('base') + 20);
    };
    const shrink = () => {
      el.style.transition = `height ${ms('base')}ms ${cb(motion().exit)}`;
      el.style.height = (el.dataset.h0 || 0) + 'px';
      setTimeout(() => { el.classList.remove('expanded'); el.style.height = ''; el.style.maxHeight = ''; el.style.transition = ''; }, ms('base') + 20);
    };
    const end = e => {
      if (y0 == null || !live) { y0 = null; return; }
      const fast = d / Math.max(1, e.timeStamp - t0) > 0.6;
      el.style.transition = '';
      if (expand && el.classList.contains('expanded') && (d > 60 || (fast && d > 20)) && el.dataset.h0) {
        el.style.transform = ''; shrink();
      } else if (d > 110 || (fast && d > 30)) {
        el.style.transition = `transform ${ms('base')}ms ${cb(motion().exit)}`; el.style.transform = 'translateY(110%)';
        el.parentElement.classList.add('out'); setTimeout(onClose, ms('base'));
      } else { el.style.transition = `transform ${ms('base')}ms ${cb(motion().enter)}`; el.style.transform = ''; }
      y0 = null; live = false;
    };
    const wheel = e => { if (expand && e.deltaY > 4 && !el.classList.contains('expanded')) grow(); };   // trackpad: scrolling the list first grows the sheet
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); el.addEventListener('wheel', wheel, { passive: true });
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); el.removeEventListener('wheel', wheel); };
  }, []);
  return html`<div class=${cx('scrim', closing && 'out')} onClick=${e => e.target === e.currentTarget && close()}>
    <div ref=${ref} class=${cx('sheet', dark && 'dark', blue && 'blue', full && 'full', closing && 'out', cls)} role="dialog" aria-modal="true" aria-label=${title || 'Sheet'}>
      <div class="grab"></div>
      ${typeof children === 'function' ? children(close) : children}
    </div>
  </div>`;
}

export function Confirm({ text, action, danger, onYes, onNo, alt, cancel = 'Cancel', onClose: done }) {   // alt: a second choice { label, danger, onYes }
  const [out, setOut] = useState(false);
  const close = () => { setOut(true); setTimeout(done, ms('fast')); };
  const onClose = () => { onNo && onNo(); close(); };
  return html`<div class=${cx('scrim center', out && 'out')} onClick=${e => e.target === e.currentTarget && onClose()}>
    <div class=${cx('confirm', out && 'out')} role="alertdialog" aria-label=${text}>
      <p>${text}</p>
      ${alt ? html`<button class="cbtn go" onClick=${() => { onYes(); close(); }}>${action}</button>
        <button class=${cx('cbtn', alt.danger && 'danger')} onClick=${() => { alt.onYes(); close(); }}>${alt.label}</button>
        <button class="cbtn" onClick=${onClose}>${cancel}</button>`
      : html`<button class="cbtn" onClick=${onClose}>${cancel}</button>
      <button class=${cx('cbtn', danger && 'danger')} onClick=${() => { onYes(); close(); }}>${action}</button>`}
    </div>
  </div>`;
}

export function Header({ title, onTitle, left, right, sub }) {
  return html`<header class="hdr">
    ${left && html`<div class="hleft">${left}</div>`}
    <div class="hrow">
      ${onTitle
        ? html`<button class="htitle" onClick=${onTitle}>${title}<${Icon} n="up" s=${24} cls="tri" /></button>`
        : html`<h1 class="htitle">${title}</h1>`}
      <div class="hicons">${right}</div>
    </div>
    ${sub}
  </header>`;
}

export const IconBtn = ({ n, label, onClick, active }) =>
  html`<button class=${cx('ibtn', active && 'on')} onClick=${onClick} aria-label=${label} title=${label}><${Icon} n=${n} s=${32} /></button>`;
export const TextBtn = ({ children, onClick }) => html`<button class="tbtn" onClick=${onClick}>${children}</button>`;

// ---------------------------------------------------------------- Rankings

// Kyle: at the top of a list, pulling down opens the positions menu (same as tapping the title's triangle).
// A small haptic tick. Android: vibrate. iPhone Safari (18+) has no vibrate, but toggling a hidden
// <input type=checkbox switch> through its label gives the system's light tap.
let HAPTIC = null;
export function haptic(ms = 10) {
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  if (!HAPTIC) {
    HAPTIC = document.createElement('label'); HAPTIC.setAttribute('aria-hidden', 'true');
    HAPTIC.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;left:-9px;top:0';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    HAPTIC.appendChild(i); document.body.appendChild(HAPTIC);
  }
  HAPTIC.click();
}
// Kyle (Dec 27): "a click feel as each stat gets moved. And a full click or vibrate as you move a player." clickFeel() is a
// light tick, clickFeel('up') and clickFeel('down') the full one. From iOS 26.5 a web page on an iPhone can't buzz during a drag (only for a real
// tap on a switch), so where there is no vibrate it also makes a quiet click sound. The silent switch mutes it. A real
// app (Capacitor) can use its Haptics plugin here instead.
let AUDIO = null, clickAt = 0;
if (!navigator.vibrate) {                                // a sound may only start after a real tap, so every tap wakes it if needed
  const wake = () => { try {
    if (!AUDIO) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; if (navigator.audioSession) navigator.audioSession.type = 'ambient'; AUDIO = new C(); }   // ambient: mixes with music, never stops it
    if (AUDIO.state !== 'running') AUDIO.resume().catch(() => {});
  } catch (_) {} };
  for (const n of ['touchend', 'click']) addEventListener(n, wake, { capture: true, passive: true });
}
// Kyle (Dec 27): "less clunky. More clean and neat." One steady high note, no slide down in pitch: that slide was the clunk.
// It comes up over 1ms, so it starts without a pop, and is gone almost at once.
function tap(note, len, vol) {
  if (!AUDIO || AUDIO.state !== 'running') return;
  const t = AUDIO.currentTime, o = AUDIO.createOscillator(), g = AUDIO.createGain();
  o.type = 'sine'; o.frequency.value = note;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .001); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.gain.linearRampToValueAtTime(0, t + len + .002);
  o.connect(g).connect(AUDIO.destination); o.start(t); o.stop(t + len + .003);
}
// Kyle (Dec 27): "Should we have different sounds for up and one for down": the same tap, higher for up and lower for down.
// To go back to one sound, give both the same note (1320).
const NOTE = { up: 1568, down: 1175 };
export function clickFeel(full, buzz = full ? 24 : 8) {
  const now = performance.now(); if (!full && now - clickAt < 35) return;   // a fast spin doesn't turn into a rattle
  clickAt = now; if (buzz) haptic(buzz);
  if (full) { tap(NOTE[full], .034, .13); tap(NOTE[full] * 2, .018, .05); } else tap(1980, .012, .055);   // the full one is a little longer and louder
}

// Kyle: press and hold a tier header (or the new tier's grip) to drag it to a new spot. The rows it passes make room,
// and on release it settles into the gap. n0 = players above the tier now; onDrop(n) gets the players above its new spot.
export const TIERDRAG = { on: false };

export const lockStamp = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// ---------------------------------------------------------------- shell

// Kyle (Dec 21): animated tab icons. Rankings: the three steps start flat and grow up one after another,
// tallest last (on app start and on each tap). Compare: on tap the two columns trade sizes like a swipe and back.
export const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The phone held sideways (Kyle, Dec 26): one place decides it; css/landscape.css uses the same words.
export const SIDE = matchMedia('(orientation:landscape) and (max-height:500px) and (min-width:560px)');
export const useSide = () => { const [v, set] = useState(SIDE.matches); useEffect(() => { const f = () => set(SIDE.matches); f(); SIDE.addEventListener && SIDE.addEventListener('change', f); return () => SIDE.removeEventListener && SIDE.removeEventListener('change', f); }, []); return v; };
