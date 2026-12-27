// The Lists tab, a single list, new list, and adding players to lists.
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../vendor/preact-htm.js';
import { Icon, TinyLock } from '../icons.js';
import { TEAM_NAME, SPORTS, PLAYERS, BY_ID, LIST_COLORS, LIST_TEMPLATES, templateOpts, ROUND_STYLES } from '../data.js';
import { Presence, ms, motion, cb } from '../motion.js';
import { AdRow, adEvery } from '../ads.js';
import { PREDICTIONS, PREDICT_SEASON } from '../sharecard.js';
import { useRankRoll, FilterChips } from '../moments.js';
import { nm, posLabel, cx, useAdp, Thumb, Meta, Portrait, AV_ICONS, PLAIN, ListBadge, TIERDRAG, Marks, Sheet, Header, IconBtn, TextBtn, lockStamp, haptic, reduceMotion } from './shared.js';
import { colsFor, cmpCols, CmpRank, LeadBtn, ColHead, leadersOf, useRowWindow, rkCell, posPick, posCycler, PlayerRow, rowActions, applyV, splitCols, GroupHead } from './table.js';
import { useReorder, useTierSpread, holdLift, TierSeam, usePullDown, SEAM0, tierSwipe, tierFold, foldRows, headAt, FoldBtn, useSwipeRemove, makeRoom, leaveRoom } from './gestures.js';
import { BUILTIN_LISTS } from './filters.js';
import { useSlideSelect } from './slidesel.js';
import { KcMini } from './keepers.js';
import { LeagueBtn } from './leagues.js';
import { HeartsRow } from './hearts.js';
import * as S from '../store.js';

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

