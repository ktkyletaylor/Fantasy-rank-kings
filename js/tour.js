// Onboarding (Figma page "0 - Onboarding", 0.1-0.4) and per-feature wizard overlays
// (Figma 4.0 rankings wizard, 4.6.1 add tier wizard, 5.0 / 5.0.1 lists wizard; Compare and Find
// wizards were blank in Figma, so they follow the same layout).
// Kyle: replay onboarding from Profile; everything slides in and out with easing, nothing just vanishes.
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { Icon, TinyLock, awardIcon } from './icons.js';
import { BY_ID, PLAYERS, SPORTS, LIST_TEMPLATES, templateOpts, SEED_ORDER } from './data.js';
import * as S from './store.js';
import { ms } from './motion.js';

const cx = (...a) => a.filter(Boolean).join(' ');
// true one frame after mount, so the open is a CSS transition the close can reverse smoothly
function useShown() {
  const [on, setOn] = useState(false);
  useEffect(() => { let r2; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setOn(true)); }); return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); }; }, []);
  return on;
}

// ---------------------------------------------------------------- which tips have been seen
// Kept apart from the app state so a reset or restore never brings tips back by surprise.
const TKEY = 'frk:tips:v1';
let T = { seen: {}, auto: false };
try { T = { ...T, ...(JSON.parse(localStorage.getItem(TKEY) || '{}') || {}) }; } catch (e) { }
const saveT = () => { try { localStorage.setItem(TKEY, JSON.stringify(T)); } catch (e) { } };
export const TIPS = [
  ['rankings', 'Rankings', 'Quick add to a list', 'rankings'],
  ['tier', 'Tier', 'Add and rename tiers', 'plus'],
  ['lists', 'Lists', 'Create custom lists', 'list'],
  ['compare', 'Compare', 'Swipe to rank', 'compare'],
  ['find', 'Find', 'Search and select players', 'find'],
];
// Kyle (Dec 25): "The guides, wizards, and nudges should only be the first one you see them, assuming you were able to
// execute on that action." A tip is finished for good (T.done) once its action is done, before or after it showed. Seen
// but not done: it rests for the rest of this visit (SHOWN) and comes back the next time the app opens.
// Tips seen before this rule are counted as done, so nobody gets them all again.
if (!T.done) { T.done = { ...T.seen }; saveT(); }
const SHOWN = new Set();
export const tipSeen = id => !!T.done[id] || SHOWN.has(id);
// Kyle (Dec 22): a tip tied to an action (not a tab) shows the first time, while tips are on: e.g. the tier tip on the first + Add tier.
export const tipDue = id => T.auto && !tipSeen(id);
export const markTip = id => { SHOWN.add(id); T.seen[id] = 1; saveT(); };
export const doneTip = id => { if (!T.done[id]) { T.done[id] = 1; saveT(); } };
// Watches the saved state for each tip's action. Called by the App on every change.
const cnt = (s, id) => (s.lists || []).find(l => l.id === id)?.players?.length || 0;
const own = s => (s.lists || []).filter(l => !l.system && l.id !== 'compare').length;
const tierKey = s => JSON.stringify(s.tiers || {});
export function noteTipActions(a, b) {
  if (!a || !b || a === b) return;
  if (cnt(b, 'target') > cnt(a, 'target')) doneTip('rankings');                     // Target a Player
  if (own(b) > own(a)) doneTip('lists');                                             // Create Custom Lists
  if ((b.filters?.ranges || []).length > (a.filters?.ranges || []).length) doneTip('find');   // Find Players: a stat line
  if ((b.rankedCount || 0) > (a.rankedCount || 0)) { doneTip('duel2'); doneTip('compare'); }  // the first Compare call
  // the tier tip shows right after the first + Add tier, so only a tier change after seeing it counts
  if (T.seen.tier && tierKey(b) !== tierKey(a)) doneTip('tier');
}
// Tips pop up on a tab's first visit only after an onboarding run (the "new user" experience).
export const tipsAuto = () => T.auto;
export const armTips = () => { T = { seen: {}, done: {}, auto: true }; SHOWN.clear(); saveT(); try { localStorage.removeItem('frk:cardhint:v1'); } catch (e) { } };   // the player card swipe hint comes back too
export const setTipsAuto = on => { T.auto = on; saveT(); };

// ---------------------------------------------------------------- sideways pager (swipe or tap a dot)
function usePager(n, idx, setIdx) {
  const [dx, setDx] = useState(0);
  const st = useRef(null);
  const down = e => {
    if (e.button > 0 || e.target.closest('button,.nodrag')) return;
    st.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, w: e.currentTarget.clientWidth || 375 };
  };
  const move = e => {
    const t = st.current; if (!t || e.pointerId !== t.id) return;
    const ddx = e.clientX - t.x, ddy = e.clientY - t.y;
    if (!t.on) { if (Math.abs(ddx) < 8) return; if (Math.abs(ddy) > Math.abs(ddx)) { st.current = null; return; } t.on = true; try { e.currentTarget.setPointerCapture(t.id); } catch (_) { } }
    const edge = (idx === 0 && ddx > 0) || (idx === n - 1 && ddx < 0);
    setDx(edge ? ddx * 0.3 : ddx);    // rubber band at the ends
  };
  const up = e => {
    const t = st.current; st.current = null; if (!t) return;
    if (!t.on) { setDx(0); return 'tap'; }
    const ddx = e.clientX - t.x, far = Math.abs(ddx) > t.w * 0.22;
    if (far && ddx < 0 && idx < n - 1) setIdx(idx + 1);
    else if (far && ddx > 0 && idx > 0) setIdx(idx - 1);
    setDx(0);
  };
  return { dx, dragging: !!(st.current && st.current.on), on: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}
