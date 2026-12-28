import { PROSPECTS, PLAYERS, BY_ID, SEED_ORDER, RANK_ORDER, PROS_SEED, pipelineOrder, SEED_TIERS, SYSTEM_LISTS, PROSPECTS_V1, UNDER_25, under25Players, OLD_PICKS, SPORTS, LEAGUE, TIER_SYSTEMS, OLD_PRED_LISTS } from './data.js';
import { suggestName, nameBoard, isLibraryName, isStacked, unstack } from './tiernames.js';
import { COLLECTIONS } from './tiersets.js';
import { ensureLeague, moveLeague, healLeagues, keepLimit } from './leagues.js';
export * from './leagues.js';   // My leagues: S.switchLeague, S.leagueViews, S.keepLimit...

const KEY = 'frk:v2';

// Kyle (Dec 23): "A brand new user starts with no teams, keepers, or targets." His own league (data.js LEAGUE) used to be
// everyone's start. A phone or browser that opened the app before this, but never saved a change, still gets it: the
// league only ever lived in the built-in data there. START_KEY marks a phone that began on the empty start.
const START_KEY = 'frk:start:v1';
const OPENED_BEFORE = (() => { try { return !localStorage.getItem(START_KEY) && Object.keys(localStorage).some(k => k.startsWith('frk:')); } catch (e) { return false; } })();

export function initialState() {
  return {
    v: 2, sport: 'baseball', board: 'overall', theme: 'auto', themeAuto: 1, format: 'Roto', name: 'Rank King',
    order: { baseball: SEED_ORDER.slice() },
    tiers: { baseball: JSON.parse(JSON.stringify(SEED_TIERS)) },
    lists: JSON.parse(JSON.stringify(SYSTEM_LISTS)), starterLists: 1, under25Sugg: 1, prospOwn: 1, watchEmpty: 1, watchEmpty2: 1,
    filters: { keepers: true, age: 'all', pos: 'all', grp: 'all', league: 'all', bats: 'all', throws: 'all', ranges: [] },
    cols: { hitters: ['age', 'avg'], pitchers: ['ip', 'era'] },
    recent: ['bobby-witt-jr', 'cal-raleigh', 'paul-skenes'],
    compareGroup: 'hitters', highlight: true, seenTip: false, rankedCount: 0,
    tierSys: { baseball: 'classic' }, tierNames2: 1, tierNames3: 1, tierNames4: 1, tierNames5: 1, tierNames6: 1, tierSet: {}, tierOwn: {},
    keeperTeams: [], keeperOf: {}, leagueImport: LEAGUE_IMPORT, leagues: [], activeLeague: ''
  };
}

