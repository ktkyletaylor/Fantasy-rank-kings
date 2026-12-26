// The app itself: tabs, the stack of open screens, sheets, toasts and saving. Kyle (Dec 23): app.js is split by screen.
// js/screens/ holds the rest: shared.js (small parts, photos, sheets, headers) and table.js (player rows, columns, sideways
// scroll) and gestures.js (drag, pull down, pull apart, swipes) are used by everything; then one file per screen:
// rankings, filters, card, lists, find, compare, keepers, share, profile, motionlab. Screens import from shared, table and
// gestures, never from app.js. A new file goes in SHELL in sw.js and as a modulepreload in index.html.
import { html, render, Component, useState, useEffect, useLayoutEffect, useRef, useMemo } from './vendor/preact-htm.js';
import { Icon } from './icons.js';
import { BY_ID } from './data.js';
import { Onboarding, Wizard, TIPS, tipSeen, tipDue, markTip, tipsAuto, armTips, applyStart, noteTipActions } from './tour.js';
import { AccountFlow } from './account.js';
import { ms, cb, motion } from './motion.js';
import { PriceSheet } from './auction.js';
import { glideTop } from './moments.js';
import { nm, cx, PHOTO_REV, Sheet, Confirm, reduceMotion } from './screens/shared.js';
import { remeasure, FONT_REV, whenFont } from './screens/table.js';
import { cascadeTabs } from './screens/tabcascade.js';
import { Rankings, BoardsSheet, OneStatSheet } from './screens/rankings.js';
import { TierPick } from './screens/tierpick.js';
import { FilterSheet, ColsSheet } from './screens/filters.js';
import { AdpSheet, PlayerCard } from './screens/card.js';
import { Lists, ListDetail, NewListSheet, PickSheet, AddToSheet } from './screens/lists.js';
import { ShareSheet } from './screens/share.js';
import { AutoBackups, RestoreSheet, FeedbackSheet, MeSheet, SettingsPage, TeamColors, Profile } from './screens/profile.js';
import { FindColsSheet, Find } from './screens/find.js';
import { MotionLab } from './screens/motionlab.js';
import { Hearts } from './screens/hearts.js';
import { KeeperCards, KeeperSheet, KeeperTeams } from './screens/keepers.js';
import { LeagueSetup, LeagueSheet } from './screens/leagues.js';
import { CompareHome, Duel, startCompare, morphRef } from './screens/compare.js';
import { edgeBack } from './screens/gestures.js';
import * as S from './store.js';
import * as E from './engine.js';
import * as B from './backup.js';
import * as Copy from './claudecopy.js';

// Kyle (Dec 21): league-mates opening the shared link for the first time get a short welcome. Anyone who already
// has saved rankings (Kyle) never sees it by surprise. Checked before the app saves anything.
const WKEY = 'frk:welcome:v1';
const NEW_USER = (() => { try { return !localStorage.getItem('frk:v2') && !localStorage.getItem(WKEY); } catch (e) { return false; } })();
try { localStorage.setItem(WKEY, '1'); } catch (e) { }
function TabIcon({ k, i, n }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduceMotion()) return;
    if (k === 'rankings') { el.classList.remove('grow'); el.getBoundingClientRect(); el.classList.add('grow'); return; }
    if (k !== 'compare' || !n) return;
    // Kyle (Dec 26): two rectangles side by side, with "a full swipe" on a tap. The halves swipe opposite ways, like the duel, and
    // new ones follow them in; halfway through it is the old staggered icon, and it lands as two rectangles again.
    const A = [...el.querySelectorAll('g')].map((g, j) => g.animate([{ transform: 'translateY(0px)' }, { transform: `translateY(${j ? -27 : 27}px)` }], { duration: Math.max(420, ms('slow')), delay: j * 50, easing: cb(motion().move) }));
    return () => A.forEach(x => x.cancel());
  }, [n]);
  if (k === 'rankings') return html`<svg ref=${ref} class="ic tbrk" width="30" height="30" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <rect x="2" y="4" width="9" height="24" style="--d:2" /><rect x="11" y="12" width="9" height="16" style="--d:1" /><rect x="20" y="20" width="9" height="8" style="--d:0" /></svg>`;
  if (k === 'compare') return html`<svg ref=${ref} class="ic tbcmp" width="30" height="30" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <svg x="4" y="4" width="24" height="24" viewBox="0 0 24 24"><g><rect y="-27" width="10.5" height="24" /><rect width="10.5" height="24" /></g><g><rect x="13.5" width="10.5" height="24" /><rect x="13.5" y="27" width="10.5" height="24" /></g></svg></svg>`;
  return html`<${Icon} n=${i} s=${30} />`;
}