const Dots = ({ n, idx, go, cls }) => html`<div class=${cx('tdots', cls)}>${Array.from({ length: n }, (_, i) => html`<button class=${cx(i === idx && 'on')} aria-label=${`Page ${i + 1}`} onClick=${() => go(i)}></button>`)}</div>`;

// ---------------------------------------------------------------- players for the demos
const topIds = s => (s.order?.[s.sport] || PLAYERS.map(p => p.id)).filter(id => BY_ID[id]);
const hitters = s => topIds(s).filter(id => BY_ID[id].group === 'hitters');
// Dec 22 (Kyle): same as the app's rows: team • positions, and the keeper lock after the name.
const meta = p => html`${p.team}<i class="sp"></i>${p.pos.join('/')}`;
const nameLock = (s, p) => html`<span class="nmx">${p.first} ${p.last}</span>${S.inList(s, 'keepers', p.id) && html`<${TinyLock} />`}`;
// The board's first three columns, in the order the app shows them (your chosen columns, then the rest).
const demoCols = (s, p) => { const ch = s.cols?.[p.group] || [], all = (SPORTS.baseball.groups[p.group]?.stats || []).map(x => x[1]); return [...ch, ...all.filter(k => !ch.includes(k))].slice(0, 3); };
const IMG = id => `img/p/${id}.webp`;

// ---------------------------------------------------------------- onboarding
const LogoF = () => html`<svg class="tlogo" width="44" height="44" viewBox="0 0 44 44" aria-label="Fantasy Rank Kings" role="img"><rect width="44" height="44" rx="8" fill="#fff"/><path fill="#2172D1" fill-rule="evenodd" d="M22.875 26.1699C25.2249 27.0911 26.8889 29.379 26.8889 32.0556C26.8889 35.5457 24.0596 38.375 20.5694 38.375C17.0793 38.375 14.25 35.5457 14.25 32.0556C14.25 29.5292 15.7325 27.3491 17.875 26.3377V6.25H22.875H29.875V11.25H22.875V15H27.875V20H22.875V26.1699ZM20.5694 29.3472C22.0652 29.3472 23.2778 30.5598 23.2778 32.0556C23.2778 33.5513 22.0652 34.7639 20.5694 34.7639C19.0737 34.7639 17.8611 33.5513 17.8611 32.0556C17.8611 30.5598 19.0737 29.3472 20.5694 29.3472Z"/></svg>`;

function OnbRank({ s }) {
  const ids = topIds(s).slice(0, 4);
  return html`<div class="ocirc orank"><div class="olist">
    <div class="ohd">Overall <i class="tri"></i></div><div class="ocol"><span>☰</span>PLAYER</div>
    ${ids.map((id, i) => { const p = BY_ID[id]; return html`<div class=${cx('obrow', i === 1 && 'swapdn', i === 2 && 'swapup')}><b>${i + 1}</b><div><span>${nameLock(s, p)}</span><small>${meta(p)}</small></div></div>`; })}
  </div></div>`;
}
// Kyle (Dec 21): a finger swipes the right-hand player down; he sinks and Shohei Ohtani drops in from above,
// riding right behind him (conveyor, one direction). Plays once each time the slide comes on.
function OnbCompare({ s }) {
  const sho = PLAYERS.find(p => p.last === 'Ohtani' && p.group === 'hitters') || PLAYERS.find(p => p.last === 'Ohtani');
  const hs = hitters(s).filter(id => id !== sho?.id), withImg = hs.filter(id => BY_ID[id].img);
  const a = BY_ID[withImg[0] || hs[0]], b = BY_ID[withImg.find(id => BY_ID[id].team !== a.team && BY_ID[id].team !== sho?.team) || hs[1]];
  const st = [['R', 'r'], ['HR', 'hr'], ['RBI', 'rbi']];
  const face = p => p.img ? html`<img src=${IMG(p.id)} alt="" draggable="false" />` : null;
  const rider = (p, cls) => html`<div class=${cx('rd', cls)} style=${`--tc:${S.teamColor(p.team)}`}>${st.map(([, k]) => html`<b>${p.s[k] ?? '–'}</b>`)}${face(p)}${cls === 'out' && html`<i class="finger"></i>`}</div>`;
  return html`<div class="ocirc ocmp">
    <div class="half">${rider(a)}</div>
    <div class="half">${sho && rider(sho, 'in')}${rider(b, 'out')}</div>
    <div class="opill">${st.map(([l]) => html`<span>${l}</span>`)}<i class="tri dn"></i></div>
  </div>`;
}
// Kyle (Dec 21): the rows rise in from the bottom one after another, and the list is fuller, predictions included.
// Lists you don't have yet are filled in from the templates with sample counts so the slide never looks empty.
const ONB_DEMO = [['Breakouts', 'flame', '#E2532C', 12], ['Sleepers', 'zzz', '#7A4FD6', 8], ['Rookies to Watch', 'sparkle', '#00809E', 6],
  ['AL MVP Predictions', 'trophy', '#D6336C', 5, 'al-mvp'], ['NL MVP Predictions', 'trophy', '#2172D1', 5, 'nl-mvp'], ['AL Cy Young', 'trophy', '#FABD1B', 5, 'al-cy']];