export function Lists({ s, set, ui }) {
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
        : s.lists.filter(l => l.kind !== 'prediction').map(listRow)}<${HeartsRow} s=${s} ui=${ui} off=${edit} /></div>
      ${!edit && s.lists.some(l => l.kind === 'prediction') && html`<h3 class="sect predsect">Predictions</h3>
        <div class="card">${s.lists.filter(l => l.kind === 'prediction').map(listRow)}</div>`}
    </div>
    <${Presence} show=${!edit} render=${m => html`<button class=${cx('fab', m)} aria-label="Add a list" onClick=${() => ui.sheet({ type: 'newlist' })}><${Icon} n="plus" s=${28} /></button>`} />
  </div>`;
}

// List rounds: sort, drop doubles and rounds past the end, and number every "Round N" by its place (custom names keep theirs).
// Auto names (Round N, or a Draft Board name) follow the list's round style; names typed by hand stay.
const roundStyle = l => ROUND_STYLES.find(x => x.id === (l && l.roundStyle)) || ROUND_STYLES[0];
const isRoundNo = name => /^Round \d+$/.test(name);
const autoRound = (name, style) => isRoundNo(name) || (style ? [style] : ROUND_STYLES).some(x => x.names.includes(name));
// Kyle (Dec 25): rounds count on from the number you give one ("I change round 1 to round 7 ... all additional rounds start from 7").
// A round is [players above, name, start?]; start is kept only where the count jumps (a draft that starts in round 7, or a traded pick).
// any = true also renames names from the other round style (used when the style is switched).
export function numberRounds(list, len, style, any) {
  const st = style || ROUND_STYLES[0];
  // Two rounds can share a spot: one whose last player was moved out stays as an empty round.
  const out = list.map(t => [Math.max(0, Math.min(len, t[0])), ...t.slice(1)]).sort((a, b) => a[0] - b[0]);
  let no = 0;
  return out.map((t, i) => {
    const jump = t[2] > no + 1; no = jump ? t[2] : no + 1;
    const name = autoRound(t[1], any ? null : st) ? st.names[i] || 'Round ' + no : t[1];
    return jump ? [t[0], name, no] : [t[0], name];
  });
}
// "7", "R7", "Rd 7" and "round 7" all mean Round 7.
export const roundNo = text => { const m = /^(?:r|rd|rnd|round)?[\s.#]*(\d{1,3})$/i.exec(text.trim()); return m && +m[1] > 0 ? +m[1] : 0; };
// Rename round i. A number moves the count for it and every round below; if it's too low for the rounds above, they move down too.
export function renameRound(list, i, text) {
  const out = list.map(t => t.slice()), no = roundNo(text);
  if (!no) { out[i][1] = text.trim() || 'Round 0'; return out; }
  let above = 0; for (let k = 0; k < i; k++) above = Math.max(above + 1, out[k][2] || 0);
  out[i][1] = 'Round 0'; out[i].length = 2;
  if (no > above) out[i][2] = no;
  else { for (let k = 0; k < i; k++) out[k].length = 2; out[0][2] = Math.max(1, no - i); }
  return out;
}
// Add a round above player n (a first round goes on top by itself). One added above the first takes over its number.
export function addRound(list, n, name) {
  const old = [...list].sort((a, b) => a[0] - b[0]).map(t => t.slice()), out = [...(n > 0 && !old.some(t => t[0] === 0) ? [[0, 'Round 0']] : []), ...old];
  out.push([n, name]);
  out.sort((a, b) => a[0] - b[0]);
  if (old.length && out[0] !== old[0] && old[0][2]) { out[0][2] = old[0][2]; old[0].length = 2; }
  return out;
}
// Delete a round: the one below takes over its number.
export function dropRound(list, i) {
  const out = list.map(t => t.slice()), [gone] = out.splice(i, 1);
  if (gone[2] && out[i] && !out[i][2]) out[i][2] = gone[2];
  return out;
}

// Kyle (Dec 27, "How can we split hitters and pitchers in a tier if we want to? And order them within that. But also have an
// overall order for each round"): a list has ONE order. Overall shows it as it is; Split shows each round's hitters and
// pitchers apart, each counted from 1. These work out Split from that order, and put a move made in Split back into it.
const grpOf = pid => BY_ID[pid].group;
// The rounds with their players. ri = place in the list's rounds, -1 = players above the first round (or no rounds at all).
export function roundSegs(players, tiers) {
  const segs = !tiers.length || tiers[0][0] > 0 ? [{ ri: -1, ids: players.slice(0, tiers.length ? tiers[0][0] : players.length) }] : [];
  tiers.forEach((t, ri) => segs.push({ ri, ids: players.slice(t[0], tiers[ri + 1] ? tiers[ri + 1][0] : players.length) }));
  return segs;
}
export function splitRanks(players, tiers) {
  const m = new Map();
  roundSegs(players, tiers).forEach(x => { const n = { hitters: 0, pitchers: 0 }; x.ids.forEach(pid => m.set(pid, ++n[grpOf(pid)])); });
  return m;
}
// Put a player at place `at` among his own group in round ri. In the same round only his group trades places, so the other
// group stays exactly where it was. In another round he goes right ahead of the one he lands above (or right after the last one).
export function splitMove(players, tiers, pid, ri, at) {
  const segs = roundSegs(players, tiers), g = grpOf(pid), src = segs.find(x => x.ids.includes(pid)), dst = segs.find(x => x.ri === ri) || segs[0];
  const mates = dst.ids.filter(x => x !== pid && grpOf(x) === g);
  if (src === dst) { const next = mates.slice(); next.splice(at, 0, pid); let k = 0; dst.ids = dst.ids.map(x => grpOf(x) === g ? next[k++] : x); }
  else {
    src.ids = src.ids.filter(x => x !== pid);
    dst.ids.splice(at < mates.length ? dst.ids.indexOf(mates[at]) : mates.length ? dst.ids.indexOf(mates[mates.length - 1]) + 1 : dst.ids.length, 0, pid);
  }
  let n = 0; const starts = {}; segs.forEach(x => { starts[x.ri] = n; n += x.ids.length; });
  return { players: segs.flatMap(x => x.ids), tiers: tiers.map((t, i) => [starts[i], ...t.slice(1)]) };
}

export function ListDetail({ s, set, ui, id }) {
  const sRef = useRef(s); sRef.current = s;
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
// Kyle (Dec 26, "I can't switch or move the tier. I think some ranks are changing when players are moved to different tiers"):
  // rounds and players are one list, as in Rankings. A round moves like a player does, and a player who crosses into a round
  // changes only his own round. (Rounds used to stay at a fixed count, so somebody else slid into the round he left.)
  const rounds = (l && l.tiers) || [], items = [];
  if (l) { l.players.forEach((pid, i) => { rounds.forEach((t, ri) => { if (t[0] === i) items.push({ t, ri }); }); items.push({ pid }); });
    rounds.forEach((t, ri) => { if (t[0] >= l.players.length) items.push({ t, ri }); }); }
  const rowAt = new Map(items.map((x, k) => [x.pid || 'r' + x.ri, k]));   // each player's and round's place in that list
  // Kyle (Dec 26, "Pinch to collapse tiers doesn't work inside lists"): rounds fold here the way tiers do in Rankings, and so do
  // the teams on the Keepers list. s.tierShut['list:' + id] = the folded rounds' places in l.tiers (or the folded team ids).
  const fkey = 'list:' + id, shutNow = S.shutTiers(s, fkey), putShut = (x, a) => { x.tierShut = { ...(x.tierShut || {}), [fkey]: a }; };
  const openFold = k => set(S.setShut(sRef.current, fkey, k, false));
  // A folded round that would swallow a player you can see opens, so nobody disappears into it.
  const swallows = (tiers, players, a) => { const seen = new Set(items.filter(x => x.pid && !x.shut).map(x => x.pid));
    return a.filter(i => tiers[i] && !players.slice(tiers[i][0], tiers[i + 1] ? tiers[i + 1][0] : players.length).some(p => seen.has(p))); };
  const commit = (from, to) => {                          // returns the moved row's key, so it can settle into its spot
    const next = items.slice(), [m] = next.splice(from, 1);
    if (m.t) while (next[to] && next[to].pid && next[to].shut) to++;   // a heading never lands inside a folded round
    next.splice(to, 0, m); dropped.current = m.pid || null;
    const players = next.filter(x => x.pid).map(x => x.pid), tiers = [], shut = next.filter(x => x.t).map((x, i) => shutNow.includes(x.ri) ? i : -1).filter(i => i >= 0);
    let n = 0, at = 0;
    next.forEach(x => { if (x.pid) { n++; return; } if (x === m) at = tiers.length; const start = (rounds[tiers.length] || [])[2]; tiers.push(start ? [n, x.t[1], start] : [n, x.t[1]]); });
    set(S.update(s, x => { const ll = S.listById(x, id); ll.players = players; if (rounds.length) ll.tiers = numberRounds(tiers, players.length, roundStyle(ll)); if (shut.length) putShut(x, swallows(ll.tiers, players, shut)); }));
    if (players.join() !== l.players.join()) setOffer(true);
    return m.pid || 'r' + at;
  };
    const liveR = { rank: pid => l.players.indexOf(pid) + 1 };
  const ro = useReorder(items.length, commit, liveR);
  const applyOrder = () => { set(S.writeBoardOrder(s, 'overall', l.players)); setOffer(false); ui.toast('Rankings updated to match this list', 'green'); };
  // Kyle (Dec 19): press and hold a player to lift and move them, like Rankings (Edit's grips do the same).
  const tblRef = useRef(null), folds = useRef(null), foldRef = useRef(null), dropped = useRef(null), wasEdit = useRef(edit);
  useLayoutEffect(() => { folds.current && folds.current(); });   // folded rounds first: the row window measures after it
  const win = useRowWindow(tblRef);
  const lift = e => { if (locked || e.currentTarget.classList.contains('shut')) return; if (e.target.closest('.ractions, button:not(.tapfor), input:not([readonly])')) return; holdLift(e, tblRef.current, commit, null, (s.listRankMode || 'list') === 'list' ? liveR : null); };
  // Split view (see splitMove above). Not for Keepers and Compare (their own sections) or predictions (one ranked order).
  const both = !!l && ['hitters', 'pitchers'].every(g => l.players.some(p => grpOf(p) === g));
  const canSplit = both && !edit && l.kind !== 'prediction' && id !== 'keepers' && id !== 'compare', split = canSplit && !!(s.listSplit || {})[id];
  const sranks = split ? splitRanks(l.players, rounds) : null, seq = [];   // seq = every heading, bar and player, top to bottom
  if (split) roundSegs(l.players, rounds).forEach(({ ri, ids }) => {
    if (ri >= 0) seq.push({ t: rounds[ri], ri });
    ['hitters', 'pitchers'].forEach(g => { const mine = ids.filter(p => grpOf(p) === g); if (mine.length) seq.push({ bar: g, key: `g${ri}-${g}`, ids: mine }, ...mine.map(pid => ({ pid }))); });
  });
  const splitTo = (from, to) => {                         // a drop between any two rows = a place in his own group of that round
    const pid = seq[from].pid; let ri = seq[0].t ? seq[0].ri : -1, at = 0;
    seq.filter((_, i) => i !== from).slice(0, to).forEach(x => { if (x.t) { ri = x.ri; at = 0; } else if (x.pid && grpOf(x.pid) === grpOf(pid)) at++; });
    return splitMove(l.players, rounds, pid, ri, at);
  };
  const commitSplit = (from, to) => {
    const pid = seq[from].pid, next = splitTo(from, to);
    if (next.players.join() === l.players.join() && next.tiers.every((t, i) => t[0] === rounds[i][0])) return pid;
    dropped.current = pid;
    set(S.update(s, x => { const ll = S.listById(x, id); ll.players = next.players; if (rounds.length) ll.tiers = numberRounds(next.tiers, next.players.length, roundStyle(ll)); if (shutNow.length) putShut(x, swallows(ll.tiers, next.players, shutNow)); }));
    if (next.players.join() !== l.players.join()) setOffer(true);
    return pid;
  };
  const liveSplit = { rank: pid => sranks.get(pid), after: (_, pid, to) => {
    const next = splitTo(seq.findIndex(x => x.pid === pid), to), m = splitRanks(next.players, next.tiers), f = p => m.get(p);
    f.climbed = l.players.indexOf(pid) - next.players.indexOf(pid); return f; } };
  const liftSplit = e => { if (e.target.closest('.ractions, button, input')) return; holdLift(e, tblRef.current, commitSplit, null, (s.listRankMode || 'list') === 'list' ? liveSplit : null); };
  // Switching: every player glides from where he is to his new spot, the bars slide in under their round or back out.
  const flip = useRef(null);
  const setSplit = on => {
    const t = tblRef.current; if (on === split || TIERDRAG.on) return;
    if (t) {
      const tr = t.getBoundingClientRect(), at = new Map(); sw.close();
      t.querySelectorAll(':scope>.prow[data-pid],:scope>.tier[data-key]').forEach(el => at.set(el.dataset.pid || el.dataset.key, el.getBoundingClientRect().top));
      const h = headAt(t, tr.top + 40), bars = [...t.querySelectorAll(':scope>.ghead')].filter(b => b.offsetHeight).map(el => ({ el: el.cloneNode(true), y: el.getBoundingClientRect().top })).filter(b => b.y > tr.top - 40 && b.y < tr.bottom);
      flip.current = { at, bars, hold: h && t.scrollTop > 0 ? h.dataset.key : null };
      if (t._v) applyV(t, Math.min(t._v, t._room || 0));   // Overall may have been showing pitcher stats far to the side
    }
    set(S.update(s, x => { x.listSplit = { ...(x.listSplit || {}), [id]: on }; }));
  };
  useLayoutEffect(() => {
    const f = flip.current, t = tblRef.current; flip.current = null; if (!f || !t) return;
    const top = el => el.getBoundingClientRect().top, held = f.hold && t.querySelector(`:scope>.tier[data-key="${f.hold}"]`);
    if (held) { t.scrollTop += top(held) - f.at.get(f.hold); win.sync(); }   // the round you're in stays put
    if (reduceMotion()) return;
    const tr = t.getBoundingClientRect(), D = ms('slow'), move = cb(motion().move), near = y => y > tr.top - 80 && y < tr.bottom + 80;
    t.querySelectorAll(':scope>.prow[data-pid],:scope>.tier[data-key]').forEach(el => {
      const a = f.at.get(el.dataset.pid || el.dataset.key), b = top(el); if (a == null || Math.abs(a - b) < 1 || !(near(a) || near(b))) return;
      el.animate([{ transform: `translateY(${a - b}px)` }, { transform: 'none' }], { duration: D, easing: move });
    });
    const shut = { transform: 'translateY(-100%)', clipPath: 'inset(100% 0 0 0)' }, open = { transform: 'none', clipPath: 'inset(0 0 0 0)' };
    t.querySelectorAll(':scope>.ghead').forEach(el => { if (near(top(el))) el.animate([shut, open], { duration: D, easing: cb(motion().enter) }); });
    f.bars.forEach(({ el, y }) => {
      ['pid', 'key', 'k'].forEach(k => { delete el.dataset[k]; }); el.setAttribute('aria-hidden', 'true');
      Object.assign(el.style, { position: 'absolute', left: 0, top: y - tr.top + t.scrollTop + 'px', pointerEvents: 'none' }); t.append(el);
      el.animate([open, shut], { duration: ms('fast'), easing: cb(motion().exit), fill: 'forwards' }).onfinish = () => el.remove();
    });
  }, [split]);
  // Kyle (Dec 20): draft rounds in a list. Pull two players apart (two fingers, or a trackpad pinch) to drop a round
  // divider between them, just like tiers in Rankings: it lands with its number, then tap to rename or hold to move. Rounds are numbered top to bottom and renumber themselves;
  // a name you type yourself is kept. Stored on the list as tiers: [[players above, name], ...].
  const [seam, setSeam] = useTierSpread(tblRef, !edit && !locked && id !== 'compare' && !!l && l.players.length > 0, null, n => { setSeam(null); landRound(n); }, foldRef);
  const [fresh, setFresh] = useState(null);
  const rstyle = roundStyle(l);
  // Every round whose name changed rises in, so you see the ones below follow along.
  const spots = list => { const c = {}; return list.map(t => t[0] + ':' + (c[t[0]] = (c[t[0]] || 0) + 1)); };
  const putRounds = (list, sid, shut) => {               // shut: the folded rounds' new places, when rounds were added or removed
    const st = sid ? ROUND_STYLES.find(x => x.id === sid) : rstyle, next = numberRounds(list, l.players.length, st, !!sid);
    const old = spots(rounds), now = spots(next), moved = next.map((t, i) => { const j = old.indexOf(now[i]); return j >= 0 && rounds[j][1] === t[1] ? null : 'r' + i; }).filter(Boolean);
    set(S.update(s, x => { const ll = S.listById(x, id); if (sid) ll.roundStyle = sid; ll.tiers = next; if (shut && shutNow.length) putShut(x, swallows(next, ll.players, shut)); }));
    if (moved.length) { setFresh(moved); setTimeout(() => setFresh(null), ms('slow') + 200); }
    return next;
  };
  const setRoundStyle = sid => putRounds(rounds, sid);
  // A number typed into a Draft Board list means they want numbered rounds, so the list switches to those.
  const nameRound = (list, i, text) => putRounds(renameRound(list, i, text), roundNo(text) && rstyle.id !== 'rounds' ? 'rounds' : null);
  const landRound = n => { const top = n > 0 && !rounds.some(t => t[0] === 0) ? 1 : 0, p = rounds.filter(t => t[0] <= n).length;
    putRounds(addRound(rounds, n, 'Round 0'), null, shutNow.map(i => i + top + (i >= p ? 1 : 0))); };
  const cutRound = i => { if (rounds[i]) putRounds(dropRound(rounds, i), null, shutNow.filter(k => k !== i).map(k => k > i ? k - 1 : k)); };
  // Swipe a round left to delete it, like a tier in Rankings.
  const sw = useSwipeRemove(key => cutRound(+key.slice(1)), [id, edit]);
  // Kyle (Dec 25, "I should still be able to change these"): tap a round's name to type over it, like a tier in Rankings, in and out of Edit.
  const tapRound = e => { const inp = e.currentTarget; if (!inp.readOnly || TIERDRAG.on || sw.open.current || (TIERDRAG.until || 0) > performance.now()) return; inp.readOnly = false; inp.blur(); inp.focus({ preventScroll: true }); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (_) { } makeRoom(tblRef.current, inp.closest('.tier')); };
  const endRound = (e, t) => {
    const inp = e.currentTarget; if (inp.readOnly) return;
    inp.readOnly = true; leaveRoom(tblRef.current); const v = inp.value.trim(), i = rounds.indexOf(t);
    if (!v || v === t[1] || i < 0) { inp.value = t[1]; return; }
    const now = nameRound(rounds, i, v)[i]; inp.value = now ? now[1] : t[1];
  };
  const roundsAt = n => items.filter(x => x.t && (n < l.players.length ? x.t[0] === n : x.t[0] >= n)).map(x => roundHead(x));
  // sk = its place in Split, where a round can't be held and moved: which players would it pass? (Overall does that.)
  const roundHead = ({ t, ri, shut, n: count }, sk) => { const key = 'r' + ri, inSplit = sk != null, k = inSplit ? sk : rowAt.get(key), still = locked || fset || inSplit, swipe = !edit && !locked;
    const fold = html`<${FoldBtn} name=${t[1]} n=${count || 0} shut=${!!shut} onOpen=${() => openFold(ri)} />`;
    return html`<div class=${cx('tier', 'lround', shut && 'shut', swipe && 'swipe', edit && 'editing', ro.dragging === k && 'lifted', fresh && fresh.includes(key) && 'fresh')} key=${key} data-key=${key} ref=${el => { if (el) ro.refs.current[k] = el; }} style=${ro.styleFor(k)}
      data-k=${edit || (still && !inSplit) ? null : k} onPointerDown=${!swipe ? null : e => { if (e.target.matches('input:not([readonly])')) return; if (!still) lift(e); tierSwipe(e, key, sw.open, sw.setOpen, sw.remove); }} onContextMenu=${e => !edit && e.preventDefault()}>
      ${locked ? html`<span>${t[1]}</span>` : (x => swipe ? html`<div class="tface">${x}${fold}</div><button class="tdel" tabindex=${sw.openKey === key ? 0 : -1} onClick=${e => sw.remove(key, e.currentTarget.closest('.tier'))}>Remove</button>` : x)(html`<div class="tn2"><input class="tn" readonly tabindex="-1" value=${t[1]} aria-label=${`${t[1]}. Tap to rename.`} enterkeyhint="done" autocomplete="off"
        onMouseDown=${e => { if (e.currentTarget.readOnly) e.preventDefault(); }} onClick=${tapRound}
        onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.currentTarget.value = t[1]; e.currentTarget.blur(); } }}
        onBlur=${e => endRound(e, t)} /></div>`)}
      ${edit && html`<button class="ibtn tdelx" aria-label="Delete round" onClick=${() => cutRound(ri)}><${Icon} n="trash" s=${24} /></button>${fold}${ro.handle(k)}`}</div>`; };
  const seamAt = k => seam && (seam.n === k || (k === -1 && seam.n >= l.players.length)) && html`<${TierSeam} key="seam" seam=${seam} />`;
  // Kyle (Dec 23): rank numbers roll when players move (rm, groups and rankOf are set below, before this runs)
  useRankRoll(tblRef, l ? [id, edit, split, s.listRankMode, JSON.stringify(s.posPick || 0)].join('|') : 'gone', l ? l.players.join() + '|' + s.order[s.sport].join() : '',
    pid => edit ? l.players.indexOf(pid) + 1 : split && rm[0] === 'list' ? sranks.get(pid) : rankOf(pid, id === 'keepers' && rm[0] === 'list' ? 0 : (id === 'compare' ? groups[BY_ID[pid].group] : l.players).indexOf(pid)));
  const back = html`<button class="iback" aria-label="Back to Lists" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button>`;
  if (!l) return html`<div class="screen"><${Header} title=${back} /></div>`;
  // Kyle (Dec 20): List leaders = the same highlight, but only the players on this list compete. Otherwise the stat
  // leaders are the whole board's, so a star here means the best of everyone.
  // Kyle (Dec 26, in Keepers: "age is not showing for pitchers"): Age leads for everyone here too, as on Overall.
  const c = { ...colsFor(s, 'overall', false, true) };
  c.leaders = s.highlight !== false ? leadersOf(l.players, c) : null;   // Kyle (Dec 20): one switch; inside a list only its players compete
  // Split: each group's rows carry only their own stats, so nobody needs "Tap". The hidden labels in the column bar set how
  // far the stats can scroll sideways, so they come from the group with more of them.
  const cs = split ? { hitters: splitCols(c, 'hitters'), pitchers: splitCols(c, 'pitchers') } : null;
  const cWide = cs && (c.pk.pitchers.length > c.pk.hitters.length ? cs.pitchers : cs.hitters);
  const groups = { hitters: l.players.filter(p => BY_ID[p].group === 'hitters'), pitchers: l.players.filter(p => BY_ID[p].group === 'pitchers') };
  // Kyle (Dec 19): the rank column can show rank in this list, overall rank, or position rank. Tap the header to switch.
  const RM = [['list', 'List rank'], ['overall', 'Overall rank'], ['pos', 'Position rank']];
  const rm = RM.find(r => r[0] === s.listRankMode) || RM[0];
  const nextRm = () => set(S.update(s, x => { x.listRankMode = RM[(RM.indexOf(rm) + 1) % RM.length][0]; }));
  // Kyle (Dec 24): pulling a list down opens the same blue positions sheet as Rankings (pull does one thing everywhere).
  // Picking a position narrows only this list (s.listPos[list id]); Overall brings everyone back. Rankings' board is untouched.
  const lp = (s.listPos || {})[l.id] || 'overall';
  usePullDown(tblRef, () => ui.sheet({ type: 'boards', from: 'pull', list: l.id, ids: l.players }), !edit);
  // Kyle (Dec 22, "If I filter 2B, should I only see second basemen?"): yes. Filters narrow every list too (the
  // "Hide keepers" switch is ignored inside a list). Filtered rows are hidden, not removed, so order and rounds stay intact.
  const lf = { ...s.filters, keepers: true };
  const fchips = edit ? [] : S.activeFilterChips(lf);
  const lpOn = !edit && lp !== 'overall';
  const lchips = lpOn ? [['lpos', S.boardLabel(lp)], ...fchips] : fchips;
  const lpSet = lpOn ? new Set(S.boardMembers(lp, s.sport).map(p => p.id)) : null;
  const fset = lchips.length ? new Set((fchips.length ? S.applyFilters({ ...s, filters: lf }, l.players) : l.players).filter(pid => !lpSet || lpSet.has(pid))) : null;
  const fok = pid => !fset || fset.has(pid);
  // Kyle (Dec 19): the Keepers list splits into one titled section per league team, like tiers. List rank counts within the team. Edit shows the plain list.
  const teamSecs = id === 'keepers' && !edit && l.players.length ? (() => {
    const by = new Map((s.keeperTeams || []).map(t => [t.id, []])), none = [];
    l.players.forEach(pid => { const t = S.keeperTeam(s, pid); t ? by.get(t.id).push(pid) : none.push(pid); });
    const out = (s.keeperTeams || []).filter(t => by.get(t.id).length).map(t => [t, by.get(t.id)]);
    out.sort((a, b) => (b[0].mine ? 1 : 0) - (a[0].mine ? 1 : 0));
    return none.length ? [...out, [{ id: 'none', name: 'No team' }, none]] : out;
  })() : null;
  // Folding: with a filter on, everyone who fits shows, so nothing is folded then.
  const folding = !fset && !locked && id !== 'compare'; let hd = null, ps = 0;
  if (!teamSecs) items.forEach(x => { if (x.t) { hd = x; x.shut = folding && shutNow.includes(x.ri); x.n = 0; } else if (hd) { hd.n++; x.shut = hd.shut; } });
  const teamShut = t => folding && !!teamSecs && shutNow.includes(t.id);
  folds.current = () => {
    const hide = new Set(teamSecs ? teamSecs.filter(x => teamShut(x[0])).flatMap(x => x[1]) : [...items.filter(x => x.pid && x.shut).map(x => x.pid), ...seq.filter(x => x.bar && x.ids.every(p => (items[rowAt.get(p)] || {}).shut)).map(x => x.key)]), d = dropped.current; dropped.current = null;
    const quiet = id === 'keepers' && wasEdit.current !== edit; wasEdit.current = edit;   // the Keepers list changes shape in Edit
    foldRows(tblRef.current, hide, quiet, d, win.sync);
  };
  const foldAt = y => { const el = headAt(tblRef.current, y), k = el && el.dataset.key; if (!k || !folding) return null;
    const key = teamSecs ? k.slice(3) : +k.slice(1); return { el, key, shut: shutNow.includes(key) }; };
  foldRef.current = {
    only: id === 'keepers' || split || l.players.length < 2,   // a new round goes between two players of the one order, so Overall adds it
    start: y => { const a = foldAt(y); if (!a || a.shut) return null; sw.close();
      return tierFold(tblRef.current, a.el, y, () => set(S.setShut(sRef.current, fkey, a.key, true)), win.sync); },
    open: y => { const a = foldAt(y); if (!a || !a.shut || y > a.el.getBoundingClientRect().bottom) return false; haptic(); openFold(a.key); return true; }
  };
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
    }, null, rm[0] === 'list' ? { rank: pid => groups[g].indexOf(pid) + 1 } : null);
  };
  // Kyle (Dec 22): each section shows its own stats under its own labels (no "Double tap" cue on this page).
  const colsG = g => { const cg = { ...cmpCols(s, g, adpL, l.players) }; cg.leaders = s.highlight !== false ? leadersOf(l.players, cg) : null; return cg; };
  let kw = 0;                                            // running row number across the Keepers team sections
  const rankOf = (pid, k) => rm[0] === 'overall' ? S.overallRank(s, pid) : rm[0] === 'pos' ? S.boardRank(s, posPick(s, pid), pid) : k + 1;
  return html`<div class=${cx('screen inlist-' + l.id, l.kind === 'prediction' && 'predscreen')}>
    <${Header} title=${back}
      right=${html`${!edit && l.id === 'keepers' && html`<${LeagueBtn} s=${s} ui=${ui} />`}${!edit && html`<${LeadBtn} s=${s} set=${set} />`}<${IconBtn} n="filter" label="Filter" active=${lchips.length > 0} onClick=${() => ui.sheet({ type: 'filter' })} />
        ${!BUILTIN_LISTS.has(l.id) && html`<${IconBtn} n="share" label="Share list" onClick=${() => ui.sheet({ type: 'share', title: l.name, ids: l.players, list: l })} />`}
        ${!locked && html`<${TextBtn} onClick=${() => setEdit(!edit)}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`}`}
      sub=${html`<div class="lhead"><${ListBadge} l=${l} /><b onClick=${titleTap}>${l.name}</b>${grpSecs && !edit ? html`<${CmpRank} groups=${groups} go=${(g) => ui.goCompare(g, groups[g], l.name)} />` : html`<span class="cnt">${l.players.length}</span>`}</div>`} />
    <${Presence} show=${lchips.length > 0} render=${m => html`<div class=${cx('chipbar', m)}>
      <button class="chipx" aria-label="Clear filters" onClick=${() => set(S.update(s, x => { x.filters = { ...S.initialState().filters, keepers: s.filters.keepers }; x.listPos = { ...(x.listPos || {}), [l.id]: 'overall' }; }))}><${Icon} n="x" s=${20} /></button>
      <${FilterChips} chips=${lchips} onDrop=${(k, n) => set(k === 'lpos' ? S.update(sRef.current, x => { x.listPos = { ...(x.listPos || {}), [l.id]: 'overall' }; }) : S.dropFilter(sRef.current, k, n))} /><span class="chip fcount">${fset ? fset.size : 0} of ${l.players.length}</span>
    </div>`} />
    <${Presence} show=${canSplit} render=${m => html`<div class=${cx('splitbar', m)}><div class="seg" role="group" aria-label="How to show this list">
      ${[[false, 'Overall'], [true, 'Split']].map(([on, label]) => html`<button class=${cx(split === on && 'on')} aria-pressed=${split === on} onClick=${() => setSplit(on)}>${label}</button>`)}</div></div>`} />
    ${/* Kyle (Dec 24): the same pinball pull as Rankings */ ''}${!edit && html`<div class="pullhint ball" aria-hidden="true"><i class="pbbg"></i><i class="pblane"><i class="pbroll"><svg class="pbspin" viewBox="0 0 24 24" width="17" height="17"><mask id="pbseaml"><rect width="24" height="24" fill="#fff" /><path class="pbsm" d=${SEAM0[0]} fill="none" stroke="#000" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" /><path class="pbtk" d=${SEAM0[1]} fill="none" stroke="#000" stroke-width="0.9" stroke-linecap="round" /></mask><circle cx="12" cy="12" r="11" fill="#fff" mask="url(#pbseaml)" /></svg></i></i></div>`}
    <div class=${cx('scroll body', grpSecs ? 'cmpsplit' : 'rtable', !grpSecs && c.sections[0].group === 'all' && 'share1', split && 'issplit', edit && 'editing', locked && 'predlocked')} ref=${tblRef}>
      ${!grpSecs && html`<${ColHead} s=${s} c=${edit ? null : cWide || c} quiet=${split} onCols=${() => ui.sheet({ type: 'cols', group: 'hitters', rank: 'list' })}
        label=${edit ? 'Player' : html`<button class="rmode" onClick=${nextRm} aria-label=${`Showing ${rm[1]}. Tap to switch.`}>${split && rm[0] === 'list' ? rounds.length ? 'Round rank' : 'Split rank' : rm[1]}</button>`} />`}
      ${/* Kyle (Dec 25, "How do I sort them by their rank? In order?"): one tap puts the list in your overall order, Undo puts it back.
           Rounds sit by count, so they stay where they are. */ ''}
      ${edit && !locked && l.players.length > 1 && html`<div class="lsort"><button class="ghost sm" onClick=${() => {
        const rk = pid => S.overallRank(s, pid) || 1e9, next = l.players.map((pid, i) => [pid, i]).sort((a, b) => rk(a[0]) - rk(b[0]) || a[1] - b[1]).map(x => x[0]);
        if (next.join() === l.players.join()) { ui.toast('Already in your rankings order'); return; }
        const was = s; set(S.update(s, x => { S.listById(x, id).players = next; }));
        ui.toast(`Sorted ${l.name} by your rankings`, '', { label: 'Undo', run: () => set(was) }); }}><${Icon} n="swap" s=${20} />Sort by my rankings</button></div>`}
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
      ${!l.players.length && html`<div class="empty"><${ListBadge} l=${l} size=${54} /><p>${id === 'prospects' ? 'No prospects yet. Add the ones you want to follow.' : 'No players yet. Add a few, then rank them here or in Compare.'}</p></div>`}
      ${grpSecs ? grpSecs.map(([g, all]) => [g, all.filter(fok)]).filter(x => x[1].length).map(([g, ids]) => { const cg = colsG(g); return html`<div class="rtable sub" key=${'cg-' + g} data-grp=${g}>
        <div class="tier cmpsec"><span>${g === 'hitters' ? 'Hitters' : 'Pitchers'}</span></div>
        <${ColHead} s=${s} c=${cg} onCols=${() => ui.sheet({ type: 'cols', group: g, rank: 'list' })}
          label=${html`<button class="rmode" onClick=${nextRm} aria-label=${`Showing ${rm[1]}. Tap to switch.`}>${rm[1]}</button>`} />
        ${ids.map((pid, k) => html`<${PlayerRow} key=${pid} s=${s} id=${pid} rank=${rkCell(rankOf(pid, k), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && posCycler(s, set, pid))} c=${cg}
          rowRef=${el => { if (el) { el.dataset.k = k; el.dataset.key = pid; el.onpointerdown = e => liftG(e, g); } }}
          onOpen=${x => ui.push({ type: 'player', id: x, seq: ids })} actions=${rowActions(s, set, ui)} />`)}</div>`; })
      : teamSecs ? teamSecs.map(([t, all]) => [t, all, all.filter(fok)]).filter(x => x[2].length).map(([t, all, ids]) => html`<div class=${cx('tier', 'kthead', teamShut(t) && 'shut')} key=${'kt-' + t.id} data-key=${'kt-' + t.id}><span>${t.name}</span><${FoldBtn} name=${t.name} n=${all.length} shut=${teamShut(t)} onOpen=${() => openFold(t.id)} />${t.id !== 'none' && html`<button class="kcopen" aria-label=${`See ${t.name} as cards`} onClick=${() => ui.sheet({ type: 'keepcards', team: t, ids: all })}><${KcMini} s=${s} ids=${all} /></button>`}</div>
        ${ids.map((pid, k) => html`<${PlayerRow} key=${pid} lazy=${kw++} win=${win} s=${s} id=${pid} rank=${rkCell(rankOf(pid, all.indexOf(pid)), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && !edit && posCycler(s, set, pid))} c=${c}
          onOpen=${x => ui.push({ type: 'player', id: x, seq: teamSecs.flatMap(t => t[1]).filter(fok) })} actions=${rowActions(s, set, ui)} />`)}`)
      : split ? seq.flatMap((x, k) => {
        if (x.t) return [roundHead(items[rowAt.get('r' + x.ri)], k)];
        if (x.bar) { const n = x.ids.filter(fok).length; return n ? [html`<${GroupHead} key=${x.key} id=${x.key} g=${x.bar} n=${n} c=${cs[x.bar]} k=${k} />`] : []; }
        const pid = x.pid, i = ps++, at = l.players.indexOf(pid);
        return [html`<${PlayerRow} key=${pid} lazy=${i} win=${win} s=${s} id=${pid} c=${cs[grpOf(pid)]}
          rank=${rm[0] === 'list' ? rkCell(sranks.get(pid), '#' + (at + 1)) : rkCell(rankOf(pid, at), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && posCycler(s, set, pid))}
          rowRef=${el => { if (el) { el.dataset.k = k; el.dataset.key = pid; el.onpointerdown = fset ? null : liftSplit; } }} style=${fok(pid) ? '' : 'display:none'}
          onOpen=${y => ui.push({ type: 'player', id: y, seq: seq.filter(z => z.pid && fok(z.pid)).map(z => z.pid) })} actions=${rowActions(s, set, ui)} />`,
          (i + 1) % adEvery(s) === 0 && html`<${AdRow} key=${'ad-' + i} show=${!!s.ads && !(items[rowAt.get(pid)] || {}).shut} ui=${ui} seed=${(i + 1) / adEvery(s)} />`].filter(Boolean); })
      : /* one flat keyed list, so a moved row can't land in another's place (same as Rankings) */ l.players.flatMap((pid, k) => locked && l.kind === 'prediction' && k < 5 ? (k === 0 ? html`<${PredCards} key="predcards" ids=${l.players} ui=${ui} listId=${l.id} />` : null) : [l.kind === 'prediction' && k === 5 && html`<div class="tier predcut" key="predcut"><span>Also in the running</span></div>`, ...roundsAt(k), seamAt(k), html`<${PlayerRow} key=${pid} n=${k} lazy=${k} win=${win} s=${s} id=${pid} rank=${edit ? rkCell(k + 1) : rkCell(rankOf(pid, k), rm[0] === 'pos' && posPick(s, pid), rm[0] === 'pos' && !edit && posCycler(s, set, pid))} c=${edit ? null : c}
        rowRef=${el => { if (el) { ro.refs.current[rowAt.get(pid)] = el; if (edit) { delete el.dataset.k; el.onpointerdown = null; } else { el.dataset.k = rowAt.get(pid); el.dataset.key = pid; el.onpointerdown = fset ? null : lift; } } }} style=${fok(pid) ? ro.styleFor(rowAt.get(pid)) : 'display:none'} dragging=${ro.dragging === rowAt.get(pid)}
        onOpen=${edit ? null : x => ui.push({ type: 'player', id: x, seq: { list: l.id } })} actions=${edit ? null : rowActions(s, set, ui)}
        trailing=${edit && html`<button class="ibtn sm rmx" aria-label="Remove" onClick=${e => { e.stopPropagation(); set(S.toggleInList(s, id, [pid], false)); }}><${Icon} n="closec" s=${28} /></button>${ro.handle(rowAt.get(pid))}`} />`, (k + 1) % adEvery(s) === 0 && html`<${AdRow} key=${'ad-' + k} show=${!!s.ads && !edit && !(items[rowAt.get(pid)] || {}).shut} ui=${ui} seed=${(k + 1) / adEvery(s)} />`].filter(Boolean))}
      ${!teamSecs && !split && roundsAt(l.players.length)}${!teamSecs && seamAt(-1)}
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

