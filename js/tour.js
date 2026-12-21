// Onboarding (Figma page "0 - Onboarding", 0.1-0.4) and per-feature wizard overlays
// (Figma 4.0 rankings wizard, 4.6.1 add tier wizard, 5.0 / 5.0.1 lists wizard; Compare and Find
// wizards were blank in Figma, so they follow the same layout).
// Kyle: replay onboarding from Profile; everything slides in and out with easing, nothing just vanishes.
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { Icon, TinyLock } from './icons.js';
import { BY_ID, PLAYERS, LIST_TEMPLATES } from './data.js';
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
  ['rankings', 'Rankings', 'Quick add and new tiers', 'rankings'],
  ['lists', 'Lists', 'Create custom lists', 'list'],
  ['compare', 'Compare', 'Swipe to rank', 'compare'],
  ['find', 'Find', 'Search and select players', 'find'],
];
export const tipSeen = id => !!T.seen[id];
export const markTip = id => { T.seen[id] = 1; saveT(); };
// Tips pop up on a tab's first visit only after an onboarding run (the "new user" experience).
export const tipsAuto = () => T.auto;
export const armTips = () => { T = { seen: {}, auto: true }; saveT(); try { localStorage.removeItem('frk:cardhint:v1'); } catch (e) { } };   // the player card swipe hint comes back too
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
const meta = p => `${p.team} - ${p.pos.join(',')}`;
const IMG = id => `img/p/${id}.webp`;

// ---------------------------------------------------------------- onboarding
const LogoF = () => html`<svg class="tlogo" width="44" height="44" viewBox="0 0 44 44" aria-label="Fantasy Rank Kings" role="img"><rect width="44" height="44" rx="8" fill="#fff"/><path fill="#2172D1" fill-rule="evenodd" d="M22.875 26.1699C25.2249 27.0911 26.8889 29.379 26.8889 32.0556C26.8889 35.5457 24.0596 38.375 20.5694 38.375C17.0793 38.375 14.25 35.5457 14.25 32.0556C14.25 29.5292 15.7325 27.3491 17.875 26.3377V6.25H22.875H29.875V11.25H22.875V15H27.875V20H22.875V26.1699ZM20.5694 29.3472C22.0652 29.3472 23.2778 30.5598 23.2778 32.0556C23.2778 33.5513 22.0652 34.7639 20.5694 34.7639C19.0737 34.7639 17.8611 33.5513 17.8611 32.0556C17.8611 30.5598 19.0737 29.3472 20.5694 29.3472Z"/></svg>`;