// Damaged saves (testing plan, Dec 23): one setting of the wrong kind used to leave a blank screen. Every part the app
// draws from is checked, and only the damaged part goes back to its default; rankings, tiers and lists around it stay.
// Changes s in place and returns true if anything was repaired. Parts that are missing are left to initialState().
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = v => typeof v === 'string';
const GROUPS = Object.keys(SPORTS.baseball.groups);
const FILTER_OK = {
  keepers: v => typeof v === 'boolean',
  age: v => isStr(v) || (isObj(v) && isStr(v.m)),
  pos: v => isStr(v) || (Array.isArray(v) && v.every(isStr)),
  grp: isStr, league: isStr, bats: isStr, throws: isStr,
  ranges: v => Array.isArray(v) && v.every(r => isObj(r) && GROUPS.includes(r.group) && isStr(r.key) && Number.isFinite(r.min) && Number.isFinite(r.max))
};
const statOK = g => k => SPORTS.baseball.groups[g].stats.some(x => x[1] === k);
export function heal(s) {
  const base = initialState();
  let fixed = false;
  const fix = (o, k, v) => { fixed = true; if (v === undefined) delete o[k]; else o[k] = v; };
  const kind = v => Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  for (const k of Object.keys(base)) if (k in s && kind(s[k]) !== kind(base[k]) && !/^(tierNames|seenTip|highlight|themeAuto|leagueImport)/.test(k)) fix(s, k, base[k]);
  if ('sport' in s && !(SPORTS[s.sport] && SPORTS[s.sport].live)) fix(s, 'sport', base.sport);
  if ('board' in s && !boardMembers(s.board).length) fix(s, 'board', base.board);
  if ('compareGroup' in s && !GROUPS.includes(s.compareGroup)) fix(s, 'compareGroup', base.compareGroup);
  if (s.order && !Array.isArray(s.order.baseball)) fix(s.order, 'baseball', base.order.baseball);
  if ('prospOrder' in s && !(Array.isArray(s.prospOrder) && s.prospOrder.every(isStr))) fix(s, 'prospOrder', undefined);
  if (s.filters) for (const [k, ok] of Object.entries(FILTER_OK)) if (!ok(s.filters[k]) && !(s.filters[k] === undefined && (k === 'grp' || k === 'ranges'))) fix(s.filters, k, base.filters[k]);
  if (s.cols) for (const g of GROUPS) { const good = Array.isArray(s.cols[g]) ? s.cols[g].filter(statOK(g)) : [];
    if (!good.length || good.length !== s.cols[g].length) fix(s.cols, g, good.length ? good : base.cols[g]); }
  if (s.tiers) {
    if (!isObj(s.tiers.baseball)) fix(s.tiers, 'baseball', base.tiers.baseball);
    for (const [b, t] of Object.entries(s.tiers.baseball)) {
      const good = Array.isArray(t) ? t.filter(x => Array.isArray(x) && Number.isFinite(x[0]) && isStr(x[1])) : null;
      if (!good || good.length !== t.length) fix(s.tiers.baseball, b, good || base.tiers.baseball[b]);
    }
  }
  if (s.lists) {
    const good = s.lists.filter(l => isObj(l) && isStr(l.id) && isStr(l.name));
    if (good.length !== s.lists.length) fix(s, 'lists', good);
    for (const l of s.lists) {
      const ps = Array.isArray(l.players) ? l.players.filter(id => BY_ID[id]) : [];
      if (!Array.isArray(l.players) || ps.length !== l.players.length) fix(l, 'players', ps);
      if ('tiers' in l && !(Array.isArray(l.tiers) && l.tiers.every(x => Array.isArray(x) && Number.isFinite(x[0]) && isStr(x[1])))) fix(l, 'tiers');
    }
    // The app counts on its own lists being there (Target and Avoid, Compare, Keepers). A lost one comes back empty.
    // Prospect Watch arrives on older saved phones this way, right after Watchlist. Nothing else in the lists changes.
    for (const l of SYSTEM_LISTS) if (!s.lists.some(x => x.id === l.id)) {
      const players = l.players.length ? (s.order?.baseball || SEED_ORDER).filter(id => l.players.includes(id)) : [];
      const w = s.lists.findIndex(x => x.id === 'watchlist');
      if (l.id === 'prospects' && w >= 0) s.lists.splice(w + 1, 0, { ...l, players }); else s.lists.push({ ...l, players });
      fixed = true;
    }
    // The list's name and icon follow data.js, so a rename there reaches every phone.
    for (const l of s.lists) if (l.id === 'prospects') { const d = SYSTEM_LISTS.find(x => x.id === 'prospects'); if (l.name !== d.name || l.icon !== d.icon) { l.name = d.name; l.icon = d.icon; fixed = true; } }
  }
  if (s.recent && !s.recent.every(id => BY_ID[id])) fix(s, 'recent', s.recent.filter(id => BY_ID[id]));
  if (s.keeperTeams && !s.keeperTeams.every(t => isObj(t) && isStr(t.id) && isStr(t.name))) fix(s, 'keeperTeams', s.keeperTeams.filter(t => isObj(t) && isStr(t.id) && isStr(t.name)));
  if (s.keeperOf) for (const [id, k] of Object.entries(s.keeperOf)) if (!isObj(k)) fix(s.keeperOf, id);
  // Settings that only exist once they've been used: a damaged one is simply forgotten.
  for (const k of ['teamColors', 'posPick', 'oneStat', 'findCols', 'statOrder', 'prices', 'newsLinks']) if (k in s && !isObj(s[k])) fix(s, k);
  for (const k of ['findCols', 'statOrder']) if (s[k]) for (const [g, v] of Object.entries(s[k])) if (!Array.isArray(v)) fix(s[k], g);
  if ('settled' in s && !Array.isArray(s.settled)) fix(s, 'settled');
  if ('statHearts' in s) { const good = Array.isArray(s.statHearts) ? s.statHearts.filter(h => isObj(h) && BY_ID[h.p] && isStr(h.k) && isStr(h.l) && isStr(h.v) && isStr(h.kind) && isStr(h.at)) : [];   // hearted stats (screens/hearts.js)
    if (good.length !== s.statHearts?.length) fix(s, 'statHearts', good); }
  if ('compareStart' in s && !Array.isArray(s.compareStart)) fix(s, 'compareStart');
  if (healLeagues(s, statOK)) fixed = true;
  return fixed;
}

// Kyle (Dec 24, My leagues): whatever was saved is opened as before; then, once, its teams and keepers get a league (leagues.js).
export const load = opts => moveLeague(openSave(opts), save);
// Any saved state that isn't being opened from the phone itself: an imported backup, an automatic one, an undone import.
// A save brought back (backup, import, the copy in his Claude account) may be from before players were added to the data:
// add them at the end, as opening the app does, or they show rank 0 (Kyle's Dec 24 screenshot: Bonemer "0 OVR").
export const fromSave = st => { const s = { ...initialState(), ...st }; dropProspectsFilter(s); emptyWatch(s, st || {}); emptyWatch2(s, st || {});
  if (s.order && Array.isArray(s.order.baseball)) { const known = new Set(s.order.baseball);
    s.order = { ...s.order, baseball: [...s.order.baseball, ...SEED_ORDER.filter(id => !known.has(id))].filter(id => BY_ID[id]) }; }
  return ensureLeague(s); };