function OnbLists({ s }) {
  const mine = s.lists.filter(l => l.id !== 'compare');
  const have = new Set(mine.map(l => l.name.toLowerCase()));
  const row = (name, icon, color, n, pred) => ({ name, icon: pred ? awardIcon(pred) : icon, color, n, pred });   // Dec 22: per-award icons
  const reg = mine.filter(l => l.kind !== 'prediction').map(l => row(l.name, l.icon, l.color, l.players.length));
  const pre = mine.filter(l => l.kind === 'prediction').map(l => row(l.name, 'trophy', l.color, l.players.length, l.predict || 1));
  for (const [n, i, c, k, p] of ONB_DEMO) if (!have.has(n.toLowerCase())) (p ? pre : reg).push(row(n, i, c, k, p));
  const sys = reg.filter(l => /^(keepers|target|watchlist|prospect watch|avoid)$/i.test(l.name)), own = reg.filter(l => !sys.includes(l));
  const items = [...sys.slice(0, 2), ...own.slice(0, 2), 'Predictions', ...pre.slice(0, 2)];
  return html`<div class="ocirc olists pop"><div class="occlip"><div class="olist">
    <div class="ohd">Lists</div>
    ${items.map((l, i) => typeof l === 'string' ? html`<div class="lrw lsec" style=${`--i:${i}`}>${l}</div>`
      : html`<div class="lrw" style=${`--i:${i}`}><span class="li" style=${`color:${l.color}`}><${Icon} n=${l.icon} s=${20} /></span><span>${l.name}</span><em>${l.n}</em></div>`)}
  </div></div></div>`;
}
function OnbLeague({ s }) {
  const teams = s.keeperTeams || [];
  const mine = teams.find(t => /brody/i.test(t.name)) || teams[0];
  const all = mine ? S.teamKeepers(s, mine.id) : (S.listById(s, 'keepers')?.players || []), ids = all.slice(0, 8);   // Kyle (Dec 21): show the whole keeper set (up to 8)
  return html`<div class="ocirc oleague pop"><div class="occlip"><div class="olist">
    <div class="ohd sm">${mine ? mine.name : 'My Team'}<small>${all.length} keepers</small></div>
    ${ids.map((id, i) => { const p = BY_ID[id]; return p && html`<div class="lrw" style=${`--i:${i}`}><span class="li lock"><${Icon} n="lock" s=${18} /></span><span>${p.first} ${p.last}<small>${meta(p)}</small></span></div>`; })}
  </div></div></div>`;
}
// Kyle (Dec 21): the three loose sparkles read as mistakes. Now a designed moment: a slow gold sunburst and a soft
// glow behind the crown, with eight stars evenly spaced on a ring that light up in turn around it.
const OnbCrown = () => html`<div class="ocirc ocrown"><i class="rays"></i><i class="glow"></i>
  <span class="ring">${Array.from({ length: 8 }, (_, i) => html`<i style=${`--k:${i}`}></i>`)}</span>
  <span class="cr"><${Icon} n="crown" s=${120} /></span></div>`;