function OnbRank({ s }) {
  const ids = topIds(s).slice(0, 4);
  return html`<div class="ocirc orank"><div class="olist">
    <div class="ohd">Overall <i class="tri"></i></div><div class="ocol"><span>☰</span>PLAYER</div>
    ${ids.map((id, i) => { const p = BY_ID[id]; return html`<div class=${cx('obrow', i === 1 && 'swapdn', i === 2 && 'swapup')}><b>${i + 1}</b><div><span>${S.inList(s, 'keepers', id) && html`<${TinyLock} />`}${p.first} ${p.last}</span><small>${meta(p)}</small></div></div>`; })}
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
  ['AL MVP Predictions', 'trophy', '#D6336C', 5, 1], ['NL MVP Predictions', 'trophy', '#2172D1', 5, 1], ['AL Cy Young', 'trophy', '#FABD1B', 5, 1]];
function OnbLists({ s }) {
  const mine = s.lists.filter(l => l.id !== 'compare');
  const have = new Set(mine.map(l => l.name.toLowerCase()));
  const row = (name, icon, color, n, pred) => ({ name, icon: pred ? 'trophygold' : icon, color, n, pred });
  const reg = mine.filter(l => l.kind !== 'prediction').map(l => row(l.name, l.icon, l.color, l.players.length));
  const pre = mine.filter(l => l.kind === 'prediction').map(l => row(l.name, 'trophy', l.color, l.players.length, 1));
  for (const [n, i, c, k, p] of ONB_DEMO) if (!have.has(n.toLowerCase())) (p ? pre : reg).push(row(n, i, c, k, p));
  const sys = reg.filter(l => /^(keepers|target|watchlist|avoid)$/i.test(l.name)), own = reg.filter(l => !sys.includes(l));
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

const SLIDES = [
  ['Rank em’', 'Who ya got #1 overall? Rank the players how you want, overall and by position.', OnbRank],
  ['Compare Players', 'Who would you rather have? Swipe to rank head to head, or poll your friends to see what they think.', OnbCompare],
  ['Create Custom Lists', 'Make a custom list for your MVP Predictions, or Rookies you want to keep an eye on, or any kind of list.', OnbLists],
  ['Recreate Your League', 'Recreate your league to track dynasty and keeper leagues.', OnbLeague],
  ['Rule Your League', 'So long spreadsheets. Your rankings, lists and tiers all live right here.', OnbCrown],
];

// welcome: the first-launch version for league-mates (Kyle, Dec 21): no sign-up, the last slide says how it works.
const WELCOME_LAST = ['Rule Your League', 'You’re one of the first to try it. Your rankings save on this phone. Tell us what you think in Profile › Send feedback.'];
export function Onboarding({ s, leaving, onDone, welcome }) {
  const [idx, setIdx] = useState(0);
  const pg = usePager(SLIDES.length, idx, setIdx);
  const last = idx === SLIDES.length - 1;
  const shown = useShown();
  return html`<div class=${cx('onb', shown && !leaving && 'in', leaving && 'leaving')} role="dialog" aria-label="Welcome to Fantasy Rank Kings">
    <div class="otop"><${LogoF} /><button class="oskip" onClick=${() => onDone('skip')}>SKIP</button></div>
    <div class="otrack" ...${pg.on}>
      <div class=${cx('orail', pg.dragging && 'drag')} style=${`transform:translateX(calc(${-idx * 100}% + ${pg.dx}px))`}>
        ${SLIDES.map(([t, d, V], i) => { if (welcome && i === SLIDES.length - 1) [t, d] = WELCOME_LAST; return html`<section class=${cx('oslide', i === idx && 'on')} aria-hidden=${i !== idx}>
          <${V} s=${s} /><h2>${t}</h2><p>${d}</p></section>`; })}
      </div>
    </div>
    <div class="obot">
      <button class="obtn" onClick=${() => last ? onDone('create') : setIdx(idx + 1)}>${last ? (welcome ? 'Get Started' : 'Create Account') : 'Next'}</button>
      <${Dots} n=${SLIDES.length} idx=${idx} go=${setIdx} />
      ${welcome ? html`<span class="olink ospace" aria-hidden="true"> </span>` : html`<button class="olink" onClick=${() => onDone('login')}>Log In</button>`}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- wizard visuals
function DemoRow({ p, rank, cls, s, children, nostats }) {
  return html`<div class=${cx('wrow', cls)}><div class="wmain"><b class="trk">${rank}</b>
    <div class="twho"><span>${S.inList(s, 'keepers', p.id) && html`<${TinyLock} />`}${p.first} ${p.last}</span><small>${meta(p)}</small></div>
    ${!nostats && html`<span class="wc">${p.s.age}</span><span class="wc">${p.s.avg ?? p.s.era}</span><span class="wc">${p.s.hr ?? p.s.k}</span>`}</div>${children}</div>`;
}
function VisQuickAdd({ s }) {
  const ids = topIds(s).slice(3, 6), ps = ids.map(id => BY_ID[id]);
  return html`<div class="wvis">
    <div class="wband">
      <${DemoRow} s=${s} p=${ps[0]} rank=${4} />
      <div class="wslide"><div class="wdrawer"><${Icon} n="avoid" s=${30} /><${Icon} n="target" s=${30} /><span class="dplus"><${Icon} n="plusc" s=${30} /></span></div>
        <${DemoRow} s=${s} p=${ps[1]} rank=${5} cls="pull" nostats><i class="finger trail"></i></${DemoRow}></div>
      <${DemoRow} s=${s} p=${ps[2]} rank=${6} />
    </div>
    <ul class="wlegend">
      <li><span class="lg green"><${Icon} n="target" s=${28} /></span><p><b>Target Players</b> you want to keep on your radar.</p></li>
      <li><span class="lg red"><${Icon} n="avoid" s=${28} /></span><p><b>Avoid Players</b> you would rather not have on your team.</p></li>
      <li><span class="lg"><${Icon} n="pluso" s=${28} /></span><p>Add players to your Compare bucket or to a custom list.</p></li>
    </ul>
  </div>`;
}
// Kyle (Dec 21): more players, a tier that fits them, and a rename. Uses the board's own tier that holds ranks ~4-8
// (Stars by default): pulling its 3rd and 4th players apart opens the next level down, then the name is retyped.
const NEXT_TIER = { 'Super Stars': 'Stars', 'Stars': 'Rising Stars', 'Rising Stars': 'Solid Contributors', 'Reliable Starters': 'Solid Contributors', 'Useful Pieces': 'Sleepers', 'Long Shots': 'Deep Cuts' };
function VisTier({ s }) {
  const all = topIds(s), tiers = (s.tiers?.[s.sport] || s.tiers?.baseball || {}).overall || [[0, 'Super Stars'], [3, 'Stars']];
  const t = [...tiers].reverse().find(x => x[0] <= 3) || tiers[0], t0 = t[0], name = t[1];
  const ps = all.slice(t0, t0 + 5).map(id => BY_ID[id]);
  const row = (p, i) => html`<${DemoRow} s=${s} p=${p} rank=${t0 + i + 1} />`;
  return html`<div class="wvis"><div class="wband tierdemo t5">
    <div class="tup"><div class="thdr">${name}</div>${ps.slice(0, 3).map(row)}<i class="finger vt f1"></i></div>
    <div class="tseam"><i class="tfg"></i><i class="tfb"><span class="tnm"><span class="n1">${NEXT_TIER[name] || 'New Tier'}</span><span class="n2">Almost Stars</span><i class="caret"></i></span><i class="tap"></i></i></div>
    <div class="tdn">${ps.slice(3).map((p, i) => row(p, i + 3))}<i class="finger vt f2"></i></div>
  </div></div>`;
}
function VisLists({ s, picked, setPicked }) {
  const have = new Set(s.lists.map(l => l.name.toLowerCase()));
  // Until you tap one yourself, a finger taps two of them on a loop (Figma 5.0 -> 5.0.1).
  return html`<div class="wvis"><div class=${cx('wband wlists nodrag', !picked.length && 'demo')}>${LIST_TEMPLATES.map(([name, icon, color], i) => {
    const got = have.has(name.toLowerCase()), on = picked.includes(name);
    return html`<button class=${cx('wl', on && 'on', got && 'got')} style=${`--i:${i}`} disabled=${got} onClick=${() => setPicked(on ? picked.filter(x => x !== name) : [...picked, name])}>
      <span class="li" style=${`color:${color}`}><${Icon} n=${icon} s=${26} /></span><b>${name}</b>
      ${got ? html`<small>Added</small>` : html`<span class=${cx('pl', (i === 1 || i === 3) && 'd' + i)}><${Icon} n=${on ? 'plusc' : 'pluso'} s=${28} /><span class="plf"><${Icon} n="plusc" s=${28} /></span><i class="tap"></i></span>`}</button>`;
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
function VisFind({ s }) {
  const hs = hitters(s).map(id => BY_ID[id]), n = v => +v || 0;
  let hit = hs.filter(p => n(p.s.avg) >= .3 && n(p.s.sb) >= 20);
  if (!hit.length) hit = hit.concat(hs.filter(p => !hit.includes(p) && n(p.s.sb) >= 20).sort((x, y) => n(y.s.avg) - n(x.s.avg)));
  hit = hit.slice(0, 3);
  const chips = ['.300+ AVG', '20+ SB', '30+ HR', '90+ R', '90+ RBI', '.850+ OPS'];
  return html`<div class="wvis"><div class="wband fdemo2">
    <div class="fchips">${chips.map((c, i) => html`<span class=${cx('fch', i < 2 && 'c' + i)} style=${`--i:${i}`}>${c}${i < 2 && html`<i class="tap"></i>`}</span>`)}</div>
    <div class="fmatch" style=${`height:${40 + hit.length * 56}px`}>
      <div class="fmhead"><b>Matches</b><span>AVG</span><span>SB</span></div>
      ${hit.map((p, i) => html`<div class="fmr" style=${`--i:${i}`}><div class="twho"><span>${p.first} ${p.last}</span><small>${meta(p)}</small></div>
        <span class="fv">${fmt3(p.s.avg)}</span><span class="fv">${p.s.sb ?? '–'}</span></div>`)}
    </div>
  </div></div>`;
}

// id -> pages [title, copy, Visual]
const WIZ = {
  rankings: [['Quick Add a Player to a List', 'Add a player to a list by pulling the player’s name to the right.', VisQuickAdd],
    ['Add a Tier', 'Pull players apart to quickly add a tier.', VisTier]],
  lists: [['Create Custom Lists', 'Create your own lists of players. Here are some examples of types of lists you can make and even share to your friends…', VisLists]],
  compare: [['Swipe to Rank', 'Who would you rather have? Swipe a player up to rank them higher, or down to drop them. Every call updates all your boards.', VisCompare]],
  find: [['Find Players', 'Find a specific kind of player. Tap stat lines like .300+ AVG and 20+ SB to see everyone who fits.', VisFind]],
};

export function Wizard({ id, s, set, leaving, onClose, toast }) {
  const pages = WIZ[id] || WIZ.rankings;
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState([]);
  const pg = usePager(pages.length, idx, setIdx);
  const [t, d, V] = pages[idx];
  const shown = useShown();
  const up = e => { if (pg.on.onPointerUp(e) === 'tap' && !e.target.closest('button,.nodrag') && idx < pages.length - 1) setIdx(idx + 1); };
  const create = () => {
    let ns = s;
    for (const name of picked) { const tp = LIST_TEMPLATES.find(x => x[0] === name); if (tp) [ns] = S.createList(ns, { name: tp[0], icon: tp[1], color: tp[2] }); }
    set(ns); toast(`${picked.length} ${picked.length === 1 ? 'list' : 'lists'} added`, 'green'); onClose();
  };
  return html`<div class=${cx('wiz', shown && !leaving && 'in', leaving && 'leaving')} role="dialog" aria-label=${t} ...${pg.on} onPointerUp=${up}>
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