// Kyle (Dec 26, "How does prospect watch differ than prospects?" ... "Empty"): the app used to fill Prospect Watch with every
// prospect, a second copy of the Prospects board. Once, a list still holding exactly the players the app put there is emptied
// (its players are kept in watchWas, just in case). One he took players out of, added to or split into rounds is his: it stays.
function emptyWatch(s, was) {
  if (was.watchEmpty) return false;
  const l = (s.lists || []).find(x => x.id === 'prospects'), put = new Set((Array.isArray(was.prospectsSeen) ? was.prospectsSeen : PROSPECTS_V1).filter(id => BY_ID[id]));
  if (l && l.players.length && l.players.length === put.size && l.players.every(id => put.has(id)) && !(l.tiers && l.tiers.length)) {
    s.watchWas = l.players; s.lists = s.lists.map(x => x === l ? { ...l, players: [] } : x); }
  delete s.prospectsSeen; s.watchEmpty = 1; return true;
}
// Kyle (Dec 28, "In the app it looks like prospects are on the prospect watch"): the first pass above only emptied a list
// that matched the app's record exactly, and his didn't, so the auto-filled copy stayed. Once more: a list still holding 20 or
// more prospects is that auto-filled copy (nobody adds 20 by hand), so the prospects come off. Anyone who isn't a prospect stays,
// and so does a short list he built himself. The old players are kept in watchWas, as before.
function emptyWatch2(s, was) {
  if (was.watchEmpty2) return false;
  const l = (s.lists || []).find(x => x.id === 'prospects'), pros = l ? l.players.filter(id => PROSPECTS.has(id)) : [];
  if (l && pros.length >= 20) {
    const keep = l.players.filter(id => !PROSPECTS.has(id));
    const tiers = l.tiers && keep.length ? l.tiers.map(t => [l.players.slice(0, t[0]).filter(x => !PROSPECTS.has(x)).length, ...t.slice(1)]) : undefined;
    s.watchWas = l.players; s.lists = s.lists.map(x => x === l ? { ...l, players: keep, ...(l.tiers ? { tiers: tiers || [] } : {}) } : x); }
  s.watchEmpty2 = 1; return true;
}
// Kyle (Dec 24): Prospects became its own board, so the old "only prospects" filter switch is gone. A save with it on
// would otherwise stay filtered with no switch to turn it off. Only the filter changes: order, lists and Prospect Watch stay.
function dropProspectsFilter(s) {
  if (s && isObj(s.filters) && 'prospects' in s.filters) { const { prospects, ...f } = s.filters; s.filters = f; return true; }
  return false;
}