const TABS = [['rankings', 'Rankings', 'rankings'], ['lists', 'Lists', 'list'], ['compare', 'Compare', 'compare'], ['find', 'Find', 'find'], ['profile', 'Profile', 'profile']];

// Kyle (Dec 24, "tapping issues"): any error is kept on the phone (frk:errs:v1, last 20) and shown as a red toast with
// its message, so a screenshot says exactly what broke when a tap seems to do nothing.
const errLog = (msg, where) => { msg = String(msg || 'Unknown error'); if (/ResizeObserver|Script error\.?$/.test(msg)) return;
  try { const k = 'frk:errs:v1', a = JSON.parse(localStorage.getItem(k) || '[]'); a.push({ t: Date.now(), msg: msg.slice(0, 300), where: String(where || '').slice(0, 200) }); localStorage.setItem(k, JSON.stringify(a.slice(-20))); } catch (e) { }
  try { window.__frkErrToast && window.__frkErrToast(msg); } catch (e) { } };
window.addEventListener('error', e => errLog(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno));
window.addEventListener('unhandledrejection', e => errLog(e.reason && (e.reason.message || e.reason), e.reason && e.reason.stack && e.reason.stack.split('\n')[1]));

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
  useEffect(() => { whenFont(setFont); return () => whenFont(null); }, []);
  const board = s.theme === 'board';  // scoreboard theme rides on night
  const night = board || s.theme === 'night' || (s.theme !== 'day' && sysDark);
  // Kyle (Dec 23): the app closed in the middle of a Compare set a short while ago: open right back into it.
  const [back] = useState(() => NEW_USER ? null : E.openSet(id => !!BY_ID[id]));
  const [tab, setTab] = useState(() => back ? 'compare' : TABS.some(t => '#' + t[0] === location.hash) ? location.hash.slice(1) : 'rankings');
  const [stack, setStack] = useState(() => back ? [{ type: 'duel', group: back.group, ids: back.ids, from: back.from, kept: back, k: Date.now() }] : []);
  const [sheet, setSheet] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [acct, setAcct] = useState(null);   // mock account flow: { mode: 'create' | 'login', k, leaving }
  const [tour, setTour] = useState(() => NEW_USER ? { kind: 'onb', welcome: true, k: 1 } : null);   // onboarding or a feature wizard: { kind: 'onb' | 'tip', id, leaving }
  const [setup, setSetup] = useState(null);   // league setup: { edit: league id } or { ids: players waiting to be kept }, plus k
  const sRef = useRef(s); sRef.current = s;

  const fullRef = useRef(0);
  const set = ns0 => {
    const ns = S.stampRanked(sRef.current, ns0);
    setS(ns);
    if (S.save(ns)) return;
    // The phone's storage is full: old automatic backups make room before anything is lost; say so if that wasn't enough.
    while (B.freeRoom()) if (S.save(ns)) return;
    if (Date.now() - fullRef.current > 60000) { fullRef.current = Date.now(); setTimeout(() => ui.toast("This phone is out of space, so that change wasn't saved. Export a backup in Profile.", 'red'), 0); }
  };
  // Kyle (Dec 23): once a day, before anything changes, the board is set aside on the phone (backup.js, autoBackup).
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') B.autoBackup(); }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ state: sRef.current })); }, []);
  // Kyle (Dec 24, "Lost my rankings again"): in Claude, a private copy also goes to the person's account (claudecopy.js).
  // An empty page gets its rankings back from there; a board with work in it is never replaced without asking.
  useEffect(() => { const when = t => B.whenText(t).replace(/^(Today|Yesterday)/, m => m.toLowerCase());
    Copy.connect({ get: () => sRef.current, read: raw => B.readAuto({ raw }),
      back: (x, t) => { set(S.fromSave(x));
        // Kyle (Dec 26, "make the splash hit a little longer"): in Claude the page often opens empty, so the welcome splash
        // starts and this restore used to close it after about a second. The logo now stays up a second longer first.
        const go = () => { ui.closeTour(); ui.toast(`Your rankings from ${when(t)} are back`, 'green'); };
        if (NEW_USER && ms('base') > 1) setTimeout(go, 1000); else go(); },
      found: (x, t) => ui.toast(`Found your rankings from ${when(t)}`, '', { label: 'Bring back', run: () => { B.autoBackup('restore'); set(S.fromSave(x)); } }) }); }, []);
  useEffect(() => Copy.note(s), [s]);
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
    if (t === 'compare') openCompare();
    setTab(t);
  };
  // Compare opens with the top six hitters when nobody is in it (startCompare).
  const openCompare = () => { const n = startCompare(sRef.current); if (n !== sRef.current) set(n); };
  useLayoutEffect(() => { if (tab === 'compare' && !back) openCompare(); }, []);
  useLayoutEffect(() => {
    const st = stageRef.current; if (!st) return;
    const scr = [...st.querySelectorAll(':scope>.screen')];
    scr.forEach(x => x.classList.remove('tabin', 'tabout', 'tdl', 'tdr'));
    if (leave && scr.length > 1) { const dc = leave.d > 0 ? 'tdr' : 'tdl', [o, n] = leave.d > 0 ? [scr[0], scr[1]] : [scr[1], scr[0]]; o.classList.add('tabout', dc); n.classList.add('tabin', dc);
      // Kyle (Dec 23): the screens still slide; the new tab's list items rise in as it lands (tabcascade.js).
      const y = tabScroll.current[tab], nb = n.querySelector('.scroll.body'); if (nb && y) nb.scrollTop = y;
      cascadeTabs(o, n, leave.d);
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
  useEffect(() => { window.__frkErrToast = m => ui.toast(`Something went wrong: ${m}`, 'red'); return () => { window.__frkErrToast = null; }; });
  const ui = {
    push: v => setStack(st => [...st, v]),
    pop: () => {   // the screen slides back out before it is removed
      setStack(st => { const i = st.findLastIndex(v => !v.leaving); return i < 0 ? st : st.map((v, j) => j === i ? { ...v, leaving: true } : v); });
      setTimeout(() => setStack(st => { const i = st.findIndex(v => v.leaving); return i < 0 ? st : st.filter((_, j) => j !== i); }), ms('base'));
    },
    sheet: v => setSheet(v),
    confirm: v => setConfirm(v),
    tab: t => { goTab(t); setStack([]); try { history.replaceState(null, '', '#' + t); } catch (e) { } },
    // act = { label, run }: a button on the right of the toast (Kyle, Dec 24: Undo after a move); it stays up longer
    toast: (text, tone = '', act) => { clearTimeout(tt.current); clearTimeout(tt2.current); setToast({ text, tone, act, k: Date.now() }); tt.current = setTimeout(() => { setToast(x => x && { ...x, out: true }); tt2.current = setTimeout(() => setToast(null), ms('base')); }, act ? 5000 : 2200); },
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
    league: job => setSetup({ ...job, k: Date.now() }),
    // Kyle (Dec 22): adding a keeper with no league yet sets one up first, then comes back to the player. lid: a league to start on.
    keep: (ids, lid) => { const x = sRef.current, ls = x.leagues || [];
      if (!ls.length && !(x.keeperTeams || []).length) return ui.league({ ids });
      const l = ls.find(v => v.id === (lid || x.activeLeague) && v.keep.on) || ls.find(v => v.keep.on);
      if (ls.length && !l) return ui.toast(`${ls.length > 1 ? 'Your leagues don’t' : `${ls[0].name} doesn’t`} have keepers. Change the league type in Profile.`);
      setSheet({ type: 'keeper', ids, lid: l && l.id }); },
    startDuel: (group, ids, from, kept) => setStack(st => [...st, { type: 'duel', group, ids, from, kept, k: Date.now() }]),
    goCompare: (group, ids, from) => {
      set(S.update(sRef.current, x => { x.compareGroup = group; const c = S.listById(x, 'compare'); ids.forEach(id => c.players.includes(id) || c.players.push(id)); }));
      setStack(st => [...st, { type: 'duel', group, ids, from, k: Date.now() }]);
    }
  };

  // Kyle (Dec 25): a tip is finished once you've done what it teaches (tour.js noteTipActions watches for it).
  const sWas = useRef(s); useEffect(() => { noteTipActions(sWas.current, s); sWas.current = s; }, [s]);
  // After an onboarding run, each feature's wizard shows the first time its tab opens (Figma 4.0 / 5.0 / 6.0 / 7.0 wizards).
  useEffect(() => {
    if (tour || acct || stack.length || !tipsAuto() || tipSeen(tab) || tab === 'compare' || !TIPS.some(t => t[0] === tab)) return;   // Kyle (Dec 22): Compare teaches inside the first duel (DuelHint) instead
    const t = setTimeout(() => ui.tip(tab), 450); return () => clearTimeout(t);
  }, [tab, tour, acct, stack.length]);

  // A sheet clears itself once it has slid away, but never a newer sheet that was opened from it in the meantime.
  const shutSheet = () => setSheet(x => x === sheet ? null : x);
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

  const inlist = stack.some(x => x.type === 'list' || x.type === 'hearts');   // Kyle (Dec 20): no tab bar inside a list; it slides away
  return html`<div class=${cx('app', (s.cardStyle || 'white') === 'white' && 'cardwhite'   /* Kyle (Dec 25): white cards are the default; Team color stays in Profile */, tour && (!tour.leaving || tour.under) && 'touring', night && 'night', board && 'board', cardup && 'cardup', top && top.type === 'player' && 'cardin', inlist && 'inlist')}>
    <div class="stage" ref=${stageRef}>
      ${TABS.map(([k]) => k === tab ? (board0 || html`<${base} key=${tab} ...${props} />`) : leaving && k === leave.k ? leaving : null)}
      ${stack.map((v, i) => html`<div class=${cx('pushed', v.type === 'duel' && 'up', v.type === 'player' && 'card', v.from && v.from.hero && 'morph', v.leaving && 'leaving')} key=${v.type + (v.n || v.id || v.k || i)} style=${`z-index:${10 + i}`}
        ref=${v.type === 'duel' ? el => morphRef(el, v) : v.type !== 'player' ? el => edgeBack(el, ui) : null}
        onClick=${v.type === 'player' ? e => { if (e.target === e.currentTarget && !v.leaving) ui.pop(); } : null}>
        ${v.type === 'player' && html`<${PlayerCard} ...${props} id=${v.id} seq=${v.seq} />`}
        ${v.type === 'list' && html`<${ListDetail} ...${props} id=${v.id} />`}
        ${v.type === 'duel' && html`<${Duel} ...${props} group=${v.group} ids=${v.ids} from=${v.from} kept=${v.kept} />`}
        ${v.type === 'hearts' && html`<${Hearts} ...${props} />`}
        ${v.type === 'motion' && html`<${MotionLab} ...${props} />`}
        ${v.type === 'keepteams' && html`<${KeeperTeams} ...${props} lid=${v.lid} />`}
        ${v.type === 'teamcolors' && html`<${TeamColors} ...${props} />`}
        ${v.type === 'settings' && html`<${SettingsPage} ...${props} page=${v.page} />`}
      </div>`)}
    </div>
    ${!fullscreen && html`<nav class="tabbar" aria-label="Main">${TABS.map(([k, l, i]) => html`
      <a href=${'#' + k} class=${cx(tab === k && !live.length && 'on')} aria-current=${tab === k ? 'page' : null} onClick=${e => { e.preventDefault(); setTabTap(x => ({ ...x, [k]: (x[k] || 0) + 1 })); if (k === tab && !live.length) return glideTop(stageRef.current && stageRef.current.querySelector(':scope>.screen:not(.tabout) .scroll.body')); ui.tab(k); }}><${TabIcon} k=${k} i=${i} n=${tabTap[k] || 0} /><span>${l}</span></a>`)}</nav>`}
    ${tour && (tour.kind === 'tip' || tour.under) && html`<${Wizard} key=${tour.kind === 'tip' ? tour.k : 'under'} id=${tour.id || tour.under} s=${s} set=${set} toast=${ui.toast} leaving=${tour.kind === 'tip' && tour.leaving} instant=${tour.instant || !!tour.under} held=${tour.kind === 'onb'} onClose=${ui.closeTour} />`}
    ${tour && tour.kind === 'onb' && html`<${Onboarding} key=${tour.k} s=${s} welcome=${tour.welcome} leaving=${tour.leaving} onDone=${(how, from) => { if (from) { const n = applyStart(s, from); if (n !== s) set(n); } armTips(); ui.tab('rankings'); if (how === 'skip' || tour.welcome) return ui.onbToTip(); ui.account(how === 'login' ? 'login' : 'create'); setTimeout(() => setTour(x => x && x.kind === 'onb' ? null : x), ms('slow') + 80); }} />`}

    ${acct && html`<${AccountFlow} key=${acct.k} mode=${acct.mode} s=${s} set=${set} toast=${ui.toast} leaving=${acct.leaving} onClose=${ui.closeAcct} />`}
    ${setup && html`<${LeagueSetup} key=${setup.k} ...${props} job=${setup} onClose=${() => setSetup(null)} onDone=${(id, l) => {
      if (setup.ids && l.keep.on) return setSheet({ type: 'keeper', ids: setup.ids, lid: id });
      ui.toast(setup.edit ? 'Saved' : `${l.name} is ready`, 'green'); }} />`}
    <div class=${cx('sbar', (fullscreen || night || (tour && !tour.leaving) || (acct && !acct.leaving) || setup) && 'light')} aria-hidden="true">
      <span>9:41</span><i class="island"></i>
      <span class="sicons">
        <svg width="19" height="12" viewBox="0 0 19 12" fill="currentColor"><rect x="0" y="7.5" width="3.2" height="4.5" rx="1"/><rect x="5" y="5" width="3.2" height="7" rx="1"/><rect x="10" y="2.5" width="3.2" height="9.5" rx="1"/><rect x="15" y="0" width="3.2" height="12" rx="1"/></svg>
        <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor"><path d="M8.5 2.3c2.4 0 4.6.9 6.3 2.5l1.2-1.2A10.6 10.6 0 0 0 8.5.6 10.6 10.6 0 0 0 1 3.6l1.2 1.2a9 9 0 0 1 6.3-2.5Zm0 3.4c1.5 0 2.9.6 3.9 1.5l1.2-1.2a7.3 7.3 0 0 0-10.2 0l1.2 1.2c1-.9 2.4-1.5 3.9-1.5Zm0 3.4c.6 0 1.1.2 1.5.6L8.5 11.2 7 9.7c.4-.4.9-.6 1.5-.6Z"/></svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.8" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity=".45"/></svg>
      </span>
    </div>
    <i class=${cx('homeind', cardup && !night && 'dark')} aria-hidden="true"></i>
    ${toast && html`<div class=${cx('toast', toast.tone, fullscreen && 'hi', toast.out && 'out')} key=${toast.k} role="status">${toast.act ? html`<span>${toast.text}</span><button class="tact" onClick=${() => { const a = toast.act; clearTimeout(tt.current); setToast(x => x && { ...x, act: null, out: true }); tt2.current = setTimeout(() => setToast(null), ms('base')); a.run(); }}>${toast.act.label}</button>` : toast.text}</div>`}
    ${sheet && html`<div class="layer">
      ${sheet.type === 'boards' && html`<${BoardsSheet} ...${props} rolled=${sheet.from === 'pull'} list=${sheet.list} ids=${sheet.ids} onClose=${shutSheet} />`}
      ${sheet.type === 'filter' && html`<${FilterSheet} ...${props} find=${sheet.from === 'find'} onClose=${shutSheet} />`}
      ${sheet.type === 'findcols' && html`<${FindColsSheet} ...${props} group=${sheet.group} onClose=${shutSheet} />`}
      ${sheet.type === 'cols' && html`<${ColsSheet} ...${props} group=${sheet.group} rank=${sheet.rank} onClose=${shutSheet} />`}
      ${(sheet.type === 'tiersys' || sheet.type === 'tiername') && html`<${TierPick} ...${props} i=${sheet.i} onClose=${shutSheet} />`}
      ${sheet.type === 'onestat' && html`<${OneStatSheet} ...${props} groups=${sheet.groups} onClose=${shutSheet} />`}
      ${sheet.type === 'addto' && html`<${AddToSheet} ...${props} ids=${sheet.ids} onClose=${shutSheet} />`}
      ${sheet.type === 'newlist' && html`<${NewListSheet} ...${props} then=${sheet.then} onClose=${shutSheet} />`}
      ${sheet.type === 'pick' && html`<${PickSheet} ...${props} listId=${sheet.listId} group=${sheet.group} onClose=${shutSheet} />`}
      ${sheet.type === 'keeper' && html`<${KeeperSheet} ...${props} ids=${sheet.ids} lid=${sheet.lid} onClose=${shutSheet} />`}
      ${sheet.type === 'leagues' && html`<${LeagueSheet} ...${props} onClose=${shutSheet} />`}
      ${sheet.type === 'keepcards' && html`<${KeeperCards} ...${props} team=${sheet.team} ids=${sheet.ids} onClose=${shutSheet} />`}
      ${sheet.type === 'adp' && html`<${AdpSheet} ...${props} id=${sheet.id} onClose=${shutSheet} />`}
      ${sheet.type === 'price' && html`<${PriceSheet} ...${props} Sheet=${Sheet} id=${sheet.id} name=${nm(BY_ID[sheet.id])} fromBoard=${sheet.fromBoard} onClose=${shutSheet} />`}
      ${sheet.type === 'restore' && html`<${RestoreSheet} ...${props} onClose=${shutSheet} />`}
      ${sheet.type === 'autobk' && html`<${AutoBackups} ...${props} onClose=${shutSheet} />`}
      ${sheet.type === 'me' && html`<${MeSheet} ...${props} onClose=${shutSheet} />`}
      ${sheet.type === 'feedback' && html`<${FeedbackSheet} ...${props} onClose=${shutSheet} />`}
      ${sheet.type === 'share' && html`<${ShareSheet} ...${props} title=${sheet.title} ids=${sheet.ids} poll=${sheet.poll} list=${sheet.list} onClose=${shutSheet} />`}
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
// If a screen fails while drawing (testing plan, Dec 23), the app starts itself again once from what is saved on the phone.
// If it fails again within a few seconds, it says so and offers ways out, instead of leaving a blank screen.
class Guard extends Component {
  constructor() { super(); this.state = { n: 0, down: false, stop: false, note: '' }; this.last = 0; }
  componentDidCatch(e) {
    console.error('Screen failed:', e);
    const now = Date.now(), again = now - this.last < 8000; this.last = now;
    // Clear the screen first and start again a moment later: a failure while already recovering from one isn't caught.
    this.setState({ down: true });
    setTimeout(() => this.setState(x => ({ n: x.n + 1, down: false, stop: again })), 0);
  }
  render({ make }, { n, down, stop, note }) {
    if (down) return null;
    if (!stop) return make(n);
    const say = t => this.setState({ note: t });
    const fresh = () => {   // rankings, tiers, lists and keepers stay; view settings and a Compare set in progress go
      const s = S.load({ saved: true }), b = S.initialState();
      for (const k of ['name', 'username', 'order', 'tiers', 'tierSys', 'lists', 'statHearts', 'keeperTeams', 'keeperOf', 'prices', 'teamColors', 'rankedCount', 'rankedAt', 'crowned', 'settled', 'newsLinks', 'format', 'scoring', 'leagues', 'activeLeague']) if (s[k] !== undefined) b[k] = s[k];
      B.autoBackup('reset'); E.dropAllSets(); S.save(b); location.reload();
    };
    return html`<div class="app"><div class="screen"><div class="scroll body" role="alert" style="padding:calc(var(--sat, 0px) + 72px) 24px 24px">
      <h2 style="margin:0 16px 8px">Something went wrong</h2>
      <p class="hint left" style="padding:0">Your rankings are still saved on this phone. Try again first. If this keeps showing, export a backup, then open with fresh settings. That keeps your rankings, tiers, lists and keepers, and resets filters and columns.</p>
      <button class="primary wide" onClick=${() => location.reload()}>Try again</button>
      <button class="ghost wide" onClick=${() => B.exportBackup(S.load({ saved: true })).then(r => r !== 'cancelled' && say('Backup saved.'), () => say('The backup could not be saved.'))}>Export a backup</button>
      <button class="ghost wide" onClick=${fresh}>Open with fresh settings</button>
      <p class="hint left" role="status">${note}</p></div></div></div>`;
  }
}
// My leagues (Dec 24): the save as it was goes into Automatic backups before its league is added (leagues.js, moveLeague).
try { const was = JSON.parse(localStorage.getItem('frk:v2') || 'null'); if (was && !was.leagues && (was.keeperTeams || []).length && !B.autoBackups().some(x => x.why === 'leagues')) B.autoBackup('leagues'); } catch (e) { }
const start = () => { const root = document.getElementById('root'); root.textContent = ''; render(html`<${Guard} make=${n => html`<${App} key=${'app' + n} boot=${S.load({ saved: n > 0 })} />`} />`, root); requestAnimationFrame(remeasure);
  new MutationObserver(segSoon).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); addEventListener('resize', segSoon); segSoon(); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start();
