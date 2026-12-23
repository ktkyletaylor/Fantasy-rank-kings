import { PLAYERS, BY_ID, SEED_ORDER, SEED_TIERS, SYSTEM_LISTS, SPORTS, LEAGUE, TIER_SYSTEMS, OLD_PRED_LISTS } from './data.js';

const KEY = 'frk:v2';

export function initialState() {
  const s0 = {
    v: 2, sport: 'baseball', board: 'overall', theme: 'auto', themeAuto: 1, format: 'Roto', name: 'Rank King',
    order: { baseball: SEED_ORDER.slice() },
    tiers: { baseball: JSON.parse(JSON.stringify(SEED_TIERS)) },
    lists: JSON.parse(JSON.stringify(SYSTEM_LISTS)),
    filters: { keepers: true, age: 'all', pos: 'all', grp: 'all', league: 'all', bats: 'all', throws: 'all', ranges: [] },
    cols: { hitters: ['age', 'avg'], pitchers: ['ip', 'era'] },
    recent: ['bobby-witt-jr', 'cal-raleigh', 'paul-skenes'],
    compareGroup: 'hitters', highlight: true, seenTip: false, rankedCount: 0,
    tierSys: { baseball: 'classic' }, tierNames2: 1, tierNames3: 1, tierNames4: 1, tierNames5: 1
  };
  return importLeague(s0);
}

export function load() {
  const base = initialState();
  let raw;
  try {
    raw = window.claude?.hot?.data?.state || JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.v === 2) {
      const s = { ...base, ...raw };
      // Keep any player added to the data later.
      const known = new Set(s.order.baseball);
      for (const id of SEED_ORDER) if (!known.has(id)) s.order.baseball.push(id);
      s.order.baseball = s.order.baseball.filter(id => BY_ID[id]);
      // Kyle (Dec 22): AL/NL MVP lists made from the old suggestions were plain lists; make them real predictions
      // (gold trophy, Predictions section, lock and share). Players stay, nothing gets locked.
      for (const l of s.lists) { const a = !l.kind && OLD_PRED_LISTS[l.name];
        if (a) Object.assign(l, { kind: 'prediction', predict: a, predictTitle: l.name }); }
      // Kyle (Dec 21): Day/Night follows the phone's appearance by default; Day or Night in Profile overrides it. Once, move to Auto.
      if (!raw.themeAuto) { s.theme = 'auto'; s.themeAuto = 1; save(s); }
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
  return base;
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
}

// ---------- queries ----------
export const sportOf = s => SPORTS[s.sport];

export function boardMembers(board, sport = 'baseball') {
  const all = PLAYERS.filter(p => p.sport === sport);
  if (board === 'overall') return all;
  if (board === 'hitters' || board === 'pitchers') return all.filter(p => p.group === board);
  return all.filter(p => p.pos.includes(board));
}

// Board view = master order filtered to the board's players.
export function boardIds(s, board = s.board) {
  const members = new Set(boardMembers(board, s.sport).map(p => p.id));
  return s.order[s.sport].filter(id => members.has(id));
}

// Ranks are looked up for every row on every draw, so each board is numbered once per order. Every change makes a new
// order array (see copy() below), which starts a fresh set; never edit an order array in place after reading ranks from it.
const RANKS = new WeakMap();
function ranksOf(s, board) {
  const order = s.order[s.sport];
  let all = RANKS.get(order); if (!all) RANKS.set(order, all = {});
  return all[board] || (all[board] = new Map((board === 'overall' ? order : boardIds(s, board)).map((id, i) => [id, i + 1])));
}
export const overallRank = (s, id) => ranksOf(s, 'overall').get(id) || 0;
export const boardRank = (s, board, id) => ranksOf(s, board).get(id) || 0;

export function boardLabel(board) {
  if (board === 'overall') return 'Overall';
  if (board === 'hitters') return 'Hitters';
  if (board === 'pitchers') return 'Pitchers';
  return board;
}

export const groupOfBoard = board =>
  board === 'pitchers' || board === 'SP' || board === 'RP' ? 'pitchers' : board === 'overall' ? null : 'hitters';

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
  const s = copy(s0);
  const master = s.order[s.sport];
  const set = new Set(newIds);
  const slots = [];
  master.forEach((id, i) => { if (set.has(id)) slots.push(i); });
  slots.forEach((slot, k) => { master[slot] = newIds[k]; });
  return s;
}