// saved: read what is saved on the phone first (used after a crash, when the hot-reload copy may be older).
function openSave({ saved } = {}) {
  const base = initialState();
  let raw;
  try {
    const hot = window.claude?.hot?.data?.state, disk = () => JSON.parse(localStorage.getItem(KEY) || 'null');
    raw = saved ? disk() || hot : hot || disk();
    if (raw && raw.v === 2) {
      const s = { ...base, ...raw };
      const dropped = dropProspectsFilter(s);
      const before = JSON.stringify(raw);                  // heal works in place, on the parts s shares with raw
      if (heal(s)) { try { localStorage.setItem('frk:prerepair:v1', before); } catch (e) { } save(s); } else if (dropped) save(s);
      // Keep any player added to the data later.
      const known = new Set(s.order.baseball);
      for (const id of SEED_ORDER) if (!known.has(id)) s.order.baseball.push(id);
      s.order.baseball = s.order.baseball.filter(id => BY_ID[id]);
      // Kyle (Dec 23): a player listed twice in the order shows up twice on a board (once far above his rank). Keep the
      // later spot, the one his rank number already showed, and keep a copy of the state as it was.
      { const o = s.order.baseball, seen = new Set(), keep = [];
        for (let i = o.length - 1; i >= 0; i--) if (!seen.has(o[i])) { seen.add(o[i]); keep.push(o[i]); }
        if (keep.length !== o.length) { try { localStorage.setItem('frk:prerepair:v1', JSON.stringify(raw)); } catch (e) { }
          s.order = { ...s.order, baseball: keep.reverse() }; } }
      // Kyle (Dec 22): AL/NL MVP lists made from the old suggestions were plain lists; make them real predictions
      // (gold trophy, Predictions section, lock and share). Players stay, nothing gets locked.
      for (const l of s.lists) { const a = !l.kind && OLD_PRED_LISTS[l.name];
        if (a) Object.assign(l, { kind: 'prediction', predict: a, predictTitle: l.name }); }
      if (emptyWatch(s, raw) | emptyWatch2(s, raw)) save(s);
      // Kyle (Dec 24): once, a saved phone gets the 25 and Under starting list (in its own ranking order), unless it has one.
      // Kyle (Dec 24): 25 and Under got its own home plate icon; a list still on the first icon moves to it.
      { const u = s.lists.find(l => l.id === UNDER_25.id && l.icon === 'sprout'); if (u) { u.icon = UNDER_25.icon; save(s); } }
      // Kyle (Dec 24, later: "I meant pre baked as a suggested one. Not one that is already made"): 25 and Under moved to the
      // create sheet's suggestions. Once, the list the app made on its own goes away if he never changed it; an edited one stays,
      // as an ordinary list he can rename or delete.
      // Kyle (Dec 24, "the prospects could have their own order"): the Prospects board keeps its own order (s.prospOrder), so
      // Overall goes back to Pouliot's. Once: a save that got the short-lived Pipeline swap (flag pipeOrder) and never moved a
      // prospect after it gets the prospects' overall spots back in their old order. Any move he made stays.
      if (!raw.prospOwn) { if (raw.pipeOrder) { const mine = s.order.baseball.filter(id => PROSPECTS.has(id)), piped = pipelineOrder(RANK_ORDER).filter(id => PROSPECTS.has(id));
          if (mine.join() === piped.join()) { const back = RANK_ORDER.filter(id => PROSPECTS.has(id)); let k = 0;
            s.order = { ...s.order, baseball: s.order.baseball.map(id => PROSPECTS.has(id) ? back[k++] : id) }; } }
        delete s.pipeOrder; s.prospOwn = 1; save(s); }
      if (!raw.under25Sugg) { const i = s.lists.findIndex(l => l.id === UNDER_25.id);
        if (i >= 0) { const l = s.lists[i], auto = [under25Players(s.order.baseball), under25Players(SEED_ORDER)].some(a => a.join() === l.players.join());
          s.lists = auto ? s.lists.filter((_, k) => k !== i) : s.lists.map((x, k) => k === i ? { ...x, system: false } : x); }
        s.under25Sugg = 1; save(s); }
      // Kyle (Dec 21): Day/Night follows the phone's appearance by default; Day or Night in Profile overrides it. Once, move to Auto.
      if (!raw.themeAuto) { s.theme = 'auto'; s.themeAuto = 1; save(s); }
      // Kyle (Dec 24, "Lower Lower Near Elite" "annoys me"): once, tiers the app named by stacking Lower or Fringe get real names.
      if (!raw.tierNames6) { const sys = tierSystem(s);
        for (const sp of Object.keys(s.tiers)) for (const b of Object.keys(s.tiers[sp] || {})) s.tiers[sp][b] = unstack(sys, s.tiers[sp][b]);
        s.tierNames6 = 1; save(s); }
      // Check raw, not s: the fresh base already carries the flag.
      if ((raw.leagueImport || 0) < LEAGUE_IMPORT) { const m = importLeague(s); save(m); return m; }
      // Kyle (Dec 23): Classic is the default again. Once, a board on Scouting Report (or no pick) switches to Classic:
      // preset names are renamed by order; names typed by hand, tier breaks and player order stay as they are.
      // This replaces the Dec 20 steps below for any save that hasn't had them (they would only rename to Scouting first).
      if (!raw.tierNames5) { const cur = (s.tierSys || {}).baseball, t = (s.tiers.baseball || {}).overall;
        if (!raw.tierNames4 && t && t.every(x => isPreset(s, x[1]))) s.tiers.baseball.overall = JSON.parse(JSON.stringify(SEED_TIERS.overall));
        const m = !cur || cur === 'scouting' ? setTierSystem(s, 'classic') : s;
        m.tierNames2 = m.tierNames3 = m.tierNames4 = m.tierNames5 = 1; save(m); return m; }
      // Kyle (Dec 20): Scouting Report replaced Classic as the default tier names. Once, rename preset-named tiers to it.
      // Kyle (Dec 20, "Update our tier names"): re-apply the Scouting Report ladder to every saved board once.
      if (!raw.tierNames3) { const m = setTierSystem(s, 'scouting'); m.tierNames2 = m.tierNames3 = 1; save(m); return m; }
      // Kyle (Dec 20, later): six default tiers (Super Stars ... Long Shots). Once, an Overall board that still has only
      // preset-named tiers gets the new six; any board with a name Kyle typed keeps its tiers and only renames presets.
      if (!raw.tierNames4) { const t = (s.tiers.baseball || {}).overall, seed = SEED_TIERS.overall;
        if (t && t.every(x => isPreset(s, x[1]))) s.tiers.baseball.overall = JSON.parse(JSON.stringify(seed));
        const m = setTierSystem(s, (s.tierSys || {}).baseball || 'scouting'); m.tierNames4 = 1; save(m); return m; }
      return s;
    }
  } catch (e) { /* storage unavailable or unreadable: start fresh */ }
  // Saved rankings that can't be opened are set aside, not overwritten by the next save, so they can still be rescued.
  try { const t = localStorage.getItem(KEY); if (t && t !== 'null') localStorage.setItem('frk:rescue:v1', t); } catch (e) { /* ignore */ }
  if (OPENED_BEFORE) { for (const l of base.lists) if (OLD_PICKS[l.id]) l.players = OLD_PICKS[l.id].slice();
    const m = importLeague(base); save(m); return m; }   // saved right away, so it no longer depends on the built-in data
  try { localStorage.setItem(START_KEY, '1'); } catch (e) { /* ignore */ }
  return base;
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }   // false = this phone's storage is full or blocked
}

// ---------- queries ----------
export const sportOf = s => SPORTS[s.sport];

export function boardMembers(board, sport = 'baseball') {
  const all = PLAYERS.filter(p => p.sport === sport);
  if (board === 'overall') return all;
  if (board === 'prospects') return all.filter(p => PROSPECTS.has(p.id));   // Kyle (Dec 24): Prospects is its own board
  if (board === 'hitters' || board === 'pitchers') return all.filter(p => p.group === board);
  // Kyle (Dec 23): Utility = hitters eligible at more than one position. OF counts as one, DH doesn't count.
  if (board === 'UTIL') return all.filter(p => p.group === 'hitters' && new Set(p.pos.filter(x => x !== 'DH')).size > 1);
  return all.filter(p => p.pos.includes(board));
}