export function NewListSheet({ s, set, ui, onClose, then }) {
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
      <div class="swatches">${LIST_COLORS.map(c => html`<button type="button" class=${cx(color === c && 'on')} style=${`--c:${c}`} aria-label="Color" onClick=${() => setColor(c)}></button>`)}</div>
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

export function PickSheet({ s, set, ui, listId, group, onClose, onDone, cta }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const l = listId ? S.listById(s, listId) : null;
  const pool = PLAYERS.filter(p => (!group || p.group === group) && !(l && l.players.includes(p.id)) && fitsList(l, p.id));
  const res = q ? pool.filter(p => (nm(p) + ' ' + p.team + ' ' + p.pos.join(' ')).toLowerCase().includes(q.toLowerCase())) : pool.slice().sort((a, b) => S.overallRank(s, a.id) - S.overallRank(s, b.id));
  // Kyle (Dec 22): with Hide keepers on, kept players aren't suggested (a typed search still finds them; the Keepers list itself is unchanged)
  const hideK = !s.filters.keepers && !(l && l.id === 'keepers');
  // Kyle (Dec 26): Prospect Watch starts empty, so its picker leads with the prospects, in the Prospects board's order.
  const watchFrom = ps => { const pr = S.boardIds(s, 'prospects').map(id => ps.find(p => p.id === id)).filter(Boolean), has = new Set(pr);
    return [['Prospects', pr], ['More players', res.filter(p => ps.includes(p) && !has.has(p))]].filter(x => x[1].length); };
  const open = hideK ? pool.filter(p => !S.inList(s, 'keepers', p.id)) : pool;
  const secs = useMemo(() => q ? null : l && l.id === 'prospects' ? watchFrom(open) : suggestFor(s, l ? l.players : [], open), [q, l && l.players.length, hideK]);
  const tog = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  // Kyle (Dec 23-24): slide on the circles to pick several (slidesel.js; starts at once, no hold).
  const pickRef = useRef(null);
  useSlideSelect(pickRef, { rowSel: '.srow[data-id]', idOf: r => r.dataset.id, getSel: () => sel, setSel });
  return html`<${Sheet} full title="Add players" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${l ? `Add to ${l.name}` : 'Add players'}</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <label class="search"><${Icon} n="search" s=${32} /><input id="pickSearch" value=${q} onInput=${e => setQ(e.target.value)} placeholder="Search players, teams, positions" aria-label="Search players" />
      ${q && html`<button class="ibtn sm" aria-label="Clear" onClick=${() => setQ('')}><${Icon} n="close" s=${16} /></button>`}</label>
    ${q && html`<h3 class="sect">Results (${res.length})</h3>`}
    <div class="scroll pick" ref=${pickRef}>${(q ? [[null, res]] : secs).map(([title, ps, hint]) => html`${title && html`<h3 class="sect">${title}</h3>`}${ps.map(p => html`<button class="srow" key=${p.id} data-id=${p.id} onClick=${() => tog(p.id)}><${Thumb} p=${p} size=${48} /><span class="who"><b>${nm(p)}${S.inList(s, 'keepers', p.id) && html`<i class="pklock" aria-label="Keeper"><${TinyLock} /></i>`}<${Marks} s=${s} id=${p.id} nokeep /></b><${Meta} p=${p} />${hint && html`<small class="likehint">${hint(p)}</small>`}</span>
      <span class="selc"><${Icon} n=${sel.includes(p.id) ? 'selected' : 'ring'} s=${32} /></span></button>`)}`)}</div>
    <button class="primary wide stick" disabled=${!sel.length} onClick=${() => {
      if (l && listId === 'keepers') { close(); setTimeout(() => ui.keep(sel), ms('base') + 20); return; }
      if (l) { set(S.toggleInList(s, listId, sel, true)); ui.toast(`(${sel.length}) ${sel.length === 1 ? 'Player' : 'Players'} added to ${l.name}`, 'green'); }
      onDone && onDone(sel); close();
    }}>${cta || 'Add to list'}${sel.length ? ` (${sel.length})` : ''}</button>`}
  </${Sheet}>`;
}

// "Add N selected players" (Figma 5.5.2 / 7.2.2)
// Figma 7.2.2 "find - results_add to list" + 5.5.2 "list - add to list" (Kyle, Dec 19): navy sheet titled
// "Add N selected players", the selected players as a deck of cards (swipe or tap the top card to flip through),
// then the lists. A row adds every selected player; a filled plus means some of them are already in it.
export function AddToSheet({ s, set, ui, ids, onClose }) {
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
          return html`<button class=${cx('atrow', !plain && !l.system && 'custom')} onClick=${() => l.id === 'keepers' && !all ? (close(), setTimeout(() => ui.keep(ids.filter(i => !l.players.includes(i))), ms('base') + 20)) : set(S.toggleInList(s, l.id, fit, !all))}>
            <${ListBadge} l=${l} /><b>${l.name}</b><span class="cnt">${l.players.length}</span>
            <${Icon} n=${all ? 'checkc' : k ? 'plusc' : 'pluso'} s=${32} cls=${all ? 'atok' : k ? 'atsome' : 'mute'} /></button>`; })}</div>
        <div class="atfoot"><button class="atnew" onClick=${() => { close(); setTimeout(() => ui.sheet({ type: 'newlist', then: (ns, id) => { set(S.toggleInList(ns, id, ids, true)); ui.toast(`Added to your new list`, 'green'); } }), ms('base') + 20); }}>Create New List</button></div>
      </div>
    </div>`}
  </${Sheet}>`;
}
