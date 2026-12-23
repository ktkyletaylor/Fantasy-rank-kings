import { html, render, useState, useEffect, useLayoutEffect, useRef, useMemo } from './vendor/preact-htm.js';
import { Icon, awardIcon, TinyLock, TinyNote, TinyTarget, TinyAvoid } from './icons.js';

// Player photos are hidden in ranking/list rows for now (Kyle, Dec 18); the
// player card still shows them. Flip to true to bring them back.
const ROW_PHOTOS = false;
import { TEAM_NAME, TEAM_COLORS, SPORTS, PLAYERS, BY_ID, TRENDING, LIST_ICONS, LIST_COLORS, LIST_TEMPLATES, templateOpts, SOURCES, LEAGUE, ROUND_STYLES } from './data.js';
import * as S from './store.js';
import * as E from './engine.js';
import { Onboarding, Wizard, TIPS, tipSeen, tipDue, markTip, tipsAuto, armTips, applyStart } from './tour.js';
import { AccountFlow, getAccount, signOut } from './account.js';
// Kyle (Dec 21): league-mates opening the shared link for the first time get a short welcome. Anyone who already
// has saved rankings (Kyle) never sees it by surprise. Checked before the app saves anything.
const WKEY = 'frk:welcome:v1';
const NEW_USER = (() => { try { return !localStorage.getItem('frk:v2') && !localStorage.getItem(WKEY); } catch (e) { return false; } })();
try { localStorage.setItem(WKEY, '1'); } catch (e) { }
import { Presence, ms, ease, motion, setMotion, resetMotion, useMotion, MOTION_PRESETS, bezier, cb } from './motion.js';
import { loadAdp, adpMeta, ADP_CHOICES } from './sources/adp.js';
import { AdRow, adEvery } from './ads.js';
import { loadNews, NEWS_CHOICES, CATEGORY, STATUS, ago, hasHot } from './sources/news.js';
import { loadExperts, EXPERT_CHOICES } from './sources/experts.js';
import { drawCompare, drawPrediction, keyStats, shareCanvas, SHARE_SIZES, PREDICTIONS, PREDICT_SEASON } from './sharecard.js';
import { isAuction, priceOf, isSetPrice, byPrice, PriceSheet, playRows } from './auction.js';
import * as B from './backup.js';
import { NOW, KINDS, CARD_EXTRA, EXTRA_INFO, useSeasonView, pickYear, pickKind, cardStats, useStatRoll } from './history.js';

const IMG = id => `img/p/${id}.webp`;
const nm = p => `${p.first} ${p.last}`;
const posLabel = p => p.pos.join('/');
const cx = (...a) => a.filter(Boolean).join(' ');
const statLabel = (group, key) => VLABEL[key] || SPORTS.baseball.groups[group].stats.find(x => x[1] === key)?.[0] || key.toUpperCase();

// ---------------------------------------------------------------- ADP + news (swappable sources in js/sources/)
// ADP is market data, not a stat: the optional Rankings column uses two virtual keys that live outside p.s.
// adp = the source's overall ADP; adpd = ADP minus your overall rank (positive = you rank him earlier than the market).
const VLABEL = { adp: 'ADP', adpd: '+/−' };
const isV = k => k === 'adp' || k === 'adpd';
const ADPC = {};
loadAdp('sample').then(r => { ADPC.sample = r; });
function useAdp(s) {
  const id = s.adpSource || 'sample';
  const [, bump] = useState(0);
  const got = ADPC[id];                                  // missing when this was drawn: redraw once it lands, even if another screen loaded it
  useEffect(() => { if (!got) loadAdp(id).then(r => { ADPC[id] = r; bump(x => x + 1); }); }, [id]);
  return got || { meta: adpMeta(id), rows: {} };
}
const adpGap = (o, mine) => o ? Math.round(o.overall - mine) : null;
const gapText = d => d == null ? '' : d >= 1 ? `You rank ${d} ${d === 1 ? 'pick' : 'picks'} earlier` : d <= -1 ? `You rank ${-d} ${d === -1 ? 'pick' : 'picks'} later` : 'In line with ADP';
function useExperts(s, id) {
  const src = s.expertSource || 'sample';
  const [res, setRes] = useState(null);
  useEffect(() => { let live = true; loadExperts(src, id).then(r => { if (live) setRes({ ...r, id, src }); }); return () => { live = false; }; }, [src, id]);
  return res && res.id === id && res.src === src ? res : null;
}
// Kyle (Dec 20): every expert and where they rank the player, plus consensus, best and worst. The real board we have
// (Pouliot) stays on its own row; the sample panel is labelled and uses no real names.
function ExpertsTab({ s, ui, p, adp, ao, gap }) {
  const id = p.id, mine = S.overallRank(s, id), ex = useExperts(s, id);
  // Kyle (Dec 21): simpler, roomier, like the Lists tab: section labels, one row per expert (name + outlet), their rank on the
  // right and how far it is from yours underneath (green = they rank him higher, red = lower).
  const delta = r => r == null || r === mine ? html`<small class="xd eq">${r == null ? '' : 'Same as you'}</small>`
    : html`<small class=${cx('xd', r < mine ? 'up' : 'dn')}>${r < mine ? '▲' : '▼'} ${Math.abs(mine - r)}</small>`;
  const row = (key, name, sub, r, cls, extra) => html`<div class=${cx('xprow', cls)} key=${key}>
    <span class="xpw"><b>${name}${extra}</b><small>${sub}</small></span>
    <span class="xpr"><b>${r != null ? '#' + r : '–'}</b>${delta(r)}</span></div>`;
  const off = (s.expertSource || 'sample') === 'off';
  const pub = html`<a class="xplink" href=${SOURCES.ranksUrl} target="_blank" rel="noopener">${row('pub', 'Matthew Pouliot', 'NBC Sports · Dec 6', p.expert ? p.rank : null, 'pub')}</a>`;
  if (off || !ex) return html`<div class="experts x2"><h4 class="xsec">Published</h4>${pub}
    <p class="xnote">${off ? 'The expert panel is off. Turn it on in Profile › Data sources.' : 'Loading experts…'}</p></div>`;
  const rs = ex.experts.filter(e => e.rank != null);
  return html`<div class="experts x2">
    ${rs.length > 0 && html`<div class="xsum">
      <div class="xyou"><b>#${mine}</b><small>You</small></div><div><b>${ex.consensus.toFixed(1)}</b><small>Consensus</small></div><div><b>#${ex.best}</b><small>Best</small></div><div><b>#${ex.worst}</b><small>Worst</small></div></div>`}
    <h4 class="xsec">Published</h4>${pub}
    <h4 class="xsec">Expert panel${ex.source.sample && html` <i class="smp">Sample</i>`}</h4>
    ${rs.length ? ex.experts.slice().sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)).map(e => row(e.id, e.name, e.outlet, e.rank))
      : html`<p class="xnote">No one on this panel ranks ${p.last}.</p>`}
    ${ex.source.sample && html`<p class="xnote">Sample analysts are made up to show the layout. Pouliot's rank is real.</p>`}</div>`;
}
function useNews(s, id) {
  const src = s.newsSource || 'sample', links = (s.newsLinks || {})[id] || [];
  const lk = JSON.stringify(links);
  const [res, setRes] = useState(null);
  useEffect(() => { let live = true; loadNews(src, id, links).then(r => { if (live) setRes({ ...r, id, src }); }); return () => { live = false; }; }, [src, id, lk]);
  return res && res.id === id && res.src === src ? res : null;
}

// ---------------------------------------------------------------- shared bits

// Square player photo, as Figma's "Image Player" (60x60, cut-out sits on the bottom edge).
// Your own player photos (Kyle: "Add photo"). Kept on this device only, under their own storage key.
const PKEY = 'frk:photos:v1';
let PHOTOS = {};
try { PHOTOS = JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { PHOTOS = {}; }
let PHOTO_REV = 0;                                       // bumps when your own photos change, so a kept screen knows to redraw
const savePhotos = () => { PHOTO_REV++; try { localStorage.setItem(PKEY, JSON.stringify(PHOTOS)); return true; } catch (e) { return false; } };
const shrinkImage = file => new Promise((res, rej) => {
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
const silOf = p => { let h = 0; for (const ch of String(p.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `img/sil/sil${h % 3 + 1}.webp`; };
const Sil = ({ p, cls }) => html`<img class=${cx('silimg', cls)} src=${silOf(p)} alt="" draggable="false" />`;

function Thumb({ p, size = 60, round }) {
  const [err, setErr] = useState(false);
  const own = PHOTOS[p.id];
  return html`<span class=${cx('thumb', round && 'round')} style=${`--sz:${size}px;--tc:${S.teamColor(p.team)}`}>
    ${own ? html`<img class="own" src=${own} alt="" loading="lazy" />` : p.img && !err ? html`<img src=${IMG(p.id)} alt="" loading="lazy" onError=${() => setErr(true)} />` : html`<${Sil} p=${p} />`}
  </span>`;
}
const Meta = ({ p, sep = 'dot' }) => html`<small class="meta">${p.team}${sep === 'dot' ? html`<i class="sp"></i>` : ' - '}${posLabel(p)}</small>`;

function Portrait({ p }) {
  const [err, setErr] = useState(false);
  if (PHOTOS[p.id]) return html`<div class="cutout ownwrap"><img class="own" src=${PHOTOS[p.id]} alt="" draggable="false" /></div>`;
  return p.img && !err
    ? html`<img class="cutout" src=${IMG(p.id)} alt="" draggable="false" onError=${() => setErr(true)} />`
    : html`<${Sil} p=${p} cls="cutout" />`;
}

// Lists show their Figma icon on its own (lock, target, bolt, avoid, compare);
// custom lists get a filled circle in their colour, as Figma's "List Name 05".
// Kyle (Dec 19): more list icons for player traits: power, speed, youth, injury, value, sleepers, veterans.
const AV_ICONS = [...LIST_ICONS.map(i => i === 'shield' ? 'shieldfull' : i), 'dumbbell', 'speed', 'stopwatch', 'sprout', 'bandage', 'medcross', 'hourglass', 'dollar', 'dice', 'eye', 'brain', 'calendar'];
const PLAIN = new Set(['lock', 'target', 'avoid', 'bolt', 'flame', 'clist', 'swap', 'zzz']);
function ListBadge({ l, size = 32 }) {
  const icon = l.icon === 'compare' ? 'clist' : l.icon === 'shield' ? 'shieldfull' : l.icon === 'trophy' && l.kind === 'prediction' ? awardIcon(l.predict) : l.icon;   // Kyle: predictions get a real gold trophy   // Kyle: a complete shield
  // Kyle (Dec 19): every list icon is icon only, in its colour; no circle backgrounds.
  return html`<span class=${cx('lbadge plain', icon === 'lock' && 'grey')} style=${`--lc:${l.color};--sz:${size}px`}><${Icon} n=${icon} s=${size} /></span>`;
}

// Kyle: tap a keeper's lock for a tooltip naming the team that keeps him.
function keeperTip(e, s, id) {
  e.stopPropagation(); e.preventDefault();
  const t = S.keeperTeam(s, id), k = s.keeperOf?.[id];
  const text = t ? `Kept by ${t.name}${t.mine ? ' (you)' : ''}${k.na ? ' · NA' : ''}` : 'Keeper · no team yet';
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
  onClick=${e => keeperTip(e, s, id)} onTouchStart=${e => e.stopPropagation()} onPointerDown=${e => e.stopPropagation()}><${TinyLock} /></span>`;

function Marks({ s, id, nokeep, gone, card }) {
  // card: the player card shows Target/Avoid as the big mark behind the photo and the lit button, so its name gets no tag
  // (Kyle, Dec 22: marking a player must never re-wrap the name and push the card's lines down)
  const t = !card && S.inList(s, 'target', id), a = !card && S.inList(s, 'avoid', id), w = S.inList(s, 'watchlist', id), k = !nokeep && S.inList(s, 'keepers', id);
  // gone: a mark just taken off keeps its tag for the wipe-out, shrinking away (Kyle, Dec 22)
  return html`${k && html`<${KeeperLock} s=${s} id=${id} />`}${w && html`<${TinyNote} />`}${t && html`<${TinyTarget} />`}${a && html`<${TinyAvoid} />`}${gone === 't' && !t && html`<span class="tagout"><${TinyTarget} /></span>`}${gone === 'a' && !a && html`<span class="tagout"><${TinyAvoid} /></span>`}`;
}

// Stat sections for a board. A hitter or pitcher board scrolls through that
// group's stats. Overall (and mixed lists) carries a hitter section and a
// pitcher section side by side; a row shows "tap for ..." in the other section.
const CW = 52;
const RH = 68;                                           // Compare stat row height; keep in step with --rh in app.css
function colsFor(s, board, adp) {
  const g = S.groupOfBoard(board);
  const keysOf = gg => { const chosen = s.cols[gg] || []; return [...(adp ? ['adp', 'adpd'] : []), ...chosen, ...SPORTS.baseball.groups[gg].stats.map(x => x[1]).filter(k => !chosen.includes(k))]; };
  const groups = g ? [g] : ['hitters', 'pitchers'];
  return { group: g, mixed: !g, sections: groups.map(gg => ({ group: gg, keys: keysOf(gg) })) };
}
// Kyle (Dec 22): the Compare list leads with the same columns for hitters and pitchers: ADP, +/- (your
// overall rank vs ADP, + = you have him higher than the market, as in Find), then Age; the rest follow sideways.
function cmpCols(s, g, adp, ids) {
  const on = adp && adp.meta.id !== 'off', c = colsFor(s, g, on);
  if (on) VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  c.sections = c.sections.map(x => ({ ...x, keys: [...(on ? ['adp', 'adpd'] : []), 'age', ...x.keys.filter(k => k !== 'age' && k !== 'adp' && k !== 'adpd')] }));
  if (on) { c.vk = {}; ids.forEach(id => { const o = adp.rows[id], r = S.overallRank(s, id); c.vk[id] = { adp: o ? o.overall : null, adpd: r ? adpGap(o, r) : null }; }); }
  return c;
}
// Sideways position is one number, v, per table. Kyle: the name column condenses first (photo tucks behind the rank,
// name shortens to "S. Ohtani"), and only then do the stats start to scroll. So v runs 0..room on the column, then on scrollLeft.
// Kyle: one axis at a time. Vertical scrolling stays native (momentum, bounce). Sideways is turned off natively
// (overflow-x: hidden, touch-action: pan-y) and driven here, so a gesture is either up/down or sideways, never both.
const ROWSWIPE = { on: false, t: 0 };                   // a trackpad swipe that opened/closed a row drawer owns the gesture
const HX = { t: null, x0: 0, y0: 0, v0: 0, mode: null, vx: 0, lx: 0, lt: 0, raf: 0 };
const LPW = 156;                                         // condensed name column width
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
let fwCtx = null;                                        // one canvas, font read once: this used to run per name
const firstW = s => { if (FW[s] == null) {
  if (!fwCtx) { fwCtx = document.createElement('canvas').getContext('2d'); fwCtx.font = `600 16px ${getComputedStyle(document.querySelector('.who b') || document.body).fontFamily}`; }
  FW[s] = Math.ceil(fwCtx.measureText(s).width) + 1; } return FW[s]; };
const MorphName = ({ p }) => html`<span class="fi">${p.first[0]}</span><span class="fr" style=${`--fw:${firstW(p.first.slice(1))}px`}>${p.first.slice(1)}</span><span class="fd" aria-hidden="true">.</span> ${p.last}`;
const fitCols = w => { if (!nameMax) measureNames(); for (const n of [4, 3]) if (w - (n * CW + 4 + PADR) - NAME_PAD >= nameMax) return n; return 2; };
const statW = t => { const v = fitCols(t.clientWidth) * CW + 4 + PADR; syncStatW(v); return v; };
const syncStatW = v => { const r = document.documentElement.style; if (r.getPropertyValue('--statw') !== v + 'px') r.setProperty('--statw', v + 'px'); };
const resyncStatW = () => { document.querySelectorAll('.rtable').forEach(t => { t._room = null; }); const el = document.querySelector('.screen'); if (el && el.clientWidth) syncStatW(fitCols(el.clientWidth) * CW + 4 + PADR); };
addEventListener('resize', resyncStatW);
document.fonts && document.fonts.ready.then(() => { nameMax = 0; resyncStatW(); });
// Figtree (devices without Avenir Next) arrives after the first screen: measure the names again in it, then redraw once.
let FONT_REV = 0, onFont = null;
document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => {
  for (const k in FW) delete FW[k]; fwCtx = null; nameMax = 0; resyncStatW(); FONT_REV++; onFont && onFont(FONT_REV); });
{ const f = document.getElementById('figtree'); if (f) f.media = 'all'; }
// Smooth scrolling: reading clientWidth after the last frame's style writes forces a full layout, every frame.
// The room only changes with the table's width, so measure it once and reuse it (refreshed on resize).
const roomOf = t => {
  if (t._room != null) return t._room;
  const w = t.clientWidth, r = Math.max(0, w - statW(t) - LPW);
  if (w) t._room = r;
  return r;
};
const getV = t => t._v || 0;
const applyV = (t, v) => {
  const room = roomOf(t), tuck = Math.min(Math.max(0, v), room);
  t._v = v;
  t.style.setProperty('--tuck', tuck + 'px');
  t.style.setProperty('--tk', (room ? 60 * tuck / room : 0) + 'px');
  t.style.setProperty('--tp', room ? (tuck / room).toFixed(3) : 0);     // 0..1 condense progress (rank column shrinks too)
  if (t._sx !== (v > 4)) { t._sx = v > 4; t.classList.toggle('sx', t._sx); }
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
  return { H: h && p ? h.offsetWidth : 0, all, mixed: !!(h && p) };
};
const vBounds = t => {
  const room = roomOf(t), cw = t.clientWidth, { H, all, mixed } = secWidths(t);
  const end = w => room + Math.max(0, w + LPW - cw + 16);   // Kyle (Dec 20): 16px gutter after the last column so it (and its leader chip) isn't cut off
  if (!mixed) return [0, end(all)];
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
  if (!t || e.touches.length !== 1 || e.target.closest('.rmain>.lp') || e.target.closest('.tier') || e.target.closest('.predcards') || e.target.closest('.chero') || TIERDRAG.on) { HX.t = null; return; }   // name column keeps its swipe drawer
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
  const t = e.target.closest && e.target.closest('.rtable'); if (!t) return;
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
// Kyle: a double tap (not a single tap) on the "other stats" area jumps there; a single tap does nothing.
// Kyle (Dec 22): "Double tap is not working as expected with the scrolls." The double tap was counted from clicks,
// and iPhone sends no click for a tap that stops a scroll that is still gliding (or lands right after one), so one
// of the two taps went missing and it needed a third. Taps are now counted from the touches themselves, which
// always arrive: two quick taps on the cue (each held under 350ms, moving under 12px, 500ms apart at most, within
// 40px of each other) jump. Clicks still count for a mouse.
let lastTap = { el: null, at: 0, x: 0, y: 0 };
const TAPT = { el: null, x: 0, y: 0, at: 0, moved: false, touchAt: 0 };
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
  const near = Math.hypot(TAPT.x - lastTap.x, TAPT.y - lastTap.y) < 40;
  if (lastTap.el && e.timeStamp - lastTap.at < 500 && near && lastTap.el.dataset.go === el.dataset.go) {
    lastTap = { el: null, at: 0, x: 0, y: 0 };
    if (e.cancelable) e.preventDefault();                 // no click (and no row tap) after the jump
    const t = el.closest('.rtable'); if (t) { stopH(); animateV(t, vTarget(t, el.dataset.go)); }
  } else lastTap = { el, at: e.timeStamp, x: TAPT.x, y: TAPT.y };
}, { capture: true, passive: false });
const dblJump = (e, group) => {
  e.stopPropagation();
  if (e.timeStamp - TAPT.touchAt < 800) return;           // a touch: the touch listeners above already counted it
  const el = e.currentTarget, now = e.timeStamp;
  if (lastTap.el === el && now - lastTap.at < 350) { lastTap = { el: null, at: 0 }; jumpTo(e, group); }
  else lastTap = { el, at: now };
};
const jumpTo = (e, group) => {
  e.stopPropagation();
  const t = e.currentTarget.closest('.rtable'); if (!t) return;
  animateV(t, vTarget(t, group));
};

// Kyle (Dec 22): the Compare list header has one Rank button (no count). Hitters and pitchers are never compared with
// each other, so with both groups rankable it opens into a Hitters / Pitchers choice (sliding out from the button);
// with one group it starts that one straight away.
const CmpRank = ({ groups, go }) => {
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
const LeadBtn = ({ s, set }) => { const on = s.highlight !== false;
  return html`<button class=${cx('ibtn', 'leadbtn', on && 'on')} role="switch" aria-checked=${on} aria-label="Highlight stat leaders" title="Highlight stat leaders"
    onClick=${() => set(S.update(s, x => { x.highlight = !on; }))}><${Icon} n="leadstar" s=${32} /></button>`; };
function ColHead({ s, c, onCols, label = 'Player', sort, onSort, right, lead }) {
  return html`<div class="colhead">
    <div class=${cx('lp', !c && 'full')}><button class="colbtn" onClick=${onCols} aria-label="Choose categories"><svg class="ic" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="4" width="15" height="12" rx="2.5" /><path d="M7.5 4V16M12.5 4V16" /></svg></button><span>${label}</span>${!c && right}${c && lead}</div>
    ${c && c.sections.map(sec => html`<div class="sec" data-sec=${sec.group}>
      ${c.mixed && html`<button class="secname" onClick=${e => jumpTo(e, sec.group)}>${S.boardLabel(sec.group)}</button>`}
      ${sec.keys.map(k => onSort
        ? html`<button class=${cx('cv', 'sortable', sort && sort.key === k && sort.group === sec.group && 'on')} aria-pressed=${!!(sort && sort.key === k && sort.group === sec.group)}
            aria-label=${`Sort by ${statLabel(sec.group, k)}`} onClick=${() => onSort(sec.group, k)}>${statLabel(sec.group, k)}</button>`
        : html`<span class="cv">${statLabel(sec.group, k)}</span>`)}</div>`)}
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
const isRate = (group, k) => (RATE[group] || []).includes(k);
function qualPool(pl) {
  const bars = QBARS[pl[0] && pl[0].group] || [0], need = Math.max(2, Math.ceil(pl.length * 0.25));
  for (const bar of bars) { const q = pl.filter(p => sampleOf(p) >= bar); if (q.length >= need) return q; }
  const last = pl.filter(p => sampleOf(p) >= bars[bars.length - 1]);
  return last.length ? last : pl;
}
// Head to head (Compare): the better rate stat only counts if that player has the full bar, or at least as big a sample as the other.
const rateOk = (w, o) => { const b = QBARS[w.group][0], sw = sampleOf(w); return sw >= b || (sw >= QBARS[w.group][QBARS[w.group].length - 1] && sw >= sampleOf(o)); };
function leadersOf(ids, c) {
  const L = {};
  for (const sec of c.sections) {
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
  const d = v && v.adpd;
  return html`<span class=${cx('cv', 'adpv', d >= 1 && 'up', d <= -1 && 'dn')} data-k=${k}>${d == null ? '–' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0'}</span>`;
};
// ADP sorts: earliest ADP first; +/- puts the players you like most above the market first. Missing values follow.
function sortByV(ids, key, vk) {
  const val = id => { const v = vk[id]; return v ? v[key] : null; };
  const has = ids.filter(id => val(id) != null), rest = ids.filter(id => val(id) == null);
  return [...has.map((id, i) => [id, val(id), i]).sort((a, b) => (key === 'adp' ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map(x => x[0]), ...rest];
}

function StatCells({ s, p, c }) {
  const lead = k => { const b = c.leaders && c.leaders[p.group] && c.leaders[p.group][k]; return b != null && parseFloat(p.s[k]) === b; };
  let st = 0;   // where each section starts in the stat strip (the "Double tap" cue uses it to stay in view)
  return c.sections.map(sec => { const at = st; st += sec.keys.length * CW + 4; return sec.group === p.group || sec.group === 'all'   // 'all': columns every player fills (Find's ADP)
    ? html`<div class="sec" data-g=${sec.group}>${sec.keys.map(k => isV(k) ? vCell(c, p.id, k) : lead(k) ? html`<span class="cv lead" data-k=${k}><em>${p.s[k]}</em></span>` : html`<span class="cv" data-k=${k}>${p.s[k] ?? '–'}</span>`)}</div>`
    : html`<div class="sec other" style=${`width:${sec.keys.length * CW + 4}px;--st:${at}px;--sw:${sec.keys.length * CW + 4}px`}>
        <button class=${cx('tapfor', p.group === 'pitchers' && 'fwd')} data-go=${p.group} aria-label=${`Double tap for ${p.group === 'pitchers' ? 'pitcher' : 'hitter'} stats`} onClick=${e => dblJump(e, p.group)}>
          ${p.group === 'pitchers'
            ? html`<span>Double tap</span><${Icon} n="dblr" s=${20} />`
            : html`<${Icon} n="dbll" s=${20} /><span>Double tap</span>`}</button></div>`; });
}

// Long tables keep every row's box in the page (so heights, scrolling, tier lines and dragging work as before) but only
// fill in the rows near the screen: about 30 above and below it, plus the first 24 so a jump to the top is never blank.
// 300+ full rows were ~15,000 elements, and every sideways swipe or re-rank had to restyle all of them.
// Rows opt in with lazy=${index in the table} and win=${useRowWindow(tableRef)}.
const WIN_HEAD = 24, WIN_PAD = 30, WIN_STEP = 120;
const inWin = (w, i) => i < WIN_HEAD || (i >= w.lo && i <= w.hi);
function useRowWindow(ref) {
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

// One player row (Figma "Player List Full"): rank, photo, name, then stats that
// scroll sideways. Pull the name area to the right for Avoid / Target / Add.
// Kyle (Dec 19): on position rank, the player's primary position sits under the number.
// Kyle (Dec 20): in position-rank mode, tapping the position under the rank cycles through the player's positions.
const rkCell = (n, pos, cyc) => pos ? html`<span class="rkn">${n}</span><small class=${cx('rkp', cyc && 'cyc')} onClick=${cyc ? e => { e.stopPropagation(); cyc(); } : null}>${pos}</small>` : n;
// Kyle (Dec 20): Roto vs Points. A points rank estimated from 2026 stats with ESPN standard scoring
// (hitters TB, R, RBI, BB, SB +1, K -1; pitchers IP x3, K +1, W +2, L -2, SV +5, HLD +2, H -1, ER -2, BB -1).
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const outsIp = v => { const n = num(v), w = Math.trunc(n); return w + Math.round((n - w) * 10) / 3; };
const ptsOf = p => { const x = p.s || {};
  if (p.group === 'hitters') return num(x.tb) + num(x.r) + num(x.rbi) + num(x.bb) + num(x.sb) - num(x.so);
  const ip = outsIp(x.ip), er = num(x.era) * ip / 9, h = Math.max(0, num(x.whip) * ip - num(x.bb));
  return ip * 3 + num(x.k) + num(x.w) * 2 - num(x.l) * 2 + num(x.sv) * 5 + num(x.hld) * 2 - h - er * 2 - num(x.bb); };
let PTS_RANK = null;
const pointsRank = id => { if (!PTS_RANK) { PTS_RANK = {}; PLAYERS.filter(p => p.sport === 'baseball').map(p => [p.id, ptsOf(p)]).sort((a, b) => b[1] - a[1]).forEach(([k], i) => { PTS_RANK[k] = i + 1; }); } return PTS_RANK[id]; };
const posPick = (s, id) => { const ps = BY_ID[id].pos, k = s.posPick && s.posPick[id]; return ps.includes(k) ? k : ps[0]; };
const posCycler = (s, set, id) => BY_ID[id].pos.length > 1 ? () => set(S.update(s, x => { const ps = BY_ID[id].pos; x.posPick = { ...(x.posPick || {}), [id]: ps[(ps.indexOf(posPick(x, id)) + 1) % ps.length] }; })) : null;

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

function PlayerRow({ s, id, n, rank, c, onOpen, actions, trailing, lead, dragging, style, rowRef, photo, one, onOne, lazy, win }) {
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
    requestAnimationFrame(() => { if (!row) return; const t = row.querySelector(`.rmain .tiny.tag[aria-label="${lab}"]`); if (t) t.classList.add('spring'); const b2 = row.querySelector(`.ractions .ra[aria-label="${lab}"]`); if (b2) b2.classList.add('spring'); });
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
  return html`<div class=${cx('prow', dragging && 'lifted', off && 'drawn', photo && 'photo', S.inList(s, 'target', id) && 'istgt', S.inList(s, 'avoid', id) && 'isavd', wash && 'wash-' + wash)} style=${style} ref=${rowRef} data-n=${n} data-pid=${id} data-w=${lazy} onWheel=${wheel}>
    ${full.current && actions && html`<div class="ractions" aria-hidden=${off ? 'false' : 'true'} style=${`--pull:${off ? 1 : 0}`}>
      <button class=${cx('ra', S.inList(s, 'avoid', id) && 'on avd')} onClick=${actMark(actions.avoid, 'avoid')} aria-label="Avoid"><${Icon} n="avoid" s=${32} /></button>
      <button class=${cx('ra', S.inList(s, 'target', id) && 'on tgt')} onClick=${actMark(actions.target, 'target')} aria-label="Target"><${Icon} n="target" s=${32} /></button>
      <button class="ra add" onClick=${act(actions.add)} aria-label="Add to list"><${Icon} n="plusc" s=${32} /></button>
    </div>`}
    <div class=${cx('rmain', held && 'held')} style=${{ transform: `translateX(${off}px)` }} onClick=${click}>
      <div class=${cx('lp', !c && 'full')} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
        ${full.current && html`${lead}
        <span class="rk">${rank}</span>
        ${(ROW_PHOTOS || photo) && html`<${Thumb} p=${p} size=${photo ? 64 : 60} />`}
        <span class="who"><b><span class="nmt"><${MorphName} p=${p} /></span><${Marks} s=${s} id=${id} gone=${wash && wash.startsWith('out') ? wash.slice(4) : wash && wash.startsWith('sw') ? wash[2] : ''} /></b><${Meta} p=${p} /></span>
        ${!c && one && html`<${OneStat} one=${one} onSwipe=${onOne} />`}
        ${!c && trailing}`}
      </div>
      ${c && full.current && html`<${StatCells} s=${s} p=${p} c=${c} />`}
    </div>
  </div>`;
}

function Sheet({ onClose, dark, blue, title, children, full, cls, expand }) {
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
      if (e.touches.length !== 1 || e.target.closest('input:not([type=checkbox]),textarea,.grip,.pwheel') || scrolledDown(e.target)) { y0 = null; return; }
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

function Confirm({ text, action, danger, onYes, onNo, onClose: done }) {
  const [out, setOut] = useState(false);
  const close = () => { setOut(true); setTimeout(done, ms('fast')); };
  const onClose = () => { onNo && onNo(); close(); };
  return html`<div class=${cx('scrim center', out && 'out')} onClick=${e => e.target === e.currentTarget && onClose()}>
    <div class=${cx('confirm', out && 'out')} role="alertdialog" aria-label=${text}>
      <p>${text}</p>
      <button class="cbtn" onClick=${onClose}>Cancel</button>
      <button class=${cx('cbtn', danger && 'danger')} onClick=${() => { onYes(); close(); }}>${action}</button>
    </div>
  </div>`;
}

function Header({ title, onTitle, left, right, sub }) {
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

const IconBtn = ({ n, label, onClick, active }) =>
  html`<button class=${cx('ibtn', active && 'on')} onClick=${onClick} aria-label=${label} title=${label}><${Icon} n=${n} s=${32} /></button>`;
const TextBtn = ({ children, onClick }) => html`<button class="tbtn" onClick=${onClick}>${children}</button>`;

// ---------------------------------------------------------------- drag to reorder

function useReorder(count, onCommit) {
  const [st, setSt] = useState(null);
  const refs = useRef([]);
  const start = (e, idx) => {
    e.preventDefault();
    const rects = refs.current.slice(0, count).map(el => el && el.isConnected ? el.getBoundingClientRect() : null);
    const r = rects[idx]; if (!r) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSt({ idx, y0: e.clientY, dy: 0, target: idx, rects, h: r.height });
  };
  const move = e => {
    if (!st) return;
    const dy = e.clientY - st.y0;
    const r = st.rects[st.idx], mid = r.top + r.height / 2 + dy;
    let target = 0;
    st.rects.forEach((q, k) => { if (k !== st.idx && q && q.top + q.height / 2 < mid) target++; });
    setSt({ ...st, dy, target });
  };
  const end = () => { if (!st) return; const { idx, target } = st; setSt(null); if (idx !== target) onCommit(idx, target); };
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

// ---------------------------------------------------------------- Rankings

// Kyle: at the top of a list, pulling down opens the positions menu (same as tapping the title's triangle).
// A small haptic tick. Android: vibrate. iPhone Safari (18+) has no vibrate, but toggling a hidden
// <input type=checkbox switch> through its label gives the system's light tap.
let HAPTIC = null;
function haptic(ms = 10) {
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  if (!HAPTIC) {
    HAPTIC = document.createElement('label'); HAPTIC.setAttribute('aria-hidden', 'true');
    HAPTIC.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;left:-9px;top:0';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    HAPTIC.appendChild(i); document.body.appendChild(HAPTIC);
  }
  HAPTIC.click();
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
const SEAM0 = seamPaths(0);

function usePullDown(ref, onPull, enabled = true) {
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
const CARDFLIP = { t: 0, r: null, raf: 0, tt: 0 };   // card Up/Down: where each card unit was just before the move
let pullTipPlayed = false; const TIP_PLAYS = 4;   // the Pull to open positions reveal: once per launch, at most 4 launches
function useTierSpread(ref, enabled, onOpen, onLand) {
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
      if (e.touches.length !== 2 || (sr.current && sr.current.phase === 'name')) return;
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

// Kyle: press and hold a tier header (or the new tier's grip) to drag it to a new spot. The rows it passes make room,
// and on release it settles into the gap. n0 = players above the tier now; onDrop(n) gets the players above its new spot.
const TIERDRAG = { on: false };
function holdTierDrag(e, table, n0, onDrop) {
  if (e.button > 0 || !table) return;
  const el = e.currentTarget.closest('.tier'); if (!el) return;
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, dy: 0 };
  let rows = [], H = 0, top0 = 0, sc0 = 0, raf = 0, lastY = e.clientY, n = n0;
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
  const edge = () => {                                   // near the top or bottom edge, scroll the list along
    const b = table.getBoundingClientRect(), d = lastY < b.top + 56 ? -8 : lastY > b.bottom - 56 ? 8 : 0;
    if (d) { table.scrollTop += d; place(); }
    raf = requestAnimationFrame(edge);
  };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    H = el.offsetHeight; top0 = el.offsetTop; sc0 = table.scrollTop;
    rows = [...table.querySelectorAll('.prow[data-n]')].map(r => ({ el: r, n: +r.dataset.n, mid: r.offsetTop + r.offsetHeight / 2 })).sort((a, b) => a.n - b.n);
    rows.forEach(r => { r.el.style.transition = `transform var(--m-fast) var(--e-move)`; });
    el.classList.add('lifted'); el.style.transition = 'none';
    raf = requestAnimationFrame(edge);
  };
  const timer = setTimeout(start, 350);
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 8) end(null); return; }
    lastY = ev.clientY; place();
  };
  const end = ev => {
    clearTimeout(timer); cancelAnimationFrame(raf);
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
function holdLift(e, table, onDrop, range) {   // range(from) = [lo, hi]: optional, keeps the drop inside a section
  if (e.button > 0 || !table || TIERDRAG.on) return;
  const el = e.currentTarget; const from = +el.dataset.k;
  const scr = table.classList.contains('sub') ? table.parentElement : table;   // Compare list sections: the page scrolls, not the section
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  let items = [], H = 0, top0 = 0, sc0 = 0, raf = 0, lastY = e.clientY, to = from, tickAt = from;
  const block = ev => { if (st.on && ev.cancelable) ev.preventDefault(); };
  const place = () => {
    const dy = lastY - st.y + (scr.scrollTop - sc0);
    el.style.transform = `translateY(${dy}px) scale(${LIFT})`;
    const mid = top0 + H / 2 + dy;
    to = items.filter(r => r.k !== from && r.mid < mid).length;
    if (range) { const [lo, hi] = range(from); to = Math.max(lo, Math.min(hi, to)); }
    if (to !== tickAt) { tickAt = to; haptic(6); }       // Kyle (Dec 22): a tick as you pass each player
    for (const r of items) {
      if (r.k === from) continue;
      const shift = from < r.k && r.k <= to ? -H : to <= r.k && r.k < from ? H : 0;
      r.el.style.transform = shift ? `translateY(${shift}px)` : '';
    }
  };
  const edge = () => {
    const b = scr.getBoundingClientRect(), d = lastY < b.top + 56 ? -8 : lastY > b.bottom - 56 ? 8 : 0;
    if (d) { scr.scrollTop += d; place(); }
    raf = requestAnimationFrame(edge);
  };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    H = el.offsetHeight; top0 = el.offsetTop; sc0 = scr.scrollTop;
    items = [...table.querySelectorAll(':scope > [data-k]')].map(r => ({ el: r, k: +r.dataset.k, mid: r.offsetTop + r.offsetHeight / 2 })).sort((a, b) => a.k - b.k);
    items.forEach(r => { if (r.el !== el) r.el.style.transition = `transform var(--m-fast) var(--e-move)`; });
    el.style.transition = 'transform var(--m-fast) var(--e-move), box-shadow var(--m-fast) var(--e-move)';
    el.style.transform = `scale(${LIFT})`; el.classList.add('lifting');
    setTimeout(() => { if (st.on) el.style.transition = 'none'; }, ms('fast'));
    raf = requestAnimationFrame(edge);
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
  const end = () => {
    clearTimeout(timer); clearTimeout(pre); cancelAnimationFrame(raf);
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
      items.forEach(r => { r.el.style.transition = ''; });
      const ne = (key && table.querySelector(`[data-key="${CSS.escape(key)}"]`)) || el;
      const d = before - ne.getBoundingClientRect().top;
      // Kyle (Dec 22): drop = a slam. It drops fast into its slot (speeding up), lands slightly squashed with a
      // thud, the rows beside it jolt, then it settles back to size.
      const SLAM = 150, SETTLE = 220;
      ne.style.transition = 'none'; ne.style.transform = `translateY(${d}px) scale(${LIFT})`; ne.classList.add('lifting'); ne.offsetHeight;
      ne.style.transition = `transform ${SLAM}ms cubic-bezier(.55,0,.9,.5), box-shadow ${SLAM}ms cubic-bezier(.55,0,.9,.5)`;
      ne.style.transform = 'scale(.985)'; ne.classList.remove('lifting');
      setTimeout(() => {
        haptic(24); setTimeout(() => haptic(12), 70);    // the thud (two quick ticks on iPhone)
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

// Tier names by how far down the board a tier starts (players above it). Used to suggest a name for a new tier.
const TIER_EXTRAS = ['Upside Plays', 'Steady Options', 'Depth Pieces', 'Late-Round Values', 'Bench Depth'];
const TIER_LADDER = [[0, 'The Unmatched'], [3, 'The Elite'], [8, 'The Near Elite'], [16, 'Every Day Starters'], [30, 'Solid Contributors'],
  [50, 'Upside Plays'], [75, 'Late-Round Values'], [100, 'Bench Depth']];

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
function tierSwipe(e, key, open, setOpen, onRemove) {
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

function TierSeam({ seam, suggest, text, onSave, onCancel, onGrip }) {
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

// Best first: highest for counting stats, lowest for ERA/WHIP/BB9, youngest for Age. Players without the stat
// (the other group on Overall) follow in ranking order.
// Photo view in order: each group by its own stat, mixed boards merged by percentile (the best hitter and the best pitcher both lead).
function sortByPct(ids, keyOf) {
  const pct = {};
  for (const g of ['hitters', 'pitchers']) {
    const k = keyOf(g), gi = ids.filter(id => BY_ID[id].group === g);
    sortByStat(gi, { group: g, key: k }).forEach((id, i, a) => { pct[id] = isNaN(parseFloat(BY_ID[id].s[k])) ? 2 : i / Math.max(1, a.length - 1); });
  }
  return ids.map((id, i) => [id, pct[id] ?? 2, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
}
function sortByStat(ids, { group, key }) {
  const low = key === 'age' || (SPORTS.baseball.groups[group].lowerBetter || []).includes(key);
  const val = id => { const p = BY_ID[id]; if (p.group !== group) return null; const v = parseFloat(p.s[key]); return isNaN(v) ? null : v; };
  const has = ids.filter(id => val(id) != null), rest = ids.filter(id => val(id) == null);
  return [...has.map((id, i) => [id, val(id), i]).sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map(x => x[0]), ...rest];
}

function Rankings({ s, set, ui }) {
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState([]);
  const board = s.board;
  const tableRef = useRef(null), win = useRowWindow(tableRef);
  // Kyle: tap a stat heading to sort by it; tap it again to go back to the rankings.
  const [sort, setSort] = useState(null);                // { group, key }
  useEffect(() => { setSort(null); }, [board, edit]);
  // Kyle: tap the rank heading to switch between overall rank and position rank (the board's position,
  // or the player's main position on Overall / Hitters / Pitchers).
  const brm = s.boardRankMode === 'pos' ? 'pos' : 'overall';
  const nextBrm = () => set(S.update(s, x => { x.boardRankMode = brm === 'pos' ? 'overall' : 'pos'; }));
  const isPosBoard = !['overall', 'hitters', 'pitchers'].includes(board);
  const boardRankOf = id => brm === 'pos' ? S.boardRank(s, isPosBoard ? board : posPick(s, id), id) : S.overallRank(s, id);
  // Kyle (Dec 21): a bouncing blue "Pull to open positions" bar teaches the pull until it has been used once.
  const [pullTip, setPullTip] = useState(() => { try { return !localStorage.getItem('frk:pulltip:v1'); } catch (e) { return false; } });
  // Kyle (Dec 22): no dipping arrow. The bar sits fully closed, slides open (pushing the list down like a small pull)
  // to show the words, holds, then slides shut. Once per app launch, at most TIP_PLAYS launches, never after a real pull.
  const tipWait = edit || (tipsAuto() && !tipSeen('rankings'));
  const [tipOpen, setTipOpen] = useState(false);
  useEffect(() => {
    if (!pullTip || tipWait || pullTipPlayed) return;
    let t1, t2, lastScroll = 0; const el = tableRef.current;
    const onS = () => { lastScroll = Date.now(); }; el && el.addEventListener('scroll', onS, { passive: true });
    const busy = () => Date.now() - lastScroll < 900 || document.querySelector('.sheet, .pcard, .dragging, .lifted') || document.hidden;
    const go = () => {
      if (busy()) { t1 = setTimeout(go, 1500); return; }
      let n = 0; try { n = +localStorage.getItem('frk:pulltipn:v1') || 0; } catch (e) { }
      pullTipPlayed = true; if (n >= TIP_PLAYS) return;
      try { localStorage.setItem('frk:pulltipn:v1', String(n + 1)); } catch (e) { }
      setTipOpen(true); t2 = setTimeout(() => setTipOpen(false), matchMedia('(prefers-reduced-motion: reduce)').matches ? 2200 : 2800);
    };
    t1 = setTimeout(go, 1200);
    return () => { clearTimeout(t1); clearTimeout(t2); el && el.removeEventListener('scroll', onS); };
  }, [pullTip, tipWait]);
  usePullDown(tableRef, () => { setTipOpen(false); if (pullTip) { setPullTip(false); try { localStorage.setItem('frk:pulltip:v1', '1'); } catch (e) { } } ui.sheet({ type: 'boards', from: 'pull' }); }, !edit);
  const tierOK = !edit && !S.activeFilterChips(s.filters).length && !sort;
  const landRef = useRef(null);
  const [seam, setSeam] = useTierSpread(tableRef, tierOK, null, (n, h) => landRef.current && landRef.current(n, h, false));
  // Kyle (Dec 22): the round + (bottom right) adds a tier the same way pulling two rows apart does: the two players
  // nearest the middle of the screen part, the seam opens between them, then the new tier's name is ready to type.
  // It always lands between two players, never right against a tier that is already there.
  // Tells the tips (tour.js) via a 'frk:tierplus' window event; 'frk:tiersaved' fires when any new tier is saved.
  const plusRaf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(plusRaf.current), []);
  // Kyle (Dec 22): adding a tier never brings up the keyboard (tap the name later to rename). The gap opens a little
  // wider than a header, the list moving half up and half down so the spot stays put, holds a beat with the players
  // above and below lit, then settles to header height and the suggested name rises in.
  const SEAM_OPEN = 64;
  const tweenSeam = (from, to, dur, done) => {
    const el = tableRef.current, t0 = performance.now(), E = ease('move'); let last = from;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur), h = from + (to - from) * E(t);
      if (el) el.scrollTop += (h - last) / 2; last = h;
      setSeam(x => x ? { ...x, h, auto: true } : x);
      if (t < 1) plusRaf.current = requestAnimationFrame(step); else done && done();
    };
    cancelAnimationFrame(plusRaf.current); plusRaf.current = requestAnimationFrame(step);
  };
  const openSeam = n => {
    setSeam({ n, h: 0, phase: 'pull', auto: true, plus: true, lit: true });
    tweenSeam(0, SEAM_OPEN, ms('slow'), () => { haptic(); setTimeout(() => landRef.current && landRef.current(n, SEAM_OPEN, true), 380); });
  };
  landRef.current = (n, h, plus) => {
    setSeam(x => x ? { ...x, n, lit: true, phase: 'pull' } : { n, h, phase: 'pull', lit: true });
    tweenSeam(h, 44, ms('base'), () => { setSeam(null); landTier(n, plus); });
  };
  const addTierHere = () => {
    const el = tableRef.current; if (!el || seam) return;
    const r = el.getBoundingClientRect(), mid = r.top + r.height * 0.45, taken = new Set(tiers.map(t => t[0]));
    let n = null, bd = 1e9;
    for (const row of el.querySelectorAll(':scope>.prow[data-n]')) {
      const k = +row.dataset.n, b = row.getBoundingClientRect(), prev = row.previousElementSibling;
      if (!k || k >= ids.length || taken.has(k) || !prev || !prev.classList.contains('prow') || b.bottom < r.top + 60 || b.top > r.bottom - 90) continue;
      const d = Math.abs(b.top - mid); if (d < bd) { bd = d; n = k; }
    }
    if (n == null) for (let k = 1; k < ids.length; k++) if (!taken.has(k)) { n = k; break; }
    if (n == null) return;
    openSeam(n);
    try { dispatchEvent(new CustomEvent('frk:tierplus', { detail: { board, tiers: tiers.length } })); } catch (e) { }
  };
  // Kyle (Dec 22): tap a tier's name to rename it; swipe it left to remove it (see tierSwipe).
  const [tOpenKey, setTOpen] = useState(null); const tOpen = useRef(null);
  const closeOpenTier = () => { const o = tOpen.current; if (o) { o.put(0); tOpen.current = null; setTOpen(null); } };
  useEffect(() => {
    if (!tOpenKey) return;
    const off = e => { const o = tOpen.current; if (o && !(e.target.closest && e.target.closest('.tdel') && o.el.contains(e.target))) { closeOpenTier(); if (o.el.contains(e.target)) TIERDRAG.until = performance.now() + 400; } };
    document.addEventListener('pointerdown', off, true); return () => document.removeEventListener('pointerdown', off, true);
  }, [tOpenKey]);
  useEffect(() => { closeOpenTier(); }, [board, edit]);
  const removeTier = (key, el) => {
    // Slides the rest of the way off, then the gap closes and the rows below rise into it.
    tOpen.current = null; setTOpen(null);
    const face = el.querySelector(':scope>.tface'), del = el.querySelector(':scope>.tdel');
    if (face) face.style.transform = `translateX(${-el.offsetWidth}px)`; if (del) del.style.width = el.offsetWidth + 'px';
    setTimeout(() => { el.style.height = el.offsetHeight + 'px'; el.offsetHeight; el.classList.add('gone'); el.style.height = '0px'; }, ms('base'));
    setTimeout(() => dropTier(key), ms('base') * 2 + 20);
  };
  // Kyle (Dec 22): the name is a read-only field; a tap makes it editable and focuses it inside the tap itself, which is
  // what iOS needs to bring the keyboard up (and keep it up). Done/Enter or tapping away saves.
  const tapTier = (e, key) => {
    const inp = e.currentTarget;
    if ((TIERDRAG.until || 0) > performance.now() || TIERDRAG.on || tOpen.current) return;
    const row = inp.closest('.tier'); row && row.classList.add('renaming');
    inp.readOnly = false; inp.blur(); inp.focus({ preventScroll: true }); const L2 = inp.value.length; try { inp.setSelectionRange(L2, L2); } catch (_) { }
  };
  const endRename = (e, key, name) => {
    const inp = e.currentTarget; if (inp.readOnly) return;
    inp.readOnly = true; const row = inp.closest('.tier'); row && row.classList.remove('renaming');
    const v = inp.value.trim();
    if (!v || v === name) { inp.value = name; if (row) { row.classList.add('tinted'); setTimeout(() => row.classList.remove('tinted'), ms('slow') + 50); } return; }
    renameTier(key, v); const nk = key.slice(0, key.length - name.length) + v;
    setFresh(nk + '~'); setTimeout(() => setFresh(null), ms('slow') + 200);
  };
  const [fresh, setFresh] = useState(null);
  useEffect(() => { tableRef.current && applyV(tableRef.current, 0); }, [board, edit]);
  const adp = useAdp(s);
  const adpOn = !!s.adpCol && adp.meta.id !== 'off';   // Kyle's ADP plan: optional column, default view stays uncluttered
  VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  const c = colsFor(s, board, adpOn);
  if (adpOn) { c.vk = {}; s.order[s.sport].forEach((id, i) => { const o = adp.rows[id]; c.vk[id] = { adp: o ? o.overall : null, adpd: adpGap(o, i + 1) }; }); }
  useEffect(() => { if (sort && isV(sort.key) && !adpOn) setSort(null); }, [adpOn]);
  const all = S.boardIds(s);
  const ranked = S.applyFilters(s, all);
  // Kyle (Dec 19): a Photo view, like a league leaders board: headshot in the row and one stat column.
  // Tap the stat heading to pick the hitter stat and the pitcher stat, and whether the list is in order by it.
  const photo = s.rowView === 'photo' && !edit;
  const oneKey = g => { if (sort && sort.group === g) return sort.key; const want = (s.oneStat || {})[g], ks = (c.sections.find(x => x.group === g) || {}).keys || [];
    return ks.includes(want) ? want : ks.find(k => k !== 'age' && !isV(k)) || ks.find(k => !isV(k)); };
  const oneSort = photo && !!s.oneSort && !sort;
  const cycleOne = (g, dir) => { const ks = statKeys(s, g), i = ks.indexOf(oneKey(g));
    const k = ks[(i + dir + ks.length) % ks.length]; setSort(null); set(S.update(s, x => { x.oneStat = { ...(x.oneStat || {}), [g]: k }; })); };
  // Kyle (Dec 20): Auction format lists the board by price (highest first) instead of rank; tap a price to set it.
  const auc = isAuction(s) && !edit;
  const ids = sort ? (isV(sort.key) ? (c.vk ? sortByV(ranked, sort.key, c.vk) : ranked) : sortByStat(ranked, sort)) : oneSort ? sortByPct(ranked, oneKey) : auc ? byPrice(s, ranked) : ranked;
  useLayoutEffect(() => { playRows(tableRef.current); });
  const showLead = s.highlight !== false;                // Kyle: Compare's highlight star, next to the filter, toggles the leaders (one setting for both)
  c.leaders = showLead ? leadersOf(ids, c) : null;
  const chips = S.activeFilterChips(s.filters);
  const priceBtn = id => html`<button class=${cx('pricebtn', isSetPrice(s, id) && 'set')} aria-label=${`${nm(BY_ID[id])}, $${priceOf(s, id)}. Tap to set the price.`}
    onClick=${e => { e.stopPropagation(); ui.sheet({ type: 'price', id, fromBoard: true }); }}><sup>$</sup>${priceOf(s, id)}</button>`;
  const filtered = chips.length > 0 || !!sort || oneSort || auc; // (auction: price sets the order, so no tiers or dragging)
  // a stat sort shows a flat list, like a filter (no tiers, no reordering)
  const tiers = (s.tiers[s.sport] || {})[board] || [];
  const actions = rowActions(s, set, ui);

  // Flat list of tiers + players for editing.
  const items = [];
  ids.forEach((id, i) => {
    if (!filtered) tiers.filter(t => t[0] === i).forEach(t => items.push({ t: 'tier', name: t[1], at: t[0], key: 't' + t[0] + t[1] }));
    items.push({ t: 'p', id, key: id });
  });
  if (!filtered) tiers.filter(t => t[0] >= ids.length).forEach(t => items.push({ t: 'tier', name: t[1], at: t[0], key: 't' + t[0] + t[1] }));

  const pidx = {}; ids.forEach((id, i) => { pidx[id] = i; });
  const commit = (from, to) => {
    const next = items.slice(); const [m] = next.splice(from, 1); next.splice(to, 0, m);
    const order = next.filter(x => x.t === 'p').map(x => x.id);
    let ns = S.writeBoardOrder(s, board, order);
    if (!filtered) {
      let n = 0; const nt = [];
      next.forEach(x => { if (x.t === 'p') n++; else nt.push([n, x.name]); });
      ns = S.setTiers(ns, board, S.reflowTiers(s, nt));
    }
    set(ns);
  };
  const ro = useReorder(items.length, commit);
  const tsys = S.tierSystem(s);
  // Numbered / Clubhouse: name by where the tier sits among the others (re-flowed on save anyway).
  const orderName = n => S.presetName(tsys, tiers.filter(t => t[0] < n).length, tiers.length + 1);
  const putTiers = list => S.setTiers(s, board, S.reflowTiers(s, list));

  const addTier = () => {
    const at = sel.length ? Math.min(...sel.map(id => ids.indexOf(id))) : 0;
    const name = suggestTier(at);
    const next = S.reflowTiers(s, [...tiers, [at, name]]);
    set(S.setTiers(s, board, next));
    ui.toast(`Added “${(next.find(t => t[0] === at) || [0, name])[1]}”. Drag it to where the tier starts.`);
  };
  // Kyle: suggest a tier name that fits where the new tier lands. n = how many players sit above it.
  const suggestTier = n => {
    if (tsys.num) return orderName(n);
    const used = new Set(tiers.map(t => t[1]));
    if (tsys.id !== 'classic') {
      // Kyle: a tier added below the last one takes the next name; one slipped in between is "Fringe <tier above>".
      const above = tiers.filter(t => t[0] <= n).pop(), below = tiers.some(t => t[0] > n);
      if (tsys.under) {   // Kyle (Dec 20): Scouting Report. A missing level slots back in first; otherwise each gap has its own suggestion.
        const nx = tiers.find(t => t[0] > n), a = above ? tsys.names.indexOf(above[1]) : -1, z = nx ? tsys.names.indexOf(nx[1]) : tsys.names.length;
        if (!above) return !used.has(tsys.names[0]) && (!nx || z > 0) ? tsys.names[0] : !used.has(tsys.top) ? tsys.top : `Tier ${tiers.length + 1}`;
        const mid = a >= 0 && z > a ? tsys.names.slice(a + 1, z).find(x => !used.has(x)) : null;
        if (mid) return mid;
        const sub = tsys.under[above[1]];
        if (sub && !used.has(sub)) return sub;
        // Kyle (Dec 21): "Tier 7" as the third tier looked wrong. Split the tier above instead ("Fringe Stars"), numbered by place as a last resort.
        // Kyle (Dec 22): "Fringe Solid Contributors" read badly; more everyday names come first.
        const ex = TIER_EXTRAS.find(x => !used.has(x)); if (ex) return ex;
        const f = 'Fringe ' + above[1].replace(/^Fringe /, '');
        return !used.has(f) ? f : `Tier ${tiers.filter(t => t[0] <= n).length + 1}`;
      }
      const nextName = tsys.names.find(x => !used.has(x)) || `Tier ${tiers.length + 1}`;
      if (!below || !above) return !above && !used.has(tsys.names[0]) ? tsys.names[0] : nextName;
      const f = 'Fringe ' + above[1].replace(/^Fringe /, '');
      return used.has(f) ? nextName : f;
    }
    let b = 0; TIER_LADDER.forEach(([at], i) => { if (n >= at) b = i; });
    if (!used.has(TIER_LADDER[b][1])) return TIER_LADDER[b][1];
    const above = tiers.filter(t => t[0] <= n).pop();                    // the tier this one splits
    if (above) { const lower = 'Lower ' + above[1].replace(/^The /, ''); if (!used.has(lower)) return lower; }
    const next = TIER_LADDER.slice(b + 1).find(x => !used.has(x[1]));
    return next ? next[1] : `Tier ${tiers.length + 1}`;
  };
  const seamText = useRef(null);
  const moveSeam = e => holdTierDrag(e, tableRef.current, seam.n, n => { setSeam(x => x && { ...x, n }); return null; });
  // Press and hold any row or tier to lift it and move it (commit is the same one Edit mode's grips use).
  const lift = e => { if (seam || e.target.closest('.ractions, button:not(.tapfor), input:not([readonly])')) return; holdLift(e, tableRef.current, (from, to) => { commit(from, to); return items[from].key === items[from].id ? items[from].id : null; }); };
  const landTier = (n, viaPlus) => {
    const name = suggestTier(n);
    if (viaPlus && ui.tipOnce) setTimeout(() => ui.tipOnce('tier'), ms('slow'));
    try { dispatchEvent(new CustomEvent('frk:tiersaved', { detail: { board, name } })); } catch (e) { }
    const next = S.reflowTiers(s, [...tiers, [n, name]]);
    set(S.setTiers(s, board, next));
    const nm = (next.find(t => t[0] === n && (t[1] === name || !tiers.some(o => o[0] === n && o[1] === t[1]))) || [n, name])[1];
    setFresh('t' + n + nm); setTimeout(() => setFresh(null), ms('slow') + 400);
  };
  const saveSeam = name => {
    const n = seam.n, viaPlus = !!seam.plus; setSeam(null); seamText.current = null;
    if (viaPlus && ui.tipOnce) setTimeout(() => ui.tipOnce('tier'), ms('slow'));   // first tier from the +: the tier tip teaches +, pull-apart and renaming
    try { dispatchEvent(new CustomEvent('frk:tiersaved', { detail: { board, name } })); } catch (e) { }
    const next = S.reflowTiers(s, [...tiers, [n, name]]);
    set(S.setTiers(s, board, next));
    const nm = (next.find(t => t[0] === n && (t[1] === name || !tiers.some(o => o[0] === n && o[1] === t[1]))) || [n, name])[1];
    setFresh('t' + n + nm); setTimeout(() => setFresh(null), ms('slow') + 200);
  };
  const shutSeam = () => { seamText.current = null; setSeam(x => x && { ...x, h: 0, phase: 'shut' }); setTimeout(() => setSeam(null), ms('base')); };
  const renameTier = (key, name) => set(S.setTiers(s, board, tiers.map(t => ('t' + t[0] + t[1]) === key ? [t[0], name] : t)));
  const dropTier = key => set(putTiers(tiers.filter(t => ('t' + t[0] + t[1]) !== key)));
  const toggleSel = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);

  const sub = html`
    <${Presence} show=${!!(edit)} render=${m => html`<div class=${cx('editbar', m)}>
      <label class="esel"><b>${s.format}</b><select class="ovl" aria-label="League format" value=${s.format} onChange=${e => set(S.update(s, x => { x.format = e.target.value; }))}>
        ${['Roto', 'H2H Categories', 'Points', 'Auction'].map(f => html`<option value=${f} selected=${s.format === f}>${f}</option>`)}</select><${Icon} n="down" s=${24} /></label>
      <button class="esel" onClick=${() => ui.sheet({ type: 'cols', group: c.group || 'hitters' })}><b>Categories</b><${Icon} n="down" s=${24} /></button>
      <button class="esel" onClick=${() => ui.sheet({ type: 'tiersys' })}><b>Tiers</b><${Icon} n="down" s=${24} /></button>
    </div>`} />
    <${Presence} show=${chips.length > 0} render=${m => html`<div class=${cx('chipbar', m)}>
      <button class="chipx" aria-label="Clear filters" onClick=${() => ui.confirm({ text: 'Are you sure you want to clear the filter?', action: 'Clear filter results', onYes: () => set(S.update(s, x => { x.filters = S.initialState().filters; })) })}><${Icon} n="x" s=${20} /></button>
      ${chips.map(([k, l]) => html`<span class="chip">${l}</span>`)}
    </div>`} />`;

  // Ads preview: one ad slot after every round of players (N = league teams), counted on the rows showing.
  const adAfter = new Map(); { const N = adEvery(s); let n = 0; items.forEach(it => { if (it.t !== 'tier' && ++n % N === 0) adAfter.set(it.id, n / N); }); }
  return html`<div class="screen">
    <${Header} title=${S.boardLabel(board)} onTitle=${() => ui.sheet({ type: 'boards' })} sub=${sub}
      right=${html`        ${!edit && !photo && !auc && html`<${LeadBtn} s=${s} set=${set} />`}<${IconBtn} n="filter" label="Filter" active=${chips.length > 0} onClick=${() => ui.sheet({ type: 'filter' })} />
        <${TextBtn} onClick=${() => { setEdit(!edit); setSel([]); }}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`} />
    <div class=${cx('pulltip', (!pullTip || tipWait || !tipOpen) && 'off')} aria-hidden="true" onClick=${() => { if (tipOpen) { setTipOpen(false); ui.sheet({ type: 'boards', from: 'pull' }); } }}><div><${Icon} n="down" s=${18} /><span>Pull to open positions</span></div></div>
    <div class="pullhint ball" aria-hidden="true"><i class="pbbg"></i><i class="pblane"><i class="pbroll"><svg class="pbspin" viewBox="0 0 24 24" width="17" height="17"><mask id="pbseam"><rect width="24" height="24" fill="#fff" /><path class="pbsm" d=${SEAM0[0]} fill="none" stroke="#000" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" /><path class="pbtk" d=${SEAM0[1]} fill="none" stroke="#000" stroke-width="0.9" stroke-linecap="round" /></mask><circle cx="12" cy="12" r="11" fill="#fff" mask="url(#pbseam)" /></svg></i></i></div>
    <div class=${cx('scroll body rtable', edit && 'editing')} ref=${tableRef}>
      ${sort && html`<style>${`.rtable .prow .sec${isV(sort.key) ? '' : `[data-g="${sort.group}"]`} .cv[data-k="${sort.key}"]{background:var(--sortcol);align-self:stretch;height:auto;display:flex;align-items:center;justify-content:center}`}</style>`}
      <${ColHead} s=${s} c=${edit || photo ? null : c} onCols=${() => ui.sheet({ type: 'cols', group: c.group || 'hitters' })}
        right=${photo && (() => { const lbl = [...new Set(c.sections.map(sec => statLabel(sec.group, oneKey(sec.group))))].join(' / ');
          // Kyle (Dec 20): chevron sits right next to the stat; tap the stat to switch in order (best first) vs your rank, tap the chevron to pick the stat.
          return html`<span class="onehead"><button class=${cx('cv', 'sortable', oneSort && 'on')} aria-pressed=${oneSort} aria-label=${`Showing ${lbl}, ${oneSort ? 'in order, best first' : 'in your rank order'}. Tap to switch.`}
            onClick=${() => { setSort(null); set(S.update(s, x => { x.oneSort = !s.oneSort; })); tableRef.current && (tableRef.current.scrollTop = 0); }}>${oneSort && html`<i class="onearr" aria-hidden="true">▼</i>`}${lbl}</button><button class="onechev" aria-label="Choose the stat" onClick=${() => ui.sheet({ type: 'onestat', groups: c.sections.map(x => x.group) })}><${Icon} n="down" s=${16} /></button></span>`; })()}
        label=${edit ? 'Player' : auc ? html`<span class="rmode">Auction value</span>` : html`<button class="rmode" onClick=${nextBrm} aria-label=${`Showing ${brm === 'pos' ? 'position' : 'overall'} rank. Tap to switch.`}>${brm === 'pos' ? 'Position' : 'Overall'}</button>`}
        sort=${sort} onSort=${(group, key) => { setSort(x => x && x.group === group && x.key === key ? null : { group, key }); tableRef.current && (tableRef.current.scrollTop = 0); }} />
      ${!ids.length && html`<div class="empty"><${Icon} n="find" s=${34} /><p>No players match these filters yet.</p></div>`}
      ${items.map((it, k) => it.t === 'tier'
        ? html`<div class=${cx('tier', edit && 'editing', !edit && 'swipe', ro.dragging === k && 'lifted', fresh === it.key && 'fresh', fresh === it.key + '~' && 'tinted')} key=${it.key} data-key=${it.key} ref=${el => { if (el) ro.refs.current[k] = el; }} style=${ro.styleFor(k)}
            data-k=${edit || filtered ? null : k} onPointerDown=${edit || filtered ? null : e => { if (e.target.matches('input:not([readonly])')) return; lift(e); tierSwipe(e, it.key, tOpen, setTOpen, removeTier); }} onContextMenu=${e => !edit && e.preventDefault()}>
            ${edit ? html`<input class="tiername" value=${it.name} aria-label="Tier name" onChange=${e => renameTier(it.key, e.target.value || 'Tier')} />
              <button class="ibtn tdelx" aria-label="Delete tier" onClick=${() => dropTier(it.key)}><${Icon} n="trash" s=${24} /></button>${ro.handle(k)}`
              : html`<div class="tface"><input class="tn" readonly tabindex="-1" value=${it.name} aria-label=${`Tier ${it.name}. Tap to rename.`} enterkeyhint="done" autocomplete="off"
                  onMouseDown=${e => { if (e.currentTarget.readOnly) e.preventDefault(); }} onClick=${e => tapTier(e, it.key)}
                  onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.currentTarget.value = it.name; e.currentTarget.blur(); } }}
                  onBlur=${e => endRename(e, it.key, it.name)} /></div><button class="tdel" tabindex=${tOpenKey === it.key ? 0 : -1} onClick=${e => removeTier(it.key, e.currentTarget.closest('.tier'))}>Remove</button>`}
          </div>`
        : html`${seam && seam.n === pidx[it.id] && html`<${TierSeam} key="seam" seam=${seam} suggest=${suggestTier(seam.n)} text=${seamText} onGrip=${moveSeam} onSave=${saveSeam} onCancel=${shutSeam} />`}<${PlayerRow} key=${it.id} n=${pidx[it.id]} lazy=${pidx[it.id]} win=${win} s=${s} id=${it.id} rank=${auc ? priceBtn(it.id) : rkCell(boardRankOf(it.id), brm === 'pos' && (isPosBoard ? board : posPick(s, it.id)), brm === 'pos' && !isPosBoard && !edit && posCycler(s, set, it.id))} c=${edit || photo ? null : c}
            photo=${photo} one=${photo && (() => { const p = BY_ID[it.id], k = oneKey(p.group), L = c.leaders && c.leaders[p.group]; return { v: p.s[k], key: k, lead: L && L[k] != null && parseFloat(p.s[k]) === L[k], k: null }; })()}
            onOne=${photo && (dir => cycleOne(BY_ID[it.id].group, dir))}
            rowRef=${el => { if (el) { ro.refs.current[k] = el; if (edit || filtered) { delete el.dataset.k; el.onpointerdown = null; } else { el.dataset.k = k; el.dataset.key = it.key; el.onpointerdown = lift; } } }} style=${ro.styleFor(k)} dragging=${ro.dragging === k}
            onOpen=${edit ? toggleSel : id => ui.push({ type: 'player', id, seq: sort || oneSort ? ids : 'board' })}
            actions=${edit ? null : actions}
            trailing=${edit && html`<button class="selc" aria-label="Select" aria-pressed=${sel.includes(it.id)} onClick=${() => toggleSel(it.id)}><${Icon} n=${sel.includes(it.id) ? 'selected' : 'ring'} s=${32} /></button>${ro.handle(k)}`} />${adAfter.has(it.id) && html`<${AdRow} key=${'ad-' + it.id} show=${!!s.ads && !edit} ui=${ui} seed=${adAfter.get(it.id)} />`}`)}
      ${seam && seam.n >= ids.length && html`<${TierSeam} key="seam" seam=${seam} suggest=${suggestTier(seam.n)} text=${seamText} onGrip=${moveSeam} onSave=${saveSeam} onCancel=${shutSeam} />`}
      ${tierOK && !filtered && html`<div class="fabspace"></div>`}
    </div>
    <${Presence} show=${tierOK && !filtered && !seam} render=${m => html`<button class=${cx('fab', m)} aria-label="Add a tier" onClick=${addTierHere}><${Icon} n="plus" s=${28} /></button>`} />
    <${Presence} show=${!!(edit && sel.length > 0)} render=${m => html`<div class=${cx('ebar', m)}>
      ${!filtered && html`<button onClick=${addTier}><${Icon} n="pluso" s=${28} />Add tier</button>`}
      <button disabled=${sel.length < 2} onClick=${() => set2Compare(sel)}><${Icon} n="clist" s=${28} />Compare${sel.length ? ` ${sel.length}` : ''}</button>
      <button disabled=${!sel.length} onClick=${() => ui.sheet({ type: 'addto', ids: sel })}><${Icon} n="plusc" s=${28} />Add to list</button>
    </div>`} />
  </div>`;

  function set2Compare(list) {
    const g = BY_ID[list[0]].group;
    setEdit(false); setSel([]);
    ui.goCompare(g, list.filter(id => BY_ID[id].group === g));
  }
}

function rowActions(s, set, ui) {
  return {
    avoid: id => { const on = !S.inList(s, 'avoid', id); set(S.toggleInList(s, 'avoid', [id], on)); ui.toast(on ? `${BY_ID[id].last} added to Avoid` : `${BY_ID[id].last} removed from Avoid`, on ? 'red' : ''); },
    target: id => { const on = !S.inList(s, 'target', id); set(S.toggleInList(s, 'target', [id], on)); ui.toast(on ? `${BY_ID[id].last} added to Target` : `${BY_ID[id].last} removed from Target`, on ? 'green' : ''); },
    add: id => ui.sheet({ type: 'addto', ids: [id] })
  };
}

// Blue overlay: board picker (sport is chosen elsewhere, per Kyle) (Figma "Overlay - Position").
function BoardsSheet({ s, set, ui, onClose, rolled }) {
  // Kyle (Dec 21): picking a board slides the white highlight over to it (quick), pauses ~0.4s, then the sheet falls out.
  const wrap = useRef(null), puck = useRef(null), busy = useRef(false);
  const [sel, setSel] = useState(s.board);
  const pick = (b, close) => {
    if (busy.current) return;
    if (b === sel) { close(); return; }
    busy.current = true;
    const W = wrap.current, P = puck.current, at = el => { const r = el.getBoundingClientRect(), w = W.getBoundingClientRect(); return { l: r.left - w.left, t: r.top - w.top, w: r.width, h: r.height, rad: getComputedStyle(el).borderRadius }; };
    const from = W.querySelector('button.on'), to = W.querySelector(`button[data-b="${b}"]`), D = ms('fast');
    const place = g => Object.assign(P.style, { left: g.l + 'px', top: g.t + 'px', width: g.w + 'px', height: g.h + 'px', borderRadius: g.rad });
    if (from && to && P) {
      P.style.transition = 'none'; place(at(from)); W.classList.add('moving'); P.getBoundingClientRect();
      P.style.transition = `left ${D}ms var(--e-move), top ${D}ms var(--e-move), width ${D}ms var(--e-move), height ${D}ms var(--e-move), border-radius ${D}ms var(--e-move)`;
      place(at(to));
      // Labels never vanish (Kyle, Dec 21): a blue copy of the labels is clipped to the puck, so text is blue exactly where the puck is and white elsewhere.
      const wr = W.getBoundingClientRect(), ink = document.createElement('div');
      ink.className = 'bink'; ink.setAttribute('aria-hidden', 'true');
      W.querySelectorAll(':scope > .bgrid').forEach(g => { const r = g.getBoundingClientRect(), c = g.cloneNode(true); Object.assign(c.style, { left: r.left - wr.left + 'px', top: r.top - wr.top + 'px', width: r.width + 'px' }); ink.appendChild(c); });
      W.appendChild(ink);
      const clip = g => { const rad = /%$/.test(g.rad) ? parseFloat(g.rad) / 100 * Math.min(g.w, g.h) + 'px' : g.rad; return `inset(${g.t}px ${wr.width - g.l - g.w}px ${wr.height - g.t - g.h}px ${g.l}px round ${rad})`; };
      ink.animate([{ clipPath: clip(at(from)) }, { clipPath: clip(at(to)) }], { duration: D, easing: getComputedStyle(W).getPropertyValue('--e-move').trim() || 'ease', fill: 'forwards' });
    }
    setSel(b);
    setTimeout(() => { set(S.update(s, x => { x.board = b; })); close(); }, D + 420);
  };
  return html`<${Sheet} blue title="Choose rankings" onClose=${onClose}>${close => html`<div class="bwrap" ref=${wrap}><i class="bpuck" ref=${puck} aria-hidden="true"></i>
    <div class="bgrid top">${['overall', 'hitters', 'pitchers'].map(b => html`<button data-b=${b} class=${cx(sel === b && 'on')} onClick=${() => pick(b, close)}>${S.boardLabel(b)}</button>`)}</div>
    <div class="bgrid">${['C', '1B', '2B', 'SS', '3B', 'OF', 'DH', 'UTIL', 'SP', 'RP'].map(b => html`<button data-b=${b} class=${cx(sel === b && 'on')} data-long=${b.length > 2 || undefined} onClick=${() => pick(b, close)}>${b}</button>`)}</div></div>
    <button class=${cx('xround', rolled && 'rollin')} aria-label="Close" onClick=${close}>${rolled && html`<svg class="xseams" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.4c2.3 2.6 2.3 14.6 0 17.2M16.8 3.4c-2.3 2.6-2.3 14.6 0 17.2" /></svg>`}<${Icon} n="close" s=${32} /></button>`}
  </${Sheet}>`;
}

// Kyle (Dec 19): Filter sheet = Figma "Filter - Night" (1363:85246) and its Open=True variants. Each row is a block
// that expands in place (one at a time): a segmented control on top, then a grid of choices on a darker panel.
const STAT_NAME = { avg: 'Batting Average', obp: 'On-Base %', slg: 'Slugging %', ops: 'OPS', r: 'Runs', hr: 'Home Runs', rbi: 'RBI', sb: 'Stolen Bases',
  nsb: 'Net Steals', h: 'Hits', pa: 'Plate Appearances', bb: 'Walks', so: 'Strikeouts', tb: 'Total Bases', xbh: 'Extra-Base Hits', b2: 'Doubles', b3: 'Triples',
  wrc: 'wRC+', g: 'Games', age: 'Age', era: 'ERA', whip: 'WHIP', k: 'Strikeouts', w: 'Wins', l: 'Losses', ip: 'Innings', qs: 'Quality Starts', sv: 'Saves',
  hld: 'Holds', svh: 'Saves + Holds', k9: 'K/9', bb9: 'BB/9', kbb: 'K/BB', gs: 'Games Started', hra: 'HR Allowed' };
const statRangeOf = (group, key) => {
  const vals = PLAYERS.filter(p => p.group === group).map(p => p.s[key]).filter(v => v != null && !isNaN(parseFloat(v)));
  const nums = vals.map(parseFloat), dec = Math.max(0, ...vals.map(v => (String(v).split('.')[1] || '').length));
  const lo = Math.min(...nums), hi = Math.max(...nums);
  return { lo, hi, dec: Math.min(dec, 3), step: dec ? Math.pow(10, -Math.min(dec, 3)) : 1 };
};
function FSeg({ opts, val, onPick }) {
  return html`<div class="fseg" style=${`--n:${opts.length};--at:${Math.max(0, opts.findIndex(o => o[0] === val))}`}><i class="fsegbg"></i>
    ${opts.map(([v, l]) => html`<button type="button" class=${cx(v === val && 'on')} aria-pressed=${v === val} onClick=${() => onPick(v)}>${l}</button>`)}</div>`;
}
function DualRange({ lo, hi, step, a, b, onChange }) {
  const pct = v => hi > lo ? (v - lo) / (hi - lo) * 100 : 0;
  return html`<div class="drange" style=${`--a:${pct(a)}%;--b:${pct(b)}%`}><i class="drtrack"></i><i class="drfill"></i>
    <input type="range" min=${lo} max=${hi} step=${step} value=${a} aria-label="Minimum" onInput=${e => onChange(Math.min(+e.target.value, b), b)} />
    <input type="range" min=${lo} max=${hi} step=${step} value=${b} aria-label="Maximum" onInput=${e => onChange(a, Math.max(+e.target.value, a))} /></div>`;
}
// Kyle (Dec 19): share stays on custom lists only; the built-in lists and Rankings have none.
const BUILTIN_LISTS = new Set(S.initialState().lists.map(l => l.id));
function FBlock({ k, label, value, isSet, open, onTog, children }) {
  return html`<div class=${cx('fblk', open === k && 'open', isSet && 'set')}>
    <button type="button" class="fhd" aria-expanded=${open === k} onClick=${() => onTog(k)}><span>${label}</span><em class="fval">${value}</em><${Icon} n="chevd" s=${24} /></button>
    <div class="fbody" inert=${open !== k}><div class="fin">${children}</div></div></div>`;
}
// Kyle (Dec 22): Find's sliders icon is alive: three tracks whose knobs slide (y = knob centre in the 32 grid).
const SL_HOME = [10, 16, 22];
const SlIcon = ({ k = SL_HOME, cls }) => html`<svg class=${cx('ic slic', cls)} width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
  ${[8, 16, 24].map((x, i) => html`<g key=${i}><path d=${`M${x} 6V26`} stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    <rect x=${x - 4} y="-2" width="8" height="4" rx="1" fill="currentColor" style=${`transform:translateY(${k[i]}px)`} /></g>`)}</svg>`;
// knobs follow the first three ranges (low end up the track = higher value); with no ranges they spread when opened
const slKnobs = ranges => [0, 1, 2].map(i => { const r = ranges[i]; if (!r) return [20, 9, 15][i];
  const R = statRangeOf(r.group, r.key), lo = R.lo, hi = R.hi, v = (r.min + r.max) / 2, t = hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : .5;
  return Math.round(24 - t * 16); });
function FSlider({ r, onSet, onDrop }) {
  const R = statRangeOf(r.group, r.key);
  return html`<div class="fslide"><div class="fsl-top"><b>${STAT_NAME[r.key] || statLabel(r.group, r.key)}</b>
      <button type="button" class="fsl-x" onClick=${() => onDrop(r)}>Remove</button></div>
    <div class="fsl-vals"><span>${S.fmtStat(r.min, R.dec)}</span><span>${S.fmtStat(r.max, R.dec)}</span></div>
    <${DualRange} lo=${R.lo} hi=${R.hi} step=${R.step} a=${r.min} b=${r.max} onChange=${(a, b) => onSet(r, a, b)} /></div>`;
}
// Kyle (Dec 21): Find leads with stat lines ("a guy that hits .300 and steals 20+"). Each chip sets one range:
// 'min' = at least the value, 'max' = at most (ERA, WHIP). Hitting and pitching lines don't mix.
const STAT_LINES = [
  ['hitters', 'avg', 'min', 0.3, '.300+ AVG'], ['hitters', 'sb', 'min', 20, '20+ SB'], ['hitters', 'hr', 'min', 30, '30+ HR'],
  ['hitters', 'r', 'min', 90, '90+ Runs'], ['hitters', 'rbi', 'min', 90, '90+ RBI'], ['hitters', 'ops', 'min', 0.85, '.850+ OPS'],
  ['pitchers', 'era', 'max', 3, 'ERA under 3.00'], ['pitchers', 'whip', 'max', 1.1, 'WHIP under 1.10'], ['pitchers', 'k', 'min', 180, '180+ K'],
  ['pitchers', 'w', 'min', 12, '12+ Wins'], ['pitchers', 'sv', 'min', 20, '20+ Saves'], ['pitchers', 'k9', 'min', 10, '10+ K/9']
];
function FilterSheet({ s, set, ui, onClose, find }) {
  const f = s.filters;
  const put = (k, v) => set(S.update(s, x => { x.filters[k] = v; }));
  const [open, setOpen] = useState(null);
  const tog = k => setOpen(o => o === k ? null : k);
  const pl = S.posList(f), grp = f.grp || 'all';
  const ranges = f.ranges || [];
  const [slOn, setSlOn] = useState(!find || reduceMotion());
  // Kyle (Dec 22): opened from Find's dark "Find a player who…" button, the sheet grows out of the button (clip), and the
  // button's icon and title travel to their places in the header; closing is the exact reverse back into the button.
  useLayoutEffect(() => {
    if (!find || reduceMotion()) return;
    const sh = document.querySelector('.sheet.fsfull'), bar = () => document.querySelector('.findt .slbar');
    if (!sh || !bar()) return;
    const D = ms('base'), E = cb(motion().move);
    const parts = () => { const btn = bar().querySelector('.slstart') || bar(), b = btn.getBoundingClientRect(), a = sh.getBoundingClientRect();
      return { clip: `inset(${b.top - a.top}px ${a.right - b.right}px ${a.bottom - b.bottom}px ${b.left - a.left}px round 12px)`,
        pairs: [[btn.querySelector('.slic'), sh.querySelector('.slhead .slic')], [btn.querySelector('b'), sh.querySelector('.slhead h3')]] }; };
    const fly = (src, dst) => { const r1 = src.getBoundingClientRect(), r2 = dst.getBoundingClientRect(), k = r1.height / r2.height;
      return `translate(${r1.left - r2.left}px,${r1.top - r2.top}px) scale(${k})`; };
    const run = back => { const { clip, pairs } = parts(), o = { duration: D, easing: E, fill: back ? 'forwards' : 'backwards' };
      const f = [{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }];
      sh.animate(back ? f.reverse() : f, o);
      pairs.forEach(([src, dst]) => { if (!src || !dst) return; dst.style.transformOrigin = '0 0';
        const k = [{ transform: fly(src, dst) }, { transform: 'none' }]; dst.animate(back ? k.reverse() : k, o); }); };
    sh.style.animation = 'none'; run(false); requestAnimationFrame(() => setSlOn(true));
    const mo = new MutationObserver(() => { if (!sh.classList.contains('out') || sh.dataset.back) return; sh.dataset.back = 1;
      const B = bar(); if (!B || !B.getBoundingClientRect().height || sh.style.transform) { sh.style.animation = ''; return; }   // dragged down or no button: plain slide
      sh.querySelectorAll('.slhead .slic rect').forEach((r, i) => { r.style.transform = `translateY(${SL_HOME[i]}px)`; }); run(true); });
    mo.observe(sh, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  const [pickG, setPickG] = useState('hitters');
  const [editKey, setEditKey] = useState(null);           // the range being set inside the Stat Range block
  // Age: All / Under / Over / Between over a grid of ages 18-45
  const ag = typeof f.age === 'object' && f.age ? f.age : { m: 'all' };
  const ages = Array.from({ length: 28 }, (_, i) => 18 + i);
  const ageTap = n => {
    if (ag.m === 'all') return put('age', { m: 'under', a: n });
    if (ag.m !== 'between') return put('age', { m: ag.m, a: ag.a === n ? null : n });
    if (ag.a == null || (ag.b != null && ag.b !== ag.a)) return put('age', { m: 'between', a: n, b: n });
    put('age', { m: 'between', a: Math.min(ag.a, n), b: Math.max(ag.a, n) });
  };
  const ageCell = n => {
    if (ag.a == null || ag.m === 'all') return '';
    const [lo, hi] = ag.m === 'under' ? [ages[0], ag.a] : ag.m === 'over' ? [ag.a, ages[ages.length - 1]] : [ag.a, ag.b ?? ag.a];
    if (n < lo || n > hi) return '';
    if (lo === hi) return 'sel';
    return n === lo ? 'sel l' : n === hi ? 'sel r' : 'sel c';
  };
  // Position: All / Hitters / Pitchers, then any positions (several at once)
  const posAll = grp === 'pitchers' ? ['SP', 'RP'] : grp === 'hitters' ? ['C', '1B', '2B', 'SS', '3B', 'OF', 'DH'] : ['C', '1B', '2B', 'SS', '3B', 'OF', 'DH', 'SP', 'RP'];
  const togPos = x => { const n = pl.includes(x) ? pl.filter(y => y !== x) : [...pl, x]; put('pos', n.length ? n : 'all'); };
  const setGrp = g => set(S.update(s, x => { x.filters.grp = g; const keep = S.posList(x.filters).filter(p => g === 'all' || SPORTS.baseball.groups[g].positions.includes(p)); x.filters.pos = keep.length ? keep : 'all'; }));
  // Stat ranges
  const putRange = (group, key, min, max, dec) => set(S.update(s, x => {
    const rs = (x.filters.ranges || []).filter(r => !(r.group === group && r.key === key));
    rs.push({ group, key, min, max, dec, label: statLabel(group, key) }); x.filters.ranges = rs; }));
  const dropRange = (group, key) => set(S.update(s, x => { x.filters.ranges = (x.filters.ranges || []).filter(r => !(r.group === group && r.key === key)); }));
  const pickStat = key => { const R = statRangeOf(pickG, key); if (!ranges.some(r => r.group === pickG && r.key === key)) putRange(pickG, key, R.lo, R.hi, R.dec); setEditKey(pickG + ':' + key);
    setTimeout(() => { const el = document.querySelector('.fblk.open .fslide'); el && el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60); };
  const onSet = (r, a, b) => putRange(r.group, r.key, a, b, r.dec), onDrop = r => { dropRange(r.group, r.key); setEditKey(null); };
  const lineOn = ([g, k, way, v]) => ranges.some(r => r.group === g && r.key === k && (way === 'min' ? Math.abs(r.min - v) < 1e-9 : Math.abs(r.max - v) < 1e-9));
  const togLine = L => { const [g, k, way, v] = L, R = statRangeOf(g, k);
    if (lineOn(L)) return dropRange(g, k);
    set(S.update(s, x => { const rs = (x.filters.ranges || []).filter(r => r.group === g && r.key !== k);   // a pitching line clears hitting ranges, and back
      rs.push({ group: g, key: k, min: way === 'min' ? v : R.lo, max: way === 'max' ? v : R.hi, dec: R.dec, label: statLabel(g, k) }); x.filters.ranges = rs;
      // Kyle (Dec 21): a hitting line can't be hidden by a pitchers-only group or a pitcher position left on from Rankings (and back)
      if (x.filters.grp && x.filters.grp !== 'all' && x.filters.grp !== g) x.filters.grp = 'all';
      const keep = S.posList(x.filters).filter(q => (['SP', 'RP', 'P'].includes(q)) === (g === 'pitchers'));
      if (keep.length !== S.posList(x.filters).length) x.filters.pos = keep.length ? keep : 'all'; })); };
  const nMatch = S.applyFilters(s, S.boardIds(s, 'overall')).length;
  // Kyle (Dec 21): "it seems like there are no players". When the stat line alone finds players but the other filters
  // (age, position, league, bats, throws, keepers) hide them all, say so and offer to clear those.
  const nLine = find && !nMatch && ranges.length ? S.applyFilters({ ...s, filters: { ...S.initialState().filters, ranges } }, S.boardIds(s, 'overall')).length : 0;
  const clearOthers = () => set(S.update(s, x => { x.filters = { ...S.initialState().filters, ranges: x.filters.ranges }; }));
  const seg3 = (k, opts) => html`<${FSeg} opts=${opts} val=${f[k]} onPick=${v => put(k, v)} />`;
  const ageVal = S.ageLabel(f.age) || 'All Ages';
  const posVal = pl.length ? pl.join(', ') : grp === 'hitters' ? 'Hitters' : grp === 'pitchers' ? 'Pitchers' : 'All Positions';
  const anySet = S.activeFilterChips(f).length > 0;
  const lead = s.highlight !== false, photoV = s.rowView === 'photo';
  const editing = editKey && ranges.find(r => r.group + ':' + r.key === editKey);
  const lineBlock = html`<div class="sline">
        <div class="slhead"><${SlIcon} k=${slOn ? slKnobs(ranges) : SL_HOME} /><h3>Find a player with…</h3></div>
        <div class="slchips">${STAT_LINES.map(L => html`<button type="button" class=${cx('slchip', L[0] === 'pitchers' && 'pit', lineOn(L) && 'on')} aria-pressed=${lineOn(L)} onClick=${() => togLine(L)}>${L[4]}</button>`)}</div></div>`;
  const rangeRows = html`${ranges.map(r => html`<${FBlock} key=${r.group + r.key} open=${open} onTog=${tog} k=${'r:' + r.group + ':' + r.key} label=${STAT_NAME[r.key] || statLabel(r.group, r.key)} value=${`${S.fmtStat(r.min, r.dec)} to ${S.fmtStat(r.max, r.dec)}`} isSet=${true}>
        <${FSlider} r=${r} onSet=${onSet} onDrop=${onDrop} /><//>`)}
      <${FBlock} open=${open} onTog=${tog} k="stat" label=${find ? 'Any other stat' : 'Stat Range'} value=${find ? 'Add' : ranges.length ? `${ranges.length} set` : 'Select'} isSet=${false}>
        <${FSeg} opts=${[['hitters', 'Hitting'], ['pitchers', 'Pitching']]} val=${pickG} onPick=${g => { setPickG(g); setEditKey(null); }} />
        <div class="fgrid c5">${SPORTS.baseball.groups[pickG].stats.map(([l, k]) => html`<button type="button" class=${cx('fcell txt', ranges.some(r => r.group === pickG && r.key === k) && 'sel', editKey === pickG + ':' + k && 'cur')} onClick=${() => pickStat(k)}>${l}</button>`)}</div>
        ${editing && html`<${FSlider} r=${editing} onSet=${onSet} onDrop=${onDrop} />`}<//>`;
  return html`<${Sheet} dark full cls=${find && 'fsfull'} title="Filter" onClose=${onClose}>${close => html`
    <div class="ftop"><button class=${cx('clearall', !anySet && 'off')} disabled=${!anySet} onClick=${() => { setEditKey(null); set(S.update(s, x => { x.filters = S.initialState().filters; })); }}>Clear all</button></div>
    <div class="frows">
      ${find && html`${lineBlock}${rangeRows}<h3 class="fsect">More filters</h3>`}
      ${/* Kyle (Dec 20): the four show/hide switches became four square tiles side by side */ ''}
      <div class="ftiles">${[
        ['Keepers', 'lock', !!f.keepers, () => put('keepers', !f.keepers), 'Show keepers'],
        ['ADP', 'list', !!s.adpCol, () => { set(S.update(s, x => { x.adpCol = !s.adpCol; })); if (!s.adpCol && adpMeta(s.adpSource).sample) ui.toast('ADP column on. Sample numbers for now, not real drafts.'); }, 'Show ADP column'],
        ['Leaders', 'trophy', !!photoV, () => set(S.update(s, x => { x.rowView = photoV ? 'stats' : 'photo'; })), 'Leader stat view: photo rows with one stat']
      ].map(([l, ic, on, fn, al]) => html`<button type="button" role="switch" aria-checked=${on} aria-label=${al} class=${cx('ftile', on && 'on')} onClick=${fn}>
        ${ic === 'star' ? html`<i class="fhl" aria-hidden="true">42</i>` : html`<${Icon} n=${ic} s=${24} />`}<b>${l}</b><small>${on ? 'On' : 'Off'}</small></button>`)}</div>
      <${FBlock} open=${open} onTog=${tog} k="age" label="Age" value=${ageVal} isSet=${!!S.ageLabel(f.age)}>
        <${FSeg} opts=${[['all', 'All'], ['under', 'Under'], ['over', 'Over'], ['between', 'Between']]} val=${ag.m}
          onPick=${m => put('age', m === 'all' ? 'all' : { m, a: ag.a ?? null, b: m === 'between' ? (ag.b ?? ag.a ?? null) : undefined })} />
        <div class="fgrid c7">${ages.map(n => html`<button type="button" class=${cx('fcell', ageCell(n))} onClick=${() => ageTap(n)}>${n}</button>`)}</div><//>
      <${FBlock} open=${open} onTog=${tog} k="pos" label="Position" value=${posVal} isSet=${pl.length > 0 || grp !== 'all'}>
        <${FSeg} opts=${[['all', 'All'], ['hitters', 'Hitters'], ['pitchers', 'Pitchers']]} val=${grp} onPick=${setGrp} />
        <div class="fgrid c5">${posAll.map(x => html`<button type="button" class=${cx('fcell', pl.includes(x) && 'sel')} aria-pressed=${pl.includes(x)} onClick=${() => togPos(x)}>${x}</button>`)}</div><//>
      <${FBlock} open=${open} onTog=${tog} k="league" label="League" value=${{ all: 'All MLB', AL: 'American', NL: 'National' }[f.league]} isSet=${f.league !== 'all'}>
        ${seg3('league', [['all', 'All'], ['AL', 'American'], ['NL', 'National']])}<//>
      <${FBlock} open=${open} onTog=${tog} k="bats" label="Bats" value=${{ all: 'All', L: 'Left', R: 'Right', S: 'Switch' }[f.bats]} isSet=${f.bats !== 'all'}>
        ${seg3('bats', [['all', 'All'], ['L', 'Left'], ['R', 'Right'], ['S', 'Switch']])}<//>
      <${FBlock} open=${open} onTog=${tog} k="throws" label="Throws" value=${{ all: 'All', L: 'Left', R: 'Right' }[f.throws]} isSet=${f.throws !== 'all'}>
        ${seg3('throws', [['all', 'All'], ['L', 'Left'], ['R', 'Right']])}<//>
      ${!find && rangeRows}
    </div>
    ${find ? html`<div class="fshow">${nLine > 0 && html`<p class="fshint">${nLine} ${nLine === 1 ? 'player fits' : 'players fit'} this stat line, but your other filters hide them.</p>`}
      ${nLine > 0 ? html`<button class="primary" onClick=${clearOthers}>Clear other filters</button>`
        : html`<button class="primary" onClick=${close}>${nMatch ? `Show ${nMatch} ${nMatch === 1 ? 'player' : 'players'}` : 'No players match yet'}</button>`}</div>`
      : html`<button class="xround dark" aria-label="Close" onClick=${close}><${Icon} n="close" s=${32} /></button>`}`}
  </${Sheet}>`;
}

// Kyle (Dec 19): pick a tier system to start from, or make your own (rename any tier). Picking one renames
// the tiers that still have a preset name, on every board; tiers you named yourself keep their names.
function TierSysSheet({ s, set, onClose }) {
  const cur = S.tierSystem(s);
  const preview = sys => sys.num ? 'Tier 1 · Tier 2 · Tier 3 · Tier 4 …' : sys.names.slice(0, 4).join(' · ') + ' …';
  return html`<${Sheet} title="Tier names" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Tier names</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="tsys">
      ${S.tierSystems(s).map(sys => html`<button class=${cx('tsopt', cur.id === sys.id && 'on')} aria-pressed=${cur.id === sys.id}
        onClick=${() => set(S.setTierSystem(s, sys.id))}>
        <${Icon} n=${cur.id === sys.id ? 'selected' : 'ring'} s=${28} /><span><b>${sys.label}</b><small>${preview(sys)}</small></span></button>`)}
      <p class="tsnote">Make your own any time: tap a tier's name in Edit to rename it. Names you type stay put when you switch styles.</p>
    </div>`}
  </${Sheet}>`;
}

// Kyle (Dec 19): Photo view's stat: one for hitters, one for pitchers, and whether the board is in order by it.
function OneStatSheet({ s, set, groups, onClose }) {
  const cur = s.oneStat || {};
  const pick = (g, k) => set(S.update(s, x => { x.oneStat = { ...(x.oneStat || {}), [g]: k }; }));
  const keyOf = g => { const st = SPORTS.baseball.groups[g].stats.map(x => x[1]); if (st.includes(cur[g])) return cur[g];
    const ks = [...(s.cols[g] || []), ...st]; return ks.find(k => k !== 'age') || ks[0]; };   // same default as the board
  return html`<${Sheet} title="Photo view stat" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Photo view stat</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="onestat">
      <div class="orow top"><span><b>In order</b><small>Best first, instead of your rankings</small></span>
        <button role="switch" aria-checked=${!!s.oneSort} aria-label="In order by this stat" class=${cx('switch', s.oneSort && 'on')} onClick=${() => set(S.update(s, x => { x.oneSort = !s.oneSort; }))}><i></i></button></div>
      ${groups.map(g => html`<h3 class="sect">${g === 'hitters' ? 'Hitters' : 'Pitchers'}</h3>
        <div class="ochips">${statKeys(s, g).map(k => html`<button class=${cx('fp', 'och', keyOf(g) === k && 'on')} aria-pressed=${keyOf(g) === k} onClick=${() => pick(g, k)}>${statLabel(g, k)}</button>`)}</div>`)}
    </div>`}
  </${Sheet}>`;
}

// Kyle (Dec 19): the stat order is yours to edit, hidden categories included. s.statOrder[g] = keys in order;
// stats it doesn't name yet keep their default place at the end.
const statKeys = (s, g) => { const all = SPORTS.baseball.groups[g].stats.map(x => x[1]), o = ((s.statOrder || {})[g] || []).filter(k => all.includes(k));
  return [...o, ...all.filter(k => !o.includes(k))]; };

function ColsSheet({ s, set, group: g0, onClose }) {
  const [g, setG] = useState(g0);
  const chosen = s.cols[g];
  const toggle = key => set(S.update(s, x => {
    const c = x.cols[g];
    if (c.includes(key)) { if (c.length > 1) x.cols[g] = c.filter(k => k !== key); }
    else x.cols[g] = [...c, key];
  }));
  // Kyle: manage the order. Showing categories sit on top in their column order; drag the grip to move one.
  const ro = useReorder(chosen.length, (from, to) => set(S.update(s, x => { const c = x.cols[g]; const [m] = c.splice(from, 1); c.splice(to, 0, m); })));
  const label = k => SPORTS.baseball.groups[g].stats.find(x => x[1] === k)[0];
  const rest = statKeys(s, g).filter(k => !chosen.includes(k));
  const ro2 = useReorder(rest.length, (from, to) => set(S.update(s, x => {
    const r = rest.slice(); const [m] = r.splice(from, 1); r.splice(to, 0, m);
    x.statOrder = { ...(x.statOrder || {}), [g]: [...x.cols[g], ...r] };
  })));
  return html`<${Sheet} dark expand cls="colsheet" title="Columns" onClose=${onClose}>${close => html`
    <div class="shead"><span></span><b>Categories</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="seg dark">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => setG(x)}>${S.boardLabel(x)}</button>`)}</div>
    <div class="card light colsl">${chosen.map((k, i) => html`<div class=${cx('crow', 'on', ro.dragging === i && 'dragging')} key=${g + k} ref=${el => { if (el) ro.refs.current[i] = el; }} style=${ro.styleFor(i)}>
        <button class="ctog" onClick=${() => toggle(k)} aria-label=${'Hide ' + label(k)}><${Icon} n="checkc" s=${32} /><b>${label(k)}</b><small>${i + 1}</small></button>${ro.handle(i)}</div>`)}
      ${rest.map((k, i) => html`<div class=${cx('crow', ro2.dragging === i && 'dragging')} key=${g + k} ref=${el => { if (el) ro2.refs.current[i] = el; }} style=${ro2.styleFor(i)}><button class="ctog" onClick=${() => toggle(k)} aria-label=${'Show ' + label(k)}><${Icon} n="ring" s=${32} cls="mute" /><b>${label(k)}</b></button>${ro2.handle(i)}</div>`)}</div>`}
  </${Sheet}>`;
}

// ---------------------------------------------------------------- Player card

// Player card News tab (Kyle's news plan): what changed, when, how it matters, and where it came from.
// Every item shows its source, time, category and status; sample items are labelled and never claim anything real.
function NewsTab({ s, set, ui, p, news }) {
  const src = s.newsSource || 'sample';
  const [adding, setAdding] = useState(false), [url, setUrl] = useState(''), [title, setTitle] = useState('');
  const okUrl = (() => { try { const u = new URL(url.trim()); return u.protocol === 'https:' || u.protocol === 'http:'; } catch (e) { return false; } })();
  const save = e => { e.preventDefault(); if (!okUrl) return;
    set(S.update(s, x => { x.newsLinks = { ...(x.newsLinks || {}) }; x.newsLinks[p.id] = [{ url: url.trim(), title: title.trim(), at: Date.now() }, ...(x.newsLinks[p.id] || [])].slice(0, 30); }));
    setUrl(''); setTitle(''); setAdding(false); ui.toast('Link saved on this device.', 'green'); };
  const drop = i => set(S.update(s, x => { x.newsLinks = { ...(x.newsLinks || {}) }; x.newsLinks[p.id] = (x.newsLinks[p.id] || []).filter((_, j) => j !== i); }));
  if (src === 'off') return html`<div class="empty"><${Icon} n="news" s=${34} /><p>Player news is turned off. Turn it back on in Profile › Data sources.</p></div>`;
  const items = news ? news.items : null;
  return html`<div class="news">
    ${news && news.source.sample && html`<p class="nsample"><b>Sample news.</b> These are placeholders that show how updates will look. None of them is a real report about ${p.first} ${p.last}.</p>`}
    ${!items ? html`<p class="hint">Loading news…</p>`
      : news.error ? html`<div class="empty"><p>${news.error} Nothing here is out of date: try again in a moment.</p></div>`
      : !items.length ? html`<div class="empty"><${Icon} n="news" s=${34} /><p>No recent updates for ${p.last}. Injuries, transactions and role changes show here with their source and time.</p></div>`
      : items.map(it => html`<article class=${cx('nitem', it.sample && 'sample', 'c-' + it.category)} key=${it.event_id}>
          <div class="nhd"><b>${CATEGORY[it.category] || it.category}</b><i class=${'nst ' + it.status}>${STATUS[it.status] || it.status}</i><time datetime=${it.published_at}>${ago(it.published_at)}</time></div>
          <h4>${it.headline}</h4>
          ${it.short_note && html`<p>${it.short_note}</p>`}
          <div class="nft"><span class="nsrc">${it.provider}</span>
            ${it.source_url ? html`<a href=${it.source_url} target="_blank" rel="noopener noreferrer">${it.mine ? 'Open link' : 'Read full update'}</a>` : html`<span class="nnolink">No source link (sample)</span>`}
            ${it.mine && html`<button class="nrm" onClick=${() => drop(it.idx)}>Remove</button>`}</div>
        </article>`)}
    ${adding ? html`<form class="naddf" onSubmit=${save}>
        <input type="url" inputmode="url" placeholder="Paste an article link" aria-label="Article link" value=${url} onInput=${e => setUrl(e.target.value)} />
        <input placeholder="Headline (optional)" aria-label="Headline" value=${title} onInput=${e => setTitle(e.target.value)} />
        <div class="btnrow"><button type="button" class="ghost" onClick=${() => setAdding(false)}>Cancel</button><button class="primary" type="submit" disabled=${!okUrl}>Save link</button></div></form>`
      : html`<button class="ghost wide nadd" onClick=${() => setAdding(true)}><${Icon} n="pluso" s=${20} />Save a news link</button>`}
    <p class="foot">${news && news.source.sample ? 'A licensed news feed (RotoWire or FantasyPros) replaces the samples later. ' : ''}Links you save stay on this phone and open the publisher's own page.</p>
  </div>`;
}

// ADP details: source, format, league size, date window and sample, so the number is never read without context.
function AdpSheet({ s, ui, id, onClose }) {
  const adp = useAdp(s), m = adp.meta, o = adp.rows[id], p = BY_ID[id], mine = S.overallRank(s, id);
  const rows = [['Overall ADP', o ? o.overall.toFixed(1) : 'Not drafted'], ['Average round', o ? o.avgRound.toFixed(1) : '–'], ['Drafted in', o ? o.pctDrafted + '% of drafts' : '–'],
    ['Your rank', '#' + mine], ['Source', m.name], ['Drafts', m.draftType || 'Unknown format'], ['League size', m.teams ? m.teams + ' teams' : 'Unknown'], ['Scoring', m.scoring || 'Unknown'],
    ['Date window', m.window || 'Unknown'], ['Sample size', m.sampleSize ? m.sampleSize + ' drafts' : m.sample ? 'None (sample)' : 'Unknown'], ['Updated', m.retrievedAt || (m.sample ? 'Never (sample)' : 'Unknown')]];
  return html`<${Sheet} title="ADP" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${nm(p)} · ADP</b><button class="tbtn" onClick=${close}>Done</button></div>
    ${m.sample && html`<p class="nsample in"><b>Sample data.</b> ${m.note}</p>`}
    ${o && html`<p class=${cx('verdict', adpGap(o, mine) >= 1 && 'hi', adpGap(o, mine) <= -1 && 'lo')}>${gapText(adpGap(o, mine))}</p>`}
    <div class="card flush adpdl">${rows.map(([k, v]) => html`<div class="adpdr"><span>${k}</span><b>${v}</b></div>`)}</div>
    <p class="hint left">ADP is the average pick where other drafters take a player. It is not an expert rank or your rank, and it only means something with its source, dates and format. In a keeper league some players are gone before the draft starts.</p>
    <div class="btnrow"></div>`}
  </${Sheet}>`;
}

// Kyle (Dec 20): the player card is a vertical stack of whole cards (the one above, this one, the one below), each one
// unit: its name, photo, details, stats, tabs, background and controls are clipped inside its own bounds. Moving between
// players runs on ONE shared progress value f (a fractional place in the list). From f come every card's height and
// position: the card that leaves shrinks from expanded to compact while the next grows from compact to expanded, both
// on the same easing, and each card sits at the live edge of its neighbour, so the gap never changes on any frame.
// The header parts (rank, name, team line, photo) glide between their compact and expanded spots on the same value.
// Dragging a peek follows the finger; letting go completes or reverses the same transition. Back is the exact inverse.
const CU_GAP = 8;
const MM_PARTS = ['.pcrkt', '.pcid h2', '.pcid .meta', '.pcphoto .thumb'];
const lerp = (a, b, t) => a + (b - a) * t;
// Kyle (Dec 20): small photos line up with the centre of the big photo. The big one is drawn right-aligned inside its box
// (object-fit contain), so find where the picture itself sits: cx = its centre measured from the box's left edge.
const photoCx = th => { const r = th.getBoundingClientRect(), im = th.querySelector('img');
  if (!im || im.classList.contains('own')) return { r, cx: r.width / 2 };
  const ar = im.naturalWidth ? im.naturalWidth / im.naturalHeight : 432 / 342,   // not loaded yet: the headshots are all 432x342 (Kyle, Dec 22: a late photo must not move sideways)
    cw = Math.min(r.width, r.height * ar);
  return { r, cx: r.width - cw / 2 }; };

// Kyle (Dec 20): tap a stat on the player card to see what it means.
// Player card stat grid, five per row. Row 1 = the 5x5 roto categories; each row below keeps its stats under the
// category they relate to. Hitters: rates/alternates, hit types, volume and discipline. Pitchers: alternates/ratios, workload, allowed.
// Kyle (Dec 20): the card's stats come in two pages you swipe between, 5x5 row and its related row first, extras on
// page 2, with page dots. Native horizontal scroll-snap, so the card's vertical drag and scroll stay untouched.
// Kyle (Dec 20): Compare in sets. SET_SIZE players in a suggested set, at most SET_MAX in any one set.
const SET_SIZE = 6, SET_MAX = 8;   // about 10-15 calls a set
// A suggested set: SET_SIZE neighbours on the board (top 200 of the group), skipping players settled in recent sets,
// scored by how unsure the board is there: distance from ADP plus a bump when the window crosses a tier line.
function suggestSet(s, g, adp) {
  const recent = new Set(s.settled || []), tiers = (s.tiers[s.sport] || {})[g] || (s.tiers[s.sport] || {}).overall || [];
  const ids = S.boardIds(s, g).slice(0, 200).filter(id => !recent.has(id) && !S.listById(s, 'compare').players.includes(id));
  if (ids.length < 2) return [];
  const all = S.boardIds(s, g), lines = new Set(tiers.map(t => all[t[0]]).filter(Boolean));
  const unsure = id => { const o = adp && adp.rows && adp.rows[id], r = S.overallRank(s, id); return o && o.overall ? Math.min(60, Math.abs(o.overall - r)) : 6; };
  let best = 0, score = -1;
  for (let i = 0; i + SET_SIZE <= ids.length || i === 0; i++) {
    const w = ids.slice(i, i + SET_SIZE), sc = w.reduce((a, id) => a + unsure(id), 0) + (w.slice(1).some(id => lines.has(id)) ? 25 : 0) - i * 0.15;
    if (sc > score) { score = sc; best = i; }
    if (i + SET_SIZE >= ids.length) break;
  }
  return ids.slice(best, best + SET_SIZE);
}
// Kyle (Dec 20): the Compare hero starts ranking on a tap or a swipe up (no button over the faces).
const heroSwipe = { y: null, t: 0 };
// Kyle (Dec 20, premium): free users see page 2 blurred behind "Unlock with Premium"; Premium (no ads) unlocks it.
function StatPages({ children, locked, onUnlock, one }) {
  const cells = [].concat(children || []).filter(Boolean), per = 10, pages = [];
  for (let i = 0; i < cells.length; i += per) pages.push(cells.slice(i, i + per));
  const [pg, setPg] = useState(0), ref = useRef(null);
  if (pages.length < 2) return html`<div class="sgrid">${cells}</div>`;
  const go = i => { const el = ref.current; el && el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };
  // Kyle (Dec 21): in the card's full view every stat sits on one page (pages stacked, no swiping, no dots).
  if (one) return html`<div class="spages one">${pages.map((cs, i) => i > 0 && locked
      ? html`<div class="spage slock" key=${i} aria-label="More stats: Premium"><div class="sgrid" aria-hidden="true" inert>${cs}</div>
          <button class="sunlock" onClick=${onUnlock}><${Icon} n="crown" s=${20} /><b>Unlock with Premium</b><small>Extra stats and no ads</small></button></div>`
      : html`<div class="sgrid spage" key=${i}>${cs}</div>`)}</div>`;
  return html`<div class="spages" ref=${ref} onScroll=${e => { const el = e.currentTarget, i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (i !== pg) setPg(i); }}>
      ${pages.map((cs, i) => i > 0 && locked
        ? html`<div class="spage slock" key=${i} aria-label=${`Stats page ${i + 1}: Premium`}><div class="sgrid" aria-hidden="true" inert>${cs}</div>
            <button class="sunlock" onClick=${onUnlock}><${Icon} n="crown" s=${20} /><b>Unlock with Premium</b><small>Extra stats and no ads</small></button></div>`
        : html`<div class="sgrid spage" key=${i} aria-label=${`Stats page ${i + 1} of ${pages.length}`}>${cs}</div>`)}</div>
    <div class="sdots" role="tablist">${pages.map((_, i) => html`<button key=${i} role="tab" aria-selected=${i === pg} aria-label=${`Stats page ${i + 1}`} class=${cx(i === pg && 'on')} onClick=${() => go(i)}><i></i></button>`)}</div>`;
}
const CARD_STAT_ORDER = {
  hitters: ['r', 'hr', 'rbi', 'sb', 'avg', 'obp', 'slg', 'ops', 'nsb', 'wrc', 'h', 'b2', 'b3', 'xbh', 'tb', 'g', 'pa', 'bb', 'so'],
  pitchers: ['w', 'sv', 'k', 'era', 'whip', 'qs', 'svh', 'k9', 'kbb', 'bb9', 'g', 'gs', 'ip', 'l', 'hld', 'bb', 'hra']
};
const cardStatInfo = k => STAT_INFO[k] || EXTRA_INFO[k];
const STAT_INFO = {
  'hitters.age': 'Age on Opening Day', 'hitters.g': 'Games played', 'hitters.pa': 'Plate appearances', 'hitters.r': 'Runs scored',
  'hitters.h': 'Hits', 'hitters.hr': 'Home runs', 'hitters.rbi': 'Runs batted in', 'hitters.sb': 'Stolen bases',
  'hitters.nsb': 'Net stolen bases: steals minus times caught stealing', 'hitters.bb': 'Walks drawn', 'hitters.so': 'Strikeouts (lower is better)',
  'hitters.tb': 'Total bases: 1 per single, 2 per double, 3 per triple, 4 per homer', 'hitters.xbh': 'Extra-base hits: doubles, triples and homers',
  'hitters.b2': 'Doubles', 'hitters.b3': 'Triples', 'hitters.avg': 'Batting average: hits per at-bat', 'hitters.obp': 'On-base percentage: how often he reaches base',
  'hitters.slg': 'Slugging: total bases per at-bat', 'hitters.ops': 'OPS: on-base plus slugging', 'hitters.wrc': 'wRC+: overall hitting, park-adjusted. 100 is league average; 150 is 50% better',
  'pitchers.age': 'Age on Opening Day', 'pitchers.g': 'Games pitched', 'pitchers.gs': 'Games started', 'pitchers.ip': 'Innings pitched (.1 and .2 are thirds)',
  'pitchers.w': 'Wins', 'pitchers.l': 'Losses (lower is better)', 'pitchers.qs': 'Quality starts: 6+ innings, 3 or fewer earned runs', 'pitchers.k': 'Strikeouts',
  'pitchers.sv': 'Saves', 'pitchers.hld': 'Holds: protecting a lead in relief without finishing the game', 'pitchers.svh': 'Saves plus holds',
  'pitchers.era': 'ERA: earned runs allowed per 9 innings (lower is better)', 'pitchers.whip': 'WHIP: walks plus hits per inning (lower is better)',
  'pitchers.k9': 'Strikeouts per 9 innings', 'pitchers.bb9': 'Walks per 9 innings (lower is better)', 'pitchers.kbb': 'Strikeouts per walk',
  'pitchers.bb': 'Walks allowed (lower is better)', 'pitchers.hra': 'Home runs allowed (lower is better)'
};

// Kyle (Dec 22): no white keylines on the card's Target/Avoid marks. Instead the green or red shifts lighter when the
// team colour is close to it (a green team gets a bright green ring, a red team a light red one), so it never gets lost.
const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0, 0, 0]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const cdist = (a, b) => { const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b), rm = (r1 + r2) / 2; return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2); };
const bestOf = (tc, opts) => cdist(opts[0], tc) > 260 ? opts[0] : opts.reduce((a, b) => cdist(b, tc) > cdist(a, tc) ? b : a);
const markShades = tc => `--tc:${tc};--mkt:${bestOf(tc, ['#31A906', '#7CF05A'])};--mkr:${bestOf(tc, ['#D80101', '#FF7A7A'])}`;
function CardFace({ s, set, ui, id, main, nav, full, onFull, hint }) {
  const p = BY_ID[id];
  const [hstep, setHstep] = useState(0);   // card hint step; step 3 lights the action bar
  const [tab, setTab] = useState('Stats');
  const g = SPORTS.baseball.groups[p.group];
  const adp = useAdp(s), ao = adp.rows[id], mine = S.overallRank(s, id), gap = adpGap(ao, mine);
  const news = useNews(s, id);
  const board = s.board;
  const inBoard = S.boardIds(s, board).includes(id);
  const myLists = s.lists.filter(l => l.players.includes(id));
  const actions = rowActions(s, set, ui);
  const brd = inBoard ? board : 'overall';
  const on = l => S.inList(s, l, id);
  // Kyle (Dec 22): adding Target/Avoid fades the photo glow in from its centre (his ask: a fade); taking it off shrinks it back.
  const GLOW = { t: '#31A906', a: '#D80101' }, glowK = on('target') ? 't' : on('avoid') ? 'a' : '';
  const glowRef = useRef(null), prevGlow = useRef(glowK), [glowOut, setGlowOut] = useState('');
  useEffect(() => {
    const was = prevGlow.current; prevGlow.current = glowK; const el = glowRef.current;
    if (was === glowK || !el || reduceMotion()) return;
    el.classList.remove('glowin', 'glowout'); void el.offsetWidth;
    if (glowK) { setGlowOut(''); el.classList.add('glowin'); }
    else { setGlowOut(was); el.classList.add('glowout'); }
    const t = setTimeout(() => { el.classList.remove('glowin', 'glowout'); setGlowOut(''); }, ms('slow') + 80);
    return () => clearTimeout(t);
  }, [glowK]);
  // Kyle (Dec 20): Up / Down say who the player passed: "Moved P. Skenes above C. Sale" in green, "below" in red.
  const sn = q => `${q.first[0]}. ${q.last}`;
  const moveBy = d => {
    const ids = S.boardIds(s, board), i = ids.indexOf(id), other = BY_ID[ids[i + d]];
    if (i < 0 || !other) return;
    // Kyle (Dec 22): the cards trade places for real. Note where every card unit is on screen now (mid-slide included);
    // PlayerCard slides each one from there to its new spot, the passed player behind this card.
    CARDFLIP.t = performance.now(); CARDFLIP.r = {};
    for (const u of document.querySelectorAll('.pushed.card>.pcard.cu[data-pid]')) CARDFLIP.r[u.dataset.pid] = u.getBoundingClientRect().top;
    set(S.moveInBoard(s, board, id, d));
    // Kyle (Dec 20): navy toast, white text, a small green ▲ by whoever went up and a red ▼ by whoever went down.
    const tri = up => html`<i class=${cx('mvtri', up ? 'up' : 'dn')} aria-label=${up ? 'up' : 'down'}></i>`;
    // Kyle (Dec 23): no toast over the peeks. The message takes over the Avoid / Target / Add To part of this card's
    // action row (Up and Down stay put and tappable); each tap updates it, and it slides back down a moment later.
    clearTimeout(CARDFLIP.tt); clearTimeout(mvT.current);
    setMv({ k: (mv ? mv.k : 0) + 1, up: d < 0, msg: html`<b>${sn(p)}${tri(d < 0)}</b><span>${d < 0 ? 'above' : 'below'} ${sn(other)}${tri(d > 0)}</span>` });
    mvT.current = setTimeout(() => { setMv(m => m && { ...m, out: true }); mvT.current = setTimeout(() => setMv(null), ms('base') + 40); }, 2600);
  };
  const [mv, setMv] = useState(null), mvT = useRef(0);
  useEffect(() => () => clearTimeout(mvT.current), []);
  // Kyle: the name stays on one line and is never cut off: shrink its type to fit (down to 17px), and only wrap past that.
  const nameRef = useRef(null);
  // Kyle (Dec 20): once the card scrolls past the header, pin rank, name, team and position at the top so you know who it is.
  const bodyRef = useRef(null), [pinned, setPinned] = useState(false);
  // Kyle (Dec 21): the full view keeps the player details exactly as they were (header and photo hold their size);
  // the extra room goes to the stats, which show on one page.
  const headRef = useRef(null), headH = useRef(0);
  useLayoutEffect(() => {
    const h = headRef.current; if (!h) return;
    clearTimeout(h._rel);
    if (main && full) { if (!h.style.height) { h.style.height = (headH.current || h.offsetHeight) + 'px'; h.style.flexGrow = '0'; } }
    else if (main && h.style.height) h._rel = setTimeout(() => { h.style.height = ''; h.style.flexGrow = ''; }, ms('slow') + 60);   // Kyle (Dec 22): collapsing mirrors expanding: the header holds its size until the card is back to normal
    else { h.style.height = ''; h.style.flexGrow = ''; }
  }, [main, full]);
  // Kyle (Dec 21): switching card tabs slides the content: the old tab leaves toward the side it sits on, the new one comes in from the other.
  const tabAnim = useRef(null), TAB_ORDER = ['Stats', 'News', 'Lists', 'Experts'];
  const switchTab = t => {
    if (t === tab) return;
    const b = bodyRef.current, pt = b && b.querySelector(':scope>.ptabs');
    if (pt && !reduceMotion()) {
      const g = document.createElement('div'); g.className = 'ptghost'; g.setAttribute('aria-hidden', 'true');
      g.style.cssText = `position:absolute;left:0;right:0;top:${pt.offsetTop + pt.offsetHeight}px;pointer-events:none;z-index:0`;
      for (let n = pt.nextElementSibling; n; n = n.nextElementSibling) if (!n.classList.contains('ptghost')) g.appendChild(n.cloneNode(true));
      tabAnim.current = { dir: TAB_ORDER.indexOf(t) > TAB_ORDER.indexOf(tab) ? 1 : -1, g };
    }
    setTab(t);
  };
  useLayoutEffect(() => {
    const a = tabAnim.current, b = bodyRef.current; tabAnim.current = null;
    if (!a || !b) return;
    b.querySelectorAll(':scope>.ptghost').forEach(n => n.remove());
    const pt = b.querySelector(':scope>.ptabs'); if (!pt) return;
    const fresh = []; for (let n = pt.nextElementSibling; n; n = n.nextElementSibling) fresh.push(n);
    b.appendChild(a.g);
    const W = b.clientWidth, D = ms('base'), easing = getComputedStyle(b).getPropertyValue('--e-move').trim() || 'ease';
    a.g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a.dir * W}px)` }], { duration: D, easing, fill: 'forwards' }).onfinish = () => a.g.remove();
    fresh.forEach(n => n.animate([{ transform: `translateX(${a.dir * W}px)` }, { transform: 'translateX(0)' }], { duration: D, easing }));
  }, [tab]);
  // Kyle (Dec 23, "I don't like this happening"): no second header sliding in over the big photo. Scrolling the card
  // shrinks ONE header, driven by the scroll itself: rank, name and team ride up and scale down into a 72px bar,
  // the photo scales down around its bottom into the bar's corner, the other header lines wipe away under the name.
  // Once the header is that small it stays; .pcpin is only the team-colour backing behind it from then on.
  useEffect(() => {
    const b = bodyRef.current; setPinned(false); if (!b || !main) return;
    const card = b.parentElement, pin = card && card.querySelector('.pcpin'), BAND = 72, S = 0.8, K = 60;
    let g = null, raf = 0, last = -1;
    const els = () => { const h = b.querySelector(':scope>.pchead'); if (!h) return null;
      return { h, ph: h.querySelector('.pcphoto'), th: h.querySelector('.pcphoto .thumb'), nm: ['.pcrkt', 'h2', '.meta'].map(q => h.querySelector('.pcid>' + q)).filter(Boolean),
        rest: [...h.querySelectorAll('.pcid>.kchip,.pcid>dl')], id: h.querySelector('.pcid') }; };
    const clear = e => { if (!e) return; const was = card.classList.contains('shrunk'); card.classList.remove('shrunk');
      was && [...e.nm, ...e.rest, e.ph, e.id].forEach(n => { if (n) { n.style.translate = ''; n.style.scale = ''; n.style.transformOrigin = ''; n.style.clipPath = ''; n.style.zIndex = ''; } });
      if (pin) { pin.classList.remove('band', 'held'); pin.style.background = ''; } };
    const measure = () => { const e = els(); if (!e || !e.nm.length || !e.th) { g = null; return; } clear(e);
      const br = b.getBoundingClientRect(), y0 = b.scrollTop, R = n => { const r = n.getBoundingClientRect(); return { L: r.left - br.left, T: r.top - br.top + y0, W: r.width, H: r.height }; };
      const nm = e.nm.map(R), T0 = Math.min(...nm.map(r => r.T)), B0 = Math.max(...nm.map(r => r.T + r.H)), hr = R(e.h), { r: tr, cx: c } = photoCx(e.th);
      g = { e, nm, T0, B0, rest: e.rest.map(R), D: Math.max(1, hr.T + hr.H - BAND), TT: Math.max(24, (BAND + 22 - (B0 - T0) * S) / 2), k: K / tr.height, P: Math.max(1, tr.top - br.top + y0 + tr.height - BAND + 6), ox: tr.left - br.left - R(e.ph).L + c, oy: tr.top - br.top + y0 + tr.height - R(e.ph).T };
      if (pin) { pin.classList.add('band'); pin.style.background = getComputedStyle(e.h).backgroundColor; }
      last = -1; apply(); };
    const apply = () => { raf = 0; if (!g || !g.e.h.isConnected) return measure();
      const y = Math.max(0, b.scrollTop); if (y === last) return; last = y;
      const { e } = g;
      if (y === 0) { clear(e); if (pin) { pin.classList.add('band'); pin.style.background = getComputedStyle(e.h).backgroundColor; } return; }
      const t = Math.min(1, y / g.D), s = 1 - (1 - S) * t, top = g.T0 + (g.TT - g.T0) * t;
      card.classList.add('shrunk'); e.id.style.zIndex = '5'; if (e.ph) e.ph.style.zIndex = '5';
      e.nm.forEach((n, i) => { const r = g.nm[i];
        n.style.scale = s; n.style.transformOrigin = '50% 50%';
        n.style.translate = `${16 + (r.L - 16) * s - (r.L + r.W * (1 - s) / 2)}px ${top + (r.T - g.T0) * s - (r.T - y + r.H * (1 - s) / 2)}px`; });
      const cut = top + (g.B0 - g.T0) * s + 4;   // the name's bottom edge: the lines under it wipe away there
      e.rest.forEach((n, i) => { const v = g.rest[i].T - y; n.style.clipPath = `inset(${Math.max(0, Math.min(g.rest[i].H + 2, cut - v))}px -40px -40px -40px)`; });
      if (e.ph) { e.ph.style.transformOrigin = `${g.ox}px ${g.oy}px`; const tp = Math.min(1, y / g.P); e.ph.style.scale = 1 - (1 - g.k) * tp; e.ph.style.translate = `0 ${Math.max(0, y - g.P)}px`; }
      if (pin) pin.classList.toggle('held', y >= g.D - 0.5); };
    const on = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const re = () => { g = null; on(); };
    const im = b.querySelector('.pcphoto img'); im && im.addEventListener('load', re);
    // the card resets its scroll when it moves to another player; catch that even when no scroll event follows
    const tk = setInterval(() => { if (b.scrollTop !== last) on(); }, 250);
    let n0 = 60; const early = () => { if (n0-- > 0) { if (b.scrollTop !== last) apply(); fr = requestAnimationFrame(early); } }; let fr = requestAnimationFrame(early);
    measure(); b.addEventListener('scroll', on, { passive: true }); addEventListener('resize', re);
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(fr); clearInterval(tk); b.removeEventListener('scroll', on); removeEventListener('resize', re); im && im.removeEventListener('load', re); g && clear(g.e); };
  }, [main, id]);
  useEffect(() => {
    const h = nameRef.current; if (!h) return;
    const fit = () => {
      h.style.fontSize = ''; h.classList.add('fitting');
      let fs = parseFloat(getComputedStyle(h).fontSize);
      while (h.scrollWidth > h.clientWidth + 1 && fs > 17) { fs -= 1; h.style.fontSize = fs + 'px'; }
      h.classList.remove('fitting');
    };
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, [id]);
  // Kyle: no "Add photo" button. Double tap the player image to pick your own photo.
  const fileRef = useRef(null), photoTapAt = useRef(0);
  const photoTap = e => { const now = e.timeStamp; if (now - photoTapAt.current < 350) { photoTapAt.current = 0; fileRef.current && fileRef.current.click(); } else photoTapAt.current = now; };
  // Kyle (Dec 22): any past season, Career, Best 3 years or Career bests (js/history.js). The two menus work together:
  // the left one picks the year, the right one how to look at it. The card never changes size, only the numbers roll.
  const view = useSeasonView(), H = cardStats(p, view);
  useStatRoll(bodyRef, `${id}|${view.kind}|${view.y}`);
  let cardLead = null;   // stat leaders for the Stats grid (whole board, like Rankings)
  return html`
    <div class="pcnav grabonly"><button class="pcgrab" aria-label="Close player card" onClick=${ui.pop}></button>
      ${nav && html`<button class="pcexp" aria-label=${full ? 'Show players above and below' : 'Expand to single player view'} aria-pressed=${full} onClick=${() => { if (!full && headRef.current) headH.current = headRef.current.offsetHeight; onFull(); }}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${full
          ? html`<path d="M8 3v5H3M12 17v-5h5M8 8 2.5 2.5M12 12l5.5 5.5" />`
          : html`<path d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6" />`}</svg></button>`}</div>
    <div class=${cx('pcpin', pinned && 'on')} aria-hidden=${!pinned}><span class="pinrk">${S.boardRank(s, brd, id)}</span>
      <span class="pinwho"><b>${nm(p)}</b><small>${TEAM_NAME[p.team] || p.team}<i class="sp"></i>${posLabel(p)}</small></span><span class="pinph"><${Thumb} p=${p} size=${60} /></span></div>
    <div class="scroll body" ref=${bodyRef}>
      <div class="pchead" ref=${headRef}>
        <div class="pcid"><span class="pcrkt">${isAuction(s) ? html`<sup>$</sup>${priceOf(s, id)}` : S.boardRank(s, brd, id)}</span><h2 ref=${nameRef}>${nm(p)}<${Marks} s=${s} id=${id} card /></h2><small class="meta full">${TEAM_NAME[p.team] || p.team}<i class="sp"></i>${posLabel(p)}</small>
          ${on('keepers') && html`<button class="kchip" onClick=${() => ui.sheet({ type: 'keeper', ids: [id] })}><${TinyLock} />${S.keeperTeam(s, id) ? S.keeperTeam(s, id).name : 'Pick a team'}${s.keeperOf?.[id]?.na ? html`<em>NA</em>` : ''}</button>`}
          <dl><div><dt>Age</dt><dd>${p.age}</dd></div><div><dt>League</dt><dd>${S.teamLeague(p.team)}</dd></div>
            ${p.bats && html`<div><dt>Bats</dt><dd>${p.bats}</dd></div>`}${p.throws && html`<div><dt>Throws</dt><dd>${p.throws}</dd></div>`}</dl></div>
        <div class=${cx('pcphoto', (glowK || glowOut || prevGlow.current) && 'mk', (glowK || glowOut || prevGlow.current) === 'a' && 'mka', !glowK && (glowOut || prevGlow.current) && !reduceMotion() && 'glowout')} ref=${glowRef} style=${`--glow:${GLOW[glowK || glowOut] || 'transparent'}`} onClick=${photoTap} title="Double tap to add your own photo">
          <${Thumb} p=${p} size=${160} />
          <input ref=${fileRef} class="pcfile" type="file" accept="image/*" aria-label=${PHOTOS[id] ? 'Change photo' : 'Add photo'} onClick=${e => e.stopPropagation()} onChange=${async e => {
            const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
            try { PHOTOS[id] = await shrinkImage(f); } catch (er) { ui.toast('That image could not be read.'); return; }
            if (!savePhotos()) { delete PHOTOS[id]; ui.toast('Not enough room on this device to save the photo.'); return; }
            set(S.update(s, x => { x.photoRev = (x.photoRev || 0) + 1; })); ui.toast('Photo saved on this device.');
          }} />
        </div>
      </div>
      <div class="ranksbar">
        ${isAuction(s) ? html`<button class="rbadp" onClick=${() => ui.sheet({ type: 'price', id })} aria-label="Set auction value"><b>$${priceOf(s, id)}</b><small>Auction</small></button>`
          : html`<div><b>${s.format === 'Points' ? pointsRank(id) : S.overallRank(s, id)}</b><small>${s.format === 'H2H Categories' ? 'H2H' : s.format}</small></div>`}
        ${p.pos.map(ps => html`<div key=${ps}><b>${S.boardRank(s, ps, id)}</b><small>${ps}</small></div>`)}
        <div><b>${S.boardRank(s, p.group, id)}</b><small>${p.group === 'hitters' ? 'Hitter' : 'Pitcher'}</small></div>
        <div><b>${p.expert ? p.rank : '–'}</b><small>Expert</small></div>
        ${adp.meta.id !== 'off' ? html`<button class="rbadp" onClick=${() => ui.sheet({ type: 'adp', id })} aria-label="ADP details"><b>${ao ? Math.round(ao.overall) : '–'}</b><small>ADP<${Icon} n="info" s=${18} /></small></button>`
          : html`<div><b>${myLists.length}</b><small>Lists</small></div>`}
      </div>
      <div class="ptabs" style=${`--ti:${Math.max(0, TAB_ORDER.indexOf(tab))}`}>${['Stats', 'News', 'Lists', 'Experts'].map(t => html`<button class=${cx(tab === t && 'on')} onClick=${() => switchTab(t)}>${t === 'News' && news && hasHot(news.items) && html`<i class="ndot"></i>`}${t}</button>`)}<i class="pind" aria-hidden="true"></i></div>
      ${tab === 'Stats' && html`<div class="sdrop"><label><b>${H.label}</b><select class="ovl" aria-label="Season" value=${view.kind === 'season' ? String(view.y) : ''} onChange=${e => pickYear(+e.target.value)}>
            ${view.kind !== 'season' && html`<option value="" disabled hidden>${H.label}</option>`}
            <option value=${String(NOW)}>${NOW}</option>${H.list.map(([y, tm]) => html`<option key=${y} value=${String(y)}>${y} · ${tm}</option>`)}
            ${view.kind === 'season' && !H.now && !H.list.some(([y]) => y === view.y) && html`<option value=${String(view.y)} disabled>${view.y} · not in MLB</option>`}</select><${Icon} n="down" s=${24} /></label>
          <label><b>${KINDS.find(x => x[0] === view.kind)[1]}</b><select class="ovl" aria-label="Stat view" value=${view.kind} onChange=${e => { const help = pickKind(e.target.value); help && ui.toast(help); }}>${KINDS.map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select><${Icon} n="down" s=${24} /></label></div>
        <${StatPages} one=${main && full} locked=${!s.premium} onUnlock=${() => ui.toast('Premium preview: turn it on in Profile › App previews.')}>${(() => {   // Kyle (Dec 20): like stats together, rows line up under the 5x5 column they relate to; no Age (it's in the header)
          cardLead = s.highlight !== false && H.now ? leadersOf(S.boardIds(s, 'overall'), { sections: [{ group: p.group, keys: g.stats.map(x => x[1]) }] }) : null;
          const ord = CARD_STAT_ORDER[p.group] || [];
          return [...ord.map(k => g.stats.find(x => x[1] === k)).filter(Boolean), ...g.stats.filter(x => !ord.includes(x[1]) && x[1] !== 'age'), ...CARD_EXTRA[p.group]];
        })().map(([l, k]) => { const L = cardLead && cardLead[p.group], lead = L && L[k] != null && parseFloat(p.s[k]) === L[k];   // Kyle (Dec 20): same leader highlight as the boards
          const info = cardStatInfo(p.group + '.' + k), v = H.vals[k] ?? '–', yr = H.years[k];
          return html`<div class=${cx(info && 'sinfo')} title=${info || null} onClick=${info ? () => ui.toast(`${l} · ${info}`) : null}><b class=${cx(lead && 'lead')}>${lead ? html`<em>${v}</em>` : v}</b><small>${l === 'SV+HLD' && yr ? 'S+H' : l}${yr && html`<i class="yr"> (’${String(yr).slice(2)})</i>`}</small></div>`; })}</${StatPages}>
        ${p.prospect && html`<p class=${cx('foot', !H.now && 'fhide')}>No 2026 major league stats yet.</p>`}`}
      ${tab === 'News' && html`<${NewsTab} s=${s} set=${set} ui=${ui} p=${p} news=${news} />`}
      ${tab === 'Lists' && (() => {   // Kyle (Dec 20): the lists this player is on come first, then the rest to add to, then a new list starting with him
        // Kyle (Dec 21): the Keepers row shows the keeper's league team instead of its place in the list
        const lrow = l => { const on = l.players.includes(id);
          return html`<button key=${l.id} class="lrow" onClick=${() => l.id === 'keepers' && !on ? ui.sheet({ type: 'keeper', ids: [id] }) : set(S.toggleInList(s, l.id, [id]))}>
            <${ListBadge} l=${l} /><b>${l.name}</b>${on && html`<span class="cnt lpos">${l.id === 'keepers' ? (S.keeperTeam(s, id) ? S.keeperTeam(s, id).name : 'Pick a team') : `#${l.players.indexOf(id) + 1} of ${l.players.length}`}</span>`}<${Icon} n=${on ? 'checkc' : 'pluso'} s=${32} cls=${on ? '' : 'mute'} /></button>`; };
        // Kyle (Dec 22): no Target or Avoid here; the action bar and the marks on the card already show them
        const cl = s.lists.filter(l => l.id !== 'target' && l.id !== 'avoid');
        const mine = cl.filter(l => l.players.includes(id)), rest = cl.filter(l => !l.players.includes(id));
        const startNew = () => ui.sheet({ type: 'newlist', then: (ns, nid) => { set(S.toggleInList(ns, nid, [id], true)); ui.toast(`New list started with ${sn(p)}`, 'green'); } });
        return html`<div class="card ltab">
          <h4 class="lsec">${mine.length ? `On ${mine.length} list${mine.length > 1 ? 's' : ''}` : 'Not on any list yet'}</h4>${mine.map(lrow)}
          ${rest.length > 0 && html`<h4 class="lsec">Add to a list</h4>${rest.map(lrow)}`}
          <button class="lrow addlist" onClick=${startNew}><span class="lbadge addb"><${Icon} n="plus" s=${20} /></span><b>New list starting with ${sn(p)}</b></button>
        </div>`; })()}
      ${tab === 'Experts' && html`<${ExpertsTab} s=${s} ui=${ui} p=${p} adp=${adp} ao=${ao} gap=${gap} />`}
    </div>
    ${hint && html`<${CardHint} hint=${hint} p=${p} step=${hstep} setStep=${setHstep} />`}
    <nav class=${cx('abar', hint && hstep === 2 && 'hl')}>
      <button class=${cx(on('avoid') && 'on avd')} onClick=${() => actions.avoid(id)}><${Icon} n="avoid" s=${32} /><small>Avoid</small></button>
      <button class=${cx(on('target') && 'on tgt')} onClick=${() => actions.target(id)}><${Icon} n="target" s=${32} /><small>Target</small></button>
      <button class="add" onClick=${() => actions.add(id)}><${Icon} n="plusc" s=${32} /><small>Add To</small></button>
      <button disabled=${!inBoard} onClick=${() => moveBy(-1)}><${Icon} n="up" s=${32} /><small>Up</small></button>
      <button disabled=${!inBoard} onClick=${() => moveBy(1)}><${Icon} n="down" s=${32} /><small>Down</small></button>
      ${mv && html`<div class=${cx('abmv', mv.out && 'out')} role="status" aria-live="polite" ref=${el => { if (el && !el.style.getPropertyValue('--abbg')) el.style.setProperty('--abbg', getComputedStyle(el.parentElement).backgroundColor); }}><div class="abmvin"><p key=${mv.k}>${mv.msg}</p></div></div>`}
    </nav>`;
}

// Kyle (Dec 21, later): taller peeks (were 62px) so the main card has less empty space around its stats.
const CARDHINT = 'frk:cardhint:v1';
// Kyle (Dec 22): the first-card hint teaches three things, one page each, with a small live demo:
// swipe the stats sideways for more, swipe up for the next player, and what the buttons below do.
function CardHint({ hint, p, step, setStep }) {
  const q = hint.next, sn = x => `${x.first[0]}. ${x.last}`;
  const pages = [
    ['Swipe the stats sideways', 'Swipe left on the stats to see the second page, then right to come back.',
      html`<div class="chd chd1"><div class="chpg"><span>R</span><span>HR</span><span>RBI</span><span>SB</span><span>AVG</span><span>OBP</span><span>SLG</span><span>OPS</span><span>BB</span><span>K</span></div><i class="chf"></i></div>`],
    ['Swipe up for the next player', `Swipe the stats up to flip to ${q ? sn(q) : 'the next player'}, or down for the one before.`,
      html`<div class="chd chd2"><span class="chc a"><b>${sn(p)}</b><small>${p.team}<i class="sp"></i>${posLabel(p)}</small></span>${q && html`<span class="chc b"><b>${sn(q)}</b><small>${q.team}<i class="sp"></i>${posLabel(q)}</small></span>`}<i class="chf"></i></div>`],
    ['The buttons below', null, html`<ul class="chd chd3">
      <li><b>Avoid</b>Players you would rather not have</li><li><b>Target</b>Players to keep on your radar</li>
      <li><b>Add To</b>Put him on a list or in Compare</li><li><b>Up · Down</b>Move him one spot in your rankings</li></ul>`],
  ];
  const last = step === pages.length - 1;
  return html`<div class=${cx('chint', 'v2', hint.in && 'in')} role="note">
    <div class="chview"><div class="chtrack" style=${`transform:translateX(${-step * 100}%)`}>
      ${pages.map(([t, d, demo], i) => html`<section class=${cx('chpage', i === step && 'on')} aria-hidden=${i !== step}><b>${t}</b>${d && html`<span>${d}</span>`}${demo}</section>`)}
    </div></div>
    <div class="chfoot"><span class="chdots">${pages.map((_, i) => html`<i class=${cx(i === step && 'on')}></i>`)}</span>
      ${step > 0 && html`<button class="chback" onClick=${() => setStep(step - 1)}>Back</button>`}
      <button onClick=${last ? hint.done : () => setStep(step + 1)}>${last ? 'Got it' : 'Next'}</button></div>
  </div>`;
}
const PEEK_H = 84, PEEK_MAX = 110, PEEK_MIN = 32;   // Kyle (Dec 21): spare height first grows the peeks (up to 110), the rest grows the main card's photo; the 2-row stats keep one size
const sstep = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function PlayerCard({ s, set, ui, id: id0, seq }) {
  const [id, setId] = useState(id0);
  const [full, setFull] = useState(false);   // Kyle: expand icon = single player detail view, no peeks
  const [opened, setOpened] = useState(false);
  // Kyle (Dec 21): first time a card opens with neighbours, a hint slides up: swipe the stats to flip players; Up/Down re-rank.
  // Goes away for good on "Got it" or the first swipe to another player.
  const [hint, setHint] = useState(() => { try { return !localStorage.getItem(CARDHINT); } catch (e) { return false; } });
  const [hintIn, setHintIn] = useState(false);
  const hintDone = () => { try { localStorage.setItem(CARDHINT, '1'); } catch (e) { } setHintIn(false); setTimeout(() => setHint(false), ms('slow') + 80); };
  useEffect(() => { if (hint && id !== id0) hintDone(); }, [id]);
  useEffect(() => { set(S.update(s, x => { x.recent = [id, ...x.recent.filter(r => r !== id)].slice(0, 5); })); }, [id]);
  useEffect(() => { const t = setTimeout(() => setOpened(true), ms('slow') + 60); return () => clearTimeout(t); }, []);
  // Kyle: Up / Down on the card re-rank the player, so the neighbours come from the live order, not a snapshot.
  const order = seq === 'board' ? (isAuction(s) ? byPrice(s, S.applyFilters(s, S.boardIds(s, s.board))) : S.boardIds(s, s.board)) : seq && seq.list ? (S.listById(s, seq.list) || { players: [] }).players : seq;
  const at = order ? order.indexOf(id) : -1;
  const idxs = at < 0 ? [] : [at - 2, at - 1, at, at + 1, at + 2].filter(i => i >= 0 && i < order.length);
  const units = useRef({});                         // player id -> unit element
  const L = useRef({ f: 0, fq: 0, run: 0, busy: false, leaving: null, s0: 0, g: null });
  const layerOf = () => { const u = Object.values(units.current).find(el => el && el.isConnected); return u && u.parentElement; };
  const geom = () => {
    const layer = layerOf(); if (!layer) return null;
    if (!L.current.g || L.current.g.vh !== layer.clientHeight || L.current.g.W !== layer.clientWidth || L.current.g.N !== (L.current.N || 0)) {
      const pr = document.createElement('div'); pr.style.cssText = 'position:absolute;visibility:hidden;height:var(--sat);width:var(--sab)'; layer.appendChild(pr);
      const sat = pr.offsetHeight, sab = pr.offsetWidth; pr.remove();
      const bb = Math.round(Math.min(12, sab * 0.35)), vh = layer.clientHeight, N = L.current.N || 0;
      const extra = N ? vh - (sat + PEEK_H) - (PEEK_H + bb) - 2 * CU_GAP - N : 0;
      const P = extra >= 0 ? PEEK_H + Math.min(PEEK_MAX - PEEK_H, Math.floor(extra * 0.25)) : Math.max(PEEK_MIN, PEEK_H + Math.floor(extra / 2));   // short screens: peeks give up room first
      L.current.g = { vh, W: layer.clientWidth, sat, sab, P, N, Ht: sat + P, Hb: P + bb, Tf: sat + 28 };   // Kyle (Dec 21): slimmer peeks (62px), so the main card gets more room   // Kyle (Dec 21): bottom peek about as tall as the top one
    }
    return L.current.g;
  };
  // Where the expanded card sits when player i is the current one (fq blends toward the single-player view).
  // Kyle (Dec 22): the first and last players keep the empty peek space too, so the open card is the same size and in
  // the same spot for every player (the dimmed list shows in the gap).
  const topAt = (G, i, fq) => lerp(order ? G.Ht + CU_GAP : G.Tf, G.Tf, fq);
  const botAt = (G, i, fq) => lerp(order ? G.Hb + CU_GAP : 0, 0, fq);
  // Natural height of the open card's content (header at its own size), so spare room can go to the peeks and the photo.
  // Natural height of a card: its chrome + everything in the body, with the header at its own natural (smallest) height.
  // Kyle (Dec 22): read from the body's scrollHeight so margins, gaps and padding all count, or the card comes out a few px
  // short and the Stats tab scrolls.
  const natural = el => {
    const b = el && el.querySelector('.scroll.body'); if (!b) return 0;
    const hd = b.querySelector(':scope>.pchead'); let hn = 0, hh = 0;
    if (hd) { const cs = getComputedStyle(hd), id2 = hd.querySelector('.pcid');
      hn = Math.max(parseFloat(cs.minHeight) || 0, (id2 ? id2.offsetHeight : 0) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)); hh = hd.offsetHeight; }
    const gh = [...b.children].filter(c => c.classList.contains('ptghost')).reduce((t, c) => t + c.offsetHeight, 0);
    return Math.round((el.offsetHeight ? el.offsetHeight - b.clientHeight : 0) + b.scrollHeight - hh + hn - gh);
  };
  const measure = again => {
    // Kyle (Dec 21): every card's name starts on one shared left edge, so the rank column is as wide as the longest rank on screen.
    const live = Object.values(units.current).filter(el => el && el.isConnected), layer = live[0] && live[0].parentElement;
    // Kyle (Dec 22, "a little jerk of the left hand text"): the rank column widened or narrowed in one frame whenever a
    // card with a longer rank (9 vs 10) came within two cards, so every name hopped ~12px sideways mid-swipe. Now it only
    // ever widens during a card session, and it widens smoothly (--rkd is a registered number that transitions).
    // Kyle (Dec 22, James Wood #8): even the smooth widen moved every name ~11px when #10 came within two cards. Now the
    // column is set once, when the card opens, from the longest rank anywhere in the list you're swiping, so it never changes.
    if (layer && !L.current.rkd && order) { const ib = new Set(S.boardIds(s, s.board));
      L.current.rkd = Math.max(1, ...order.map(x => String(isAuction(s) ? priceOf(s, x) : S.boardRank(s, ib.has(x) ? s.board : 'overall', x) ?? '').length));
      const pc = layer.closest('.pushed.card') || layer; pc.style.transition = 'none'; layer.style.setProperty('--rkd', L.current.rkd); pc.offsetWidth; pc.style.transition = ''; }
    if (layer) { L.current.rkd = Math.max(L.current.rkd || 1, ...live.map(el => ((el.querySelector('.pcrkt') || {}).textContent || '').trim().length));
      if (layer.style.getPropertyValue('--rkd') !== String(L.current.rkd)) layer.style.setProperty('--rkd', L.current.rkd); }
    for (const [pid, el] of Object.entries(units.current)) {
      if (!el || !el.isConnected) { delete units.current[pid]; continue; }
      const body = el.querySelector('.scroll.body'), ur = el.getBoundingClientRect(), st = body ? body.scrollTop : 0;
      const parts = MM_PARTS.map(q => el.querySelector(q)), more = [...el.querySelectorAll('.pcid .kchip, .pcid dl')];
      [...parts, ...more].forEach(n => { if (n) n.style.transform = ''; });
      // Kyle (Dec 22, cut-off peeks + empty band): the stats' rise-in offsets push the body's scroll height down while a
      // card is moving; a measure taken then made the card think its content was taller, for the whole session.
      el.querySelectorAll('.scroll.body>.spages .sinfo, .scroll.body>.sdots, .pcid>.kchip, .pcid dl>div').forEach(n => { n.style.transform = ''; n.style.clipPath = ''; });
      const ab = el.querySelector('.abar'); if (ab) el.style.setProperty('--abh', ab.offsetHeight + 'px');
      const hd0 = body && body.querySelector(':scope>.pchead');
      const rest = hd0 ? [...body.children].filter(n => hd0.compareDocumentPosition(n) & 4) : [];
      rest.forEach(n => { n.style.transform = ''; });
      el._mm = { body, rest, grab: el.querySelector('.pcnav .pcgrab'), exp: el.querySelector('.pcnav .pcexp'), abar: el.querySelector('.abar'), more, riseD: [...el.querySelectorAll('.pcid>.kchip, .pcid dl>div')].map(n => ({ n, h: n.offsetHeight })), riseS: [...el.querySelectorAll('.scroll.body>.spages .sinfo, .scroll.body>.sdots')].map(n => ({ n, h: n.offsetHeight })),
        parts: parts.map((n, j) => { if (!n) return null; const r = n.getBoundingClientRect(); return { n, l: r.left - ur.left, t: r.top - ur.top + st, w: r.width, h: r.height, cx: j === 3 ? photoCx(n).cx : 0 }; }),
        fs: parseFloat(getComputedStyle(parts[1] || el).fontSize) || 22 };
    }
    // Kyle (Dec 21): measure the natural height AFTER --abh is set, or a new card's first measure is off and its photo jumps size
    { const N = natural(units.current[id]); if (N && !L.current.N) L.current.N = N; }   // Kyle (Dec 22): it may only grow (a first read during the opening can come out short, and then Stats scrolls)   // Kyle (Dec 22): measured once per card session (and on resize), so a player with an extra header line can't resize every peek at the end of a swipe
    // Kyle (Dec 22): every card's header (and so its photo) keeps the main card's resting size the whole time, main or peek,
    // so nothing inside a card grows or shrinks by layout during a swipe; only the transforms in apply() move it.
    if (layer && !again) {
      const G = geom(), main = units.current[id], hd = main && main.querySelector('.scroll.body>.pchead');
      let want = '';
      if (G && at >= 0 && L.current.N && hd) {
        // Fixed for the whole session (N - header = everything below the header, the same for every player), so it never
        // changes between players; it only grows if some player's header text needs more room than that.
        const hn = el2 => { const h2 = el2 && el2.querySelector('.scroll.body>.pchead'); if (!h2) return 0; const cs = getComputedStyle(h2), pid = h2.querySelector('.pcid');
          return Math.max(parseFloat(cs.minHeight) || 0, (pid ? pid.offsetHeight : 0) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)); };
        // N counts the tallest header any card here needs, so on a short screen the peeks give up that room too and the
        // Stats tab still fits without scrolling (Kyle, Dec 22).
        // rest = everything in a card but its header (the same for every player); need = the tallest header seen so far.
        const hm = hn(main), need = Math.ceil(Math.max(hm, ...Object.values(units.current).filter(u => u && u.isConnected).map(hn)));
        L.current.need = Math.max(L.current.need || 0, need);
        // Kyle (Dec 22, "bottom peek image moving to the right"): rest grew by ~12px after the first swipe (another card's
        // content was taller), which shrank every header and photo at once and slid the photos sideways. Measure it over
        // every card on screen from the start, so it is settled before anything moves.
        for (const u of [main, ...Object.values(units.current)]) { if (!u || !u.isConnected) continue; const nat = natural(u); if (nat) L.current.rest = Math.max(L.current.rest || 0, nat - hn(u)); }
        const N = L.current.rest + L.current.need;
        if (N !== L.current.N) { L.current.N = N; L.current.g = null; }
        const G2 = geom();
        // Kyle (Dec 22): the spare room goes on top of the tallest header (need), not the main card's own, or the
        // difference was left as an empty band between the page dots and the action bar (about 50px on an iPhone).
        L.current.hh = Math.round(L.current.need + Math.max(0, G2.vh - G2.Ht - G2.Hb - 2 * CU_GAP - L.current.N));
        want = L.current.hh + 'px';
      }
      if (layer.style.getPropertyValue('--hh') !== want) { if (want) layer.style.setProperty('--hh', want); else layer.style.removeProperty('--hh'); layer.classList.toggle('hh', !!want); measure(true); }
    }
  };
  // Lay every card out from the one shared value. Called on each frame of a transition or drag, and after renders.
  const apply = () => {
    const G = geom(); if (!G) return;
    const { f, fq } = L.current;
    if (at < 0) {   // opened on its own (no list around it): just the one card
      const el = units.current[id]; if (!el) return;
      Object.assign(el.style, { top: G.Tf + 'px', height: (G.vh - G.Tf) + 'px', borderRadius: '14px 14px 0 0' }); return;
    }
    const k = Math.max(0, Math.min(order.length - 1, Math.floor(f + 1e-6))), p = k + 1 < order.length ? Math.max(0, f - k) : 0;
    const T = lerp(topAt(G, k, fq), topAt(G, Math.min(k + 1, order.length - 1), fq), p);
    const B = lerp(botAt(G, k, fq), botAt(G, Math.min(k + 1, order.length - 1), fq), p);
    const He = G.vh - T - B;
    const hOf = i => { const e = Math.max(0, 1 - Math.abs(i - f)); return [lerp(i < f ? G.Ht : G.Hb, He, e), e]; };
    const tops = {}; tops[k] = lerp(topAt(G, k, fq), 0, p);
    for (let i = k + 1; i <= at + 2 && i < order.length; i++) tops[i] = tops[i - 1] + hOf(i - 1)[0] + CU_GAP;
    for (let i = k - 1; i >= at - 2 && i >= 0; i--) tops[i] = tops[i + 1] - CU_GAP - hOf(i)[0];
    for (const i of idxs) {
      const el = units.current[order[i]]; if (!el || tops[i] == null) continue;
      const [h, e] = hOf(i), c = 1 - e, above = i < f;
      const shove = i < at ? -fq * (G.Ht + CU_GAP + 30) : i > at ? fq * (G.Hb + CU_GAP + 30) : 0;   // single-player view parks the peeks off screen
      const rt = above ? 14 * e : 14, rb = !above && i !== k ? 14 * e : (i === k && B < 1 ? 0 : 14);
      Object.assign(el.style, { top: (tops[i] + shove) + 'px', height: h + 'px', borderRadius: `${rt}px ${rt}px ${rb}px ${rb}px` });
      const mm = el._mm; if (!mm) continue;
      const st = L.current.leaving === order[i] ? L.current.s0 * e : 0;   // a scrolled card eases back to its top as it leaves
      if (mm.body && L.current.leaving === order[i]) mm.body.scrollTop = st;
      const box = above ? G.Ht : G.Hb, sN = 19 / mm.fs;
      const [rk, name, meta, ph] = mm.parts;
      const tgt = [];   // compact spot for each part: [left, top, scale]
      if (name && meta) {
        const nH = name.h * sN, sM = 13 / 15, mH = meta.h * sM;   // peeks keep a 13px team line
        const midB = G.P / 2 - (nH + 2 + mH) / 2;   // Kyle (Dec 21): bottom peek text centred in its visible 62px, clear of the home bar
        const midT = box - G.P / 2 - (nH + 2 + mH) / 2;   // Kyle (Dec 21): top peek text centred in its visible part too
        const nameT = above ? midT : midB, metaT = above ? midT + nH + 2 : midB + nH + 2;
        const nx = name.l;   // Kyle (Dec 21): peek names keep the main card's left edge, so all three names line up
        tgt[1] = [nx, nameT, sN]; tgt[2] = [nx, metaT, sM];
        if (rk) tgt[0] = [16, nameT + (nH - rk.h * sN) / 2, sN];
      }
      if (ph) { const kk = (above ? G.P - 12 : G.P + 14) / ph.h;   /* Kyle (Dec 21): the top peek's photo stays below the status bar, where iOS blurs whatever sits under it */   /* Kyle (Dec 21): peek photos fill the slimmer peeks */ tgt[3] = [ph.l + ph.cx * (1 - kk), box - ph.h * kk, kk]; }   /* Kyle (Dec 21): bottom peek photo sits on the card's bottom edge. Kyle (Dec 22): no sideways nudge any more; it slid right as the card came in */   // Kyle (Dec 20, later): every card's photo shares one vertical centre line, so photos only move up and down
      // Kyle (Dec 22): a card coming up keeps its whole top (rank, name, photo) at peek size as long as it can, then grows
      // on one eased curve; the ranks bar and everything under it ride right under the photo the whole way.
      const kd = c && !above ? Math.max(c, 1 - sstep((1 - c - 0.4) / 0.6)) : c;
      let shift = 0;
      mm.parts.forEach((pt, j) => {
        if (!pt) return;
        // Kyle (Dec 20): the big photo stays put until the card's bottom edge reaches the photo's bottom, then rides that edge
        // down to its compact spot (and the exact inverse when a card grows).
        let k = c;
        if (c && !above) k = kd;
        if (j === 3 && c && tgt[j] && above) { const pb = pt.t - st + pt.h, end = tgt[3][1] + pt.h * tgt[3][2]; const hx = above ? h : h - Math.max(0, box - end) * c; k = pb > end ? Math.max(0, Math.min(1, (pb - hx) / (pb - end))) : c; }
        if (!k || !tgt[j]) { pt.n.style.transform = ''; pt.n.style.transformOrigin = ''; return; }
        const [tl, tt, sc] = tgt[j];
        pt.n.style.transformOrigin = '0 0';
        pt.n.style.transform = `translate(${(tl - pt.l) * k}px, ${(tt - pt.t + st) * k}px) scale(${1 + (sc - 1) * k})`;
        if (j === 3) shift = Math.min(0, (tt - pt.t + st) * k + pt.h * (sc - 1) * k);   // how far the photo's bottom has risen
      });
      mm.rest.forEach(n => { n.style.transform = shift ? `translateY(${shift.toFixed(2)}px)` : ''; });
      // Kyle (Dec 22): the keeper team, Age/Bats lines and the stats rise into place from under their own bottom edge
      // (a mask, no fade) as the card opens, and sink back the same way as it closes.
      { const wD = !c ? 1 : above ? sstep(1 - c * 3) : sstep((1 - kd - 0.3) / 0.7), wS = c ? sstep((1 - c - 0.35) / 0.65) : 1;
        mm.more.forEach(n => { n.style.opacity = ''; n.style.clipPath = ''; });
        const rise = (list, w) => list.forEach(({ n, h }) => { const d = (1 - w) * h; n.style.transform = d > 0.05 ? `translateY(${d.toFixed(2)}px)` : ''; n.style.clipPath = d > 0.05 ? `inset(0 0 ${d.toFixed(2)}px 0)` : ''; });
        rise(mm.riseD, wD); rise(mm.riseS, wS); }
      // Kyle (Dec 22): the grab handle shrinks into its middle and grows back out; the full-view icon fades (his ask) in place.
      if (mm.grab) mm.grab.style.transform = c ? `translateX(-50%) scaleX(${Math.max(0, 1 - c * 1.6).toFixed(3)})` : '';
      if (mm.exp) { const o = c ? Math.max(0, 1 - c * 2) : 1; mm.exp.style.opacity = o < 1 ? o.toFixed(3) : ''; mm.exp.style.pointerEvents = o < 0.5 ? 'none' : ''; }
      if (mm.abar) mm.abar.style.transform = c ? `translateY(${c * (mm.abar.offsetHeight + 12)}px)` : '';
    }
  };
  const run = (toF, toFq, dur, ease, done) => {
    cancelAnimationFrame(L.current.run);
    const a = { f: L.current.f, fq: L.current.fq }, t0 = performance.now();
    const tick = now => {
      const t = dur > 1 ? Math.min(1, (now - t0) / dur) : 1, k = ease(t);
      L.current.f = lerp(a.f, toF, k); L.current.fq = lerp(a.fq, toFq, k); apply();
      if (t < 1) L.current.run = requestAnimationFrame(tick); else { L.current.run = 0; done && done(); }
    };
    L.current.run = requestAnimationFrame(tick);
  };
  const settle = i => {   // the transition finished on player i
    L.current.busy = false; L.current.leaving = null;
    if (i !== at && order[i]) setId(order[i]); else apply();
  };
  const begin = () => {
    L.current.busy = true;
    const cur = units.current[id], body = cur && cur.querySelector('.scroll.body');
    L.current.leaving = id; L.current.s0 = body ? body.scrollTop : 0;
  };
  const goTo = i => {
    if (L.current.busy || full || i < 0 || !order || i >= order.length || i === at) return;
    begin();
    run(i, L.current.fq, ms('slow') * Math.max(.4, Math.abs(i - L.current.f)), bezier(motion().move), () => settle(i));
  };
  // Drag a peek: it follows the finger, and on release the same transition completes or reverses.
  const grab = (e, i) => {
    if (L.current.busy || full || i === at || e.button > 0) return;
    const dir = i > at ? 1 : -1, y0 = e.clientY, t0 = e.timeStamp, el = e.currentTarget;
    let moved = false, prog = 0, lastY = y0, lastT = t0, vy = 0;
    const span = () => { const G = geom(); return G ? G.vh - topAt(G, at, 0) - botAt(G, at, 0) + CU_GAP : 600; };
    const mv = ev => {
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; begin(); cancelAnimationFrame(L.current.run); try { el.setPointerCapture(ev.pointerId); } catch (er) { } }
      vy = (ev.clientY - lastY) / Math.max(1, ev.timeStamp - lastT); lastY = ev.clientY; lastT = ev.timeStamp;
      prog = Math.max(0, Math.min(1, (dir > 0 ? -dy : dy) / span()));
      L.current.f = at + dir * prog; apply();
    };
    const upx = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', upx); removeEventListener('pointercancel', upx);
      if (!moved) { goTo(i); return; }
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };   // the drag's release is not a tap on the backdrop
      addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
      const fling = (dir > 0 ? -vy : vy) > 0.5, back = (dir > 0 ? vy : -vy) > 0.5;
      const done = !back && (prog > 0.35 || fling), to = done ? at + dir : at;
      run(to, L.current.fq, ms('slow') * Math.max(.25, done ? 1 - prog : prog), bezier(motion().enter), () => settle(to));
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', upx); addEventListener('pointercancel', upx);   // window: a quick flick leaves the peek before capture
  };
  // Kyle (Dec 20): swipe up/down on the stats moves to the player below/above, same transition as dragging a peek.
  L.current.sw = {
    ok: dir => !L.current.busy && !full && !!order && at >= 0 && order[at + dir] != null,
    span: () => { const G = geom(); return G ? G.vh - topAt(G, at, 0) - botAt(G, at, 0) + CU_GAP : 600; },
    begin: () => { begin(); cancelAnimationFrame(L.current.run); },
    to: prog => { L.current.f = at + prog; apply(); },
    end: (dir, prog, vy) => {
      const fling = dir * -vy > 0.3, back = dir * vy > 0.3, done = !back && (prog > 0.15 || fling), to = done ? at + dir : at;
      run(to, L.current.fq, ms('slow') * Math.max(.25, done ? 1 - prog : prog), bezier(motion().enter), () => settle(to));
    }
  };
  const toggleFull = () => { if (L.current.busy) return; const nf = !full; setFull(nf); L.current.busy = true; run(L.current.f, nf ? 1 : 0, ms('slow'), bezier(motion().move), () => { L.current.busy = false; }); };
  useLayoutEffect(() => {
    if (!L.current.busy) L.current.f = at < 0 ? 0 : at;
    measure(); apply();
  });
  useEffect(() => { const r = () => { L.current.g = null; L.current.N = 0; L.current.rest = 0; L.current.need = 0; L.current.hh = 0; measure(); apply(); };
    try { document.fonts && document.fonts.ready.then(() => { if (L.current.need) r(); }); } catch (e) { }   /* re-measure once web fonts have loaded (text sizes change) */
    // Kyle (Dec 22): re-measure whenever the card's own frame changes size, not only on a window resize (an app viewer can
    // resize or overlay the page without one), so a size taken at a bad moment can't stick for the whole session.
    let q = 0; const rq = () => { cancelAnimationFrame(q); q = requestAnimationFrame(() => { if (L.current.busy) { q = 0; setTimeout(rq, 200); return; } r(); }); };
    let ro = null, seen = 0; const watch = () => { const ly = layerOf(); if (!ly || !window.ResizeObserver) return; ro = new ResizeObserver(() => { const h = ly.clientHeight; if (seen && Math.abs(h - seen) > 1) rq(); seen = h; }); ro.observe(ly); };
    const wt = setTimeout(watch, 0);

    const vv = window.visualViewport; vv && vv.addEventListener('resize', rq);
    addEventListener('resize', r); return () => { removeEventListener('resize', r); vv && vv.removeEventListener('resize', rq); clearTimeout(wt); ro && ro.disconnect(); cancelAnimationFrame(q); cancelAnimationFrame(L.current.run); }; }, []);
  useEffect(() => {   // Kyle (Dec 19): pull the card down to send it back to the list
    const layer = layerOf(); if (!layer) return;
    let el = null, y0 = null, x0 = 0, t0 = 0, d = 0, live = false, stat = false, sdir = 0, sprog = 0, ly = 0, lt = 0, vy = 0;
    const scrolled = n => { for (; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) return true; return false; };
    const paint = v => { el.style.transform = v ? `translateY(${v}px)` : ''; layer.style.backgroundColor = v ? `rgba(0,1,0,${(0.53 * Math.max(0, 1 - v / el.offsetHeight)).toFixed(3)})` : ''; };
    // Kyle (Dec 22, 1:41 screenshot): a swipe must always finish or go back. A second finger used to reset the gesture
    // mid-swipe, so the release never finished it and the card stayed half way. Now a new touch during a live gesture is
    // ignored, and a cancelled touch, or the page being hidden mid-gesture, finishes it from where it is.
    const start = e => { if (live) return; el = e.target.closest && e.target.closest('.cu.main');
      if (!el || L.current.busy || e.touches.length !== 1 || scrolled(e.target) || e.target.closest('input,select,.abar')) { y0 = null; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = e.timeStamp; d = 0; live = false;
      stat = !!e.target.closest('.spages,.sdots') && (L.current.sw.ok(1) || L.current.sw.ok(-1)); sdir = 0; sprog = 0; ly = y0; lt = t0; vy = 0; };
    const smove = (e, dy, dx) => {   // stats: vertical swipe steps to the next player
      if (!live) { if (Math.abs(dy) + Math.abs(dx) < 8) return; if (Math.abs(dx) > Math.abs(dy)) { y0 = null; return; }
        sdir = dy < 0 ? 1 : -1; if (!L.current.sw.ok(sdir)) { y0 = null; return; } live = true; L.current.sw.begin(); }
      e.cancelable && e.preventDefault();
      const y = e.touches[0].clientY; vy = (y - ly) / Math.max(1, e.timeStamp - lt); ly = y; lt = e.timeStamp;
      sprog = Math.max(0, Math.min(1, -sdir * dy / L.current.sw.span())); L.current.sw.to(sdir * sprog); };
    const move = e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (stat) return smove(e, dy, dx);
      if (!live) { if (Math.abs(dy) + Math.abs(dx) < 8) return; if (dy <= 0 || Math.abs(dx) > dy) { y0 = null; return; } live = true; el.style.transition = 'none'; }
      e.cancelable && e.preventDefault(); d = Math.max(0, dy); paint(d); };
    const end = e => { if (live && e.touches && e.touches.length && e.type === 'touchend') return;   // another finger is still down: wait for the last one
      if (y0 == null || !live) { y0 = null; live = false; return; }
      if (stat) { y0 = null; live = false; L.current.sw.end(sdir, sprog, vy); return; }
      const fast = d / Math.max(1, e.timeStamp - t0) > 0.6; y0 = null; live = false;
      if (d > 120 || (fast && d > 30)) { el.style.setProperty('--dy', d + 'px'); layer.style.backgroundColor = ''; ui.pop(); }
      else { const m = el; m.style.transition = `transform ${ms('base')}ms ${cb(motion().enter)}`; layer.style.transition = `background-color ${ms('base')}ms ${cb(motion().enter)}`; paint(0); setTimeout(() => { m.style.transition = ''; layer.style.transition = ''; }, ms('base')); } };
    layer.addEventListener('touchstart', start, { passive: true }); layer.addEventListener('touchmove', move, { passive: false });
    layer.addEventListener('touchend', end); layer.addEventListener('touchcancel', end);
    const hide = () => { if (live && y0 != null) end({ type: 'touchcancel', timeStamp: performance.now(), touches: [] }); };
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', hide); addEventListener('blur', hide);
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', hide); removeEventListener('blur', hide); layer.removeEventListener('touchstart', start); layer.removeEventListener('touchmove', move); layer.removeEventListener('touchend', end); layer.removeEventListener('touchcancel', end); };
  }, []);
  // Kyle (Dec 22): Up/Down slide the cards to their new places on one curve. The passed card goes behind this one
  // (clipped wherever it overlaps it, corners included, so nothing shows through) and comes out on the other side;
  // the far cards slide out and in. Tapping again mid-slide starts from where the cards are, so it chains.
  useLayoutEffect(() => {
    if (!CARDFLIP.r || performance.now() - CARDFLIP.t > 400) return;
    const from = CARDFLIP.r; CARDFLIP.r = null; cancelAnimationFrame(CARDFLIP.raf);
    if (reduceMotion()) return;
    const mainEl = units.current[id]; if (!mainEl) return;
    const mv = [];
    for (const pid of Object.keys(units.current)) {
      const el = units.current[pid]; if (!el || !el.isConnected || el === mainEl || from[pid] == null) continue;
      el.style.transform = ''; const dy = from[pid] - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) mv.push({ el, dy });
    }
    if (!mv.length) return;
    mainEl.style.zIndex = 3; mv.forEach(m => { m.el.style.zIndex = 1; });
    const D = ms('slow'), t0 = performance.now(), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const frame = now => {
      const k = Math.min(1, (now - t0) / D), e = 1 - ease(k), mr = mainEl.getBoundingClientRect();
      for (const m of mv) {
        const y = m.dy * e; m.el.style.transform = y ? `translateY(${y.toFixed(2)}px)` : '';
        // hide whatever part sits over the featured card (its rounded corners too)
        const r = m.el.getBoundingClientRect(), a = Math.max(r.top, mr.top), b = Math.min(r.bottom, mr.bottom);
        if (b <= a || k >= 1) { m.el.style.clipPath = ''; continue; }
        const cutTop = a - r.top, cutBot = r.bottom - b;
        m.el.style.clipPath = cutTop < 1 ? `inset(${(b - r.top).toFixed(1)}px 0 0 0)` : cutBot < 1 ? `inset(0 0 ${(r.bottom - a).toFixed(1)}px 0)` : 'inset(50% 0 50% 0)';
      }
      if (k < 1) CARDFLIP.raf = requestAnimationFrame(frame);
      else { mainEl.style.zIndex = ''; mv.forEach(m => { m.el.style.zIndex = ''; m.el.style.clipPath = ''; m.el.style.transform = ''; }); }
    };
    CARDFLIP.raf = requestAnimationFrame(frame);
  }, [at, order && order.join()]);
  const nav = !!order && order.length > 1;
  const hintOk = hint && opened && nav && at >= 0 && !full && !document.querySelector('.wiz,.onb');
  useEffect(() => { if (!hintOk || hintIn) return; const t = setTimeout(() => setHintIn(true), 500); return () => clearTimeout(t); }, [hintOk]);
  const unit = (pid, i) => {
    const role = at < 0 || i === at ? 'main' : i < at ? 'above' : 'below', q = BY_ID[pid];
    return html`<div class=${cx('screen pcard cu', role, opened && 'settled', role === 'main' && !full && order && at < order.length - 1 && 'pk-down', !full && order && i < order.length - 1 && 'nl', Math.abs(i - at) > 1 && 'far')} key=${'cu-' + pid} data-pid=${pid} style=${markShades(S.teamColor(q.team))}
      ref=${el => { if (el) units.current[pid] = el; }} aria-hidden=${role !== 'main'} role=${role === 'main' ? null : 'button'} aria-label=${role === 'main' ? null : `Show ${nm(q)}`}
      onPointerDown=${role === 'main' ? null : e => grab(e, i)}>
      <${CardFace} s=${s} set=${set} ui=${ui} id=${pid} main=${role === 'main'} nav=${nav || full} full=${full} onFull=${toggleFull} hint=${role === 'main' && hint && (hintOk || hintIn) ? { in: hintIn && hintOk, done: hintDone, next: order && BY_ID[order[at + 1]] } : null} />
    </div>`;
  };
  return at < 0 ? unit(id, -1) : html`${idxs.map(i => unit(order[i], i))}`;
}

// ---------------------------------------------------------------- Lists

// Swipe a row left to reveal a red Delete (Figma Drawer Items "Action Text"); swipe all the way to delete.
// Either way the parent asks to confirm; the row slides back if the answer is no.
function SwipeDelete({ off, onDelete, children }) {
  const [x, setX] = useState(0), [drag, setDrag] = useState(false);
  const g = useRef({}), el = useRef(null);
  const W = 96;
  useEffect(() => { if (off) setX(0); }, [off]);
  const down = e => { if (off || e.button > 0) return; g.current = { x0: e.clientX, y0: e.clientY, base: x, on: false, id: e.pointerId }; };
  const move = e => {
    const st = g.current; if (st.x0 == null) return;
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    if (!st.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) { if (Math.abs(dy) > 10) g.current = {}; return; } st.on = true; setDrag(true); e.currentTarget.setPointerCapture(st.id); }
    const w = el.current.offsetWidth; setX(Math.max(-w, Math.min(0, st.base + dx)));
  };
  const up = () => {
    const st = g.current; g.current = {}; if (!st.on) return;
    setDrag(false); el.current._swallow = true; setTimeout(() => { if (el.current) el.current._swallow = false; }, 50);
    const w = el.current.offsetWidth;
    setX(cur => {
      if (cur < -w * 0.6) { setTimeout(() => onDelete(() => setX(0)), ms('fast')); return -w; }   // full swipe
      return cur < -W / 2 ? -W : 0;
    });
  };
  const ask = () => onDelete(() => setX(0));
  return html`<div class=${cx('swdel', drag && 'drag', x && 'open')} ref=${el} style=${`--sx:${x}px`}
      onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
      onClickCapture=${e => { if (el.current._swallow) { e.stopPropagation(); e.preventDefault(); } else if (x && !e.target.closest('.swact')) { e.stopPropagation(); setX(0); } }}>
    ${!off && html`<button class="swact" tabindex=${x ? 0 : -1} aria-hidden=${x ? 'false' : 'true'} onClick=${ask}>Delete</button>`}
    <div class="swfront">${children}</div>
  </div>`;
}

function Lists({ s, set, ui }) {
  const [edit, setEdit] = useState(false);
  const ro = useReorder(s.lists.length, (from, to) => set(S.update(s, x => { const [m] = x.lists.splice(from, 1); x.lists.splice(to, 0, m); })));
  // Kyle: deleting a list always asks first, whether from the trash button, the Delete drawer or a full swipe.
  const askDelete = (l, onNo) => ui.confirm({ text: `Delete “${l.name}”? Its ${l.players.length} player${l.players.length === 1 ? '' : 's'} stay in your rankings.`, action: 'Delete list', danger: true,
    onYes: () => { set(S.update(s, x => { x.lists = x.lists.filter(y => y.id !== l.id); })); ui.toast(`Deleted “${l.name}”`); }, onNo });
  // Kyle (Dec 21): predictions get their own section and show their lock state (no season tag: Kyle, it's always this season).
  const listRow = l => html`<${SwipeDelete} key=${l.id} off=${l.system} onDelete=${back => askDelete(l, back)}>
        <button class=${cx('lrow', l.kind === 'prediction' && 'predrow')} onClick=${() => ui.push({ type: 'list', id: l.id })}>
        <${ListBadge} l=${l} /><b>${l.name}</b>${l.kind === 'prediction' && html`<span class="prstate">${l.lockedAt ? html`<${Icon} n="lock" s=${13} />Locked ${new Date(l.lockedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Not locked'}</span>`}<span class="cnt">${l.players.length}</span></button></${SwipeDelete}>`;

  return html`<div class="screen">
    <${Header} title="Lists" right=${html`<${TextBtn} onClick=${() => setEdit(!edit)}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`} />
    <div class=${cx('scroll body', !edit && 'hasfoot')}>
      <div class="card">${edit
        // Kyle (Dec 19): in Edit, drag lists by the grip to change their order.
        ? s.lists.map((l, k) => html`<div class=${cx('lrowdrag', ro.dragging === k && 'dragging')} key=${l.id} ref=${el => { if (el) ro.refs.current[k] = el; }} style=${ro.styleFor(k)}>
          <div class="lrow"><${ListBadge} l=${l} /><b>${l.name}</b><span class="cnt">${l.players.length}</span>
          ${!l.system && html`<span class="ibtn sm danger" role="button" aria-label="Delete list" onClick=${e => { e.stopPropagation(); askDelete(l); }}><${Icon} n="trash" s=${28} /></span>`}${ro.handle(k)}</div></div>`)
        : s.lists.filter(l => l.kind !== 'prediction').map(listRow)}</div>
      ${!edit && s.lists.some(l => l.kind === 'prediction') && html`<h3 class="sect predsect">Predictions</h3>
        <div class="card">${s.lists.filter(l => l.kind === 'prediction').map(listRow)}</div>`}
      <${AdRow} show=${!!s.ads && !edit} ui=${ui} seed=${0} size="s" />
    </div>
    <${Presence} show=${!edit} render=${m => html`<button class=${cx('fab', m)} aria-label="Add a list" onClick=${() => ui.sheet({ type: 'newlist' })}><${Icon} n="plus" s=${28} /></button>`} />
  </div>`;
}

// List rounds: sort, drop doubles and rounds past the end, and number every "Round N" by its place (custom names keep theirs).
// Auto names (Round N, or a Draft Board name) follow the list's round style; names typed by hand stay.
const roundStyle = l => ROUND_STYLES.find(x => x.id === (l && l.roundStyle)) || ROUND_STYLES[0];
const autoRound = name => /^Round \d+$/.test(name) || ROUND_STYLES.some(x => x.names.includes(name));
function numberRounds(list, len, style) {
  const seen = new Set(), out = [], names = (style || ROUND_STYLES[0]).names;
  for (const t of [...list].sort((a, b) => a[0] - b[0])) { const n = Math.max(0, Math.min(len, t[0])); if (seen.has(n)) continue; seen.add(n); out.push([n, t[1]]); }
  return out.map((t, i) => autoRound(t[1]) ? [t[0], names[i] || 'Round ' + (i + 1)] : t);
}

function ListDetail({ s, set, ui, id }) {
  const adpL = useAdp(s);   // Compare list columns (cmpCols)
  const l = S.listById(s, id);
  const [edit, setEdit] = useState(false);
  // Kyle (Dec 21): a prediction can be locked in. It gets a timestamp and can't be edited after (no reorder, add, remove or Edit).
  const locked = !!(l && l.lockedAt);
  const [lockAsk, setLockAsk] = useState(false);
  // Kyle (Dec 21): demo testing. Triple tap the list name to unlock a locked prediction.
  const taps = useRef([]);
  const titleTap = () => {
    if (!locked) return;
    const t = Date.now(); taps.current = [...taps.current.filter(x => t - x < 600), t];
    if (taps.current.length >= 3) { taps.current = []; set(S.update(s, x => { delete S.listById(x, id).lockedAt; })); ui.toast('Unlocked for testing'); }
  };
  // Kyle (Dec 21): locking in slams a big rubber stamp across the screen once, then it slides away down.
  const [stamp, setStamp] = useState(null);
  const lockIn = () => {
    set(S.update(s, x => { S.listById(x, id).lockedAt = Date.now(); })); setLockAsk(false);
    setStamp('in'); setTimeout(() => setStamp('out'), 1500); setTimeout(() => setStamp(null), 1500 + ms('slow'));
  };
  // Kyle (Dec 20): after moving players in a list, offer to carry that order into the rankings everywhere.
  const [offer, setOffer] = useState(false);
  const commit = (from, to) => { set(S.update(s, x => { const ll = S.listById(x, id); const [m] = ll.players.splice(from, 1); ll.players.splice(to, 0, m); })); setOffer(true); };
  const ro = useReorder(l ? l.players.length : 0, commit);
  const applyOrder = () => { set(S.writeBoardOrder(s, 'overall', l.players)); setOffer(false); ui.toast('Rankings updated to match this list', 'green'); };
  // Kyle (Dec 19): press and hold a player to lift and move them, like Rankings (Edit's grips do the same).
  const tblRef = useRef(null), win = useRowWindow(tblRef);
  const lift = e => { if (locked) return; if (e.target.closest('.ractions, button:not(.tapfor), input')) return; holdLift(e, tblRef.current, (from, to) => { const pid = l.players[from]; commit(from, to); return pid; }); };
  // Kyle (Dec 20): draft rounds in a list. Pull two players apart (two fingers, or a trackpad pinch) to drop a round
  // divider between them, just like tiers in Rankings. Rounds are numbered top to bottom and renumber themselves;
  // a name you type yourself is kept. Stored on the list as tiers: [[players above, name], ...].
  const [seam, setSeam] = useTierSpread(tblRef, !edit && !locked && id !== 'keepers' && id !== 'compare' && !!l && l.players.length > 1);
  const seamText = useRef(null), [fresh, setFresh] = useState(null);
  const rounds = (l && l.tiers) || [];
  const rstyle = roundStyle(l);
  const putRounds = list => set(S.update(s, x => { const ll = S.listById(x, id); ll.tiers = numberRounds(list, ll.players.length, roundStyle(ll)); }));
  const setRoundStyle = sid => set(S.update(s, x => { const ll = S.listById(x, id); ll.roundStyle = sid; ll.tiers = numberRounds(ll.tiers || [], ll.players.length, roundStyle(ll)); }));
  const withRound = (n, name) => numberRounds([...(n > 0 && !rounds.some(t => t[0] === 0) ? [[0, 'Round 1']] : []), ...rounds, [n, name]], l.players.length, rstyle);
  const suggestRound = n => (withRound(n, 'Round 0').find(t => t[0] === n && autoRound(t[1])) || [n, 'Round'])[1];
  const saveSeam = name => {
    const n = seam.n; setSeam(null); seamText.current = null;
    const isAuto = name === suggestRound(n), next = withRound(n, isAuto ? 'Round 0' : name);
    set(S.update(s, x => { S.listById(x, id).tiers = next; }));
    const nm = (next.find(t => t[0] === n && (isAuto ? autoRound(t[1]) : t[1] === name)) || [n, name])[1];
    setFresh('r' + n + nm); setTimeout(() => setFresh(null), ms('slow') + 200);
  };
  const shutSeam = () => { seamText.current = null; setSeam(x => x && { ...x, h: 0, phase: 'shut' }); setTimeout(() => setSeam(null), ms('base')); };
  const roundsAt = k => rounds.filter(t => t[0] === k).map(t => { const key = 'r' + t[0] + t[1];
    return html`<div class=${cx('tier', 'lround', edit && 'editing', fresh === key && 'fresh')} key=${key} data-key=${key}>
      ${edit ? html`<input class="tiername" value=${t[1]} aria-label="Round name" onChange=${e => putRounds(rounds.map(o => o === t ? [o[0], e.target.value.trim() || 'Round 0'] : o))} />
        <button class="ibtn sm" aria-label="Delete round" onClick=${() => putRounds(rounds.filter(o => o !== t))}><${Icon} n="trash" s=${18} /></button>`
      : html`<span>${t[1]}</span>`}</div>`; });
  const seamAt = k => seam && (seam.n === k || (k === -1 && seam.n >= l.players.length)) && html`<${TierSeam} key="seam" seam=${seam} suggest=${suggestRound(Math.min(seam.n, l.players.length))} text=${seamText} onGrip=${() => {}} onSave=${saveSeam} onCancel=${shutSeam} />`;
  const back = html`<button class="iback" aria-label="Back to Lists" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button>`;
  if (!l) return html`<div class="screen"><${Header} title=${back} /></div>`;
  // Kyle (Dec 20): List leaders = the same highlight, but only the players on this list compete. Otherwise the stat
  // leaders are the whole board's, so a star here means the best of everyone.
  const c = { ...colsFor(s, 'overall') };
  c.leaders = s.highlight !== false ? leadersOf(l.players, c) : null;   // Kyle (Dec 20): one switch; inside a list only its players compete
  const groups = { hitters: l.players.filter(p => BY_ID[p].group === 'hitters'), pitchers: l.players.filter(p => BY_ID[p].group === 'pitchers') };
  // Kyle (Dec 19): the rank column can show rank in this list, overall rank, or position rank. Tap the header to switch.
  const RM = [['list', 'List rank'], ['overall', 'Overall rank'], ['pos', 'Position rank']];
  const rm = RM.find(r => r[0] === s.listRankMode) || RM[0];
  const nextRm = () => set(S.update(s, x => { x.listRankMode = RM[(RM.indexOf(rm) + 1) % RM.length][0]; }));
  // Kyle (Dec 22, "If I filter 2B, should I only see second basemen?"): yes. Filters narrow every list too (the
  // "Hide keepers" switch is ignored inside a list). Filtered rows are hidden, not removed, so order and rounds stay intact.
  const lf = { ...s.filters, keepers: true };
  const lchips = edit ? [] : S.activeFilterChips(lf);
  const fset = lchips.length ? new Set(S.applyFilters({ ...s, filters: lf }, l.players)) : null;
  const fok = pid => !fset || fset.has(pid);
  // Kyle (Dec 19): the Keepers list splits into one titled section per league team, like tiers. List rank counts within the team. Edit shows the plain list.
  const teamSecs = id === 'keepers' && !edit && l.players.length ? (() => {
    const by = new Map((s.keeperTeams || []).map(t => [t.id, []])), none = [];
    l.players.forEach(pid => { const t = S.keeperTeam(s, pid); t ? by.get(t.id).push(pid) : none.push(pid); });
    const out = (s.keeperTeams || []).filter(t => by.get(t.id).length).map(t => [t, by.get(t.id)]);
    out.sort((a, b) => (b[0].mine ? 1 : 0) - (a[0].mine ? 1 : 0));
    return none.length ? [...out, [{ id: 'none', name: 'No team' }, none]] : out;
  })() : null;
  // Kyle (Dec 22): hitters and pitchers are never ranked against each other (every Compare duel is hitter vs hitter or
  // pitcher vs pitcher), so the Compare list shows them as two sections, each with its own order and its own Rank button.
  // Edit shows the plain list.
  const grpSecs = id === 'compare' && !edit && l.players.length ? ['hitters', 'pitchers'].filter(g => groups[g].length).map(g => [g, groups[g]]) : null;
  // Press and hold moves a player within its own section (each section is its own table).
  const liftG = (e, g) => {
    if (e.target.closest('.ractions, button:not(.tapfor), input')) return;
    holdLift(e, e.currentTarget.closest('.rtable'), (from, to) => {
      const mine = groups[g].slice(), [pid] = mine.splice(from, 1); mine.splice(to, 0, pid);
      const next = g === 'hitters' ? [...mine, ...groups.pitchers] : [...groups.hitters, ...mine];
      set(S.update(s, x => { S.listById(x, id).players = next; })); return pid;
    });
  };
  // Kyle (Dec 22): each section shows its own stats under its own labels (no "Double tap" cue on this page).
  const colsG = g => { const cg = { ...cmpCols(s, g, adpL, l.players) }; cg.leaders = s.highlight !== false ? leadersOf(l.players, cg) : null; return cg; };
  let kw = 0;                                            // running row number across the Keepers team sections
  const rankOf = (pid, k) => rm[0] === 'overall' ? S.overallRank(s, pid) : rm[0] === 'pos' ? S.boardRank(s, posPick(s, pid), pid) : k + 1;
  return html`<div class=${cx('screen inlist-' + l.id, l.kind === 'prediction' && 'predscreen')}>
    <${Header} title=${back}
      right=${html`${!edit && html`<${LeadBtn} s=${s} set=${set} />`}<${IconBtn} n="filter" label="Filter" active=${lchips.length > 0} onClick=${() => ui.sheet({ type: 'filter' })} />
        ${!BUILTIN_LISTS.has(l.id) && html`<${IconBtn} n="share" label="Share list" onClick=${() => ui.sheet({ type: 'share', title: l.name, ids: l.players, list: l })} />`}
        ${!locked && html`<${TextBtn} onClick=${() => setEdit(!edit)}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`}`}
      sub=${html`<div class="lhead"><${ListBadge} l=${l} /><b onClick=${titleTap}>${l.name}</b>${grpSecs && !edit ? html`<${CmpRank} groups=${groups} go=${(g) => ui.goCompare(g, groups[g], l.name)} />` : html`<span class="cnt">${l.players.length}</span>`}</div>`} />
    <${Presence} show=${lchips.length > 0} render=${m => html`<div class=${cx('chipbar', m)}>
      <button class="chipx" aria-label="Clear filters" onClick=${() => set(S.update(s, x => { x.filters = { ...S.initialState().filters, keepers: s.filters.keepers }; }))}><${Icon} n="x" s=${20} /></button>
      ${lchips.map(([k, t]) => html`<span class="chip">${t}</span>`)}<span class="chip fcount">${fset ? fset.size : 0} of ${l.players.length}</span>
    </div>`} />
    <div class=${cx('scroll body', grpSecs ? 'cmpsplit' : 'rtable', edit && 'editing', locked && 'predlocked')} ref=${tblRef}>
      ${!grpSecs && html`<${ColHead} s=${s} c=${edit ? null : c} onCols=${() => ui.sheet({ type: 'cols', group: 'hitters' })}
        label=${edit ? 'Player' : html`<button class="rmode" onClick=${nextRm} aria-label=${`Showing ${rm[1]}. Tap to switch.`}>${rm[1]}</button>`} />`}
      ${edit && rounds.length > 0 && html`<div class="rstyle"><span>Round names</span><div class="seg" role="group" aria-label="Round names">${ROUND_STYLES.map(x => html`<button class=${cx(rstyle.id === x.id && 'on')} aria-pressed=${rstyle.id === x.id} onClick=${() => setRoundStyle(x.id)}>${x.label}</button>`)}</div></div>`}
      ${l.kind === 'prediction' && !edit && html`<div class=${cx('predbar', locked && 'locked', lockAsk && 'ask')}>
        <span class="predlock"><${Icon} n=${locked ? 'lock' : 'stopwatch'} s=${30} /></span>
        ${locked ? html`<span><b>Locked in</b><small>${lockStamp(l.lockedAt)}</small></span>
          <button class="predshare" onClick=${() => ui.sheet({ type: 'share', title: l.name, ids: l.players, list: l })}><${Icon} n="share" s=${18} />Share</button>`
        : lockAsk ? html`<span><b>Lock it in?</b><small>No edits after this</small></span>
          <button class="predno" onClick=${() => setLockAsk(false)}>Cancel</button><button class="predshare" onClick=${lockIn}>Lock</button>`
        : html`<span><b>${PREDICT_SEASON} prediction</b><small>${l.players.length >= 5 ? 'Lock it in to timestamp it' : `Add ${5 - l.players.length} more, then lock it in`}</small></span>
          <button class="predshare" disabled=${!l.players.length} onClick=${() => setLockAsk(true)}>Lock it in</button>`}
      </div>`}
      ${!l.players.length && html`<div class="empty"><${ListBadge} l=${l} size=${54} /><p>No players yet. Add a few, then rank them here or in Compare.</p></div>`}
      ${grpSecs ? grpSecs.map(([g, all]) => [g, all.filter(fok)]).filter(x => x[1].length).map(([g, ids]) => { const cg = colsG(g); return html`<div class="rtable sub" key=${'cg-' + g} data-grp=${g}>
        <div class="tier cmpsec"><span>${g === 'hitters' ? 'Hitters' : 'Pitchers'}</span></div>
        <${ColHead} s=${s} c=${cg} onCols=${() => ui.sheet({ type: 'cols', group: g })}
          label=${html`<button class="rmode" onClick=${nextRm} aria-label=${`Showing ${rm[1]}. Tap to switch.`}>${rm[1]}</button>`} />
        ${ids.map((pid, k) => html`<${PlayerRow} key=${pid} s=${s} id=${pid} rank=${rkCell(rankOf(pid, k), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && posCycler(s, set, pid))} c=${cg}
          rowRef=${el => { if (el) { el.dataset.k = k; el.dataset.key = pid; el.onpointerdown = e => liftG(e, g); } }}
          onOpen=${x => ui.push({ type: 'player', id: x, seq: ids })} actions=${rowActions(s, set, ui)} />`)}</div>`; })
      : teamSecs ? teamSecs.map(([t, all]) => [t, all, all.filter(fok)]).filter(x => x[2].length).map(([t, all, ids]) => html`<div class="tier kthead" key=${'kt-' + t.id}><span>${t.name}</span>${t.id !== 'none' && html`<button class="kcopen" aria-label=${`See ${t.name} as cards`} onClick=${() => ui.sheet({ type: 'keepcards', team: t, ids: all })}><${KcIcon} /></button>`}</div>
        ${ids.map((pid, k) => html`<${PlayerRow} key=${pid} lazy=${kw++} win=${win} s=${s} id=${pid} rank=${rkCell(rankOf(pid, all.indexOf(pid)), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && !edit && posCycler(s, set, pid))} c=${c}
          onOpen=${x => ui.push({ type: 'player', id: x, seq: teamSecs.flatMap(t => t[1]).filter(fok) })} actions=${rowActions(s, set, ui)} />`)}`)
      : l.players.map((pid, k) => locked && l.kind === 'prediction' && k < 5 ? (k === 0 ? html`<${PredCards} key="predcards" ids=${l.players} ui=${ui} listId=${l.id} />` : null) : html`${l.kind === 'prediction' && k === 5 && html`<div class="tier predcut" key="predcut"><span>Also in the running</span></div>`}${roundsAt(k)}${seamAt(k)}<${PlayerRow} key=${pid} n=${k} lazy=${k} win=${win} s=${s} id=${pid} rank=${edit ? k + 1 : rkCell(rankOf(pid, k), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && !edit && posCycler(s, set, pid))} c=${edit ? null : c}
        rowRef=${el => { if (el) { ro.refs.current[k] = el; if (edit) { delete el.dataset.k; el.onpointerdown = null; } else { el.dataset.k = k; el.dataset.key = pid; el.onpointerdown = fset ? null : lift; } } }} style=${fok(pid) ? ro.styleFor(k) : 'display:none'} dragging=${ro.dragging === k}
        onOpen=${edit ? null : x => ui.push({ type: 'player', id: x, seq: { list: l.id } })} actions=${edit ? null : rowActions(s, set, ui)}
        trailing=${edit && html`<button class="ibtn sm danger" aria-label="Remove" onClick=${e => { e.stopPropagation(); set(S.toggleInList(s, id, [pid], false)); }}><${Icon} n="closec" s=${28} /></button>${ro.handle(k)}`} />${(k + 1) % adEvery(s) === 0 && html`<${AdRow} key=${'ad-' + k} show=${!!s.ads && !edit} ui=${ui} seed=${(k + 1) / adEvery(s)} />`}`)}
      ${!teamSecs && roundsAt(l.players.length)}${!teamSecs && seamAt(-1)}
      ${!locked && !grpSecs && (groups.hitters.length > 1 || groups.pitchers.length > 1) && html`<div class="btnrow">
        <button class="ghost" onClick=${() => { const g = groups.hitters.length > 1 ? 'hitters' : 'pitchers'; ui.goCompare(g, groups[g], l.name); }}><${Icon} n="clist" s=${24} />Rank in Compare</button>
      </div>`}
      <div class="fabspace"></div>
    </div>
    ${stamp && html`<div class=${cx('lockstamp', stamp)} aria-hidden="true"><div><b>LOCKED IN</b><small>${lockStamp(l.lockedAt)}</small></div></div>`}
    <${Presence} show=${!edit && !offer && !locked} render=${m => html`<button class=${cx('fab', m)} aria-label="Add players" onClick=${() => ui.sheet({ type: 'pick', listId: id })}><${Icon} n="plus" s=${28} /></button>`} />
    <${Presence} show=${offer && l.players.length > 1} render=${m => html`<div class=${cx('applybar', m)} role="status">
      <span><b>Apply to your rankings?</b><small>Match this order everywhere</small></span>
      <button class="ab-no" onClick=${() => setOffer(false)}>Not now</button><button class="ab-yes" onClick=${applyOrder}>Apply</button></div>`} />
  </div>`;
}

// Kyle (Dec 21): once a prediction is locked in, its top 5 turn into the share card's look: team-colour blocks,
// predicted finish far left, then photo (Kyle), name/team/position and the player's stats (swipe sideways for all of them).
const PRED_SUF = ['st', 'nd', 'rd', 'th', 'th'];
function PredCards({ ids, ui, listId }) {
  return html`<div class="predcards">${ids.slice(0, 5).map((pid, i) => { const p = BY_ID[pid], g = SPORTS.baseball.groups[p.group];
    return html`<button class=${cx('predcard', i === 0 && 'first')} key=${pid} style=${`--tc:${S.teamColor(p.team)};animation-delay:${i * 60}ms`} onClick=${() => ui.push({ type: 'player', id: pid, seq: { list: listId } })}>
      <span class="pcfin"><b>${i + 1}</b><sup>${PRED_SUF[i]}</sup></span>
      <span class="pcimg"><${Portrait} p=${p} /></span>
      <span class="pcwho"><small>${p.first}</small><b style=${p.last.length > 13 ? 'font-size:16px' : p.last.length > 10 ? 'font-size:19px' : ''}>${p.last}</b><em>${TEAM_NAME[p.team] || p.team} · ${posLabel(p)}</em>
</span>
    </button>`; })}</div>`;
}

const lockStamp = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function NewListSheet({ s, set, ui, onClose, then }) {
  // Kyle (Dec 22): List and Prediction are two separate, equal choices. Each side has its own title, one-tap starts
  // and its own "make your own" form; nothing from one side shows on the other. Switching sides slides.
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('crown');
  const [color, setColor] = useState(LIST_COLORS[0]);
  const [kind, setKind] = useState('list');
  const isP = kind === 'prediction';
  const make = (close, opts) => { const [ns, id] = S.createList(s, opts); set(ns); close(); then ? then(ns, id) : ui.push({ type: 'list', id }); };
  const used = new Set(s.lists.map(l => l.name));
  const listSugg = LIST_TEMPLATES.filter(t => !used.has(t[0]));
  const predSugg = PREDICTIONS.filter(p => p[0] !== 'custom' && !used.has(p[1]));
  const predOpts = (award, title) => ({ name: title, icon: 'trophy', color: '#FABD1B', kind: 'prediction', predict: award, predictTitle: title });
  const submit = close => {
    const n = name.trim(); if (!n) return;
    make(close, isP ? { ...predOpts('custom', n), icon: icon === 'crown' ? 'trophy' : icon, color } : { name: n, icon, color });
  };
  const pick = (k) => { if (k !== kind) { setKind(k); setName(''); setIcon(k === 'prediction' ? 'trophy' : 'crown'); } };
  const row = (o, label, close) => html`<button type="button" class="lrow tpl" key=${label} onClick=${() => make(close, o)}>
    <${ListBadge} l=${o} /><b>${label}</b><${Icon} n="pluso" s=${32} cls="mute" /></button>`;
  const pane = (k, close) => { const p = k === 'prediction', on = kind === k;
    return html`<div class="nlpane" aria-hidden=${!on} inert=${!on}>
      <p class="lkhint">${p ? `Call the ${PREDICT_SEASON} award winners or your top 5. Lock it in, then share your first five as a graphic.` : 'Rank any group of players your way: targets, sleepers, trade ideas.'}</p>
      ${(p ? predSugg.length : listSugg.length) > 0 && html`<h3 class="sect">${p ? 'Quick predictions' : 'Quick lists'}</h3>
        <div class="card sugg">${p ? predSugg.map(([a, t]) => row(predOpts(a, t), t, close)) : listSugg.map(t => row(templateOpts(t), t[0], close))}</div>`}
      <h3 class="sect">${p ? 'Make your own prediction' : 'Make your own list'}</h3>
      <div class="namefield"><span class="nfbadge"><${ListBadge} l=${{ icon: p && icon === 'crown' ? 'trophy' : icon, color, kind: p ? 'prediction' : undefined }} size=${32} /></span>
        <input id=${p ? 'newPredName' : 'newListName'} value=${on ? name : ''} onInput=${e => setName(e.target.value)} placeholder=${p ? 'Name your prediction' : 'Name your list'} aria-label=${p ? 'Prediction name' : 'List name'} /></div>
      <h3 class="sect">Select an avatar</h3>
      <div class="avatars">${AV_ICONS.map(i => html`<button type="button" class=${cx(icon === i && 'on')} aria-label=${i} onClick=${() => setIcon(i)}><${Icon} n=${p && i === 'trophy' ? 'trophygold' : i} s=${30} /></button>`)}</div>
      <div class="swatches">${LIST_COLORS.map(c => html`<button type="button" class=${cx(color === c && 'on')} style=${`--c:${c}`} aria-label="Colour" onClick=${() => setColor(c)}></button>`)}</div>
      <button class="primary wide" disabled=${!on || !name.trim()}>${p ? 'Create Prediction' : 'Create List'}</button>
    </div>`; };
  return html`<${Sheet} title="Create new list" onClose=${onClose}>${close => html`
    <form class="newlist" onSubmit=${e => { e.preventDefault(); submit(close); }}>
      <div class="nlkind" role="group" aria-label="What are you making?">${[['list', 'List', 'list', 'Rank players your way'], ['prediction', 'Prediction', 'trophygold', 'Call the season']].map(([k, l, ic, sub]) => html`
        <button type="button" class=${cx('nlk', kind === k && 'on')} aria-pressed=${kind === k} onClick=${() => pick(k)}><${Icon} n=${ic} s=${28} /><b>${l}</b><small>${sub}</small></button>`)}</div>
      <div class="nlview"><div class="nltrack" style=${`transform:translateX(${isP ? -50 : 0}%)`}>${pane('list', close)}${pane('prediction', close)}</div></div>
    </form>`}
  </${Sheet}>`;
}

// Kyle (Dec 19): instead of "Top available", suggest players like the ones already in the list:
// near them in the overall rank, at the same positions, and with a similar stat profile (power, speed, strikeouts...).
const STYLE_KEYS = {
  hitters: [p => p.s.hr / p.s.g, p => p.s.sb / p.s.g, p => p.s.r / p.s.g, p => p.s.rbi / p.s.g, p => +p.s.avg, p => +p.s.obp, p => +p.s.slg],
  pitchers: [p => +p.s.k9, p => +p.s.bb9, p => +p.s.era, p => +p.s.whip, p => p.s.sv / p.s.g, p => +p.s.ip / p.s.g]
};
let STYLE_Z = null;
function styleVec(p) {
  if (!STYLE_Z) {
    STYLE_Z = {};
    for (const g of Object.keys(STYLE_KEYS)) {
      const ps = PLAYERS.filter(x => x.group === g && !x.prospect);
      STYLE_Z[g] = STYLE_KEYS[g].map(f => { const v = ps.map(f).filter(Number.isFinite), m = v.reduce((a, b) => a + b, 0) / v.length;
        return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1]; });
    }
  }
  if (p.prospect || !STYLE_KEYS[p.group]) return null;
  const v = STYLE_KEYS[p.group].map((f, i) => (f(p) - STYLE_Z[p.group][i][0]) / STYLE_Z[p.group][i][1]);
  return v.every(Number.isFinite) ? v : null;
}
function suggestFor(s, seedIds, pool) {
  const byRank = pool.slice().sort((a, b) => S.overallRank(s, a.id) - S.overallRank(s, b.id));
  const seeds = seedIds.map(id => BY_ID[id]).filter(Boolean);
  if (!seeds.length) return [['Top available', byRank]];
  const N = 6, used = new Set(), take = arr => { const out = []; for (const p of arr) { if (out.length >= N) break; if (!used.has(p.id)) { used.add(p.id); out.push(p); } } return out; };
  const seedRanks = seeds.map(p => S.overallRank(s, p.id));
  const near = take(pool.map(p => [p, Math.min(...seedRanks.map(r => Math.abs(S.overallRank(s, p.id) - r)))]).sort((a, b) => a[1] - b[1]).map(x => x[0]));
  const posN = {}; seeds.forEach(p => p.pos.forEach(x => { posN[x] = (posN[x] || 0) + 1; }));
  const topPos = Object.entries(posN).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  const samePos = take(byRank.filter(p => p.pos.some(x => topPos.includes(x))));
  const cent = {};
  for (const g of Object.keys(STYLE_KEYS)) {
    const vs = seeds.filter(p => p.group === g).map(styleVec).filter(Boolean);
    if (vs.length) cent[g] = vs[0].map((_, i) => vs.reduce((a, v) => a + v[i], 0) / vs.length);
  }
  const dist = p => { const v = styleVec(p), c = cent[p.group]; return v && c ? Math.sqrt(v.reduce((a, x, i) => a + (x - c[i]) ** 2, 0)) : Infinity; };
  const style = take(pool.map(p => [p, dist(p)]).filter(x => x[1] < Infinity).sort((a, b) => a[1] - b[1]).map(x => x[0]));
  const rest = byRank.filter(p => !used.has(p.id));
  // For each style match, name the list player it plays most like.
  const like = p => { const v = styleVec(p); let best = null, bd = Infinity;
    seeds.forEach(q => { const w = q.group === p.group && styleVec(q); if (!w) return; const d = w.reduce((a, x, i) => a + (x - v[i]) ** 2, 0); if (d < bd) { bd = d; best = q; } });
    return best && `Like ${best.first[0]}. ${best.last}`; };
  return [['Near in rank', near], [`Same position · ${topPos.join(', ')}`, samePos], ['Similar style', style, like], ['More players', rest]].filter(x => x[1].length);
}

// Search + multi-select players, then add them to a list.
// Kyle (Dec 21): an AL or NL prediction only takes players from that league (free agents left out for now).
const predLeague = l => l && l.kind === 'prediction' && /^(al|nl)-/.test(l.predict || '') ? l.predict.slice(0, 2).toUpperCase() : null;
const fitsList = (l, id) => { const lg = predLeague(l); return !lg || S.teamLeague(BY_ID[id].team) === lg; };

function PickSheet({ s, set, ui, listId, group, onClose, onDone, cta }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const l = listId ? S.listById(s, listId) : null;
  const pool = PLAYERS.filter(p => (!group || p.group === group) && !(l && l.players.includes(p.id)) && fitsList(l, p.id));
  const res = q ? pool.filter(p => (nm(p) + ' ' + p.team + ' ' + p.pos.join(' ')).toLowerCase().includes(q.toLowerCase())) : pool.slice().sort((a, b) => S.overallRank(s, a.id) - S.overallRank(s, b.id));
  // Kyle (Dec 22): with Hide keepers on, kept players aren't suggested (a typed search still finds them; the Keepers list itself is unchanged)
  const hideK = !s.filters.keepers && !(l && l.id === 'keepers');
  const secs = useMemo(() => q ? null : suggestFor(s, l ? l.players : [], hideK ? pool.filter(p => !S.inList(s, 'keepers', p.id)) : pool), [q, l && l.players.length, hideK]);
  const tog = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  return html`<${Sheet} full title="Add players" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${l ? `Add to ${l.name}` : 'Add players'}</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <label class="search"><${Icon} n="search" s=${32} /><input id="pickSearch" value=${q} onInput=${e => setQ(e.target.value)} placeholder="Search players, teams, positions" aria-label="Search players" />
      ${q && html`<button class="ibtn sm" aria-label="Clear" onClick=${() => setQ('')}><${Icon} n="close" s=${16} /></button>`}</label>
    ${q && html`<h3 class="sect">Results (${res.length})</h3>`}
    <div class="scroll pick">${(q ? [[null, res]] : secs).map(([title, ps, hint]) => html`${title && html`<h3 class="sect">${title}</h3>`}${ps.map(p => html`<button class="srow" key=${p.id} onClick=${() => tog(p.id)}><${Thumb} p=${p} size=${48} /><span class="who"><b>${nm(p)}${S.inList(s, 'keepers', p.id) && html`<i class="pklock" aria-label="Keeper"><${TinyLock} /></i>`}<${Marks} s=${s} id=${p.id} nokeep /></b><${Meta} p=${p} />${hint && html`<small class="likehint">${hint(p)}</small>`}</span>
      <span class="selc"><${Icon} n=${sel.includes(p.id) ? 'selected' : 'ring'} s=${32} /></span></button>`)}`)}</div>
    <button class="primary wide stick" disabled=${!sel.length} onClick=${() => {
      if (l && listId === 'keepers') { close(); setTimeout(() => ui.sheet({ type: 'keeper', ids: sel }), 240); return; }
      if (l) { set(S.toggleInList(s, listId, sel, true)); ui.toast(`(${sel.length}) ${sel.length === 1 ? 'Player' : 'Players'} added to ${l.name}`, 'green'); }
      onDone && onDone(sel); close();
    }}>${cta || 'Add to list'}${sel.length ? ` (${sel.length})` : ''}</button>`}
  </${Sheet}>`;
}

// "Add N selected players" (Figma 5.5.2 / 7.2.2)
// Figma 7.2.2 "find - results_add to list" + 5.5.2 "list - add to list" (Kyle, Dec 19): navy sheet titled
// "Add N selected players", the selected players as a deck of cards (swipe or tap the top card to flip through),
// then the lists. A row adds every selected player; a filled plus means some of them are already in it.
function AddToSheet({ s, set, ui, ids, onClose }) {
  const [cur, setCur] = useState(0);
  const n = ids.length, many = n > 1;
  const go = d => setCur(c => (c + d + n) % n);
  const sw = useRef(null);
  const onTS = e => { const t = e.touches[0]; sw.current = { x: t.clientX, y: t.clientY }; };
  const onTE = e => { const a = sw.current; sw.current = null; if (!a || !many) return; const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); };
  return html`<${Sheet} dark full cls="addto" title="Add to list" onClose=${onClose}>${close => html`
    <div class="athead"><h3>Add <b>${n} selected ${n === 1 ? 'player' : 'players'}</b></h3>
      <button class="atx xclose" aria-label="Close" onClick=${close}><${Icon} n="close" s=${30} /></button></div>
    <div class="deck">
      ${[2, 1].filter(i => i < n).map(i => html`<i class="dk" style=${`--i:${i}`}></i>`)}
      <div class="atcard">
        <div class="atgrab"></div>
        <div class="athero" onTouchStart=${onTS} onTouchEnd=${onTE} onClick=${() => many && go(1)} aria-label=${many ? 'Next selected player' : null}>
          <div class="atstrip" style=${`transform:translateX(${-cur * 100}%)`}>${ids.map(id => { const p = BY_ID[id]; return html`<div class="atp" key=${id}>
            <div class="atrk"><b>${S.overallRank(s, id)}</b><small>OVR</small><b>${S.boardRank(s, p.pos[0], id)}</b><small>${p.pos[0]}</small></div>
            <div class="atinfo"><h4>${nm(p)}</h4><p class="atmeta">${p.team} - ${posLabel(p)}</p>
              <dl><div><dt>Age</dt><dd>${p.age}</dd></div><div><dt>League</dt><dd>${S.teamLeague(p.team)}</dd></div>
                ${p.bats && html`<div><dt>Bats</dt><dd>${p.bats}</dd></div>`}${p.throws && html`<div><dt>Throws</dt><dd>${p.throws}</dd></div>`}</dl></div>
            <div class="atph"><${Portrait} p=${p} /></div></div>`; })}</div>
          ${many && html`<div class="atdots">${ids.map((id, i) => html`<i class=${cx(i === cur && 'on')} key=${id}></i>`)}</div>`}
        </div>
        <div class="atlists">${s.lists.filter(l => !l.lockedAt && ids.some(i => fitsList(l, i))).map(l => { const fit = ids.filter(i => fitsList(l, i)), k = fit.filter(id => l.players.includes(id)).length, all = k === fit.length, plain = PLAIN.has(l.icon === 'compare' ? 'clist' : l.icon);
          return html`<button class=${cx('atrow', !plain && 'custom')} onClick=${() => l.id === 'keepers' && !all ? (close(), setTimeout(() => ui.sheet({ type: 'keeper', ids: ids.filter(i => !l.players.includes(i)) }), 240)) : set(S.toggleInList(s, l.id, fit, !all))}>
            ${plain && html`<${ListBadge} l=${l} />`}<b>${l.name}</b><span class="cnt">${l.players.length}</span>
            <${Icon} n=${all ? 'checkc' : k ? 'plusc' : 'pluso'} s=${32} cls=${all ? 'atok' : k ? 'atsome' : 'mute'} /></button>`; })}</div>
        <div class="atfoot"><button class="atnew" onClick=${() => { close(); setTimeout(() => ui.sheet({ type: 'newlist', then: (ns, id) => { set(S.toggleInList(ns, id, ids, true)); ui.toast(`Added to your new list`, 'green'); } }), 240); }}>Create New List</button></div>
      </div>
    </div>`}
  </${Sheet}>`;
}

// Kyle (Dec 21): Compare and Prediction shares are images in the app's look, sized for Instagram, X and Facebook.
// Compare = two players side by side in team colours; Prediction = 5 stacked players with their predicted finish.
// Vote links live on the Netlify site; the app there calls itself, anywhere else (the artifact, local tests) calls the live site.
const VOTE_API = /netlify\.app$|^localhost$/.test(location.hostname) && location.port !== '8765' ? '' : 'https://fantasy-rank-kings.netlify.app';
const SHARE_TITLES = ['Who would you rather have?', 'Who you got?', 'Who goes first?'];
const sharePhoto = p => [PHOTOS[p.id], p.img ? IMG(p.id) : null, silOf(p)].filter(Boolean);
function ShareSheet({ s, title, ids, poll, list, onClose, ui }) {
  const pred = list && list.kind === 'prediction';
  const graphic = poll || pred;
  const [size, setSize] = useState(() => localStorage.getItem('frk:sharesize') || 'portrait');
  const [ttl, setTtl] = useState(0);
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const cv = useRef(null);
  const sz = SHARE_SIZES.find(x => x.id === size) || SHARE_SIZES[0];
  const qTitle = SHARE_TITLES[ttl];
  useEffect(() => {
    if (!graphic) return;
    let live = true;
    const c = cv.current || (cv.current = document.createElement('canvas'));
    const color = p => S.teamColor(p.team);
    const job = poll ? (() => {
      const a = BY_ID[ids[0]], b = BY_ID[ids[1]];
      const g = a.group === b.group ? SPORTS.baseball.groups[a.group] : null;
      const keys = g ? g.compare.filter(k => k !== 'g') : ['age'];
      const stats = keys.map(k => [statLabel(a.group, k), k, k === 'age' || (g && g.lowerBetter.includes(k))]);
      return drawCompare(c, { a, b, title: qTitle, stats, color, photo: sharePhoto, w: sz.w, h: sz.h });
    })() : drawPrediction(c, { teamName: t => TEAM_NAME[t], players: ids.slice(0, 5).map(id => BY_ID[id]), title: list.predictTitle || list.name, eyebrow: `My ${PREDICT_SEASON} prediction`, locked: list.lockedAt && `Locked in ${new Date(list.lockedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`, color, photo: sharePhoto, w: sz.w, h: sz.h });
    job.then(() => live && setImg(c.toDataURL('image/png'))).catch(() => live && setImg(null));
    return () => { live = false; };
  }, [size, ttl, ids.join(), graphic]);
  const pick = id => { setSize(id); try { localStorage.setItem('frk:sharesize', id); } catch (e) {} };
  const lines = poll
    ? [qTitle, `${nm(BY_ID[ids[0]])} or ${nm(BY_ID[ids[1]])}?`, '', ...ids.slice(0, 2).map(id => { const p = BY_ID[id]; return `${p.last} (${p.team} ${posLabel(p)}): ${keyStats(p).map(([l, v]) => `${v ?? '–'} ${l}`).join(' · ')}`; }), '', 'Made with Fantasy Rank Kings']   // Kyle (Dec 22): stats can ride in the post text
    : pred ? [`My ${PREDICT_SEASON} ${list.predictTitle || list.name} prediction`, ...ids.slice(0, 5).map((id, i) => `${i + 1}. ${nm(BY_ID[id])} (${BY_ID[id].team} · ${posLabel(BY_ID[id])})`), ...(list.lockedAt ? ['', `Locked in ${lockStamp(list.lockedAt)}`] : []), '', 'Made with Fantasy Rank Kings']
    : [`${title} · Fantasy Rank Kings`, ...ids.slice(0, 25).map((id, i) => `${i + 1}. ${nm(BY_ID[id])} (${BY_ID[id].team} · ${posLabel(BY_ID[id])})`)];
  const text = lines.join('\n');
  const copyIt = async () => { try { await navigator.clipboard.writeText(text); ui.toast('Copied. Paste it anywhere.', 'green'); } catch (e) { ui.toast('Copy was blocked. Select the text and copy it.'); } };
  // Kyle (Dec 22): live voting. A vote link opens a public page (netlify/functions) anyone can vote on.
  // That page is public, so its image uses silhouettes, never player photos (ESPN headshots are private use only).
  const [link, setLink] = useState(null);
  useEffect(() => setLink(null), [ttl]);
  const shareLink = async () => {
    if (busy) return; setBusy(true);
    const a = BY_ID[ids[0]], b = BY_ID[ids[1]];
    try {
      let url = link;
      if (!url) {
        const c = document.createElement('canvas');
        const g = a.group === b.group ? SPORTS.baseball.groups[a.group] : null;
        const keys = g ? g.compare.filter(k => k !== 'g') : ['age'];
        const stats = keys.map(k => [statLabel(a.group, k), k, k === 'age' || (g && g.lowerBetter.includes(k))]);
        await drawCompare(c, { a, b, title: qTitle, stats, color: p => S.teamColor(p.team), photo: p => [silOf(p)], w: 1200, h: 675 });
        const who = p => ({ first: p.first, last: p.last, team: p.team, pos: posLabel(p), color: S.teamColor(p.team) });
        const r = await fetch(VOTE_API + '/api/poll', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: qTitle, a: who(a), b: who(b), img: c.toDataURL('image/jpeg', 0.86) }) });
        if (!r.ok) throw new Error('poll');
        url = (await r.json()).url; setLink(url);
      }
      const text = `${qTitle} ${nm(a)} or ${nm(b)}?`;
      try { if (navigator.share) { await navigator.share({ title: text, text, url }); setBusy(false); return; } } catch (e) { if (e && e.name === 'AbortError') { setBusy(false); return; } }
      try { await navigator.clipboard.writeText(url); ui.toast('Vote link copied. Paste it anywhere.', 'green'); } catch (e) { ui.toast(url); }
    } catch (e) { ui.toast('Couldn’t make the vote link. Check your connection and try again.'); }
    setBusy(false);
  };
  const shareImg = async () => {
    if (!cv.current || !img) return;
    setBusy(true);
    const r = await shareCanvas(cv.current, poll ? 'rank-kings-compare' : 'rank-kings-prediction', lines[0]);
    setBusy(false);
    if (r === 'saved') ui.toast('Image saved. Post it from your photos.', 'green');
    if (r === 'failed') ui.toast('Sharing was blocked. Press and hold the image to save it.');
  };
  return html`<${Sheet} dark title="Share" onClose=${onClose}>${close => html`
    <div class="shead"><span></span><b>${poll ? 'Share Compare' : pred ? 'Share prediction' : 'Share your list'}</b><button class="tbtn" onClick=${close}>Done</button></div>
    ${graphic && html`<div class="shimg">
      ${poll && html`<div class="shttl" role="group" aria-label="Question">${SHARE_TITLES.map((t, i) => html`<button class=${cx(ttl === i && 'on')} aria-pressed=${ttl === i} onClick=${() => setTtl(i)}>${t}</button>`)}</div>`}
      <div class="shprev" style=${`--ar:${sz.w}/${sz.h}`}>${img ? html`<img src=${img} alt=${lines.join(' ')} />` : html`<span class="shload">Drawing…</span>`}</div>
      <div class="shsizes" role="group" aria-label="Image size">${SHARE_SIZES.map(x => html`<button class=${cx(size === x.id && 'on')} aria-pressed=${size === x.id} onClick=${() => pick(x.id)}>
        <i style=${`aspect-ratio:${x.w}/${x.h}`}></i><b>${x.label}</b><small>${x.sub}</small></button>`)}</div>
      ${poll && html`<button class="primary wide" disabled=${busy} onClick=${shareLink}><${Icon} n="share" s=${18} />Share a vote link</button>`}
      <button class=${poll ? 'ghost onDark wide' : 'primary wide'} disabled=${!img || busy} onClick=${shareImg}><${Icon} n="share" s=${18} />Share image</button>
      <button class="ghost onDark wide" onClick=${copyIt}><${Icon} n="copy" s=${18} />Copy as text</button>
      <p class="hint">${poll ? 'A vote link opens a page anyone can vote on, with live results. It shows silhouettes instead of player photos.' : 'Press and hold the image to save it to Photos.'}</p>
    </div>`}
    ${!graphic && html`<pre class="sharetext">${text}</pre>
    <button class="primary wide" onClick=${copyIt}><${Icon} n="copy" s=${18} />Copy to share</button>
    <p class="hint">Posting straight to social apps and live polls arrive with accounts.</p>`}`}
  </${Sheet}>`;
}

// ---------------------------------------------------------------- Find

// Kyle (Dec 21): Import a backup file (or pasted backup text). Shows what's in it before replacing this phone's data;
// the data it replaces is kept so "Undo restore" in Profile can bring it back.
function RestoreSheet({ s, set, ui, onClose }) {
  const [txt, setTxt] = useState('');
  const [got, setGot] = useState(null);
  const [err, setErr] = useState('');
  const read = text => { try { setGot(B.parseBackup(text)); setErr(''); } catch (e) { setGot(null); setErr(e.message); } };
  const pick = async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { read(await f.text()); } catch (x) { setErr('That file could not be read.'); } };
  const go = close => {
    if (!got) return;
    B.keepPreRestore();
    const reload = B.restoreExtras(got.extras);
    const st = { ...S.initialState(), ...got.state };
    S.save(st); set(st); ui.toast('Backup restored', 'green'); close();
    if (reload) setTimeout(() => location.reload(), 1200);
  };
  const when = got && got.exportedAt ? new Date(got.exportedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
  return html`<${Sheet} title="Import backup" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Import backup</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <label class="ghost wide bkfile"><${Icon} n="plus" s=${17} />Choose backup file<input id="restoreFile" type="file" accept=".json,application/json,text/plain" onChange=${pick} /></label>
    <textarea id="restoreText" class="restore" value=${txt} onInput=${e => { setTxt(e.target.value); e.target.value.trim() ? read(e.target.value) : (setGot(null), setErr('')); }} placeholder="Or paste a backup here" aria-label="Backup text"></textarea>
    ${err && html`<p class="hint left bkerr" role="alert">${err}</p>`}
    ${got && html`<p class="hint left bkok">${when ? `Backup from ${when}: ` : 'Backup: '}${B.summarize(got.state)}. Importing replaces the rankings and lists on this phone.</p>`}
    <button id="restoreGo" class="primary wide" disabled=${!got} onClick=${() => go(close)}>Import</button>`}
  </${Sheet}>`;
}

// Kyle (Dec 21): league-mates send feedback from Profile. On the live site it goes to Netlify Forms (the hidden
// "feedback" form in index.html; submissions show in Netlify > Forms). Anywhere else, or if that fails, the
// phone's share sheet opens so it can go by text instead.
const FB_KINDS = ['Idea', 'Bug', 'Love it'];
function FeedbackSheet({ s, ui, onClose }) {
  const [kind, setKind] = useState('Idea');
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState(() => (s.name && s.name !== 'Rank King') ? s.name : '');
  const [busy, setBusy] = useState(false);
  const send = async close => {
    const text = msg.trim(); if (!text || busy) return;
    setBusy(true);
    const data = { 'form-name': 'feedback', kind, message: text, name: who.trim(), device: navigator.userAgent.slice(0, 200) };
    try {
      if (!/netlify\.app$/.test(location.hostname)) throw 0;
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
      if (!r.ok) throw 0;
      ui.toast('Thanks! Your feedback was sent.', 'green'); close(); return;
    } catch (e) { }
    const body = `Fantasy Rank Kings feedback (${kind})${who.trim() ? ' from ' + who.trim() : ''}:\n${text}`;
    try { if (navigator.share) { await navigator.share({ text: body }); close(); return; } } catch (e) { setBusy(false); return; }
    try { await navigator.clipboard.writeText(body); ui.toast('Copied. Paste it in your league chat.', 'green'); close(); }
    catch (e) { ui.toast('Could not send. Try again in a bit.', 'red'); setBusy(false); }
  };
  return html`<${Sheet} title="Send feedback" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Send feedback</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <p class="hint left">What should we add, fix or keep? Every note gets read.</p>
    <div class="seg fbseg">${FB_KINDS.map(k => html`<button class=${cx(kind === k && 'on')} onClick=${() => setKind(k)}>${k}</button>`)}</div>
    <textarea id="fbText" class="restore fbtext" value=${msg} onInput=${e => setMsg(e.target.value)} placeholder=${{ Idea: 'I wish it could…', Bug: 'What happened, and where?', 'Love it': 'What do you like most?' }[kind]} aria-label="Your feedback"></textarea>
    <input id="fbName" class="fbname" value=${who} onInput=${e => setWho(e.target.value)} placeholder="Your name (optional)" aria-label="Your name" autocomplete="name" />
    <button class="primary wide" disabled=${!msg.trim() || busy} onClick=${() => send(close)}>${busy ? 'Sending…' : 'Send'}</button>`}
  </${Sheet}>`;
}

// Kyle (Dec 21): Find's stat columns are yours to pick (tap a column name). Up to 3; s.findCols[g] keeps the order you tapped them.
const FIND_MAX = 3;   // a 4th column cuts names short (Kyle: full names on one line)
const FIND_KEYS = (s, g) => { const all = SPORTS.baseball.groups[g].stats.map(x => x[1]), mine = ((s.findCols || {})[g] || []).filter(k => all.includes(k));
  return mine.length ? mine : SPORTS.baseball.groups[g].compare.slice(1, 4); };
function FindColsSheet({ s, set, group: g0, onClose }) {
  const [g, setG] = useState(g0);
  const cur = FIND_KEYS(s, g);
  const tog = k => set(S.update(s, x => { const c = FIND_KEYS(s, g); x.findCols = { ...(x.findCols || {}),
    [g]: c.includes(k) ? (c.length > 1 ? c.filter(y => y !== k) : c) : [k, ...c].slice(0, FIND_MAX) }; }));   // Kyle (Dec 21): the stat you just picked becomes the first column
  return html`<${Sheet} title="Find columns" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Stat columns</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="onestat">
      <div class="seg fcseg">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => setG(x)}>${x === 'hitters' ? 'Hitters' : 'Pitchers'}</button>`)}</div>
      <p class="hint left">Up to ${FIND_MAX}. The stat you pick goes first.</p>
      <div class="ochips">${statKeys(s, g).map(k => { const i = cur.indexOf(k); return html`<button class=${cx('fp', 'och', i >= 0 && 'on')} aria-pressed=${i >= 0} onClick=${() => tog(k)}>${i >= 0 ? html`<i class="ocn">${i + 1}</i>` : ''}${statLabel(g, k)}</button>`; })}</div>
      ${(s.findCols || {})[g] && html`<button class="tbtn fcreset" onClick=${() => set(S.update(s, x => { x.findCols = { ...(x.findCols || {}) }; delete x.findCols[g]; }))}>Reset to default</button>`}
    </div>`}
  </${Sheet}>`;
}
function Find({ s, set, ui }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  // Kyle (Dec 21): Select mode for adding many players at once (Select all, then Add N to a list / a new list).
  const [picking, setPicking] = useState(false);
  // Kyle (Dec 21): one search icon opposite the title opens a full search panel; recent searches live in there.
  // The panel stays mounted off to the right so the field can take focus inside the tap (iOS only raises the keyboard then).
  const [srch, setSrch] = useState(false);
  const qRef = useRef(null), tblRef = useRef(null), win = useRowWindow(tblRef);
  const openS = () => { setSrch(true); document.querySelector('.app')?.classList.add('srchup'); const el = qRef.current; if (el) { el.closest('.fspanel').inert = false; el.focus({ preventScroll: true }); } };
  const closeS = () => { setSrch(false); setTimeout(() => document.querySelector('.app')?.classList.remove('srchup'), ms('slow')); qRef.current && qRef.current.blur(); setTimeout(() => setQ(''), ms('slow')); };
  useEffect(() => { if (srch) document.querySelector('.app')?.classList.add('srchup'); });   // keep the takeover class through App re-renders
  useEffect(() => () => document.querySelector('.app')?.classList.remove('srchup'), []);
  const tog = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  const lines = s.filters.ranges || [];
  const matches = !q && lines.length ? S.applyFilters(s, S.boardIds(s, 'overall')) : null;   // Kyle (Dec 21): a stat line lists every player who fits, in your rank order
  const res = q ? S.applyFilters(s, PLAYERS.map(p => p.id)).filter(id => { const p = BY_ID[id]; return (nm(p) + ' ' + p.team + ' ' + (TEAM_NAME[p.team] || '') + ' ' + p.pos.join(' ')).toLowerCase().includes(q.trim().toLowerCase()); }) : [];   // full team name too, so "pirates" works
  // Kyle (Dec 21): Find's stats scroll sideways like Rankings. A stat line's own stats lead, then your Find columns
  // (menu in the header opens FindColsSheet), then every other stat to scroll to.
  // Kyle (Dec 22): with no stat line on, Find leads with ADP info: the market's ADP and how far your rank sits from it
  // (+ = you have him higher than the market). A stat line keeps its own stats first, as before.
  const adp = useAdp(s), adpLead = !lines.length && adp.meta.id !== 'off';
  VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  const colsOf = ids => {
    const gs = ['hitters', 'pitchers'].filter(g => ids.some(id => BY_ID[id].group === g));
    const keysOf = g => { const mine = lines.filter(r => r.group === g).map(r => r.key);   // Kyle (Dec 21): the stats you picked in a stat line come first, in your order
      return [...new Set([...mine, ...FIND_KEYS(s, g), ...statKeys(s, g)])]; };
    const c = { group: gs.length === 1 ? gs[0] : null, mixed: gs.length > 1, sections: [...(adpLead ? [{ group: 'all', keys: ['adp', 'adpd'] }] : []), ...(gs.length ? gs : ['hitters']).map(g => ({ group: g, keys: keysOf(g) }))] };
    if (adpLead) { c.vk = {}; ids.forEach(id => { const o = adp.rows[id], r = S.overallRank(s, id); c.vk[id] = { adp: o ? o.overall : null, adpd: r ? adpGap(o, r) : null }; }); }
    return c;
  };
  const block = (title, ids, extra) => {
    const c = picking ? null : colsOf(ids), allOn = ids.length > 0 && ids.every(id => sel.includes(id));
    const right = picking && ids.length > 0 && html`<button class="tbtn fsall" onClick=${() => setSel(x => allOn ? x.filter(id => !ids.includes(id)) : [...new Set([...x, ...ids])])}>${allOn ? 'Deselect all' : 'Select all'}</button>`;
    return html`<${ColHead} s=${s} c=${c} label=${title} right=${right} onCols=${() => ui.sheet({ type: 'findcols', group: (c && c.group) || 'hitters' })} />
      ${ids.map((id, i) => [html`<${PlayerRow} key=${id} lazy=${i} win=${win} s=${s} id=${id} rank=${S.overallRank(s, id) || '–'} c=${c}
        onOpen=${x => picking ? tog(x) : ui.push({ type: 'player', id: x, seq: ids })} actions=${picking ? null : rowActions(s, set, ui)}
        trailing=${picking && html`<span class="selc" aria-hidden="true"><${Icon} n=${sel.includes(id) ? 'selected' : 'ring'} s=${32} /></span>`} />`,
        extra && extra(i)])}`;
  };
  const exitPick = () => { setPicking(false); setSel([]); };
  useEffect(() => { const t = document.querySelector('.findt'); if (t) applyV(t, 0); }, [picking]);   // rows show circles in Select mode: open the name column back up
  const showing = matches;
  // Kyle (Dec 21): search rows are just rank, photo and name/team/position. Tap opens the card; the X takes the row away
  // (from Recent for good, from Results until the search changes).
  const [gone, setGone] = useState([]);
  useEffect(() => setGone([]), [q]);
  const shown = res.filter(id => !gone.includes(id));
  const sList = (title, ids, onX) => html`<div class="sshead">${title}</div>
    <div class="slist">${ids.map(id => { const p = BY_ID[id]; return html`<div class="fsrow" key=${id} role="button" tabindex="0" onClick=${e => { if (e.target.closest('.srx')) return; ui.push({ type: 'player', id, seq: ids }); }}>
      <span class="srk">${S.overallRank(s, id) || '–'}</span><${Thumb} p=${p} size=${52} />
      <span class="who"><b>${nm(p)}<${Marks} s=${s} id=${id} /></b><${Meta} p=${p} /></span>
      <button class="srx" aria-label=${`Remove ${nm(p)}`} onClick=${e => { e.stopPropagation(); onX(id); }}><${Icon} n="close" s=${24} /></button></div>`; })}</div>`;
  return html`<div class="screen">
    <${Header} title="Find" right=${html`${!picking && html`<${IconBtn} n="search" label="Search players" onClick=${openS} />`}<${TextBtn} onClick=${() => picking ? exitPick() : setPicking(true)}>${picking ? 'Done' : 'Select'}</${TextBtn}>`} />
    <div class=${cx('scroll body rtable findt', picking && 'editing')} ref=${tblRef}>
      ${html`<div class=${cx('slbar', matches && 'on')}>${matches
        ? html`<span class="sltags">${lines.map(r => html`<em key=${r.group + r.key}>${S.rangeKeyLabel ? S.rangeKeyLabel(r) : r.label} ${S.fmtStat(r.min, r.dec)}–${S.fmtStat(r.max, r.dec)}</em>`)}</span>
            <button class="tbtn" onClick=${() => ui.sheet({ type: 'filter', from: 'find' })}>Edit</button>
            <button class="tbtn" onClick=${() => set(S.update(s, x => { x.filters.ranges = []; }))}>Clear</button>`
        : html`<button class="slstart" onClick=${() => ui.sheet({ type: 'filter', from: 'find' })}><${SlIcon} /><span><b>Find a player with…</b><small>.300+ AVG and 20+ SB</small></span><${Icon} n="chevr" s=${24} cls="mute" /></button>`}</div>`}
      ${showing ? html`${block(`Matches (${matches.length})`, showing)}
          ${!showing.length && (() => { const n = S.applyFilters({ ...s, filters: { ...S.initialState().filters, ranges: lines } }, S.boardIds(s, 'overall')).length;
            return n ? html`<div class="empty"><p>${n} ${n === 1 ? 'player fits' : 'players fit'} this stat line, but your other filters (position, age, league…) hide them.</p>
                <button class="ghost" onClick=${() => set(S.update(s, x => { x.filters = { ...S.initialState().filters, ranges: x.filters.ranges }; }))}>Clear other filters</button></div>`
              : html`<div class="empty"><p>Nobody fits that stat line. Loosen one of the numbers.</p></div>`; })()}`
        : block('Trending', TRENDING, i => i === 2 && html`<${AdRow} key="ad" show=${!!s.ads} ui=${ui} seed=${1} size="s" />`)}
      <div class="fabspace"></div>
    </div>
    <div class=${cx('fspanel', srch && 'on')} aria-hidden=${!srch} inert=${!srch}>
      <div class="fsbar"><label class="search"><${Icon} n="search" s=${24} /><input id="findSearch" ref=${qRef} value=${q} onInput=${e => setQ(e.target.value)} placeholder="Player, team or position" aria-label="Search players" enterkeyhint="search" autocomplete="off" />
        ${q && html`<button class="ibtn sm" aria-label="Clear search" onClick=${() => { setQ(''); qRef.current && qRef.current.focus(); }}><${Icon} n="x" s=${24} /></button>`}</label>
        <button class="tbtn" onClick=${closeS}>Cancel</button></div>
      <div class="scroll body fsres">
        ${srch && (q ? html`${sList(`Results (${shown.length})`, shown, id => setGone(g => [...g, id]))}${!shown.length && html`<div class="empty"><p>No players match “${q}”.</p></div>`}`
          : s.recent.length ? html`${sList('Recent', s.recent.slice(0, 5), id => set(S.update(s, x => { x.recent = x.recent.filter(r => r !== id); })))}
              <div class="frclear"><button class="tbtn" onClick=${() => set(S.update(s, x => { x.recent = []; }))}>Clear recent</button></div>`
          : html`<div class="empty"><p>Search by name, team or position. Players you open show up here.</p></div>`)}
      </div>
    </div>
    ${picking && html`<div class="selbar fsel"><span class="fscount">${sel.length} selected</span>
      <button class="primary" disabled=${!sel.length} onClick=${() => ui.sheet({ type: 'addto', ids: sel })}>Add ${sel.length || ''} to a list</button></div>`}
  </div>`;
}

// ---------------------------------------------------------------- Motion lab
// Kyle: "a controller that will allow me to tweak some of the ease in ease outs to lock it in for our animations".
// Every animation in the app reads these tokens, so a change here is live everywhere.
const CURVES = [['enter', 'Enter', 'Things arriving: sheets, screens, bars, toasts'], ['exit', 'Exit', 'Things leaving: closing, dismissing, going back'], ['move', 'Move', 'Things moving across: stat columns, reordering, toggles']];
// Kyle: pick a speed and a feel separately and try them, instead of dragging curve handles.
const SPEEDS = [['Very quick', { fast: 100, base: 180, slow: 280 }], ['Quick', { fast: 130, base: 240, slow: 360 }], ['Standard', { fast: 160, base: 300, slow: 460 }],
  ['Relaxed', { fast: 200, base: 380, slow: 560 }], ['Slow', { fast: 260, base: 500, slow: 740 }]];
const FEELS = [...Object.entries(MOTION_PRESETS).map(([n, v]) => [n === 'Standard' ? 'Smooth' : n, { enter: v.enter, exit: v.exit, move: v.move }]),
  ['Linear', { enter: [0, 0, 1, 1], exit: [0, 0, 1, 1], move: [0, 0, 1, 1] }]];
const DURS = [['fast', 'Fast', 'Buttons, toggles, rows settling'], ['base', 'Base', 'Sheets, bars, screens, toasts'], ['slow', 'Slow', 'Compare cards, results']];

function CurvePad({ k, value, onChange }) {
  const W = 132, H = 132, P = 14, Y0 = -0.6, Y1 = 1.6;     // y can overshoot for bouncy curves
  const X = x => P + x * (W - 2 * P), Y = y => P + (Y1 - y) / (Y1 - Y0) * (H - 2 * P);
  const [x1, y1, x2, y2] = value, f = bezier(value);
  const pts = Array.from({ length: 41 }, (_, i) => `${X(i / 40).toFixed(1)},${Y(f(i / 40)).toFixed(1)}`).join(' ');
  const drag = idx => e => {
    e.preventDefault(); const svg = e.currentTarget.ownerSVGElement; svg.setPointerCapture?.(e.pointerId);
    const mv = ev => {
      const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) / r.width * W, sy = (ev.clientY - r.top) / r.height * H;
      const nx = Math.min(1, Math.max(0, (sx - P) / (W - 2 * P))), ny = Math.min(Y1, Math.max(Y0, Y1 - (sy - P) / (H - 2 * P) * (Y1 - Y0)));
      const v = [...value]; v[idx * 2] = +nx.toFixed(2); v[idx * 2 + 1] = +ny.toFixed(2); value = v; onChange(v);
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  return html`<svg class="cpad" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`${k} curve`}>
    <rect x=${X(0)} y=${Y(1)} width=${X(1) - X(0)} height=${Y(0) - Y(1)} class="cbox" />
    <line x1=${X(0)} y1=${Y(0)} x2=${X(x1)} y2=${Y(y1)} class="carm" /><line x1=${X(1)} y1=${Y(1)} x2=${X(x2)} y2=${Y(y2)} class="carm" />
    <polyline points=${pts} class="cline" />
    <circle cx=${X(x1)} cy=${Y(y1)} r="9" class="chand" onPointerDown=${drag(0)} /><circle cx=${X(x2)} cy=${Y(y2)} r="9" class="chand b" onPointerDown=${drag(1)} />
  </svg>`;
}

function MotionLab({ ui }) {
  const m = useMotion();
  const card = useRef(null), dot = useRef(null);
  const [loop, setLoop] = useState(false);
  const play = which => {
    const el = card.current, d = dot.current; if (!el) return;
    const mm = motion();
    if (which === 'enter') el.animate([{ transform: 'translateY(115%)' }, { transform: 'none' }], { duration: mm.base, easing: cb(mm.enter), fill: 'both' });
    if (which === 'exit') el.animate([{ transform: 'none' }, { transform: 'translateY(115%)' }], { duration: mm.base, easing: cb(mm.exit), fill: 'both' });
    if (which === 'move' && d) d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(calc(var(--track) - 100%))' }], { duration: mm.slow, easing: cb(mm.move), fill: 'both', direction: d._fwd ? 'reverse' : 'normal' }), d._fwd = !d._fwd;
  };
  useEffect(() => {
    if (!loop) return;
    let i = 0; const seq = ['enter', 'move', 'exit'];
    const tick = () => { play(seq[i++ % 3]); t = setTimeout(tick, Math.max(motion().base, motion().slow) + 500); };
    let t = setTimeout(tick, 50); return () => clearTimeout(t);
  }, [loop]);
  const copy = async () => {
    const txt = `Fantasy Rank Kings motion tokens\nfast ${m.fast}ms · base ${m.base}ms · slow ${m.slow}ms\nenter ${cb(m.enter)}\nexit ${cb(m.exit)}\nmove ${cb(m.move)}\n${JSON.stringify({ fast: m.fast, base: m.base, slow: m.slow, enter: m.enter, exit: m.exit, move: m.move })}`;
    try { await navigator.clipboard.writeText(txt); ui.toast('Motion values copied. Paste them to me to lock them in.', 'green'); } catch (e) { ui.toast('Copy was blocked on this device.'); }
  };
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Motion</b><span style="width:32px"></span></div>
    <div class="mstage">
      <div class="mcard" ref=${card}><span class="rk">1</span><span class="mthumb"></span><span class="who"><b>Preview card</b><small class="meta">Enter · Exit</small></span></div>
      <div class="mtrack"><i ref=${dot}></i></div>
    </div>
    <div class="mplay">${['enter', 'exit', 'move'].map(k => html`<button onClick=${() => play(k)}>${k[0].toUpperCase() + k.slice(1)}</button>`)}
      <button class=${cx(loop && 'on')} onClick=${() => setLoop(!loop)}>${loop ? 'Stop' : 'Loop'}</button></div>
    <div class="scroll body mlab">
      <h3 class="sect">Speed</h3>
      <div class="chips">${SPEEDS.map(([n, v]) => html`<button class=${cx(v.base === m.base && v.fast === m.fast && v.slow === m.slow && 'on')} onClick=${() => { setMotion(v); play('enter'); }}>${n}</button>`)}</div>
      <h3 class="sect">Feel</h3>
      <div class="chips">${FEELS.map(([n, v]) => html`<button class=${cx(['enter', 'exit', 'move'].every(k => v[k].join() === m[k].join()) && 'on')} onClick=${() => { setMotion(v); play('enter'); }}>${n}</button>`)}</div>
      <p class="hint left">Tap a speed and a feel to mix them; the preview plays each time. Then try it on a real sheet.</p>
      <div class="btnrow"><button class="ghost" onClick=${() => ui.sheet({ type: 'boards' })}><${Icon} n="play" s=${17} />Try on a sheet</button></div>
      <h3 class="sect">Fine tune</h3>
      <h3 class="sect sub">Durations</h3>
      <div class="card mcardlist">${DURS.map(([k, l, d]) => html`<label class="mrow"><span><b>${l}</b><small>${d}</small></span>
        <input type="range" min="60" max="900" step="10" value=${m[k]} aria-label=${`${l} duration`} onInput=${e => setMotion({ [k]: +e.target.value })} /><output>${m[k]}ms</output></label>`)}</div>
      <h3 class="sect">Curves</h3>
      <p class="hint left">Drag the two dots to shape each curve. The line is the motion over time: steep means fast, flat means slow.</p>
      ${CURVES.map(([k, l, d]) => html`<div class="card mcurve">
        <${CurvePad} k=${k} value=${m[k]} onChange=${v => setMotion({ [k]: v })} />
        <div class="minfo"><b>${l}</b><small>${d}</small><code>${cb(m[k])}</code>
          <button class="ghost sm" onClick=${() => play(k)}>Try it</button></div>
      </div>`)}
      <div class="btnrow"><button class="ghost" onClick=${copy}><${Icon} n="copy" s=${17} />Copy values</button>
        <button class="ghost" onClick=${() => { resetMotion(); ui.toast('Motion reset to the defaults'); }}><${Icon} n="undo" s=${17} />Reset</button></div>
      <p class="foot">Saved on this device and used by every animation in the app right away.</p>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- Profile

// ---------------------------------------------------------------- Keeper teams (Kyle, Dec 19)
// Adding a keeper asks which team keeps him, and in which kind of slot: 6 regular, 2 NA per team.
const slotTxt = c => `${c.reg}/${S.KEEP_LIMIT.reg} · NA ${c.na}/${S.KEEP_LIMIT.na}`;
// Kyle (Dec 22): the cards button on a Keepers team header (it replaced the 6/6 count) opens that team as cards in clear
// cases. The cards live in js/keepercards.js + css/keepercards.css, loaded the first time; this hands them the live team.
const KcIcon = () => html`<svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><rect x="8" y="4" width="12" height="17" rx="2.5" /><path d="M5 8v12.5A3.5 3.5 0 0 0 8.5 24H17M23 8v9M11.5 16.5h5" /></svg>`;
function KeeperCards({ s, ui, team, ids, onClose }) {
  const ref = useRef(null), ics = useRef(null);
  useEffect(() => {
    let stop = null, gone = false; const back = document.activeElement;
    const card = id => { const p = BY_ID[id], g = SPORTS.baseball.groups[p.group], ord = CARD_STAT_ORDER[p.group] || [];
      const keys = [...ord.map(k => g.stats.find(x => x[1] === k)).filter(Boolean), ...g.stats.filter(x => !ord.includes(x[1]) && x[1] !== 'age')];
      return { first: p.first, last: p.last, team: p.team, club: TEAM_NAME[p.team] || p.team, color: S.teamColor(p.team), pos: p.pos, age: p.age, rank: S.overallRank(s, id), na: !!s.keeperOf?.[id]?.na,
        src: PHOTOS[id] || (p.img ? IMG(id) : silOf(p)), stats: parseFloat(p.s.g) >= 0 ? keys.map(([l, k]) => [l, p.s[k] ?? '–']) : null }; };
    const cards = ids.map(card), svg = [...ics.current.children].map(x => x.outerHTML);
    import('./keepercards.js').then(m => m.mountKeeperCards(ref.current, {
      team: { name: team.name, season: PREDICT_SEASON, limit: S.KEEP_LIMIT, players: [...cards.filter(c => !c.na), ...cards.filter(c => c.na)] },
      icons: { crown: svg[0], close: svg[1], left: svg[2], right: svg[3] }, done: onClose
    })).then(f => { gone ? f() : stop = f; }).catch(() => { if (!gone) { onClose(); ui.toast('The cards could not load. Try again.'); } });
    return () => { gone = true; stop && stop(); back && back.isConnected && back.focus({ preventScroll: true }); };
  }, []);
  return html`<div style="position:absolute;inset:0"><span hidden ref=${ics}><${Icon} n="crown" /><${Icon} n="close" s=${30} /><${Icon} n="chevl" /><${Icon} n="chevr" /></span><div class="kcards" ref=${ref}></div></div>`;
}

function KeeperSheet({ s, set, ui, ids, onClose }) {
  const cur = ids.length === 1 ? s.keeperOf?.[ids[0]] : null;
  const kept = ids.length === 1 && S.inList(s, 'keepers', ids[0]);
  const [na, setNa] = useState(!!cur?.na);
  const [name, setName] = useState('');
  const teams = s.keeperTeams || [];
  const who = ids.length === 1 ? BY_ID[ids[0]].last : `${ids.length} players`;
  const pick = (t, close) => {
    set(S.assignKeepers(s, ids, t.id, na));
    ui.toast(`${who} kept by ${t.name}${na ? ' (NA)' : ''}`, 'green'); close();
  };
  const add = () => { const n = name.trim(); if (!n) return; set(S.addKeeperTeam(s, n)[0]); setName(''); };
  return html`<${Sheet} title="Keeper team" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${kept ? 'Keeper team' : `Keep ${who}`}</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <p class="hint left">Which team keeps ${ids.length === 1 ? nm(BY_ID[ids[0]]) : 'these players'}? Each team keeps ${S.KEEP_LIMIT.reg} regular and ${S.KEEP_LIMIT.na} NA.</p>
    <div class="seg in">${[[false, 'Regular'], [true, 'NA']].map(([v, l]) => html`<button class=${cx(na === v && 'on')} onClick=${() => setNa(v)}>${l}</button>`)}</div>
    <div class="card flush ktlist">${teams.map(t => {
      const room = S.teamRoom(s, t.id, na, ids), here = cur && cur.team === t.id && !!cur.na === na && kept;
      return html`<button class="lrow" key=${t.id} disabled=${room < ids.length && !here} onClick=${() => pick(t, close)}>
        <b>${t.name}${t.mine && html`<i class="mine">You</i>`}</b><span class="cnt">${room < ids.length && !here ? `${na ? 'NA' : 'Regular'} full` : slotTxt(S.teamCounts(s, t.id))}</span>
        ${here ? html`<${Icon} n="checkc" s=${28} />` : html`<${Icon} n="pluso" s=${28} cls="mute" />`}</button>`; })}
      <form class="ktadd" onSubmit=${e => { e.preventDefault(); add(); }}><input id="keepTeamName" value=${name} onInput=${e => setName(e.target.value)} placeholder="Add a team" aria-label="New team name" />
        <button class="tbtn" type="submit" disabled=${!name.trim()}>Add</button></form></div>
    <div class="btnrow"><button class="ghost" onClick=${() => { close(); setTimeout(() => ui.push({ type: 'keepteams', k: 'keepteams' }), 240); }}>Manage teams</button>
      ${kept && html`<button class="ghost danger" onClick=${() => { set(S.toggleInList(s, 'keepers', ids, false)); ui.toast(`${who} removed from Keepers`); close(); }}>Not a keeper</button>`}</div>`}
  </${Sheet}>`;
}

// Kyle (Dec 20): one Profile link opens everything for previewing the app's flows: account, onboarding, tips, ads.
function Previews({ s, set, ui }) {
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>App previews</b><span style="width:32px"></span></div>
    <div class="scroll body">
      <p class="hint left">Try the flows a new player would see. Rankings you’ve already changed are never touched.</p>
      <h3 class="sect">Account</h3>
      <${AccountRows} ui=${ui} />
      <h3 class="sect">Getting started</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.onboard()}>
        <span class="lbadge" style="--lc:var(--sport-dark);--sz:28px"><${Icon} n="play" s=${17} /></span><b>Replay onboarding</b><span class="cnt">New user tour</span><${Icon} n="chevr" s=${24} cls="mute" /></button>
        ${TIPS.map(([id, l, d, ic]) => html`<button class="lrow" key=${id} onClick=${() => ui.tip(id)}>
          <span class="lbadge" style="--lc:var(--sport);--sz:28px"><${Icon} n=${ic} s=${17} /></span><b>${l} tips</b><${Icon} n="chevr" s=${24} cls="mute" /></button>`)}</div>
      <h3 class="sect">Ads preview</h3>
      <div class="card flush"><div class="adpref"><span><b>Show sample ads</b><small>Your Figma ads, to preview an ad-supported version</small></span>
        <button role="switch" aria-checked=${!!s.ads} aria-label="Show sample ads" class=${cx('switch', s.ads && 'on')} onClick=${() => set(S.update(s, x => { x.ads = !s.ads; if (x.ads) x.premium = false; }))}><i></i></button></div></div>
      <h3 class="sect">Premium preview</h3>
      <div class="card flush"><div class="adpref"><span><b>Preview as Premium</b><small>No ads, and the extra stats page unlocks. A preview only: nothing is charged.</small></span>
        <button role="switch" aria-checked=${!!s.premium} aria-label="Preview as Premium" class=${cx('switch', s.premium && 'on')} onClick=${() => { const on = !s.premium; set(S.update(s, x => { x.premium = on; if (on) x.ads = false; })); ui.toast(on ? 'Previewing Premium: ads off, extra stats unlocked' : 'Back to the free version'); }}><i></i></button></div></div>
      <h3 class="sect">Motion</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.push({ type: 'motion', k: 'motion' })}>
        <span class="lbadge" style="--lc:#111B30;--sz:28px"><${Icon} n="sparkle" s=${17} /></span><b>Motion controller</b><span class="cnt">Ease and timing</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
    </div>
  </div>`;
}

// Kyle (Dec 21): choose each club's colour (behind players in Compare, the player card and photos) from three options.
function TeamColors({ s, set, ui }) {
  const picks = s.teamColors || {};
  const pick = (t, i) => set(S.update(s, x => { x.teamColors = { ...(x.teamColors || {}), [t]: i }; }));
  const all = f => set(S.update(s, x => { x.teamColors = f; }));
  const teams = Object.keys(TEAM_COLORS).sort((a, b) => TEAM_NAME[a].localeCompare(TEAM_NAME[b]));
  const faceOf = useMemo(() => { const m = {}; for (const p of PLAYERS) if (p.img && !m[p.team]) m[p.team] = p; for (const p of PLAYERS) if (!m[p.team]) m[p.team] = p; return m; }, []);   // each club's first player with a headshot
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Team colours</b><span style="width:32px"></span></div>
    <div class="scroll body">
      <p class="hint left">Each club's colour sits behind its players in Compare, on the player card and behind photos. Each example shows one of the club's players. Tap the one you like. The gold dot marks the one I would choose.</p>
      <div class="btnrow"><button class="ghost" onClick=${() => { all(Object.fromEntries(teams.map(t => [t, TEAM_COLORS[t][3]]))); ui.toast('Using my picks for every team', 'green'); }}>Use my picks</button>
        <button class="ghost" onClick=${() => { all({}); ui.toast('Back to your default team colours'); }}><${Icon} n="undo" s=${17} />Reset</button></div>
      <button class="ghost wide tccopy" onClick=${async () => { const txt = 'Team colours: ' + teams.map(t => `${t} ${TEAM_COLORS[t][picks[t] ?? TEAM_COLORS[t][4]][0]}`).join(', ');
        try { await navigator.clipboard.writeText(txt); ui.toast('Copied. Paste it to Claude to make these the defaults.', 'green'); } catch (e) { ui.toast('Copy was blocked on this device.'); } }}><${Icon} n="copy" s=${17} />Copy my picks</button>
      <div class="tclist">${teams.map(t => { const o = TEAM_COLORS[t], cur = picks[t] ?? o[4], face = faceOf[t];
        return html`<div class="tcteam" key=${t}>
          <div class="tchead"><b>${TEAM_NAME[t]}</b>${face && html`<small>${face.first[0]}. ${face.last}</small>`}</div>
          <div class="tcgrid">${[0, 1, 2].map(i => html`<button class=${cx('tctile', cur === i && 'on')} style=${`--tc:${o[i][1]}`} aria-pressed=${cur === i}
              aria-label=${`${TEAM_NAME[t]}: ${o[i][0]}${o[3] === i ? ' (my pick)' : ''}`} onClick=${() => pick(t, i)}>
            ${face && html`<${Portrait} p=${face} />`}<span class="tcname">${o[i][0]}</span>${o[3] === i && html`<i class="tcmine"></i>`}</button>`)}</div>
        </div>`; })}</div>
    </div>
  </div>`;
}

function KeeperTeams({ s, set, ui }) {
  const [name, setName] = useState('');
  const teams = s.keeperTeams || [];
  const add = () => { const n = name.trim(); if (!n) return; set(S.addKeeperTeam(s, n)[0]); setName(''); };
  const del = t => { const n = S.teamKeepers(s, t.id).length;
    ui.confirm({ text: `Remove “${t.name}”?${n ? ` Its ${n} keeper${n === 1 ? '' : 's'} go back to the open pool.` : ''}`, action: 'Remove team', danger: true, onYes: () => { set(S.removeKeeperTeam(s, t.id)); ui.toast(`${t.name} removed`); } }); };
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Keeper teams</b><span style="width:32px"></span></div>
    <div class="scroll body">
      <p class="hint left">${LEAGUE.name}: ${LEAGUE.asOf}, not final declarations. Each team keeps ${S.KEEP_LIMIT.reg + S.KEEP_LIMIT.na}: ${S.KEEP_LIMIT.reg} regular and ${S.KEEP_LIMIT.na} NA. Tap a name to rename it.</p>
      ${teams.map(t => { const ks = S.teamKeepers(s, t.id), c = S.teamCounts(s, t.id);
        const kseq = teams.flatMap(x => S.teamKeepers(s, x.id));   // Kyle (Dec 22): full card view with peeks, as in the rankings
        return html`<div class="kteam" key=${t.id}>
          <div class="kthead"><input class="ktname" value=${t.name} aria-label="Team name" onChange=${e => { const v = e.target.value.trim(); if (v) set(S.renameKeeperTeam(s, t.id, v)); else e.target.value = t.name; }} />
            ${t.mine && html`<i class="mine">You</i>`}<span class=${cx('ktcnt', c.reg >= S.KEEP_LIMIT.reg && c.na >= S.KEEP_LIMIT.na && 'full')}>${slotTxt(c)}</span>
            <button class="ibtn sm danger" aria-label=${'Remove ' + t.name} onClick=${() => del(t)}><${Icon} n="trash" s=${22} /></button></div>
          ${ks.length ? ks.map(pid => { const p = BY_ID[pid], na = s.keeperOf[pid]?.na;
            return html`<div class="ktrow" key=${pid}><button class="ktp" onClick=${() => ui.push({ type: 'player', id: pid, seq: kseq })}><b>${nm(p)}</b><small>${p.team} · ${posLabel(p)}</small></button>
              <button class=${cx('ktslot', na && 'na')} aria-label=${na ? 'Move to a regular slot' : 'Move to an NA slot'} onClick=${() => {
                if (S.teamRoom(s, t.id, !na, [pid]) < 1) { ui.toast(`${t.name} has no open ${na ? 'regular' : 'NA'} slot`); return; }
                set(S.assignKeepers(s, [pid], t.id, !na)); }}>${na ? 'NA' : 'REG'}</button></div>`; })
            : html`<p class="ktempty">No keepers yet. Add one from a player card.</p>`}
        </div>`; })}
      <form class="ktadd solo" onSubmit=${e => { e.preventDefault(); add(); }}><input id="addTeamName" value=${name} onInput=${e => setName(e.target.value)} placeholder="Add a team" aria-label="New team name" />
        <button class="primary" type="submit" disabled=${!name.trim()}>Add team</button></form>
    </div>
  </div>`;
}

function AccountRows({ ui }) {   // mock account (js/account.js): no backend, lives on this phone
  const a = getAccount();
  if (!a) return html`<div class="card flush"><button class="lrow" onClick=${() => ui.account('create')}>
      <span class="lbadge" style="--lc:var(--sport-dark);--sz:28px"><${Icon} n="crown" s=${17} /></span><b>Create account</b><${Icon} n="chevr" s=${24} cls="mute" /></button>
    <button class="lrow" onClick=${() => ui.account('login')}>
      <span class="lbadge" style="--lc:#020B1F;--sz:28px"><${Icon} n="lock" s=${17} /></span><b>Log in</b><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`;
  return html`<div class="card flush"><div class="lrow"><span class="lbadge" style="--lc:var(--sport-dark);--sz:28px"><${Icon} n="crown" s=${17} /></span><b>${a.username}</b><span class="cnt">${a.email || `via ${a.via}`}</span></div>
    <button class="lrow" onClick=${() => { signOut(); ui.toast('Signed out. Your board stays on this phone.'); }}>
      <span class="lbadge" style="--lc:#6B767A;--sz:28px"><${Icon} n="undo" s=${17} /></span><b>Sign out</b><span class="cnt">Preview only</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`;
}

function Profile({ s, set, ui }) {
  const sp = s.sport;
  return html`<div class="screen">
    <${Header} title="Profile" />
    <div class="scroll body">
      <div class="me">
        <span class="avatar"><${Icon} n="crown" s=${30} /></span>
        <div><input id="displayName" class="mename" value=${s.name} aria-label="Display name" onChange=${e => set(S.update(s, x => { x.name = e.target.value || 'Rank King'; }))} />
          <small>${s.rankedCount ? `${s.rankedCount} Compare ${s.rankedCount === 1 ? 'session' : 'sessions'} finished` : 'Finish a Compare session to earn your crown'}</small></div>
      </div>
      <h3 class="sect">Sport</h3>
      <div class="card flush">${Object.values(SPORTS).map(x => html`<button class="lrow" onClick=${() => x.live ? null : ui.toast(`${x.name} is on the roadmap.`)}>
        <span class="lbadge" style=${`--lc:${x.live ? '#2172D1' : '#8F9DA3'};--sz:28px`}><${Icon} n=${{ baseball: 'ball', football: 'football', basketball: 'basketball', hockey: 'hockey' }[x.id]} s=${17} /></span>
        <b>${x.name}</b><span class="cnt">${x.live ? (sp === x.id ? 'Active' : '') : 'Coming soon'}</span>${sp === x.id && html`<${Icon} n="check" s=${18} w=${2.6} cls="blue" />`}</button>`)}</div>
      <h3 class="sect">League format</h3>
      <div class="seg">${['Roto', 'H2H Categories', 'Points', 'Auction'].map(f => html`<button class=${cx(s.format === f && 'on')} onClick=${() => set(S.update(s, x => { x.format = f; }))}>${f === 'H2H Categories' ? 'H2H' : f}</button>`)}</div>
      <h3 class="sect">Appearance</h3>
      <div class="seg">${[['auto', 'Auto', 'auto'], ['day', 'Day', 'sun'], ['night', 'Night', 'moon'], ['board', 'Board', 'ball']].map(([k, l, i]) => html`<button class=${cx(s.theme === k && 'on')} onClick=${() => set(S.update(s, x => { x.theme = k; }))}><${Icon} n=${i} s=${16} />${l}</button>`)}</div>
      <h3 class="sect">Player cards</h3>
      <div class="seg">${[['team', 'Team colour'], ['white', 'White']].map(([k, l]) => html`<button class=${cx((s.cardStyle || 'team') === k && 'on')} onClick=${() => set(S.update(s, x => { x.cardStyle = k; }))}>${l}</button>`)}</div>
      <h3 class="sect">League</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.push({ type: 'keepteams', k: 'keepteams' })}>
        <span class="lbadge" style="--lc:#6B767A;--sz:28px"><${Icon} n="lock" s=${17} /></span><b>Keeper teams</b><span class="cnt">${(s.keeperTeams || []).length} ${(s.keeperTeams || []).length === 1 ? 'team' : 'teams'}</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <div class="card flush tcentry"><button class="lrow" onClick=${() => ui.push({ type: 'teamcolors', k: 'teamcolors' })}>
        <span class="lbadge" style="--lc:#A71930;--sz:28px"><${Icon} n="sparkle" s=${17} /></span><b>Team colours</b><span class="cnt">${Object.keys(s.teamColors || {}).length ? 'Your picks' : 'Club colours'}</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <h3 class="sect">Feedback</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.sheet({ type: 'feedback' })}>
        <span class="lbadge" style="--lc:#31A906;--sz:28px"><${Icon} n="sparkle" s=${17} /></span><b>Send feedback</b><span class="cnt">Ideas, bugs, likes</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <h3 class="sect">App previews</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.push({ type: 'previews', k: 'previews' })}>
        <span class="lbadge" style="--lc:var(--sport-dark);--sz:28px"><${Icon} n="play" s=${17} /></span><b>Preview the app</b><span class="cnt">Sign-up, tips, ads</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <h3 class="sect">Data sources</h3>
      <p class="hint left">Player news and ADP each come through their own source, so a licensed feed can replace the samples without changing anything else.</p>
      <div class="dsrc"><b>Player news</b><div class="seg">${NEWS_CHOICES.map(([k, l]) => html`<button class=${cx((s.newsSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.newsSource = k; }))}>${l}</button>`)}</div>
        <small>${{ sample: 'Labelled sample updates plus links you save on player cards.', links: 'Only links you save on player cards.', off: 'The News tab is turned off.' }[s.newsSource || 'sample']}</small></div>
      <div class="dsrc"><b>Expert ranks</b><div class="seg">${EXPERT_CHOICES.map(([k, l]) => html`<button class=${cx((s.expertSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.expertSource = k; }))}>${l}</button>`)}</div>
        <small>${(s.expertSource || 'sample') === 'off' ? 'Only the published Pouliot board shows.' : 'A made-up panel of sample analysts, plus the real Pouliot board.'}</small></div>
      <div class="dsrc"><b>ADP</b><div class="seg">${ADP_CHOICES.map(([k, l]) => html`<button class=${cx((s.adpSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.adpSource = k; }))}>${l}</button>`)}</div>
        <small>${(s.adpSource || 'sample') === 'off' ? 'ADP is hidden on player cards and Rankings.' : 'Made-up sample numbers, not real drafts. Yahoo, FantasyPros or NFBC can plug in once licensed.'}</small></div>
      <h3 class="sect">Data</h3>
      <div class="card note"><p><b>2026 stats</b> from ${SOURCES.stats}. <b>Past seasons</b> through 2025 from the <a href="https://sabr.org/lahman-database/" target="_blank" rel="noopener">SABR Lahman Baseball Database</a>, shared under <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>, combined with ESPN for quality starts, holds and 2026. Best 3 years is the three seasons in a row with the most fantasy points (ESPN standard scoring), shown as a yearly average. Career bests in rate stats need 300 plate appearances, 100 innings, or 40 in relief, and less in the short 2020 season. <b>Starting order</b> from ${SOURCES.ranks}. Player photos are placeholders until licensed headshots are in place; a live data feed comes next.</p></div>
      <h3 class="sect">Backup</h3>
      <p class="hint left">Rankings, lists and predictions live only on this phone. Export a backup file now and then (Save to Files), and import it to move to a new phone or after clearing Safari.</p>
      <div class="btnrow"><button id="exportBackup" class="ghost" onClick=${async () => { try { const r = await B.exportBackup(s); if (r !== 'cancelled') ui.toast(r === 'shared' ? 'Backup ready' : 'Backup saved to Downloads', 'green'); } catch (e) { try { await navigator.clipboard.writeText(JSON.stringify(B.buildBackup(s))); ui.toast('Backup copied. Paste it into Notes to keep it.', 'green'); } catch (x) { ui.toast('Export was blocked on this device.', 'red'); } } }}><${Icon} n="share" s=${17} />Export backup</button>
        <button id="importBackup" class="ghost" onClick=${() => ui.sheet({ type: 'restore' })}><${Icon} n="undo" s=${17} />Import</button></div>
      ${B.preRestore() && html`<button class="ghost wide" onClick=${() => ui.confirm({ text: 'Go back to the data you had before the last import?', action: 'Undo import', onYes: () => { const p = B.preRestore(); if (p) { set({ ...S.initialState(), ...p }); localStorage.removeItem(B.PRE_RESTORE_KEY); ui.toast('Import undone', 'green'); } } })}>Undo last import</button>`}
      <button class="ghost wide danger" onClick=${() => ui.confirm({ text: 'Reset every ranking, list and tier back to the starting board?', action: 'Reset app', danger: true, onYes: () => { set(S.initialState()); ui.toast('Back to the starting board'); } })}>Reset app data</button>
      <p class="foot">Fantasy Rank Kings · So long spreadsheets.</p>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- Compare landing

// Kyle: press and hold a player in Compare and it lifts; throw it into the trash circle to take it off the list.
// The circle rises from the bottom while a player is held and grows red when the player is over it. A flick
// toward it counts too. Anywhere else, the player settles back into its row.
function holdThrow(e, screen, onTrash, setTrash) {
  if (e.button > 0 || TIERDRAG.on) return;
  const el = e.currentTarget;
  const st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, vx: 0, vy: 0, hot: false };
  let fly = null;                                         // Kyle: the held card rides above everything, the trash circle included
  const block = ev => { if (st.on && ev.cancelable) ev.preventDefault(); };
  const bin = () => { const c = screen.querySelector('.trashdrop'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  const start = () => {
    st.on = TIERDRAG.on = true;
    try { el.setPointerCapture(st.id); } catch (_) {}
    haptic();
    const r = el.getBoundingClientRect(), sr = screen.getBoundingClientRect();
    fly = el.cloneNode(true);
    fly.classList.add('lifting', 'flying');
    Object.assign(fly.style, { position: 'absolute', left: r.left - sr.left + 'px', top: r.top - sr.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, transition: 'none', transform: 'scale(.96)' });
    screen.appendChild(fly);
    el.style.visibility = 'hidden';
    setTrash({ hot: false });
  };
  const timer = setTimeout(start, 380);
  const move = ev => {
    if (ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 8) end(); return; }
    const dt = Math.max(1, ev.timeStamp - st.lt);
    st.vx = 0.7 * ((ev.clientX - st.lx) / dt) + 0.3 * st.vx; st.vy = 0.7 * ((ev.clientY - st.ly) / dt) + 0.3 * st.vy;
    st.lx = ev.clientX; st.ly = ev.clientY; st.lt = ev.timeStamp;
    fly.style.transform = `translate(${ev.clientX - st.x}px, ${ev.clientY - st.y}px) scale(.96)`;
    const b = bin(), hot = !!b && Math.hypot(ev.clientX - b.x, ev.clientY - b.y) < b.r + 36;
    if (hot !== st.hot) { st.hot = hot; setTrash({ hot }); hot && haptic(); }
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
    const done = () => { fly.remove(); el.style.visibility = ''; TIERDRAG.on = false; };
    if (thrown) {
      const r = fly.getBoundingClientRect(), cur = new DOMMatrix(getComputedStyle(fly).transform);
      fly.style.transition = `transform var(--m-base) var(--e-exit)`;
      fly.style.transform = `translate(${cur.m41 + b.x - (r.left + r.width / 2)}px, ${cur.m42 + b.y - (r.top + r.height / 2)}px) scale(.08)`;
      setTrash({ hot: true, eat: true });
      setTimeout(() => { onTrash(); setTrash(null); done(); }, ms('base'));
    } else {
      fly.style.transition = `transform var(--m-base) var(--e-move)`; fly.style.transform = '';
      setTrash(null);
      setTimeout(done, ms('base'));
    }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  screen.addEventListener('touchmove', block, { passive: false });
}

function CompareHome({ s, set, ui }) {
  const g = s.compareGroup;
  const [edit, setEdit] = useState(false);
  const bucket = S.listById(s, 'compare').players;
  const count = gg => bucket.filter(id => BY_ID[id].group === gg).length;
  const ids = s.order[s.sport].filter(id => bucket.includes(id) && BY_ID[id].group === g);
  const adpC = useAdp(s), c = cmpCols(s, g, adpC, ids);
  // Kyle (Dec 20): Compare runs in sets. A set is up to SET_MAX players from the bucket (board order); when it's saved
  // they clear out of Compare and the next set is whoever is left.
  const setIds = ids.slice(0, SET_MAX);
  const hero = setIds.slice(0, 2);
  const adpS = useAdp(s);
  const scr = useRef(null), sRef = useRef(s); sRef.current = s;
  const [trash, setTrash] = useState(null);
  // Kyle (Dec 19): a strong pull down on Compare starts ranking (same resistance and tick as the boards' pull).
  const tblRef = useRef(null), idsRef = useRef(ids); idsRef.current = ids;
  // Kyle (744272a3): the duel grows out of the hero, so the first two players carry straight into it.
  const heroFrom = () => { const h = scr.current && scr.current.querySelector('.chero'); return h ? { hero: true } : undefined; };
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
  const hDown = e => { Object.assign(heroSwipe, { x: e.clientX, y: e.clientY, ax: null }); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} };
  const hMove = e => { if (heroSwipe.x == null) return; const dx = e.clientX - heroSwipe.x, dy = e.clientY - heroSwipe.y;
    if (!heroSwipe.ax) { if (Math.hypot(dx, dy) < 8) return; heroSwipe.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
    if (heroSwipe.ax !== 'x' || !cpRef.current) return;
    const edge = (dx > 0 && g === GROUPS[0]) || (dx < 0 && g === GROUPS[GROUPS.length - 1]);
    cpRef.current.style.transform = `translateX(${edge ? dx / 3 : dx}px)`; };
  const hUp = e => { if (heroSwipe.x == null) return; const dx = e.clientX - heroSwipe.x, dy = e.clientY - heroSwipe.y, ax = heroSwipe.ax;
    heroSwipe.x = heroSwipe.y = null;
    if (ax === 'x') { heroSwipe.t = Date.now(); if (Math.abs(dx) > 50) goGroup(dx < 0 ? 1 : -1); else goGroup(0); return; }
    if (-dy > 40 && ids.length >= 2) { heroSwipe.t = Date.now(); ui.startDuel(g, setIds, heroFrom()); } };
  usePullDown(tblRef, () => { if (idsRef.current.length >= 2) ui.startDuel(g, idsRef.current.slice(0, SET_MAX), heroFrom()); }, !edit && ids.length >= 2);
  const suggest = () => { const pick = suggestSet(sRef.current, g, adpS); if (!pick.length) { ui.toast('Every player near the top has been compared recently.'); return; }
    set(S.toggleInList(sRef.current, 'compare', pick, true)); ui.toast(`Suggested set: ${pick.length} ${g} near each other`); };
  // Kyle: in Edit, the hero becomes "Clear all" for this group.
  const clearAll = () => ui.confirm({ text: ids.length === 1 ? `Remove this ${g.slice(0, -1)} from Compare? They stay in your rankings.` : `Remove all ${ids.length} ${g} from Compare? They stay in your rankings.`, action: `${ids.length === 1 ? 'Clear 1 ' + g[0].toUpperCase() + g.slice(1, -1) : `Clear all ${ids.length} ${g[0].toUpperCase() + g.slice(1)}`}`, danger: true,
    onYes: () => { set(S.toggleInList(sRef.current, 'compare', ids, false)); setEdit(false); } });
  const toss = id => e => { if (edit || e.target.closest('button, .ractions')) return; holdThrow(e, scr.current, () => {
    set(S.toggleInList(sRef.current, 'compare', [id], false));
    ui.toast(`${BY_ID[id].last} removed from Compare`);
  }, setTrash); };
  return html`<div class="screen" ref=${scr}>
    <${Header} title="Compare" right=${html`<${TextBtn} onClick=${() => setEdit(!edit)}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`}
      sub=${html`<div class="seg in">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => { if (x !== g) goGroup(GROUPS.indexOf(x) - GROUPS.indexOf(g)); }}>${S.boardLabel(x)} (${count(x)})</button>`)}</div>`} />
    ${!edit && ids.length >= 2 && html`<div class="pullhint" aria-hidden="true"><${Icon} n="down" s=${20} /><span class="ph1">Pull to start ranking</span><span class="ph2">Release to start</span></div>`}
    <div class=${cx('scroll body rtable', edit && 'editing')} ref=${tblRef}>
      ${edit ? html`<button class="cclear" disabled=${!ids.length} onClick=${clearAll}><${Icon} n="trash" s=${24} /><b>${ids.length === 1 ? 'Clear 1 ' + g[0].toUpperCase() + g.slice(1, -1) : `Clear all ${ids.length} ${g[0].toUpperCase() + g.slice(1)}`}</b></button>`
      : html`<button class="chero" aria-disabled=${ids.length < 2} onClick=${() => { if (ids.length >= 2 && Date.now() - (heroSwipe.t || 0) > 600) ui.startDuel(g, setIds, heroFrom()); }} aria-label=${ids.length >= 2 ? `Start ranking a set of ${setIds.length} ${g}` : `No ${g} to rank yet. Swipe sideways to change group.`}
        onPointerDown=${hDown} onPointerMove=${hMove} onPointerUp=${hUp} onPointerCancel=${hUp}>
        <div class="cpair" ref=${cpRef}>${hero.length === 2 ? hero.map(id => html`<div style=${`--tc:${S.teamColor(BY_ID[id].team)}`}><${Portrait} p=${BY_ID[id]} /></div>`)
          : html`<div class="cempty"><p>Add at least two ${g} to start ranking.</p></div>`}
        ${hero.length === 2 && html`<span class="cplay" aria-hidden="true"><${Icon} n="play" s=${20} /></span>`}</div>
        <span class="cdots" aria-hidden="true">${GROUPS.map(x => html`<i class=${cx(x === g && 'on')}></i>`)}</span>
      </button>`}
      ${!edit && ids.length < 2 && html`<div class="csuggest"><button class="primary" onClick=${suggest}><${Icon} n="sparkle" s=${18} />Suggest a set</button>
        <small>Picks ${SET_SIZE} ${g} close together on your board where you're least settled: near a tier line, or far from ADP.</small></div>`}
      <${ColHead} s=${s} c=${edit ? null : c} onCols=${() => ui.sheet({ type: 'cols', group: g })} />
      ${ids.map(id => html`<${PlayerRow} key=${id} s=${s} id=${id} rank=${S.overallRank(s, id)} onOpen=${x => ui.push({ type: 'player', id: x, seq: ids })}
        rowRef=${el => { if (el) el.onpointerdown = edit ? null : toss(id); }} actions=${edit ? null : rowActions(s, set, ui)}
        c=${edit ? null : c} trailing=${edit && html`<button class="ibtn sm danger" aria-label="Remove from Compare" onClick=${e => { e.stopPropagation(); set(S.toggleInList(s, 'compare', [id], false)); }}><${Icon} n="closec" s=${28} /></button>`} />`)}
      <div class="fabspace"></div>
    </div>
    <${Presence} show=${!edit && !trash} render=${m => html`<button class=${cx('fab', m)} aria-label=${`Add ${g}`} onClick=${() => ui.sheet({ type: 'pick', listId: 'compare', group: g })}><${Icon} n="plus" s=${28} /></button>`} />
    <${Presence} show=${!!trash} render=${m => html`<div class=${cx('trashdrop', m, trash && trash.hot && 'hot', trash && trash.eat && 'eat')} aria-hidden="true"><${Icon} n="trash" s=${30} /></div>`} />
  </div>`;
}

// Kyle (744272a3): Compare's hero opens into the duel. The duel starts clipped to the hero's box, its cutouts
// sitting where the hero's are, then grows to full screen; leaving shrinks it back into the hero (exit mirrors entry).
function morphBox(el) {
  const hero = document.querySelector('.stage>.screen .chero');
  if (!hero) return null;
  const H = hero.getBoundingClientRect(), E = el.getBoundingClientRect();
  if (H.bottom <= E.top || H.top >= E.bottom) return null;   // hero scrolled away: plain slide instead
  const cut = el.querySelector('.panel:not(.pghost) .cutout');
  const cb = cut ? Math.min(E.bottom, cut.getBoundingClientRect().bottom) : E.bottom;
  const dy = H.bottom - cb;
  const t = Math.max(0, H.top - dy - E.top), b = Math.max(0, E.bottom - (H.bottom - dy));
  const l = Math.max(0, H.left - E.left), r = Math.max(0, E.right - H.right);
  return { transform: `translateY(${dy}px)`, clipPath: `inset(${t}px ${r}px ${b}px ${l}px)` };
}
const FULL = { transform: 'translateY(0px)', clipPath: 'inset(0px 0px 0px 0px)' };
// Kyle (Dec 21): swipe in from the left edge of a pushed screen (a list etc.) to go back, like iOS.
// The screen follows the finger; let go past a third (or flick) and it slides out, else it eases back.
function edgeBack(el, ui) {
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
function morphRef(el, v) {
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

// ---------------------------------------------------------------- Compare duel

// Which panel sinks during a drag, and by how much (never up: the winner holds still).
const sinkOffset = drag => {
  const o = { left: 0, right: 0 }; if (!drag.side) return o;
  const other = drag.side === 'left' ? 'right' : 'left';
  if (drag.dy < 0) o[other] = -drag.dy; else o[drag.side] = drag.dy;
  return o;
};

// Kyle (Dec 22): one numbered spot per player in the set. A spot fills only once that rank can no longer
// change (E.locked): the photo slams down into it; undo lifts it back out the same way.
function DSpots({ sess }) {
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
  return html`<div class="dspots" style=${`--n:${spots.length}`} aria-label=${`${spots.filter(Boolean).length} of ${spots.length} spots locked in`}>
    ${spots.map((id, i) => html`<span class=${cx('dspot', id && 'on')} key=${i} aria-label=${id ? `#${i + 1} ${BY_ID[id].last}` : `#${i + 1} open`}>
      <b>${i + 1}</b>
      ${id && html`<i class=${cx('dsp', fresh && fresh[i] !== id && 'in')} key=${id} style=${`--tc:${S.teamColor(BY_ID[id].team)}`}><${Thumb} p=${BY_ID[id]} size=${34} /></i>`}
      ${gone.filter(x => x.i === i).map(x => html`<i class="dsp out" key=${x.k} style=${`--tc:${S.teamColor(BY_ID[x.id].team)}`}><${Thumb} p=${BY_ID[x.id]} size=${34} /></i>`)}
      ${id ? html`<em key=${'n' + id}>${BY_ID[id].last}</em>` : gone.filter(x => x.i === i).slice(-1).map(x => html`<em class="out" key=${'o' + x.k}>${BY_ID[x.id].last}</em>`)}
    </span>`)}
  </div>`;
}

// Kyle (Dec 22, "mimic what to do on top of the actual first rank screen"): the first duel teaches on the real screen.
// Same card as the player card hint (chint v2), dropping in from the top; each page plays its demo on the duel itself:
// the stat bar scrolls, the left face rides up, the spots bounce, then Skip / Set / Toss-up bounce one after another.
const DUELTIP = 'duel2';
function DuelHint({ arena, pill, setDrag, onDone }) {
  const [step, setStep] = useState(0), [on, setOn] = useState(false);
  const fRef = useRef(null);
  useEffect(() => { markTip(DUELTIP); const t = setTimeout(() => setOn(true), 350); return () => clearTimeout(t); }, []);
  const done = () => { setOn(false); setTimeout(onDone, ms('slow') + 60); };
  useEffect(() => {
    const ar = arena.current, root = ar && ar.parentElement, f = fRef.current;
    if (!ar || !root || !f) return;
    let rr = root.getBoundingClientRect();
    const finger = (x, y, sc) => { f.style.transform = `translate(${x - rr.left - 20}px,${y - rr.top - 20}px) scale(${sc})`; };
    const ramp = (p, a, b) => p <= a ? 0 : p >= b ? 1 : sstep((p - a) / (b - a));
    let raf, t0 = performance.now(), lastDy = 0;
    const hl = step === 2 ? root.querySelector('.dspots') : step === 3 ? root.querySelector('.dock') : null;
    if (hl) hl.classList.add('hl');
    const tick = now => {
      const T = 3200, p = ((now - t0) % T) / T;
      rr = root.getBoundingClientRect();   // the duel may still be growing out of the hero
      if (step === 0 && pill.current) {
        const el = pill.current, r = el.getBoundingClientRect(), max = Math.min(2 * RH, el.scrollHeight - el.clientHeight);
        const y = max * (ramp(p, .12, .42) - ramp(p, .6, .9));
        el.scrollTop = y;
        const card = root.querySelector('.dhint'), top = Math.max(r.top, card ? card.getBoundingClientRect().bottom + 8 : r.top), bot = Math.min(r.bottom, ar.getBoundingClientRect().bottom - 40);
        finger(r.left + r.width / 2, (top + bot) / 2 + 50 - y * .6, p < .06 || (p > .46 && p < .56) || p > .94 ? 0 : 1);
      } else if (step === 1) {
        const r = ar.getBoundingClientRect(), dy = Math.round(-Math.min(130, r.height * .18) * (ramp(p, .12, .45) - ramp(p, .58, .88)));
        if (dy !== lastDy) { lastDy = dy; setDrag({ side: dy ? 'left' : null, dy }); }
        finger(r.left + r.width / 4, r.bottom - r.height * .16 + dy, p < .06 || p > .92 ? 0 : 1);
      } else finger(rr.left + rr.width / 2, rr.bottom, 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); if (hl) hl.classList.remove('hl');
      if (step === 0 && pill.current) pill.current.scrollTo({ top: 0, behavior: 'smooth' });
      if (step === 1) setDrag({ side: null, dy: 0 }); };
  }, [step]);
  const pages = [
    ['Scroll the middle bar', 'Drag the bar up or down to see more stats. Both players\' stats move with it.'],
    ['Swipe up the player you\'d rather have', 'They stay, the other one sinks and the next player drops in. Swipe a player down to drop them.'],
    ['Spots fill as ranks lock in', 'Each numbered spot fills with a photo once that rank can\'t change. Undo empties it again.'],
    ['The buttons below', null, html`<ul class="chd chd3">
      <li><b>Skip</b>Not sure yet? Save this player for a later set</li><li><b>Set</b>How much of this set is ranked. Tap it for the details</li>
      <li><b>Toss-up</b>Too close to call. Keeps your current order</li></ul>`],
  ];
  const last = step === pages.length - 1;
  return html`<i class=${cx('dhf', on && step < 2 && 'on')} ref=${fRef} aria-hidden="true"></i>
    <div class=${cx('chint', 'v2', 'dhint', on && 'in')} role="note">
    <div class="chview"><div class="chtrack" style=${`transform:translateX(${-step * 100}%)`}>
      ${pages.map(([t, d, demo], i) => html`<section class=${cx('chpage', i === step && 'on')} aria-hidden=${i !== step}><b>${t}</b>${d && html`<span>${d}</span>`}${demo}</section>`)}
    </div></div>
    <div class="chfoot"><span class="chdots">${pages.map((_, i) => html`<i class=${cx(i === step && 'on')}></i>`)}</span>
      ${step > 0 && html`<button class="chback" onClick=${() => setStep(step - 1)}>Back</button>`}
      <button onClick=${last ? done : () => setStep(step + 1)}>${last ? 'Got it' : 'Next'}</button></div>
  </div>`;
}

function Duel({ s, set, ui, group, ids, from }) {
  const g = SPORTS.baseball.groups[group];
  const [sess, setSess] = useState(() => E.createSession(ids));
  const [hist, setHist] = useState([]);
  const [candSide, setCandSide] = useState('right');
  const [ghosts, setGhosts] = useState([]);
  const [enter, setEnter] = useState({});
  const [drag, setDrag] = useState({ side: null, dy: 0 });
  // Warm every cutout in this session up front, so the next player never pops in late.
  useEffect(() => { ids.forEach(id => { const p = BY_ID[id]; if (p && p.img && !PHOTOS[id]) { const im = new Image(); im.decoding = 'async'; im.src = IMG(id); } }); }, []);
  const [toast, setToast] = useState(null);
  const [tip, setTip] = useState(() => !tipSeen(DUELTIP));   // Kyle (Dec 22): new walkthrough; everyone sees it once, and again after replaying onboarding
  const [manage, setManage] = useState(false);
  const busy = useRef(false);
  const pill = useRef(null);
  const arena = useRef(null);
  const before = useMemo(() => s.order[s.sport].filter(id => ids.includes(id)), []);

  const sides = sess => {
    if (E.done(sess)) return { left: null, right: null };
    const opp = E.opponent(sess);
    return candSide === 'right' ? { left: opp, right: sess.cand } : { left: sess.cand, right: opp };
  };
  const cur = sides(sess);

  useEffect(() => {
    const a = arena.current; if (!a) return;
    const fit = () => {
      const v = a.querySelector('.panel:not(.pghost) .pvals'); if (!v) return;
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
  const onPill = () => {
    const y = pill.current.scrollTop;
    arena.current.style.setProperty('--so', `${-y}px`);
    arena.current.classList.toggle('scrolled', y > 4);
  };

  // Whoever is still on screen keeps their side; the new face takes the other one.
  const layoutAfter = next => {
    let nCandSide = candSide;
    if (!E.done(next)) {
      const o2 = E.opponent(next), c2 = next.cand;
      if (c2 === cur.left || o2 === cur.right) nCandSide = 'left';
      else if (c2 === cur.right || o2 === cur.left) nCandSide = 'right';
    }
    const opp = E.done(next) ? null : E.opponent(next);
    const ns = E.done(next) ? { left: null, right: null } : nCandSide === 'right' ? { left: opp, right: next.cand } : { left: next.cand, right: opp };
    return { nCandSide, ns };
  };

  // Kyle: while you drag, the next player is already riding in above the one that sinks.
  const dragWin = !drag.side || !drag.dy ? null : drag.dy < 0 ? drag.side : drag.side === 'left' ? 'right' : 'left';
  const peek = useMemo(() => {
    if (!dragWin || E.done(sess)) return null;
    const sink = dragWin === 'left' ? 'right' : 'left';
    const { ns } = layoutAfter(E.choose(sess, cur[dragWin]));
    return ns[sink] && ns[sink] !== cur[sink] ? { side: sink, id: ns[sink] } : null;
  }, [sess, candSide, dragWin]);

  // Kyle (Dec 20): Toss-up keeps them in your current order; Skip sets this player aside until a later set.
  const tossUp = () => { if (!cur.left || !cur.right) return; decide(before.indexOf(cur.left) <= before.indexOf(cur.right) ? 'left' : 'right', true); };
  const skipOne = () => {
    if (busy.current || E.done(sess)) return;
    const gone = sess.cand, next = E.skip(sess);
    setHist(h => [...h, { sess, candSide }]); setSess(next);
    setToast({ placed: `${BY_ID[gone].last} skipped for this set`, k: Date.now() });
  };
  function decide(side, toss) {
    if (busy.current || E.done(sess)) return;
    busy.current = true;
    const winner = cur[side], other = side === 'left' ? 'right' : 'left', loser = cur[other];
    const next = E.choose(sess, winner);
    const placedNow = next.placed || [];
    const { nCandSide, ns } = layoutAfter(next);
    // Where each side sits right now (mid-drag), so the slide picks up from there instead of jumping.
    const offs = sinkOffset(drag);
    const gh = [], en = {};
    for (const sd of ['left', 'right']) {
      if (ns[sd] === cur[sd]) { if (offs[sd]) en[sd] = { dir: 'settle', from: offs[sd] }; continue; }   // a player who stays eases back up
      const leaving = cur[sd];
      // Kyle: one direction only. Whoever leaves sinks down; the next player drops in from above.
      const dir = 'down';
      gh.push({ side: sd, id: leaving, dir, key: leaving + Date.now(), from: offs[sd] });
      en[sd] = { dir: dir === 'down' ? 'top' : 'bottom', from: offs[sd] };   // the next player rides directly behind
    }
    setGhosts(gh); setEnter(en); setDrag({ side: null, dy: 0 });
    setHist(h => [...h, { sess, candSide }]);
    setSess(next); setCandSide(nCandSide);
    const placedMsg = null;   // Kyle (Dec 22): the spots row (DSpots) shows locked positions now
    setToast(toss && !placedMsg ? { placed: `Toss-up · ${BY_ID[winner].last} stays ahead`, k: Date.now() } : { up: BY_ID[winner].last, down: BY_ID[loser].last, upSide: side, placed: placedMsg, k: Date.now() });
    setTimeout(() => { setGhosts([]); setEnter({}); busy.current = false; }, ms('slow') + 30);
  }

  const undo = () => {
    if (!hist.length || busy.current) return;
    const last = hist[hist.length - 1];
    setHist(hist.slice(0, -1)); setSess(last.sess); setCandSide(last.candSide); setToast(null);
  };

  // Swipe a whole side up (rank higher) or down (rank lower).
  const gs = useRef({});
  // Kyle (Dec 21): set progress = a green line that fills around the middle stat pill (replaces the top strip).
  const pwRef = useRef(null), [pwH, setPwH] = useState(0);
  useLayoutEffect(() => { const h = pwRef.current ? pwRef.current.offsetHeight : 0; if (h && Math.abs(h - pwH) > 1) setPwH(h); });
  // Kyle (Dec 21): press and hold a face to tag that player (Avoid / Target / Add) without leaving the duel.
  const [hold, setHold] = useState(null);
  const holdT = useRef(0);
  const acts = rowActions(s, set, ui);
  // Kyle: only the face moves a player. A drag anywhere above it scrolls the stats instead.
  const onFace = e => {
    const c = e.currentTarget.querySelector('.cutout'); if (!c) return true;
    return e.clientY >= c.getBoundingClientRect().top - 12;
  };
  const pdown = (side, e) => {
    if (busy.current) return;
    if (!onFace(e)) { gs.current = { stats: true, y: e.clientY, top: pill.current.scrollTop, id: e.pointerId, on: false, name: e.target.closest('.pname') ? cur[side] : null }; return; }
    gs.current = { side, y: e.clientY, x: e.clientX, id: e.pointerId, on: false };
    setHold(null); clearTimeout(holdT.current);
    const st = gs.current;
    holdT.current = setTimeout(() => { if (gs.current === st && !st.on) { st.held = true; haptic(); setHold({ side, id: cur[side] }); } }, 450);
  };
  const pmove = e => {
    const st = gs.current;
    if (st.stats) {
      const dy = e.clientY - st.y;
      if (!st.on && Math.abs(dy) > 4) { st.on = true; e.currentTarget.setPointerCapture(st.id); }
      if (st.on) pill.current.scrollTop = st.top - dy;
      return;
    }
    if (!st.side || st.held) return;
    const dy = e.clientY - st.y;
    if (!st.on && Math.hypot(e.clientX - st.x, dy) > 8) clearTimeout(holdT.current);
    if (!st.on && Math.abs(dy) > 8) { st.on = true; e.currentTarget.setPointerCapture(st.id); }
    if (st.on) setDrag({ side: st.side, dy: dy * (Math.abs(dy) > 140 ? .6 : 1) });
  };
  const pup = e => {
    const st = gs.current; gs.current = {}; clearTimeout(holdT.current);
    // Kyle (Dec 22): tap a player's name to open their full player card over the duel; closing it comes back here
    if (st.stats) { if (!st.on && st.name) {   // the tap's own click must not land on the card that just opened (it would close it)
        const eat = ev => { ev.stopPropagation(); ev.preventDefault(); removeEventListener('click', eat, true); };
        addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 600);
        ui.push({ type: 'player', id: st.name, seq: before }); } snapPill(); return; }   // Kyle (Dec 22): full card view with peeks (this set, board order)
    if (!st.side || st.held) return;
    const dy = e.clientY - st.y;
    if (st.on && dy < -70) decide(st.side);
    else if (st.on && dy > 70) decide(st.side === 'left' ? 'right' : 'left');
    else setDrag({ side: null, dy: 0 });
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

  const hl = (key, side) => {
    if (!s.highlight || !cur.left || !cur.right) return '';
    const a = parseFloat(BY_ID[cur[side]].s[key]), b = parseFloat(BY_ID[cur[side === 'left' ? 'right' : 'left']].s[key]);
    if (a === b) return '';
    const better = (key === 'age' || g.lowerBetter.includes(key)) ? a < b : a > b;   // younger wins Age, as in Figma
    if (better && isRate(group, key) && !rateOk(BY_ID[cur[side]], BY_ID[cur[side === 'left' ? 'right' : 'left']])) return '';   // Kyle (Dec 22): small samples don't win rate stats
    return better ? 'lead' : '';
  };

  const panel = (id, side, extra = {}) => {
    const p = BY_ID[id];
    // Kyle: the better player stays put. Only the loser moves, down, with the finger: swipe a player up and the
    // other side sinks; pull a player down and that player sinks. The next one then arrives from above.
    const d = extra.ghost || extra.from != null ? 0 : sinkOffset(drag)[side];
    const pr = sess.sorted.indexOf(id);
    return html`<div class=${cx('panel', side, extra.cls)} key=${extra.key || id + side} style=${`--tc:${S.teamColor(p.team)};${extra.style || (d ? `transform:translateY(${d}px);transition:none` : '')}${extra.from != null ? `;--from:${extra.from}px` : ''}`}
      onPointerDown=${extra.ghost ? null : e => pdown(side, e)} onPointerMove=${pmove} onPointerUp=${pup} onPointerCancel=${pup} onWheel=${extra.ghost ? null : onPanelWheel}>
      <div class="pname"><small>${p.first}</small><b style=${`font-size:${p.last.length > 11 ? 17 : p.last.length > 8 ? 19 : 22}px`}>${p.last}</b><span>${p.team}<i class="sp"></i>${posLabel(p)}</span></div>
      <div class="pvals"><div class="pvin">${g.compare.map(k => html`<span class=${hl(k, side)}><em>${p.s[k]}</em></span>`)}</div></div>
      <${Portrait} p=${p} />
      <div class="pull"></div>
      ${!extra.ghost && drag.side === side && drag.dy < -30 && html`<div class="cue up"><${Icon} n="up" s=${24} />Higher</div>`}
      ${!extra.ghost && d > 30 && html`<div class="cue down"><${Icon} n="down" s=${24} />Lower</div>`}
      ${pr >= 0 && !extra.ghost && html`<span class="prov">#${pr + 1}</span>`}
      ${!extra.ghost && hold && hold.side === side && hold.id === id && html`<div class="dhold" onPointerDown=${e => e.stopPropagation()}>
        <button class=${cx('ra', S.inList(s, 'avoid', id) && 'on avd')} aria-label="Avoid" onClick=${() => { acts.avoid(id); setHold(null); }}><${Icon} n="avoid" s=${28} /><small>Avoid</small></button>
        <button class=${cx('ra', S.inList(s, 'target', id) && 'on tgt')} aria-label="Target" onClick=${() => { acts.target(id); setHold(null); }}><${Icon} n="target" s=${28} /><small>Target</small></button>
        <button class="ra" aria-label="Add to list" onClick=${() => { acts.add(id); setHold(null); }}><${Icon} n="plusc" s=${28} /><small>Add</small></button></div>`}
      <button class="sr" onClick=${() => decide(side)}>Rank ${nm(p)} higher</button>
    </div>`;
  };

  if (E.done(sess)) return html`<${Results} s=${s} set=${set} ui=${ui} group=${group} sess=${sess} before=${before} from=${from}
    onAgain=${() => { setSess(E.createSession(ids)); setHist([]); }} onUndo=${hist.length ? undo : null} />`;

  const progress = E.placedCount(sess);
  return html`<div class="duel">
    <div class="arena" ref=${arena}>
      ${['left', 'right'].map(sd => panel(cur[sd], sd, enter[sd] ? { cls: 'in-' + enter[sd].dir, from: enter[sd].from } : {}))}
      ${peek && !ghosts.length && panel(peek.id, peek.side, { ghost: true, cls: 'pghost peek', key: 'peek' + peek.id, style: `transform:translateY(calc(${sinkOffset(drag)[peek.side]}px - 100%));transition:none` })}
      ${ghosts.map(gh => panel(gh.id, gh.side, { ghost: true, cls: 'pghost out-' + gh.dir, key: gh.key, from: gh.from }))}
      <div class="dbar" role="progressbar" aria-label="Set progress" aria-valuemin="0" aria-valuemax=${sess.total} aria-valuenow=${progress}><i style=${`width:${100 * progress / Math.max(1, sess.total)}%`}></i></div>
      <div class="dtop">
        <button class="dbtn" aria-label="Undo" disabled=${!hist.length} onClick=${undo}><${Icon} n="undo" s=${18} /></button>
        <div class="dmid">
          <button class=${cx('dbtn', s.highlight && 'on')} aria-label="Highlight category leaders" title="Highlight leaders" onClick=${() => set(S.update(s, x => { x.highlight = !x.highlight; }))}><${Icon} n="sparkle" s=${17} /></button>
          <button class="dbtn" aria-label="Share as poll" onClick=${() => ui.sheet({ type: 'share', poll: true, ids: [cur.left, cur.right] })}><${Icon} n="share" s=${26} /></button>
        </div>
        <button class="dbtn xclose" aria-label="Close Compare" onClick=${() => ui.confirm({ text: 'Leave this Compare session? Calls you made so far will not be saved.', action: 'Leave', onYes: ui.pop })}><${Icon} n="close" s=${30} /></button>
      </div>
      <div class="pillwrap" ref=${pwRef}>${pwH > 0 && html`<svg class="pring" viewBox=${`0 0 42 ${pwH}`} aria-hidden="true"><rect class="bg" x="1.5" y="1.5" width="39" height=${pwH - 3} rx="19.5" pathLength="100" /><rect class="fg" x="1.5" y="1.5" width="39" height=${pwH - 3} rx="19.5" pathLength="100" style=${`stroke-dasharray:${(100 * progress / Math.max(1, sess.total)).toFixed(2)} 100`} /></svg>`}<i class="ptri up"><${Icon} n="up" s=${24} /></i>
        <div class="pill" ref=${pill} onScroll=${onPill} aria-label="Stat categories">${g.compare.map(k => html`<span>${statLabel(group, k)}</span>`)}</div>
        <i class="ptri down"><${Icon} n="down" s=${24} /></i></div>
      ${toast && (toast.placed
        ? html`<div class="dtoast" key=${toast.k}><span><${Icon} n="crown" s=${16} /> ${toast.placed}</span></div>`
        : html`<div class="dtoast two" key=${toast.k}>${(toast.upSide === 'left' ? [['u', toast.up], ['d', toast.down]] : [['d', toast.down], ['u', toast.up]]).map(([k, name]) =>
            html`<span class=${k}><i class="tri" aria-hidden="true"></i>${name}</span>`)}</div>`)}
    </div>
    <${DSpots} sess=${sess} />
    <div class="dock dset">
      <button class="dact" onClick=${skipOne} aria-label="Skip this player for now">Skip</button>
      <button class="dring" onClick=${() => setManage(true)} aria-label=${`Set progress: ${progress} of ${sess.total} placed. Open details`}>
        <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rbg" /><circle cx="18" cy="18" r="15" class="rfg" style=${`stroke-dashoffset:${94.25 * (1 - progress / Math.max(1, sess.total))}`} /></svg>
        <span><b>Set</b><small>${progress}/${sess.total}</small></span></button>
      <button class="dact" onClick=${tossUp} aria-label="Too close to call: keep your current order">Toss-up</button>
    </div>
    ${tip && html`<${DuelHint} arena=${arena} pill=${pill} setDrag=${setDrag} onDone=${() => setTip(false)} />`}
    ${manage && html`<${Sheet} full title="Compare details" onClose=${() => setManage(false)}>${close => html`
      <div class="shead light"><span></span><b>${from || S.boardLabel(group)} · ${sess.asked} calls</b><button class="tbtn" onClick=${close}>Done</button></div>
      <div class="scroll pick">
        <h3 class="sect">Ranked so far</h3>
        ${sess.sorted.map((id, i) => html`<div class="srow static"><span class="rk">${i + 1}</span><${Thumb} p=${BY_ID[id]} size=${48} /><span class="who"><b>${nm(BY_ID[id])}</b><${Meta} p=${BY_ID[id]} /></span></div>`)}
        <h3 class="sect">Still to place</h3>
        ${[sess.cand, ...sess.queue].filter(Boolean).map(id => html`<div class="srow static"><span class="rk">–</span><${Thumb} p=${BY_ID[id]} size=${48} /><span class="who"><b>${nm(BY_ID[id])}</b><${Meta} p=${BY_ID[id]} /></span></div>`)}
        <p class="foot">${sess.inferred} matchups were settled automatically by your earlier calls.</p>
      </div>
      <div class="btnrow pad"><button class="ghost" onClick=${() => { setSess(E.createSession(ids)); setHist([]); close(); }}>Restart</button>
        <button class="ghost danger" onClick=${() => { close(); setTimeout(ui.pop, 230); }}>Exit Compare</button></div>`}
    </${Sheet}>`}
  </div>`;
}

function Results({ s, set, ui, group, sess, before, from, onAgain, onUndo }) {
  // Kyle (Dec 22): the result arrives as a final list in the app's own rows (Night look on the dark screen): rank, name,
  // team and position, the Compare columns. Hold and drag to adjust it right here; the ▲/▼ marks follow against the order
  // before the duel. Whatever order is on screen is what Save and Share use. Rows rise into place, last rank first.
  const [saved, setSaved] = useState(false);
  const [order, setOrder] = useState(() => sess.sorted.slice());
  const tblRef = useRef(null);
  const adpR = useAdp(s), c = { ...cmpCols(s, group, adpR, order) };
  c.leaders = s.highlight !== false ? leadersOf(order, c) : null;   // gold leaders within this set, like a list
  const left = useMemo(() => S.listById(s, 'compare').players.filter(id => BY_ID[id].group === group && !order.includes(id)).length, [saved]);
  const boards = ['Overall', S.boardLabel(group), ...new Set(order.flatMap(id => BY_ID[id].pos))];
  const prior = before.filter(x => order.includes(x));   // skipped players don't count
  const save = () => {
    let ns = S.writeBoardOrder(s, 'overall', order);
    // Kyle (Dec 20): a finished set clears out of Compare (skipped players stay for a later set), and is remembered
    // so suggested sets move on to players you haven't settled yet.
    ns = S.toggleInList(ns, 'compare', order, false);
    ns = S.update(ns, x => { x.rankedCount = (x.rankedCount || 0) + 1; x.settled = [...order, ...(x.settled || []).filter(id => !order.includes(id))].slice(0, 300); });
    set(ns); setSaved(true); ui.toast('Rankings updated', 'green');
  };
  const move = (from, to) => setOrder(o => { const n = o.slice(); const [m] = n.splice(from, 1); n.splice(to, 0, m); return n; });
  const lift = e => { if (saved || e.target.closest('.ractions, button:not(.tapfor)')) return; holdLift(e, tblRef.current, (from, to) => { const pid = order[from]; move(from, to); return pid; }); };
  const rankCell = (id, k) => { const mv = prior.indexOf(id) - k;
    return html`<span class="rrk">${k + 1}<i class=${cx('mv', mv > 0 && 'up', mv < 0 && 'down')}>${mv > 0 ? `▲${mv}` : mv < 0 ? `▼${-mv}` : '–'}</i></span>`; };
  return html`<div class="results rfinal">
    <${Header} right=${html`${onUndo && !saved && html`<button class="dbtn rfu" aria-label="Undo last call" onClick=${onUndo}><${Icon} n="undo" s=${18} /></button>`}<${LeadBtn} s=${s} set=${set} /><button class="dbtn xclose rfx" aria-label="Close" onClick=${ui.pop}><${Icon} n="close" s=${30} /></button>`}
      sub=${html`<div class="lhead"><span class="rcrown"><${Icon} n="crown" s=${32} w=${1.8} /></span><b>${saved ? 'Set cleared' : 'Set done'}</b><span class="cnt">${order.length}</span></div>`} />
    <div class="scroll body rtable rflist" ref=${tblRef}>
      <${ColHead} s=${s} c=${c} onCols=${() => ui.sheet({ type: 'cols', group })} />
      ${order.map((id, k) => html`<${PlayerRow} key=${id} n=${k} s=${s} id=${id} rank=${rankCell(id, k)} c=${c} style=${`--i:${order.length - 1 - k}`}
        rowRef=${el => { if (el) { el.dataset.k = k; el.dataset.key = id; el.onpointerdown = lift; } }}
        onOpen=${x => ui.push({ type: 'player', id: x, seq: order })} actions=${rowActions(s, set, ui)} />`)}
      <div class="updates"><b>${saved ? 'Updated' : 'Saving updates'}</b>${boards.map(b => html`<span><${Icon} n="check" s=${14} w=${3} />${b}</span>`)}</div>
    </div>
    <div class="ractions2">
      ${saved ? (left >= 2 ? html`<button class="primary wide" onClick=${ui.pop}>Next set · ${Math.min(left, SET_MAX)} ${group}</button>`
          : html`<button class="primary wide" onClick=${() => { ui.pop(); ui.tab('rankings'); }}>View my rankings</button>`)
        : html`<button class="primary wide" onClick=${save}>Save and clear this set</button>`}
      <div class="btnrow"><button class="ghost onDark" onClick=${() => ui.sheet({ type: 'share', poll: true, ids: order.slice(0, 2) })}><${Icon} n="share" s=${17} />Share as poll</button>
        <button class="ghost onDark" onClick=${onAgain}><${Icon} n="undo" s=${17} />Rank again</button></div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- shell

// Kyle (Dec 21): animated tab icons. Rankings: the three steps start flat and grow up one after another,
// tallest last (on app start and on each tap). Compare: on tap the two columns trade sizes like a swipe and back.
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function TabIcon({ k, i, n }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduceMotion()) return;
    if (k === 'rankings') { el.classList.remove('grow'); el.getBoundingClientRect(); el.classList.add('grow'); return; }
    if (k !== 'compare' || !n) return;
    const R = el.querySelectorAll('rect'), D = Math.max(260, ms('base')), hold = 90, T = D * 2 + hold;
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const put = h => { // h = left top height (15 -> 6); right mirrors it
      R[0].setAttribute('height', h); R[1].setAttribute('y', 4 + h + 3); R[1].setAttribute('height', 21 - h);
      const r = 21 - h; R[2].setAttribute('height', r); R[3].setAttribute('y', 4 + r + 3); R[3].setAttribute('height', 21 - r);
    };
    let raf, t0 = performance.now();
    const step = now => {
      const t = now - t0, q = t < D ? ease(t / D) : t < D + hold ? 1 : t < T ? 1 - ease((t - D - hold) / D) : 0;
      put(15 - 9 * q);
      if (t < T) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); put(15); };
  }, [n]);
  if (k === 'rankings') return html`<svg ref=${ref} class="ic tbrk" width="30" height="30" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <rect x="2" y="4" width="9" height="24" style="--d:2" /><rect x="11" y="12" width="9" height="16" style="--d:1" /><rect x="20" y="20" width="9" height="8" style="--d:0" /></svg>`;
  if (k === 'compare') return html`<svg ref=${ref} class="ic tbcmp" width="30" height="30" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <rect x="4" y="4" width="10" height="15" /><rect x="4" y="22" width="10" height="6" /><rect x="18" y="4" width="10" height="6" /><rect x="18" y="13" width="10" height="15" /></svg>`;
  return html`<${Icon} n=${i} s=${30} />`;
}

const TABS = [['rankings', 'Rankings', 'rankings'], ['lists', 'Lists', 'list'], ['compare', 'Compare', 'compare'], ['find', 'Find', 'find'], ['profile', 'Profile', 'profile']];

function App({ boot }) {
  const [tabTap, setTabTap] = useState({});
  const [s, setS] = useState(boot);
  S.setTeamPicks(s.teamColors);
  document.documentElement.dataset.sport = s.sport;  // picks the sport colors in app.css
  // Kyle (Dec 21): Auto follows the phone's Day/Night setting live; Day or Night overrides it.
  const [sysDark, setSysDark] = useState(() => !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
  useEffect(() => { const q = window.matchMedia && matchMedia('(prefers-color-scheme: dark)'); if (!q) return; const f = e => setSysDark(e.matches);
    q.addEventListener ? q.addEventListener('change', f) : q.addListener(f); return () => q.removeEventListener ? q.removeEventListener('change', f) : q.removeListener(f); }, []);
  const [, setFont] = useState(0);
  useEffect(() => { onFont = setFont; return () => { onFont = null; }; }, []);
  const board = s.theme === 'board';  // scoreboard theme rides on night
  const night = board || s.theme === 'night' || (s.theme !== 'day' && sysDark);
  const [tab, setTab] = useState(() => TABS.some(t => '#' + t[0] === location.hash) ? location.hash.slice(1) : 'rankings');
  const [stack, setStack] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [acct, setAcct] = useState(null);   // mock account flow: { mode: 'create' | 'login', k, leaving }
  const [tour, setTour] = useState(() => NEW_USER ? { kind: 'onb', welcome: true, k: 1 } : null);   // onboarding or a feature wizard: { kind: 'onb' | 'tip', id, leaving }
  const sRef = useRef(s); sRef.current = s;

  const set = ns => { setS(ns); S.save(ns); };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ state: sRef.current })); }, []);
  useEffect(() => {
    const h = () => { const t = location.hash.slice(1); if (TABS.some(x => x[0] === t)) { goTab(t); setStack([]); } };
    addEventListener('hashchange', h); return () => removeEventListener('hashchange', h);
  }, []);
  // Kyle (Dec 22): switching bottom tabs slides. The new screen comes in from the side its tab sits on and the old one
  // leaves the other way (no fades); the tab bar stays put. Each tab remembers how far it was scrolled.
  const [leave, setLeave] = useState(null);   // { k: old tab, d: 1 = moving right (new comes from the right) | -1, n }
  const tabRef = useRef(tab); tabRef.current = tab;
  const tabScroll = useRef({}), lastBoard = useRef(null), stageRef = useRef(null);
  const goTab = t => {
    const old = tabRef.current; if (t === old) return;
    const el = stageRef.current && stageRef.current.querySelector(':scope>.screen:not(.tabout) .scroll.body');
    if (el) tabScroll.current[old] = el.scrollTop;
    const ix = k => TABS.findIndex(x => x[0] === k), D = ms('base');
    if (!reduceMotion() && D > 30) { const n = Date.now(); setLeave({ k: old, d: ix(t) > ix(old) ? 1 : -1, n }); setTimeout(() => setLeave(x => x && x.n === n ? null : x), D + 40); }
    else setLeave(null);
    setTab(t);
  };
  useLayoutEffect(() => {
    const st = stageRef.current; if (!st) return;
    const scr = [...st.querySelectorAll(':scope>.screen')];
    scr.forEach(x => x.classList.remove('tabin', 'tabout', 'tdl', 'tdr'));
    if (leave && scr.length > 1) { const dc = leave.d > 0 ? 'tdr' : 'tdl', [o, n] = leave.d > 0 ? [scr[0], scr[1]] : [scr[1], scr[0]]; o.classList.add('tabout', dc); n.classList.add('tabin', dc);
      // Kyle (Dec 22): the round + twists down out of the old screen as the slide starts, and twists up in from the
      // bottom once the new screen has landed (like the Positions pull baseball). Web Animations, so re-renders can't cut it.
      const D = ms('base'), drop = 'translateY(calc(100% + 40px)) rotate(-200deg)';
      o.querySelectorAll('.fab').forEach(f => f.animate([{ transform: 'none' }, { transform: drop }], { duration: ms('fast') + 60, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }));
      n.querySelectorAll('.fab').forEach(f => { f.getAnimations().forEach(x => x.cancel());
        // Kyle (Dec 22, later): tossed like a ball: it flies up past its spot, hangs, falls back and settles with a small bounce
        const a = f.animate([{ transform: drop, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: 'translateY(-34px) rotate(-35deg)', offset: .48, easing: 'cubic-bezier(.5,0,.8,.5)' },
          { transform: 'translateY(0) rotate(0deg)', offset: .8, easing: 'cubic-bezier(.2,.6,.4,1)' },
          { transform: 'translateY(-5px) rotate(0deg)', offset: .9, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: 'none' }],
          { duration: ms('slow') + 120, delay: D - 40, fill: 'backwards' }); a.id = 'twist'; });
    }
  }, [tab, leave && leave.n]);
  useLayoutEffect(() => {
    const st = stageRef.current, y = tabScroll.current[tab]; if (!st || !y) return;
    const b = st.querySelector(':scope>.screen.tabin .scroll.body') || (st.querySelectorAll(':scope>.screen').length === 1 && st.querySelector(':scope>.screen .scroll.body')); if (b) b.scrollTop = y;
  }, [tab]);
  const tt = useRef(), tt2 = useRef();
  const ui = {
    push: v => setStack(st => [...st, v]),
    pop: () => {   // the screen slides back out before it is removed
      setStack(st => { const i = st.findLastIndex(v => !v.leaving); return i < 0 ? st : st.map((v, j) => j === i ? { ...v, leaving: true } : v); });
      setTimeout(() => setStack(st => { const i = st.findIndex(v => v.leaving); return i < 0 ? st : st.filter((_, j) => j !== i); }), ms('base'));
    },
    sheet: v => setSheet(v),
    confirm: v => setConfirm(v),
    tab: t => { goTab(t); setStack([]); try { history.replaceState(null, '', '#' + t); } catch (e) { } },
    toast: (text, tone = '') => { clearTimeout(tt.current); clearTimeout(tt2.current); setToast({ text, tone, k: Date.now() }); tt.current = setTimeout(() => { setToast(x => x && { ...x, out: true }); tt2.current = setTimeout(() => setToast(null), ms('base')); }, 2200); },
    onboard: () => setTour({ kind: 'onb', k: Date.now() }),
    tip: id => { markTip(id); setTour({ kind: 'tip', id, k: Date.now() }); },
    tipOnce: id => { if (tipDue(id)) { markTip(id); setTour({ kind: 'tip', id, k: Date.now() }); } },   // action tips: call from the action, shows only the first time
    account: mode => setAcct({ mode, k: Date.now() }),
    closeAcct: () => { setAcct(x => x && { ...x, leaving: true }); setTimeout(() => setAcct(x => x && x.leaving ? null : x), ms('slow') + 80); },
    // Kyle (Dec 22): when onboarding slides away, the Rankings tip is already sitting under it (no Rankings flash, no
    // second slide up). Its demo starts once onboarding has cleared; closing it slides it down to Rankings.
    onbToTip: () => {
      if (!tipDue('rankings')) return ui.closeTour();
      markTip('rankings');
      setTour(x => x && { ...x, leaving: true, under: 'rankings' });
      setTimeout(() => setTour(x => x && x.under ? { kind: 'tip', id: x.under, k: 'under', instant: true } : x), ms('slow') + 80);
    },
    closeTour: () => { setTour(x => x && { ...x, leaving: true }); setTimeout(() => setTour(x => x && x.leaving ? null : x), ms('slow') + 80); },
    startDuel: (group, ids, from) => setStack(st => [...st, { type: 'duel', group, ids, from, k: Date.now() }]),
    goCompare: (group, ids, from) => {
      set(S.update(sRef.current, x => { x.compareGroup = group; const c = S.listById(x, 'compare'); ids.forEach(id => c.players.includes(id) || c.players.push(id)); }));
      setStack(st => [...st, { type: 'duel', group, ids, from, k: Date.now() }]);
    }
  };

  // After an onboarding run, each feature's wizard shows the first time its tab opens (Figma 4.0 / 5.0 / 6.0 / 7.0 wizards).
  useEffect(() => {
    if (tour || acct || stack.length || !tipsAuto() || tipSeen(tab) || tab === 'compare' || !TIPS.some(t => t[0] === tab)) return;   // Kyle (Dec 22): Compare teaches inside the first duel (DuelHint) instead
    const t = setTimeout(() => ui.tip(tab), 450); return () => clearTimeout(t);
  }, [tab, tour, acct, stack.length]);

  const live = stack.filter(v => !v.leaving), top = live[live.length - 1];
  const props = { s, set, ui };
  const base = { rankings: Rankings, lists: Lists, compare: CompareHome, find: Find, profile: Profile }[tab];
  // A card, sheet or toast opening over Rankings doesn't change it, so the 300-row board is reused instead of rebuilt.
  // If Rankings starts reading something outside s, add it to this list.
  const board0 = useMemo(() => tab === 'rankings' ? html`<${Rankings} key="rankings" ...${props} />` : null, [tab, s, tour, acct, PHOTO_REV, FONT_REV]);
  if (board0) lastBoard.current = board0;
  const TABC = { rankings: Rankings, lists: Lists, compare: CompareHome, find: Find, profile: Profile };
  const leaving = leave && leave.k !== tab && (leave.k === 'rankings' ? lastBoard.current : html`<${TABC[leave.k]} key=${leave.k} ...${props} />`);
  const fullscreen = top && top.type === 'duel';
  const cardup = stack.length > 0 && stack[stack.length - 1].type === 'player';   // Kyle: no tab bar on a player card; the card slides over it

  const inlist = stack.some(x => x.type === 'list');   // Kyle (Dec 20): no tab bar inside a list; it slides away
  return html`<div class=${cx('app', s.cardStyle === 'white' && 'cardwhite', tour && (!tour.leaving || tour.under) && 'touring', night && 'night', board && 'board', cardup && 'cardup', top && top.type === 'player' && 'cardin', inlist && 'inlist')}>
    <div class="stage" ref=${stageRef}>
      ${TABS.map(([k]) => k === tab ? (board0 || html`<${base} key=${tab} ...${props} />`) : leaving && k === leave.k ? leaving : null)}
      ${stack.map((v, i) => html`<div class=${cx('pushed', v.type === 'duel' && 'up', v.type === 'player' && 'card', v.from && v.from.hero && 'morph', v.leaving && 'leaving')} key=${v.type + (v.id || v.k || i)} style=${`z-index:${10 + i}`}
        ref=${v.type === 'duel' ? el => morphRef(el, v) : v.type !== 'player' ? el => edgeBack(el, ui) : null}
        onClick=${v.type === 'player' ? e => { if (e.target === e.currentTarget && !v.leaving) ui.pop(); } : null}>
        ${v.type === 'player' && html`<${PlayerCard} ...${props} id=${v.id} seq=${v.seq} />`}
        ${v.type === 'list' && html`<${ListDetail} ...${props} id=${v.id} />`}
        ${v.type === 'duel' && html`<${Duel} ...${props} group=${v.group} ids=${v.ids} from=${v.from} />`}
        ${v.type === 'motion' && html`<${MotionLab} ...${props} />`}
        ${v.type === 'keepteams' && html`<${KeeperTeams} ...${props} />`}
        ${v.type === 'teamcolors' && html`<${TeamColors} ...${props} />`}
        ${v.type === 'previews' && html`<${Previews} ...${props} />`}
      </div>`)}
    </div>
    ${!fullscreen && html`<nav class="tabbar" aria-label="Main">${TABS.map(([k, l, i]) => html`
      <a href=${'#' + k} class=${cx(tab === k && !live.length && 'on')} aria-current=${tab === k ? 'page' : null} onClick=${e => { e.preventDefault(); setTabTap(x => ({ ...x, [k]: (x[k] || 0) + 1 })); ui.tab(k); }}><${TabIcon} k=${k} i=${i} n=${tabTap[k] || 0} /><span>${l}</span></a>`)}</nav>`}
    ${tour && (tour.kind === 'tip' || tour.under) && html`<${Wizard} key=${tour.kind === 'tip' ? tour.k : 'under'} id=${tour.id || tour.under} s=${s} set=${set} toast=${ui.toast} leaving=${tour.kind === 'tip' && tour.leaving} instant=${tour.instant || !!tour.under} held=${tour.kind === 'onb'} onClose=${ui.closeTour} />`}
    ${tour && tour.kind === 'onb' && html`<${Onboarding} key=${tour.k} s=${s} welcome=${tour.welcome} leaving=${tour.leaving} onDone=${(how, from) => { if (from) { const n = applyStart(s, from); if (n !== s) set(n); } armTips(); ui.tab('rankings'); if (how === 'skip' || tour.welcome) return ui.onbToTip(); ui.account(how === 'login' ? 'login' : 'create'); setTimeout(() => setTour(x => x && x.kind === 'onb' ? null : x), ms('slow') + 80); }} />`}

    ${acct && html`<${AccountFlow} key=${acct.k} mode=${acct.mode} s=${s} set=${set} toast=${ui.toast} leaving=${acct.leaving} onClose=${ui.closeAcct} />`}
    <div class=${cx('sbar', (fullscreen || night || (tour && !tour.leaving) || (acct && !acct.leaving)) && 'light')} aria-hidden="true">
      <span>9:41</span><i class="island"></i>
      <span class="sicons">
        <svg width="19" height="12" viewBox="0 0 19 12" fill="currentColor"><rect x="0" y="7.5" width="3.2" height="4.5" rx="1"/><rect x="5" y="5" width="3.2" height="7" rx="1"/><rect x="10" y="2.5" width="3.2" height="9.5" rx="1"/><rect x="15" y="0" width="3.2" height="12" rx="1"/></svg>
        <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor"><path d="M8.5 2.3c2.4 0 4.6.9 6.3 2.5l1.2-1.2A10.6 10.6 0 0 0 8.5.6 10.6 10.6 0 0 0 1 3.6l1.2 1.2a9 9 0 0 1 6.3-2.5Zm0 3.4c1.5 0 2.9.6 3.9 1.5l1.2-1.2a7.3 7.3 0 0 0-10.2 0l1.2 1.2c1-.9 2.4-1.5 3.9-1.5Zm0 3.4c.6 0 1.1.2 1.5.6L8.5 11.2 7 9.7c.4-.4.9-.6 1.5-.6Z"/></svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.8" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity=".45"/></svg>
      </span>
    </div>
    <i class=${cx('homeind', cardup && !night && 'dark')} aria-hidden="true"></i>
    ${toast && html`<div class=${cx('toast', toast.tone, fullscreen && 'hi', toast.out && 'out')} key=${toast.k} role="status">${toast.text}</div>`}
    ${sheet && html`<div class="layer">
      ${sheet.type === 'boards' && html`<${BoardsSheet} ...${props} rolled=${sheet.from === 'pull'} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'filter' && html`<${FilterSheet} ...${props} find=${sheet.from === 'find'} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'findcols' && html`<${FindColsSheet} ...${props} group=${sheet.group} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'cols' && html`<${ColsSheet} ...${props} group=${sheet.group} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'tiersys' && html`<${TierSysSheet} ...${props} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'onestat' && html`<${OneStatSheet} ...${props} groups=${sheet.groups} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'addto' && html`<${AddToSheet} ...${props} ids=${sheet.ids} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'newlist' && html`<${NewListSheet} ...${props} then=${sheet.then} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'pick' && html`<${PickSheet} ...${props} listId=${sheet.listId} group=${sheet.group} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'keeper' && html`<${KeeperSheet} ...${props} ids=${sheet.ids} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'keepcards' && html`<${KeeperCards} ...${props} team=${sheet.team} ids=${sheet.ids} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'adp' && html`<${AdpSheet} ...${props} id=${sheet.id} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'price' && html`<${PriceSheet} ...${props} Sheet=${Sheet} id=${sheet.id} name=${nm(BY_ID[sheet.id])} fromBoard=${sheet.fromBoard} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'restore' && html`<${RestoreSheet} ...${props} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'feedback' && html`<${FeedbackSheet} ...${props} onClose=${() => setSheet(null)} />`}
      ${sheet.type === 'share' && html`<${ShareSheet} ...${props} title=${sheet.title} ids=${sheet.ids} poll=${sheet.poll} list=${sheet.list} onClose=${() => setSheet(null)} />`}
    </div>`}
    ${confirm && html`<${Confirm} ...${confirm} onClose=${() => setConfirm(null)} />`}
  </div>`;
}

// Kyle (Dec 21): segmented controls slide their highlight to the new pick instead of jumping. One blue puck per .seg,
// moved with the move curve; a MutationObserver keeps every seg in the app in step (sheets and screens included).
const syncSegs = () => document.querySelectorAll('.seg').forEach(seg => {
  let p = seg.querySelector(':scope>.segpuck');
  if (!p) { p = document.createElement('i'); p.className = 'segpuck'; p.setAttribute('aria-hidden', 'true'); seg.appendChild(p); seg.classList.add('slides'); }
  const on = seg.querySelector(':scope>button.on');
  if (!on || !on.offsetWidth) { p.style.visibility = 'hidden'; p._placed = false; return; }
  const box = `translate(${on.offsetLeft}px,${on.offsetTop}px)`, w = on.offsetWidth + 'px', h = on.offsetHeight + 'px';
  if (p.style.transform === box && p.style.width === w && p.style.height === h) return;
  p.style.transition = p._placed ? '' : 'none';
  Object.assign(p.style, { transform: box, width: w, height: h, visibility: 'visible' });
  if (!p._placed) { p._placed = true; p.offsetWidth; p.style.transition = ''; }
});
let segRaf = 0;
const segSoon = () => { cancelAnimationFrame(segRaf); segRaf = requestAnimationFrame(syncSegs); };
const start = () => { const root = document.getElementById('root'); root.textContent = ''; render(html`<${App} boot=${S.load()} />`, root); requestAnimationFrame(() => { nameMax = 0; resyncStatW(); });
  new MutationObserver(segSoon).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); addEventListener('resize', segSoon); segSoon(); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start();