// The Prospects board's own order (Kyle, Dec 24): s.prospOrder once he moves one, else Pipeline's (PROS_SEED). Prospects
// it doesn't know yet go at the end. Same array back for the same saved order, so ranks are numbered once.
const PO = new WeakMap();
export function prospOrder(s) {
  const saved = Array.isArray(s.prospOrder) ? s.prospOrder : null; if (!saved) return PROS_SEED;
  let o = PO.get(saved); if (o) return o;
  const kept = [...new Set(saved)].filter(id => PROSPECTS.has(id)), have = new Set(kept);
  PO.set(saved, o = [...kept, ...PROS_SEED.filter(id => !have.has(id))]); return o;
}
// Board view = master order filtered to the board's players (Prospects: its own order, above).
export function boardIds(s, board = s.board) {
  if (board === 'prospects' && (s.sport || 'baseball') === 'baseball') return prospOrder(s);
  const members = new Set(boardMembers(board, s.sport).map(p => p.id));
  return s.order[s.sport].filter(id => members.has(id));
}

// Ranks are looked up for every row on every draw, so each board is numbered once per order. Every change makes a new
// order array (see copy() below), which starts a fresh set; never edit an order array in place after reading ranks from it.
const RANKS = new WeakMap();
function ranksOf(s, board) {
  const order = board === 'prospects' ? prospOrder(s) : s.order[s.sport];
  let all = RANKS.get(order); if (!all) RANKS.set(order, all = {});
  return all[board] || (all[board] = new Map((board === 'overall' ? order : boardIds(s, board)).map((id, i) => [id, i + 1])));
}
export const overallRank = (s, id) => ranksOf(s, 'overall').get(id) || 0;
export const boardRank = (s, board, id) => ranksOf(s, board).get(id) || 0;

export function boardLabel(board) {
  if (board === 'overall') return 'Overall';
  if (board === 'hitters') return 'Hitters';
  if (board === 'pitchers') return 'Pitchers';
  if (board === 'prospects') return 'Prospects';
  return board;
}

export const groupOfBoard = board =>
  board === 'pitchers' || board === 'SP' || board === 'RP' ? 'pitchers' : board === 'overall' || board === 'prospects' ? null : 'hitters';

export const listById = (s, id) => s.lists.find(l => l.id === id);
export const inList = (s, listId, pid) => !!listById(s, listId)?.players.includes(pid);

// Position filter: 'all' or a list of positions (Kyle: pick several). Older saves hold one position as a string.
export const posList = f => !f.pos || f.pos === 'all' ? [] : Array.isArray(f.pos) ? f.pos : [f.pos];

export function applyFilters(s, ids) {
  const f = s.filters;
  return ids.filter(id => {
    const p = BY_ID[id];
    if (!f.keepers && inList(s, 'keepers', id)) return false;
    // Kyle (Dec 19, Figma filter): age is All / Under N / Over N / Between A and B (inclusive). Old saves keep their presets.
    const ag = f.age;
    if (ag && typeof ag === 'object') {
      if (ag.m === 'under' && ag.a != null && p.age > ag.a) return false;
      if (ag.m === 'over' && ag.a != null && p.age < ag.a) return false;
      if (ag.m === 'between' && ag.a != null && (p.age < ag.a || p.age > (ag.b ?? ag.a))) return false;
    }
    if (f.grp && f.grp !== 'all' && p.group !== f.grp) return false;
    for (const r of f.ranges || []) {
      if (p.group !== r.group) return false;
      const v = parseFloat(p.s[r.key]); if (isNaN(v) || v < r.min || v > r.max) return false;
    }
    if (f.age === 'u25' && p.age >= 25) return false;
    if (f.age === 'u30' && p.age >= 30) return false;
    if (f.age === '30p' && p.age < 30) return false;
    const pl = posList(f); if (pl.length && !pl.some(x => p.pos.includes(x))) return false;
    if (f.league !== 'all' && teamLeague(p.team) !== f.league) return false;
    if (f.bats !== 'all' && p.bats !== f.bats) return false;
    if (f.throws !== 'all' && p.throws !== f.throws) return false;
    return true;
  });
}
import { TEAMS, TEAM_COLORS } from './data.js';
export const teamLeague = t => TEAMS[t]?.[1] || '–';
// Kyle (Dec 21): his pick per club (index into TEAM_COLORS), kept in s.teamColors; App calls setTeamPicks on each render.
let teamPicks = {};
export const setTeamPicks = m => { teamPicks = m || {}; };
export const teamColor = t => { const o = TEAM_COLORS[t], i = teamPicks[t] ?? (o && o[4]); return (o && i != null && o[i] ? o[i][1] : TEAMS[t]?.[0]) || '#153F72'; };