export function moveInBoard(s, board, id, delta) {
  const ids = boardIds(s, board);
  const i = ids.indexOf(id), j = Math.max(0, Math.min(ids.length - 1, i + delta));
  if (i < 0 || i === j) return s;
  ids.splice(i, 1); ids.splice(j, 0, id);
  return writeBoardOrder(s, board, ids);
}

export function setTiers(s0, board, tiers) {
  const s = copy(s0);
  s.tiers[s.sport] = s.tiers[s.sport] || {};
  s.tiers[s.sport][board] = tiers.slice().sort((a, b) => a[0] - b[0]);
  return s;
}

// ---------- tier systems (Kyle, Dec 19) ----------
// s.tierSys = { sport: systemId }. Tiers still carry their own names; a system only names new tiers and,
// when picked, renames the tiers that still have a preset name. Names you typed yourself are never touched.
export const tierSystems = s => TIER_SYSTEMS[s.sport] || TIER_SYSTEMS.baseball;
export const tierSystem = s => { const all = tierSystems(s), id = (s.tierSys || {})[s.sport]; return all.find(x => x.id === id) || all[0]; };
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
const isPreset = (s, name) => /^Tier \d+$/.test(name) || /^(Fringe|Lower) /.test(name) || tierSystems(s).some(x => (x.names && x.names.includes(name)) || (x.old && x.old.includes(name)) || x.top === name || (x.under && Object.values(x.under).includes(name)));
// Numbered names go by order, so they re-flow when a tier is added, moved or removed. Named systems keep their
// names; a tier slipped in between gets a name built from the one above it (see suggestTier in app.js).
export function reflowTiers(s, list, force) {
  const sys = tierSystem(s), sorted = list.slice().sort((a, b) => a[0] - b[0]);
  if (!sys.num && !force) return sorted;
  return sorted.map((t, i) => isPreset(s, t[1]) ? [t[0], presetName(sys, i, sorted.length)] : t);
}
export function setTierSystem(s0, id) {
  const s = copy(s0);
  s.tierSys = { ...(s.tierSys || {}), [s.sport]: id };
  const all = s.tiers[s.sport] || {};
  for (const b of Object.keys(all)) all[b] = reflowTiers(s, all[b], true);
  return s;
}

export function toggleInList(s0, listId, ids, on) {
  const s = copy(s0);
  const l = listById(s, listId);
  if (!l || l.lockedAt) return s;   // a locked-in prediction can't change (Kyle, Dec 21)
  for (const id of ids) {
    const has = l.players.includes(id);
    const want = on === undefined ? !has : on;
    if (want && !has) l.players.push(id);
    if (!want && has) l.players = l.players.filter(x => x !== id);
  }
  if (listId === 'keepers' && s.keeperOf) for (const id of ids) if (!l.players.includes(id)) delete s.keeperOf[id];
  // Target and Avoid exclude each other.
  if (listId === 'target' || listId === 'avoid') {
    const other = listById(s, listId === 'target' ? 'avoid' : 'target');
    if (l.players.some(id => ids.includes(id))) other.players = other.players.filter(x => !ids.includes(x));
  }
  return s;
}

// ---------- keeper teams (Kyle, Dec 19) ----------
// Each keeper belongs to one team in the league. A team keeps 8 at most: 6 regular and 2 NA.
// s.keeperTeams = [{ id, name }], s.keeperOf = { playerId: { team, na } }. The Keepers list stays the
// record of who is a keeper; keeperOf says where.
export const KEEP_LIMIT = { reg: 6, na: 2 };
// Kyle's league (data.js LEAGUE) replaces the starter keepers once. Targets he named join the Target list;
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
export const teamRoom = (s, tid, na, ids = []) => KEEP_LIMIT[na ? 'na' : 'reg'] - teamCounts(s, tid, ids)[na ? 'na' : 'reg'];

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
  return [s, id];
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
  s.lists.push({ id, name, icon, color, ...(plain != null && { plain }), ...extra, system: false, players: [] });
  return [s, id];
}

export const update = (s0, fn) => { const s = copy(s0); fn(s); return s; };