// Kyle (Dec 22): onboarding opens up. Slide 1 is the circle; it grows into a big window onto the real app, one moment
// per slide (pictures of the real screens in img/onb). Rankings: a player moves up and back down. Photo view: a tap on
// Filters, then the faces wipe in with the leader in gold. Card, Compare duel, then "whose rankings" (the planned last
// step; only ours is live so far). The exit is unchanged: onboarding slides down onto the app.
const OIMG = n => `img/onb/${n}.webp`;
const SLIDES = [
  ['Rank em’', 'Who ya got #1 overall? Rank the players how you want, overall and by position.', 'rank'],
  ['See the faces', 'Prefer faces to numbers? Turn on Leaders in Filters for headshots and one stat, leader in gold.', 'photo'],
  ['Every player, one swipe', 'Tap a player for his card. Swipe up for the next one, down for the one before.', 'card'],
  ['Compare Players', 'Who would you rather have? Swipe to rank head to head, or poll your friends.', 'duel'],
  ['Whose rankings do you align with most?', 'Pick where you start. You can move anyone from there.', 'align'],
];
const WELCOME_LAST = ['Whose rankings do you align with most?', 'You’re one of the first to try it. Your rankings save on this phone. Tell us what you think in Profile › Help.'];
// Kyle (Dec 22): the last step really picks. Rank Kings is the real list; Yahoo, ESPN and the writer are made-up
// SAMPLE orders ("fake it for now"), marked Sample so nobody takes them for the real ones. Picking one starts the app on
// it, but never over rankings someone has already changed (a replay from Profile keeps their work).
const fnv = x => { let h = 2166136261; for (const ch of x) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const sampleOrder = (key, wild) => SEED_ORDER.map((id, i) => [id, i + ((fnv(id + ':' + key) % 1000) / 500 - 1) * wild * (1.5 + i * .22)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
const SOURCES = [['rk', 'Rank Kings', 'Our top 300', 0], ['yahoo', 'Yahoo', 'Draft room order', 2.6], ['espn', 'ESPN', 'Draft room order', 3.4], ['writer', 'Priya Castellano', 'Writer’s top 300', 4.2]];
const ORD = {};
export const startOrder = key => ORD[key] || (ORD[key] = key === 'rk' || !SOURCES.some(x => x[0] === key) ? SEED_ORDER.slice() : sampleOrder(key, SOURCES.find(x => x[0] === key)[3]));
const sameOrder = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
export const rankingsTouched = s => !sameOrder((s.order[s.sport] || []).filter(id => BY_ID[id]), startOrder(s.startFrom || 'rk').filter(id => BY_ID[id]));
export const applyStart = (s, key) => rankingsTouched(s) || (s.startFrom || 'rk') === key ? s : S.update(s, x => { x.order.baseball = startOrder(key); x.startFrom = key; });
const faces = key => startOrder(key).filter(id => BY_ID[id] && BY_ID[id].img).slice(0, 3);
function OnbPage({ k, s, pick, setPick }) {
  if (k === 'rank') return html`<div class="opg rank"><div class="oshot"><img src=${OIMG('rank')} alt="Rankings" draggable="false" /><i class="oblank"></i><i class="omv r2"></i><i class="omv r3"></i></div></div>`;
  if (k === 'photo') return html`<div class="opg photo"><img src=${OIMG('rank')} alt="" draggable="false" /><img class="oph" src=${OIMG('photo')} alt="Photo view" draggable="false" /><i class="oedge"></i><i class="otap"></i><span class="olbl">Filters › Leaders</span></div>`;
  if (k === 'align') { const kept = rankingsTouched(s);
    return html`<div class=${cx('opg', 'align', kept && 'kept')}><h4>Start from</h4>${SOURCES.map(([id, n, d, wild]) => html`<button class=${cx('osrc', pick === id && 'on')} aria-pressed=${pick === id} disabled=${kept} onClick=${() => setPick(id)}>
      <span class="otick" aria-hidden="true"><${Icon} n="check" s=${16} /></span><span class="oname"><b>${n}${wild > 0 && html`<em class="osample">Sample</em>`}</b><small>${d}</small></span>
      <span class="ofaces">${faces(id).map(x => html`<img src=${IMG(x)} alt="" draggable="false" />`)}</span></button>`)}
      ${kept && html`<p class="okept">You’ve already moved players, so your rankings stay as they are.</p>`}</div>`; }
  // Kyle (Dec 23): the real card, recorded from the app: three swipes with the real peek move (img/onb/card-swipe.webp, made by /tmp/acct/rec.cjs + mk.py)
  if (k === 'card') return html`<div class="opg card"><img src=${OIMG('card-swipe')} alt="Player card: swiping from one player to the next" draggable="false" /></div>`;
  return html`<div class=${cx('opg', k)}><img src=${OIMG(k)} alt="" draggable="false" /></div>`;
}
// Kyle (Dec 23): behind the splash logo, an even grid of tiny sports balls (baseball, football, basketball, puck), a
// shade lighter than the blue, ripples out from the logo and fades toward the edges (like Claude's artifact opener).
// When the splash ends, a second ring sweeps out from the middle and clears them, so nothing just vanishes.
function ballSprites(px) {
  const c = document.createElement('canvas'), n = 4; c.width = px * n; c.height = px; const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = px / 9; g.lineCap = 'round';
  const R = px * .36;
  for (let i = 0; i < n; i++) { g.save(); g.translate(i * px + px / 2, px / 2);
    if (i === 0) { g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.beginPath(); g.arc(-R * 1.25, 0, R * .8, -.75, .75); g.stroke(); g.beginPath(); g.arc(R * 1.25, 0, R * .8, Math.PI - .75, Math.PI + .75); g.stroke(); }
    if (i === 1) { g.rotate(-.6); g.beginPath(); g.ellipse(0, 0, R * 1.15, R * .7, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = px / 12; g.beginPath(); g.moveTo(-R * .45, 0); g.lineTo(R * .45, 0); g.stroke(); }
    if (i === 2) { g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = px / 14; g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke(); g.beginPath(); g.arc(-R * 1.5, 0, R, -.8, .8); g.stroke(); g.beginPath(); g.arc(R * 1.5, 0, R, Math.PI - .8, Math.PI + .8); g.stroke(); }
    if (i === 3) { g.beginPath(); g.ellipse(0, R * .25, R, R * .45, 0, 0, Math.PI); g.lineTo(-R, -R * .2); g.ellipse(0, -R * .2, R, R * .45, 0, Math.PI, 0, true); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = px / 14; g.beginPath(); g.ellipse(0, -R * .2, R * .95, R * .4, 0, 0, Math.PI); g.stroke(); }
    g.restore(); }
  return c;
}
function SplashBalls({ on, start }) {
  const cv = useRef(null), st = useRef({});
  st.current.on = on;
  useEffect(() => { if (!start) return; const c = cv.current; if (!c) return;
    if (!(ms('base') > 0)) { c.style.display = 'none'; return; }
    const d = Math.min(3, devicePixelRatio || 1), W = c.offsetWidth, H = c.offsetHeight; c.width = W * d; c.height = H * d;
    const g = c.getContext('2d'), P = 18, S = 11, sp = ballSprites(S * d * 2), cx0 = W / 2, cy0 = H / 2, M = Math.hypot(cx0, cy0);
    const cells = []; for (let y = cy0 % P - P; y < H + P; y += P) for (let x = cx0 % P - P; x < W + P; x += P) {
      const dd = Math.hypot(x - cx0, y - cy0); if (dd < 30) continue; cells.push([x, y, dd, (((Math.imul(Math.round(x / P) * 73856093 ^ Math.round(y / P) * 19349663, 2654435761) >>> 0) >>> 13) % 4)]); }
    let t0 = performance.now(), tEnd = 0, raf;
    const frame = now => { const t = now - t0; if (!st.current.on && !tEnd) tEnd = t;
      const r = t * .34, e = tEnd ? (t - tEnd) * .8 : -1; g.clearRect(0, 0, c.width, c.height);
      for (const [x, y, dd, k] of cells) { if (dd < e) continue;
        const edge = Math.max(0, 1 - dd / (M * .95)), band = Math.exp(-(((dd - r) / 46) ** 2)), a = edge * ((dd < r ? .11 : 0) + .26 * band) + (e > 0 ? .2 * Math.exp(-(((dd - e) / 22) ** 2)) * edge : 0);
        if (a < .01) continue; const z = S * (.7 + .3 * band) * d; g.globalAlpha = a;
        g.drawImage(sp, k * S * d * 2, 0, S * d * 2, S * d * 2, x * d - z / 2, y * d - z / 2, z, z); }
      if (e > M) { g.clearRect(0, 0, c.width, c.height); return; }
      raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf); }, [start]);
  return html`<canvas class="oballs" ref=${cv} aria-hidden="true"></canvas>`;
}
export function Onboarding({ s, leaving, onDone, welcome }) {
  const [idx, setIdx] = useState(0);
  const pg = usePager(SLIDES.length, idx, setIdx);
  const last = idx === SLIDES.length - 1;
  const shown = useShown();
  const stage = useRef(null);
  const [pick, setPick] = useState(() => s.startFrom || 'rk');
  const [pw, setPw] = useState(350);
  // Kyle (Dec 23): the logo opens as a splash in the middle of the blue, holds, then shrinks into its spot at the top
  // while the window, words and button slide up into place. --spy = how far the logo sits above the middle.
  const root = useRef(null), logo = useRef(null);
  const [sp, setSp] = useState(() => ms('base') > 1), [spy, setSpy] = useState(0);
  // Kyle (Dec 23): words right under the window, button right under the words. The words box is as tall as the
  // current slide's words, so a longer last step takes its room from the (empty) window, never from the button.
  const words = useRef(null), [wh, setWh] = useState(0);
  useEffect(() => { const el = words.current?.children[idx]; if (el) setWh(el.offsetHeight); }, [idx, pw]);
  // Kyle (Dec 24): hold on the splash logo for a beat, then zoom all the way into the baseball in the crown. The
  // baseball is a hole, so the zoom shows the first slide's circle through it; once the hole is the circle, the gold
  // clears outward from it, the words and button ride up, and the small logo drops in from the top.
  const zoom = useRef(null), zlogo = useRef(null), [zm, setZm] = useState(false), [ov, setOv] = useState(() => ms('base') > 1);
  useEffect(() => { const o = root.current, l = logo.current; if (!o || !l) return; let t, raf, gone = false;
    const run = () => { const z = zoom.current, zl = zlogo.current, w = stage.current?.querySelector('.owin');
      if (!z || !zl || !w || gone) { setSp(false); setOv(false); return; }
      const R = o.getBoundingClientRect(), C = w.getBoundingClientRect();
      const W = R.width, H = R.height, cx = C.left - R.left + C.width / 2, cy = C.top - R.top + C.height / 2, rc = C.width / 2;
      const BX = 59.6757 / 159, BY = 33.5743 / 159, BR = 6.09 / 159, L0 = l.offsetWidth * 3.4, x0 = W / 2 + L0 * (BX - .5), y0 = H / 2 + L0 * (BY - .5), r0 = L0 * BR;
      const io = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2, inn = k => k * k * k;
      const Z = ms('slow') * 2.6, X = ms('slow') * 1.3, D = Math.hypot(W, H), t0 = performance.now();
      setZm(true);
      const put = (hx, hy, hr, mr) => { const L = hr / BR; Object.assign(zl.style, { width: L + 'px', height: L + 'px', left: hx - L * BX + 'px', top: hy - L * BY + 'px' });
        const m = `radial-gradient(circle at ${hx}px ${hy}px, #0000 ${mr}px, #000 ${mr + .6}px)`; z.style.webkitMaskImage = z.style.maskImage = m; };
      const frame = now => { if (gone) return; const t = now - t0;
        if (t < Z) { const k = io(t / Z), hr = r0 * (rc / r0) ** k; put(x0 + (cx - x0) * k, y0 + (cy - y0) * k, hr, hr - .4); }
        else { if (!frame.done) { frame.done = true; setSp(false); } const k = Math.min(1, (t - Z) / X); put(cx, cy, rc, rc - .4 + (D - rc) * inn(k)); if (k >= 1) { setOv(false); return; } }
        raf = requestAnimationFrame(frame); };
      raf = requestAnimationFrame(frame); };
    // measured once the styles are in (the first frame can be unstyled); the hold starts from then
    const fit = () => { if (o.offsetHeight < 300 || l.offsetHeight > 80) return;
      setSpy(Math.round(o.offsetHeight / 2 - (l.offsetTop + l.offsetHeight / 2)));
      const z = zoom.current, zl = zlogo.current;
      if (z && zl && !t) { const L = l.offsetWidth * 3.4, hx = o.offsetWidth / 2 + L * (59.6757 / 159 - .5), hy = o.offsetHeight / 2 + L * (33.5743 / 159 - .5), mr = L * 6.09 / 159 - .4;
        Object.assign(zl.style, { width: L + 'px', height: L + 'px', left: o.offsetWidth / 2 - L / 2 + 'px', top: o.offsetHeight / 2 - L / 2 + 'px' });
        z.style.webkitMaskImage = z.style.maskImage = `radial-gradient(circle at ${hx}px ${hy}px, #0000 ${mr}px, #000 ${mr + .6}px)`; }
      if (!t) t = setTimeout(() => ms('base') > 1 ? run() : setSp(false), (welcome ? 0 : ms('slow')) + 3600); };   // Kyle (Dec 26): "make the splash hit a little longer" (was 2300)
    fit(); const ro = new ResizeObserver(fit); ro.observe(o); return () => { gone = true; ro.disconnect(); clearTimeout(t); cancelAnimationFrame(raf); }; }, []);
  useEffect(() => { const el = stage.current; if (!el) return;
    const fit = () => { const cs = getComputedStyle(el); setPw(Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, []);
  return html`<div ref=${root} class=${cx('onb', 'onb3', `at${idx}`, shown && !leaving && 'in', leaving && 'leaving', sp && 'osplash', sp && !spy && 'osplash0', zm && 'ozooming', welcome && 'boot')} style=${`--pw:${pw};--spy:${spy}px`} role="dialog" aria-label="Welcome to Fantasy Rank Kings">
    <div class="otop"><img ref=${logo} class="ologo" src="img/app/logo-art.svg" width="48" height="48" alt="RNK Kings" draggable="false" /><button class="oskip" onClick=${() => onDone('skip')}>SKIP</button></div>
    <div class="obody" ...${pg.on}>
      <div class="ostage" ref=${stage}><div class="owin"><div class=${cx('orail3', pg.dragging && 'drag')} style=${`transform:translateX(${-idx * pw + pg.dx}px)`}>
        ${SLIDES.map(([, , k]) => html`<${OnbPage} k=${k} s=${s} pick=${pick} setPick=${setPick} />`)}
      </div></div></div>
      <div class="owords" style=${wh ? `height:${wh}px` : ''}><div ref=${words} class=${cx('owrail', pg.dragging && 'drag')} style=${`transform:translateX(calc(${-idx * 100}% + ${pg.dx}px))`}>
        ${SLIDES.map(([t, d], i) => { if (welcome && i === SLIDES.length - 1) [t, d] = WELCOME_LAST; return html`<section class=${cx('ow', i === idx && 'on')} aria-hidden=${i !== idx}><h2>${t}</h2><p>${d}</p></section>`; })}
      </div></div>
    </div>
    <div class="obot">
      <button class="obtn" onClick=${() => last ? onDone('create', pick) : setIdx(idx + 1)}>${last ? (welcome ? 'Start ranking' : 'Create Account') : 'Next'}</button>
      ${!welcome && html`<button class="olink" onClick=${() => onDone('login', last ? pick : null)}>Log In</button>`}
      <${Dots} n=${SLIDES.length} idx=${idx} go=${setIdx} />
    </div>
    ${ov && html`<div class=${cx('ozoom', !spy && 'osplash0')} ref=${zoom} aria-hidden="true"><${SplashBalls} on=${sp && !zm} start=${!!spy} /><img ref=${zlogo} class="ozl" src="img/app/logo-art.svg" alt="" draggable="false" /></div>`}
  </div>`;
}

// ---------------------------------------------------------------- wizard visuals
function DemoRow({ p, rank, cls, s, children, nostats }) {
  return html`<div class=${cx('wrow', cls)}><div class="wmain"><b class="trk">${rank}</b>
    <div class="twho"><span>${nameLock(s, p)}</span><small>${meta(p)}</small></div>
    ${!nostats && demoCols(s, p).map(k => html`<span class="wc">${p.s[k] ?? '–'}</span>`)}</div>${children}</div>`;
}
function VisQuickAdd({ s }) {
  const ids = topIds(s).slice(3, 6), ps = ids.map(id => BY_ID[id]);
  return html`<div class="wvis">
    <div class="wband qa2 qa3">
      <${DemoRow} s=${s} p=${ps[0]} rank=${4} />
      <div class="wslide"><div class="wdrawer"><span class="qd qav"><${Icon} n="avoid" s=${32} /></span><span class="qd qtg"><${Icon} n="target" s=${32} /></span><span class="qd qad"><${Icon} n="plusc" s=${32} /></span><i class="qtap"></i></div>
        <${DemoRow} s=${s} p=${ps[1]} rank=${5} cls="pull" nostats><i class="finger trail"></i></${DemoRow}></div>
      <${DemoRow} s=${s} p=${ps[2]} rank=${6} />
    </div>
    <ul class="wlegend">
      <li><span class="lg green"><${Icon} n="target" s=${28} /></span><p><b>Target Players</b> you want to keep on your radar.</p></li>
      <li><span class="lg"><${Icon} n="pluso" s=${28} /></span><p>Add players to your Compare bucket or to a custom list.</p></li>
    </ul>
  </div>`;
}
// Kyle (Dec 21): more players, a tier that fits them, and a rename. Uses the board's own tier that holds ranks ~4-8
// (Stars by default): pulling its 3rd and 4th players apart opens the next level down, then the name is retyped.
const NEXT_TIER = { 'The Unmatched': 'The Elite', 'The Elite': 'The Near Elite', 'The Near Elite': 'Every Day Starters', 'Every Day Starters': 'Solid Contributors', 'Solid Contributors': 'Upside Plays',
  'Super Stars': 'Stars', 'Stars': 'Rising Stars', 'Rising Stars': 'Solid Contributors', 'Reliable Starters': 'Solid Contributors', 'Useful Pieces': 'Sleepers', 'Long Shots': 'Deep Cuts' };
function VisTier({ s }) {
  const all = topIds(s), tiers = (s.tiers?.[s.sport] || s.tiers?.baseball || {}).overall || [[0, 'The Unmatched'], [3, 'The Elite']];
  const t = [...tiers].reverse().find(x => x[0] <= 3) || tiers[0], t0 = t[0], name = t[1];
  const ps = all.slice(t0, t0 + 5).map(id => BY_ID[id]);
  const row = (p, i) => html`<${DemoRow} s=${s} p=${p} rank=${t0 + i + 1} />`;
  return html`<div class="wvis"><div class="wband tierdemo t5">
    <div class="tup"><div class="thdr">${name}</div>${ps.slice(0, 3).map(row)}<i class="finger vt f1"></i></div>
    <div class="tseam"><i class="tfg"></i><i class="tfb"><span class="trm">Remove</span><span class="tsw"><span class="tnm"><span class="n1">${NEXT_TIER[name] || 'New Tier'}</span><span class="n2">My Guys</span><i class="caret"></i></span><i class="tap"></i><i class="tap2"></i></span></i></div>
    <div class="tdn">${ps.slice(3).map((p, i) => row(p, i + 3))}<i class="finger vt f2"></i></div>
  </div></div>`;
}
// Dec 22: LIST_TEMPLATES lost its predictions; the tip adds two real prediction lists back (same shape as the create sheet's).
const TIP_LISTS = () => [...LIST_TEMPLATES, ['AL MVP', 'trophy', '#FABD1B', 'al-mvp'], ['NL MVP', 'trophy', '#FABD1B', 'nl-mvp']];
function VisLists({ s, picked, setPicked }) {
  const have = new Set(s.lists.map(l => l.name.toLowerCase()));
  // Kyle (Dec 24): nothing may cover the X. The list stops above it and scrolls for the rest.
  const box = useRef(null), [room, setRoom] = useState(0);
  useEffect(() => { const m = box.current, w = m?.closest('.wiz'), x = w?.querySelector('.wclose'); if (!m || !x) return;
    const r = x.offsetTop - 16 - (m.getBoundingClientRect().top - w.getBoundingClientRect().top); if (r < m.scrollHeight) setRoom(Math.max(120, Math.round(r))); }, []);
  // Until you tap one yourself, a finger taps two of them on a loop (Figma 5.0 -> 5.0.1).
  return html`<div class="wvis"><div ref=${box} class=${cx('wband wlists nodrag', !picked.length && 'demo', room && 'fit')} style=${room ? `max-height:${room}px` : ''}>${TIP_LISTS().map(([name, icon, color, predict], i) => {
    const got = have.has(name.toLowerCase()), on = picked.includes(name);
    return html`<button class=${cx('wl', on && 'on', got && 'got')} style=${`--i:${i}`} disabled=${got} onClick=${() => setPicked(on ? picked.filter(x => x !== name) : [...picked, name])}>
      <span class="li" style=${`color:${color}`}><${Icon} n=${predict ? awardIcon(predict) : icon} s=${26} /></span><b>${name}</b>
      ${got ? html`<small>Added</small>` : html`<span class=${cx('pl', (i === 1 || i === 3) && 'd' + i)}><${Icon} n=${on ? 'checkc' : 'pluso'} s=${32} /><span class="plf"><${Icon} n="checkc" s=${32} /></span><i class="tap"></i></span>`}</button>`;
  })}</div></div>`;
}
function VisCompare({ s }) {
  const hs = hitters(s), withImg = hs.filter(id => BY_ID[id].img);
  const a = BY_ID[withImg[2] || hs[2]], b = BY_ID[withImg.find((id, i) => i > 2 && BY_ID[id].team !== a.team) || hs[3]];
  const side = (p, cls) => html`<div class=${cx('cside', cls)} style=${`--tc:${S.teamColor(p.team)}`}><b>${p.first[0]}. ${p.last}</b><small>${p.team}</small>
    ${p.img ? html`<img src=${IMG(p.id)} alt="" draggable="false" />` : html`<span class="noimg"><${Icon} n="profile" s=${48} /></span>`}${cls === 'go' && html`<i class="finger"></i>`}</div>`;
  return html`<div class="wvis"><div class="wband cdemo">${side(a, 'go')}${side(b, 'stay')}<span class="cor">or</span></div>
    <div class="wcap"><span><${Icon} n="up" s=${18} />Rank higher</span><span><${Icon} n="down" s=${18} />Drop lower</span></div></div>`;
}
// Kyle (Dec 21): the Find tip leads with stat lines: tap ".300+ AVG" and "20+ SB", the matches rise in.
const fmt3 = v => v == null ? '–' : typeof v === 'number' ? v.toFixed(3).replace(/^0/, '') : v;
// Kyle (Dec 22): .300+ AVG is already on, so its hitters are already listed. A tap on 20+ SB narrows it: the players
// who don't steal slide out and the ones who fit both close up. Real numbers from the app's data.
function VisFind({ s }) {
  const hs = hitters(s).map(id => BY_ID[id]), n = v => +v || 0;
  const avg = hs.filter(p => n(p.s.avg) >= .3), both = avg.filter(p => n(p.s.sb) >= 20).slice(0, 2);
  // Kyle (Dec 24): the list must never reach the X. It shows only as many whole rows as fit above it (measured), plays
  // once and rests on the two matches.
  const box = useRef(null), [nmax, setNmax] = useState(5);
  useEffect(() => { const m = box.current, w = m?.closest('.wiz'), x = w?.querySelector('.wclose'); if (!m || !x) return;
    const room = x.offsetTop - 16 - (m.getBoundingClientRect().top - w.getBoundingClientRect().top);
    setNmax(Math.max(both.length || 1, Math.min(5, Math.floor((room - 36) / 60)))); }, []);
  const keep = [...avg.filter(p => !both.includes(p)).slice(0, Math.max(0, nmax - both.length)), ...both];   // both matches always shown
  const rows = avg.filter(p => keep.includes(p));                                                                // board order
  let k = 0;
  const pos = rows.map(p => both.includes(p) ? k++ : -1);
  const chips = ['.300+ AVG', '20+ SB', '30+ HR', '90+ Runs', '90+ RBI', '.850+ OPS'];   // same words as the Find sheet's chips
  // Columns follow the real Find screen: the stat lines you picked first, then your Find columns (R, HR, RBI by default).
  const all = SPORTS.baseball.groups.hitters, mineF = (s.findCols?.hitters || []).filter(k => all.stats.some(x => x[1] === k));
  const fk = mineF.length ? mineF : all.compare.slice(1, 4);
  const k1 = [...new Set(['avg', ...fk])].slice(0, 3), k2 = [...new Set(['avg', 'sb', ...fk])].slice(0, 3);
  const lab = k => (all.stats.find(x => x[1] === k) || [k.toUpperCase()])[0];
  const val = (p, k) => k === 'avg' ? fmt3(p.s.avg) : p.s[k] ?? '–';
  const cell = (a, b, cls) => a === b ? html`<span class=${cls}>${a}</span>` : html`<span class=${cx(cls, 'swap')}><i>${a}</i><i>${b}</i></span>`;
  return html`<div class="wvis"><div class="wband fdemo2 fd3 fd4">
    <div class="fchips">${chips.map((c, i) => html`<span class=${cx('fch', i < 2 && 'c' + i)} style=${`--i:${i}`}>${c}${i === 1 && html`<i class="tap"></i>`}</span>`)}</div>
    <div class="fmatch" ref=${box} key=${nmax} style=${`--h0:${36 + rows.length * 60}px;--h1:${36 + Math.max(1, both.length) * 60}px`}>
      <div class="fmhead"><b>Matches</b>${k1.map((k, j) => cell(lab(k), lab(k2[j]), ''))}</div>
      ${rows.map((p, i) => html`<div class=${cx('fmr', pos[i] < 0 ? 'drop' : 'keep')} style=${`top:${36 + i * 60}px;--i:${i};--dy:${(pos[i] - i) * 60}px`}><b class="frk">${S.overallRank(s, p.id) || '–'}</b><div class="twho"><span>${p.first} ${p.last}</span><small>${meta(p)}</small></div>
        ${k1.map((k, j) => cell(val(p, k), val(p, k2[j]), 'fv'))}</div>`)}
    </div>
  </div></div>`;
}

// id -> pages [title, copy, Visual]
const WIZ = {
  // Kyle (Dec 22): the first Rankings visit teaches only the drawer; the tier tip waits for the first time they add a tier.
  // Kyle (Dec 23): the tip only targets (no Avoid), and the words say what it really does.
  rankings: [['Target a Player', 'Pull a player’s name to the right, then tap the target to keep him on your radar. Tap it again to let him go.', VisQuickAdd]],
  tier: [['Add a Tier', 'Pull two players apart to add a tier between them. Tap its name to rename it, or swipe it left to remove it.', VisTier]],
  lists: [['Create Custom Lists', 'Create your own lists of players. Here are some examples of types of lists you can make and even share to your friends…', VisLists]],
  compare: [['Swipe to Rank', 'Who would you rather have? Swipe a player up to rank them higher, or down to drop them. Every call updates all your boards.', VisCompare]],
  find: [['Find Players', 'Find a specific kind of player. Find a player with .300+ AVG and 20+ SB: tap both to see everyone who fits.', VisFind]],
};

// instant: already in place (no slide up). held: onboarding still covers it, so the demo waits (Kyle, Dec 22).
export function Wizard({ id, s, set, leaving, onClose, toast, instant, held }) {
  const pages = WIZ[id] || WIZ.rankings;
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState([]);
  const pg = usePager(pages.length, idx, setIdx);
  const [t, d, V] = pages[idx];
  const shown = useShown();
  const up = e => { if (pg.on.onPointerUp(e) === 'tap' && !e.target.closest('button,.nodrag') && idx < pages.length - 1) setIdx(idx + 1); };
  const create = () => {
    let ns = s;
    for (const name of picked) { const tp = TIP_LISTS().find(x => x[0] === name); if (tp) [ns] = S.createList(ns, templateOpts(tp)); }
    set(ns); toast(`${picked.length} ${picked.length === 1 ? 'list' : 'lists'} added`, 'green'); onClose();
  };
  return html`<div class=${cx('wiz', (shown || instant) && !leaving && 'in', leaving && 'leaving', instant && 'instant', held && 'held')} role="dialog" aria-label=${t} ...${pg.on} onPointerUp=${up}>
    <div class="wpages" style=${`transform:translateX(calc(${-idx * 100}% + ${pg.dx}px))`}>
      ${pages.map(([pt, pd, PV], i) => html`<section class=${cx('wpage', i === idx && 'on')} aria-hidden=${i !== idx}>
        <div class="wcopy"><h2>${pt}</h2><p>${pd}</p></div>
        <${PV} s=${s} picked=${picked} setPicked=${setPicked} /></section>`)}
    </div>
    ${pages.length > 1 && html`<${Dots} n=${pages.length} idx=${idx} go=${setIdx} cls="wd" />`}
    <button class=${cx('wclose', picked.length && 'hide')} aria-label="Close tips" onClick=${onClose}><${Icon} n="close" s=${32} /></button>
    <div class=${cx('wcta nodrag', picked.length && 'on')}><button onClick=${create}>Create ${picked.length || ''} ${picked.length === 1 ? 'List' : 'Lists'}</button>
      <button class="skip" onClick=${() => setPicked([])}>Not now</button></div>
  </div>`;
}

// Delay helper so the App can keep an overlay mounted while it slides out.
export const outMs = () => ms('slow');