export function activeFilterChips(f) {
  const c = [];
  if (!f.keepers) c.push(['keepers', 'Hide keepers']);
  const al = ageLabel(f.age); if (al) c.push(['age', al]);
  if (f.grp && f.grp !== 'all') c.push(['grp', f.grp === 'pitchers' ? 'Pitchers' : 'Hitters']);
  if (posList(f).length) c.push(['pos', posList(f).join(', ')]);
  if (f.league !== 'all') c.push(['league', f.league]);
  if (f.bats !== 'all') c.push(['bats', 'Bats ' + f.bats]);
  if (f.throws !== 'all') c.push(['throws', 'Throws ' + f.throws]);
  for (const r of f.ranges || []) c.push(['range', `${rangeKeyLabel(r)} ${fmtStat(r.min, r.dec)}–${fmtStat(r.max, r.dec)}`]);
  return c;
}
// Take one chip's filter away and leave the rest. n = which stat range (they share the key 'range').
export function dropFilter(s, key, n = 0) {
  return update(s, x => {
    if (key === 'range') x.filters.ranges = (x.filters.ranges || []).filter((_, i) => i !== n);
    else x.filters[key] = initialState().filters[key];
  });
}
// Age filter text: null when no age filter is set.
export function ageLabel(ag) {
  if (!ag || ag === 'all') return null;
  if (typeof ag === 'string') return { u25: 'Under 25', u30: 'Under 30', '30p': '30 and over' }[ag] || null;
  if (ag.a == null) return null;
  if (ag.m === 'under') return `${ag.a} and under`;
  if (ag.m === 'over') return `${ag.a} and over`;
  return ag.b != null && ag.b !== ag.a ? `${ag.a} to ${ag.b}` : `Age ${ag.a}`;
}
const rangeKeyLabel = r => r.label || r.key.toUpperCase();
// .283 style for rate stats under 1, fixed decimals otherwise
export const fmtStat = (v, dec = 0) => { const t = Number(v).toFixed(dec); return dec >= 3 && Math.abs(v) < 1 ? t.replace(/^(-?)0\./, '$1.') : t; };

// ---------- mutations (each returns a new state) ----------
const copy = s => JSON.parse(JSON.stringify(s));

// Put a board's new order back into the master order, re-using that board's slots.
export function writeBoardOrder(s0, board, newIds) {
  newIds = [...new Set(newIds)];   // a repeated id would copy that player into two spots and drop another
  const s = copy(s0);
  if (board === 'prospects') { s.prospOrder = newIds; return s; }   // its own order; Overall doesn't move
  const master = s.order[s.sport];
  const set = new Set(newIds);
  const slots = [];
  master.forEach((id, i) => { if (set.has(id)) slots.push(i); });
  slots.forEach((slot, k) => { master[slot] = newIds[k]; });
  return s;
}

// Kyle (Dec 24, "If I move Devers up, does Olson become 61? Or 45?" -> 45): moving ONE player on any board, position
// boards and filtered lists included, puts him right in front of the player he passed (moving up) or right behind the one
// he was dropped below (moving down) in the overall order. Everyone in between, at every position, slides one spot.
// oldIds/newIds = the list as shown before and after the move (only id changed place).
export function placeOrder(master, oldIds, newIds, id) {
  const i = oldIds.indexOf(id), j = newIds.indexOf(id), m = master.slice(), from = m.indexOf(id);
  if (i < 0 || j < 0 || i === j || from < 0) return master;
  const a = j < i ? newIds[j + 1] : newIds[j - 1];
  if (m.indexOf(a) < 0) return master;
  m.splice(from, 1);
  m.splice(m.indexOf(a) + (j < i ? 0 : 1), 0, id);
  return m;
}
export function placeInBoard(s0, oldIds, newIds, id, board) {
  if (board === 'prospects') return writeBoardOrder(s0, board, newIds);   // Prospects keeps its own order
  const s = copy(s0);
  s.order[s.sport] = placeOrder(s.order[s.sport], oldIds, newIds, id);
  return s;
}
export function moveInBoard(s, board, id, delta) {
  const ids = boardIds(s, board);
  const i = ids.indexOf(id), j = Math.max(0, Math.min(ids.length - 1, i + delta));
  if (i < 0 || i === j) return s;
  const nids = ids.slice(); nids.splice(i, 1); nids.splice(j, 0, id);
  return placeInBoard(s, ids, nids, id, board);
}

export function setTiers(s0, board, tiers) {
  const s = copy(s0);
  s.tiers[s.sport] = s.tiers[s.sport] || {};
  const was = s.tiers[s.sport][board] || [];
  s.tiers[s.sport][board] = tiers.slice().sort((a, b) => a[0] - b[0]);
  keepShut(s, board, was);
  return s;
}
// Kyle (Dec 26, "Pinch to collapse a tier!"): s.tierShut = { board: [names of the tiers folded shut] }. Only how the board
// is drawn: the order and the tiers themselves never change. A folded tier that gets a new name stays folded.
export const shutTiers = (s, board) => { const x = (s.tierShut || {})[board]; return Array.isArray(x) ? x : []; };
export function setShut(s0, board, name, on) {
  const s = copy(s0), l = shutTiers(s, board).filter(n => n !== name);
  s.tierShut = { ...(s.tierShut || {}), [board]: on ? [...l, name] : l };
  return s;
}
function keepShut(s, board, was, renamed) {               // renamed: same tiers in the same places, only the names differ
  const l = shutTiers(s, board); if (!l.length) return;
  const now = s.tiers[s.sport][board] || [];
  s.tierShut = { ...s.tierShut, [board]: l.map(n => {
    if (!renamed && now.some(t => t[1] === n)) return n;
    const t = now.length === was.length && now[was.findIndex(x => x[1] === n)]; return t ? t[1] : null;
  }).filter(Boolean) };
}

// ---------- tier systems (Kyle, Dec 19) ----------
// s.tierSys = { sport: systemId }. Tiers still carry their own names; a system only names new tiers and,
// when picked, renames the tiers that still have a preset name. Names you typed yourself are never touched.
// s.tierSet = { board: setId } is the set picked for one board; a board without one follows s.tierSys.
const SETS = [...TIER_SYSTEMS.baseball, ...COLLECTIONS];
export const tierSystems = s => SETS;
export const tierSystem = s => { const all = tierSystems(s), id = (s.tierSet || {})[s.board] || (s.tierSys || {})[s.sport]; return all.find(x => x.id === id) || all[0]; };
// Kyle (Dec 20): named systems with in-between names (Scouting Report) fill a board of any size from one ladder:
// 3 = the short set, 4 = drop the 4th level, 5 = the five levels, 6+ = in-between names slot in under their level
// in the order Super Stars, Rising Stars, Solid Contributors, Sleepers, Deep Cuts; past that, Tier N.
export function tierLadder(sys, total) {
  if (sys.three && total <= 3) return sys.three;
  if (!sys.under || total === sys.names.length) return sys.names;
  if (total < sys.names.length) return (sys.fewer && sys.fewer[total]) || sys.names.filter((_, i) => i !== 3);
  const extra = Object.values(sys.under).slice(0, total - sys.names.length);
  return sys.names.flatMap(n => sys.under[n] && extra.includes(sys.under[n]) ? [n, sys.under[n]] : [n]);
}
export const presetName = (sys, i, total) => sys.num ? `Tier ${i + 1}` : (tierLadder(sys, total)[i] || `Tier ${i + 1}`);
// Names typed by hand are remembered (s.tierOwn), so a collection never replaces one, even if it matches a library name.
export const isTyped = (s, name) => !!(s.tierOwn || {})[name] || !isPreset(s, name);
export const setsFor = s => { const b = s.board; return SETS.filter(x => !x.only || x.only.includes(b)).sort((a, c) => !!c.only - !!a.only); };
export function namesFrom(s, sys, tiers) {
  const ats = tiers.map(t => t[0]);
  const names = sys.num ? ats.map((_, i) => `Tier ${i + 1}`) : sys.theme || tierLadder(sys, ats.length).length < ats.length ? nameBoard(sys, sys.names, ats) : ats.map((_, i) => tierLadder(sys, ats.length)[i]);
  return tiers.map((t, i) => isTyped(s, t[1]) ? t : [t[0], names[i]]);
}
export function applySet(s0, id) {
  const s = copy(s0), b = s.board, sys = SETS.find(x => x.id === id);
  const was = s.tiers[s.sport][b] || [];
  s.tiers[s.sport][b] = namesFrom(s, sys, was); keepShut(s, b, was, true);
  s.tierSet = { ...(s.tierSet || {}), [b]: id };
  return s;
}
// Name one tier (by its place on the board). A name another tier has is swapped with it.
export function nameTier(s0, i, name, typed) {
  const s = copy(s0), t = s.tiers[s.sport][s.board], old = t.map(x => x.slice()), j = t.findIndex((x, k) => k !== i && x[1] === name);
  s.tierOwn = { ...(s.tierOwn || {}) }; const was = t[i][1];
  if (typed) s.tierOwn[name] = 1; else if (j < 0) delete s.tierOwn[name];
  if (j >= 0) t[j] = [t[j][0], was];
  t[i] = [t[i][0], name]; keepShut(s, s.board, old, true);
  return s;
}
const isPreset = (s, name) => /^Tier \d+$/.test(name) || isStacked(name) || isLibraryName(name) || tierSystems(s).some(x => (x.names && x.names.includes(name)) || (x.old && x.old.includes(name)) || x.top === name || (x.under && Object.values(x.under).includes(name)));
// Numbered names go by order, so they re-flow when a tier is added, moved or removed. Named systems keep their
// names; a tier slipped in between gets a name of its own (see tiernames.js).
export function reflowTiers(s, list, force) {
  const sys = tierSystem(s), sorted = list.slice().sort((a, b) => a[0] - b[0]);
  if (!sys.num && !force) return sorted;
  const base = sys.num ? [] : tierLadder(sys, sorted.length);
  if (!sys.num && sorted.length > base.length) {           // more tiers than the set has names
    const names = nameBoard(sys, base, sorted.map(t => t[0]));
    return sorted.map((t, i) => isPreset(s, t[1]) ? [t[0], names[i]] : t);
  }
  return sorted.map((t, i) => !isTyped(s, t[1]) ? [t[0], presetName(sys, i, sorted.length)] : t);
}
export const suggestTier = (s, tiers, n) => suggestName(tierSystem(s), tiers, n);
export function setTierSystem(s0, id) {
  const s = copy(s0);
  s.tierSys = { ...(s.tierSys || {}), [s.sport]: id };
  const all = s.tiers[s.sport] || {};
  for (const b of Object.keys(all)) { const was = all[b]; all[b] = reflowTiers(s, was, true); keepShut(s, b, was, true); }
  return s;
}

// Take players off a list. Its rounds close up around the gap, so everyone else stays in their own round (Dec 26).
function takeOff(l, ids) {
  if (l.tiers) l.tiers = l.tiers.map(t => [l.players.slice(0, t[0]).filter(x => !ids.includes(x)).length, ...t.slice(1)]);
  l.players = l.players.filter(x => !ids.includes(x));
}
export function toggleInList(s0, listId, ids, on) {
  const s = copy(s0);
  const l = listById(s, listId);
  if (!l || l.lockedAt) return s;   // a locked-in prediction can't change (Kyle, Dec 21)
  for (const id of ids) {
    const has = l.players.includes(id);
    const want = on === undefined ? !has : on;
    if (want && !has) l.players.push(id);
    if (!want && has) takeOff(l, [id]);
  }
  if (listId === 'keepers' && s.keeperOf) for (const id of ids) if (!l.players.includes(id)) delete s.keeperOf[id];
  // Target and Avoid exclude each other.
  if (listId === 'target' || listId === 'avoid') {
    const other = listById(s, listId === 'target' ? 'avoid' : 'target');
    if (l.players.some(id => ids.includes(id))) takeOff(other, ids);
  }
  return s;
}

// ---------- keeper teams (Kyle, Dec 19) ----------
// Each keeper belongs to one team in the league. A team keeps 8 at most: 6 regular and 2 NA.
// s.keeperTeams = [{ id, name }], s.keeperOf = { playerId: { team, na } }. The Keepers list stays the
// record of who is a keeper; keeperOf says where.
// Kyle's league (data.js LEAGUE), for phones from before Dec 23 only (see START_KEY). It replaces the starter keepers once. Targets he named join the Target list;
// the starter demo targets leave it, and anything he added himself stays.
const LEAGUE_IMPORT = 1;
const DEMO_TARGETS = ['konnor-griffin', 'kevin-mcgonigle', 'payton-tolle', 'nick-kurtz', 'chase-burns'];
function importLeague(s0) {
  const s = copy(s0);
  s.keeperTeams = LEAGUE.teams.map(([name], i) => ({ id: 't' + (i + 1), name, ...(name === LEAGUE.mine ? { mine: true } : {}) }));
  s.keeperOf = {};
  const all = [];
  LEAGUE.teams.forEach(([, reg, na], i) => {
    reg.forEach(id => { s.keeperOf[id] = { team: 't' + (i + 1), na: false }; all.push(id); });
    na.forEach(id => { s.keeperOf[id] = { team: 't' + (i + 1), na: true }; all.push(id); });
  });
  const keep = listById(s, 'keepers'); if (keep) keep.players = all.filter(id => BY_ID[id]);
  const tgt = listById(s, 'target');
  if (tgt) tgt.players = [...LEAGUE.targets.filter(id => BY_ID[id]), ...tgt.players.filter(id => !DEMO_TARGETS.includes(id) && !LEAGUE.targets.includes(id))];
  const avd = listById(s, 'avoid'); if (avd && tgt) avd.players = avd.players.filter(id => !tgt.players.includes(id));
  s.leagueImport = LEAGUE_IMPORT;
  return s;
}
export const keeperTeam = (s, pid) => { const k = s.keeperOf?.[pid]; return k && (s.keeperTeams || []).find(t => t.id === k.team); };
export function teamCounts(s, tid, except = []) {
  const c = { reg: 0, na: 0 };
  for (const [pid, k] of Object.entries(s.keeperOf || {})) if (k.team === tid && !except.includes(pid) && inList(s, 'keepers', pid)) c[k.na ? 'na' : 'reg']++;
  return c;
}
export const teamKeepers = (s, tid) => (listById(s, 'keepers')?.players || []).filter(pid => s.keeperOf?.[pid]?.team === tid);
// Room for n more players in one kind of slot? Players already on that team don't count twice.
export const teamRoom = (s, tid, na, ids = []) => keepLimit(s)[na ? 'na' : 'reg'] - teamCounts(s, tid, ids)[na ? 'na' : 'reg'];

export function assignKeepers(s0, ids, tid, na) {
  const s = toggleInList(s0, 'keepers', ids, true);
  s.keeperOf = s.keeperOf || {};
  for (const id of ids) s.keeperOf[id] = { team: tid, na: !!na };
  return s;
}
export function addKeeperTeam(s0, name) {
  const s = copy(s0);
  const id = 't' + Date.now().toString(36);
  s.keeperTeams = [...(s.keeperTeams || []), { id, name }];
  return [ensureLeague(s), id];
}
export const renameKeeperTeam = (s0, tid, name) => update(s0, s => { const t = s.keeperTeams.find(x => x.id === tid); if (t) t.name = name; });
// Removing a team takes its players off the Keepers list.
export function removeKeeperTeam(s0, tid) {
  const gone = teamKeepers(s0, tid);
  const s = toggleInList(s0, 'keepers', gone, false);
  s.keeperTeams = s.keeperTeams.filter(t => t.id !== tid);
  return s;
}

export function createList(s0, { name, icon, color, plain, ...extra }) {   // extra: kind 'prediction', predict, predictTitle (Dec 21)
  const s = copy(s0);
  const id = 'l' + Date.now().toString(36);
  const { fill, ...rest } = extra;   // fill 'under25': the suggestion starts with the top 50 aged 25 or under, in this phone's order
  s.lists.push({ id, name, icon, color, ...(plain != null && { plain }), ...rest, system: false, players: fill === 'under25' ? under25Players(s.order[s.sport] || SEED_ORDER) : [] });
  return [s, id];
}

// Kyle (Dec 26, "When your rankings were last updated"): s.rankedAt = the last time the order or the tiers changed. A save that
// brings its own time (going back to a copy, an import) or drops it (a reset) keeps what it says.
const ranksKey = s => JSON.stringify([s.order, s.tiers, s.prospOrder]);
export const stampRanked = (was, s) => was && s && was !== s && was.rankedAt === s.rankedAt && ranksKey(was) !== ranksKey(s) ? { ...s, rankedAt: Date.now() } : s;

export const update = (s0, fn) => { const s = copy(s0); fn(s); return s; };
