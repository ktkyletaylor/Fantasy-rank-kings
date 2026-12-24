// My leagues (Kyle, Dec 24): what a league is, and everything that reads or changes one. store.js passes all of this on
// as S.*, so screens use S.switchLeague and so on. This file never imports store.js.
//
// The league being viewed lives in the same saved fields as before leagues existed: keeperTeams, keeperOf, the Keepers
// list, prices, cols, format (and scoring, which only matters while format says Auction). Every other league keeps its
// own copy of those in s.leagues. Switching puts the old league's away and takes the new one's out (switchLeague).
// So an older build, or a backup made before leagues, still finds its league where it always was.
//
// Shared by every league: rankings, tiers, targets, avoids and all other lists.
import { BY_ID, LEAGUE } from './data.js';

// Sleeper isn't here because it has no season-long baseball leagues. It comes back with football.
export const HOSTS = [['yahoo', 'Yahoo'], ['espn', 'ESPN'], ['cbs', 'CBS'], ['fantrax', 'Fantrax'], ['other', 'Somewhere else', 'Ottoneu, NFBC, Fleaflicker, RT Sports or a spreadsheet']];
export const hostName = id => (HOSTS.find(h => h[0] === id) || [])[1] || '';
export const SCORING = [['Roto', 'Roto', 'Season-long categories, ranked against the league.'], ['H2H', 'H2H', 'Head to head: win categories against one team a week.'], ['Points', 'Points', 'Every stat is worth points.']];
export const DRAFTS = [['Snake', 'Snake'], ['Auction', 'Auction']];
export const TYPES = ['Redraft', 'Keeper', 'Dynasty'];
// Named as the app names its own stat columns, so Categories can mark the ones that score.
export const HIT = ['R', 'HR', 'RBI', 'SB', 'AVG', 'OBP', 'SLG', 'OPS', 'H', 'TB', 'BB', 'K', 'NSB', 'XBH'];
export const PIT = ['W', 'SV', 'K', 'ERA', 'WHIP', 'QS', 'HLD', 'SV+HLD', 'IP', 'K/9', 'K/BB', 'L', 'BB/9'];
export const HIT5 = ['R', 'HR', 'RBI', 'SB', 'AVG'], PIT5 = ['W', 'SV', 'K', 'ERA', 'WHIP'];
// ESPN's standard points, the same ones the app uses when no league says otherwise.
export const POINTS = { hit: [['R', 1], ['TB', 1], ['RBI', 1], ['BB', 1], ['SB', 1], ['K', -1], ['H', 0], ['HR', 0]], pit: [['IP', 3], ['K', 1], ['W', 2], ['L', -2], ['SV', 5], ['HLD', 2], ['H', -1], ['ER', -2], ['BB', -1], ['QS', 0]] };
export const MAX_TEAMS = 20;

const copy = x => JSON.parse(JSON.stringify(x));
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = v => typeof v === 'string';
const keepers = s => s.lists.find(l => l.id === 'keepers');
const newId = s => { let id; do id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); while ((s.leagues || []).some(l => l.id === id)); return id; };

// ---------- the league being viewed ----------
export const activeLeague = s => (s.leagues || []).find(l => l.id === s.activeLeague) || null;
export const scoringOf = s => s.format === 'Auction' ? s.scoring || 'Roto' : s.format === 'H2H Categories' ? 'H2H' : s.format;
export const draftOf = s => s.format === 'Auction' ? 'Auction' : 'Snake';
const putFormat = (s, scoring, draft) => { s.scoring = scoring; s.format = draft === 'Auction' ? 'Auction' : scoring === 'H2H' ? 'H2H Categories' : scoring; };
export const setFormat = (s0, { scoring = scoringOf(s0), draft = draftOf(s0) }) => { const s = copy(s0); putFormat(s, scoring, draft); return s; };
export const DEFAULT_KEEP = { on: true, reg: 6, na: 2 };
export const keepRule = s => activeLeague(s)?.keep || DEFAULT_KEEP;
// How many each team keeps. Infinity = no limit (dynasty). NA slots only exist beside a limit.
export const keepLimit = s => { const k = keepRule(s); return k.all ? { reg: Infinity, na: Infinity } : { reg: k.reg, na: k.na }; };
export const leaguePoints = s => activeLeague(s)?.points || null;
export const scoresIn = (s, group, label) => { const l = activeLeague(s), k = l && scoringOf(s) !== 'Points' && l[group === 'hitters' ? 'hit' : 'pit']; return !!k && k.includes(label); };

// Any league with its teams and keepers, whichever one is being viewed.
export function leagueView(s, l) {
  if (l.id !== s.activeLeague) return l;
  return { ...l, teams: s.keeperTeams, keeperOf: s.keeperOf, keepers: keepers(s)?.players || [], scoring: scoringOf(s), draft: draftOf(s) };
}
export const leagueViews = s => (s.leagues || []).map(l => leagueView(s, l));
export const teamIn = (l, pid) => { const k = l.keepers.includes(pid) && l.keeperOf[pid]; return k ? l.teams.find(t => t.id === k.team) || null : null; };

// ---------- words ----------
export const leagueType = l => !l.keep.on ? 'Redraft' : l.keep.dyn ? 'Dynasty' : 'Keeper';
export const setType = (l, t) => { l.keep.on = t !== 'Redraft'; l.keep.dyn = l.keep.all = t === 'Dynasty'; };
// Kyle (Dec 24): "Yahoo - Keeper - Roto", "ESPN - Auction - Roto". Keeper, Dynasty and Auction show only when the league has them.
export const leagueLine = l => [l.host && l.host !== 'other' && hostName(l.host), l.keep.on && leagueType(l), l.draft === 'Auction' && 'Auction', l.scoring].filter(Boolean).join(' · ');
export const catsText = l => l.scoring === 'Points' || !l.hit ? l.scoring : `${l.hit.length}x${l.pit.length} ${l.scoring}`;
export const keepText = l => !l.keep.on ? 'Redraft' : l.keep.all ? `${leagueType(l)}, no limit` : `${leagueType(l)}, ${l.keep.reg}${l.keep.na ? ` + ${l.keep.na} NA` : ''} per team`;

// ---------- switching ----------
function stash(s) {
  const l = activeLeague(s); if (!l) return;
  Object.assign(l, { teams: s.keeperTeams, keeperOf: s.keeperOf, keepers: keepers(s).players, prices: s.prices || {}, cols: s.cols, scoring: scoringOf(s), draft: draftOf(s) });
}
function take(s, id) {
  const l = s.leagues.find(x => x.id === id);
  s.activeLeague = id; s.keeperTeams = l.teams || []; s.keeperOf = l.keeperOf || {}; keepers(s).players = l.keepers || []; s.prices = l.prices || {};
  if (l.cols) s.cols = l.cols;
  putFormat(s, l.scoring, l.draft);
  for (const k of ['teams', 'keeperOf', 'keepers', 'prices', 'cols']) delete l[k];   // one copy only: the live one
}
export function switchLeague(s0, id) {
  if (id === s0.activeLeague || !(s0.leagues || []).some(l => l.id === id)) return s0;
  const s = copy(s0); stash(s); take(s, id); return s;
}

// ---------- adding, changing, removing ----------
export const teamLabel = (t, i) => (t.name || '').trim() || (i === 0 ? 'My team' : `Team ${i + 1}`);
export const makeTeams = (n, old = []) => { const out = old.slice(0, n), used = new Set(out.map(t => t.id)); let k = 1;
  while (out.length < n) { while (used.has('t' + k)) k++; used.add('t' + k); out.push({ id: 't' + k, name: '' }); } return out; };
export const newDraft = s => ({ id: null, host: null, name: '', pic: null, teams: makeTeams(12).map((t, i) => i ? t : { ...t, mine: true }), scoring: scoringOf(s), draft: draftOf(s), hit: [...HIT5], pit: [...PIT5], points: copy(POINTS), keep: { on: true, reg: 5, na: 0 }, keeperOf: {} });
// An existing league, opened for changes: your own team first, and made-up names left blank so they read as placeholders.
export function draftOfLeague(s, id) {
  const l = copy(leagueView(s, s.leagues.find(x => x.id === id)));
  l.teams.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0));
  l.keeperOf = Object.fromEntries(Object.entries(l.keeperOf).filter(([pid]) => l.keepers.includes(pid)));
  l.points = l.points || copy(POINTS);
  return l;
}
// Saves a league from the setup pages. A new one becomes the league being viewed; changing one leaves the view where it is.
export function saveLeague(s0, d) {
  let s = copy(ensureLeague(s0));
  const id = d.id || newId(s), name = d.name.trim() || (d.host && d.host !== 'other' ? `${hostName(d.host)} league` : 'My league');
  const meta = { id, host: d.host || null, name, pic: d.pic || null, keep: d.keep, points: d.points, ...(d.hit && { hit: d.hit, pit: d.pit }) };
  const teams = d.teams.map((t, i) => ({ ...t, name: teamLabel(t, i) }));
  if (!d.id) {
    stash(s);
    s.leagues.push({ ...meta, scoring: d.scoring, draft: d.draft, teams, keeperOf: {}, keepers: [], prices: {}, cols: s.cols });
    s = copy(s); take(s, id); return [s, id];
  }
  const back = s.activeLeague;
  s = copy(switchLeague(s, id));
  Object.assign(activeLeague(s), meta);
  s.keeperTeams = teams; putFormat(s, d.scoring, d.draft);
  return [switchLeague(s, back), id];
}
export function removeLeague(s0, id) {
  let s = s0;
  const next = s.leagues.find(l => l.id !== id);
  if (id === s.activeLeague && next) s = switchLeague(s, next.id);
  s = copy(s); s.leagues = s.leagues.filter(l => l.id !== id);
  if (!next) { s.activeLeague = ''; s.keeperTeams = []; s.keeperOf = {}; keepers(s).players = []; s.prices = {}; }
  return s;
}

// ---------- saves from before leagues ----------
// Teams or keepers that belong to no league become one. Nothing that was saved changes: a league is only added beside it.
export function ensureLeague(s0) {
  if (activeLeague(s0) || !((s0.keeperTeams || []).length || keepers(s0)?.players.length)) return s0;
  const s = copy(s0), kyles = s.keeperTeams.some(t => t.name === LEAGUE.mine);
  const id = newId(s);
  s.leagues = [...(s.leagues || []), { id, host: kyles ? 'yahoo' : null, name: kyles ? LEAGUE.name : 'My league', pic: null, scoring: scoringOf(s), draft: draftOf(s), keep: { ...DEFAULT_KEEP } }];
  s.activeLeague = id;
  return s;
}
const without = ({ leagues, activeLeague, ...rest }) => JSON.stringify(rest);
export const PRE_LEAGUES = 'frk:preleagues:v1';
// Once, when a save is opened: keep a copy of it exactly as it was, add the league, and check that everything else is the
// same to the letter. If the copy can't be kept or the check fails, the save stays as it is and the app works as before.
export function moveLeague(s, save) {
  try {
    const m = ensureLeague(s); if (m === s) return s;
    if (without(m) !== without(s)) return s;
    const was = localStorage.getItem('frk:v2');
    if (was && was !== 'null' && !(JSON.parse(was).leagues || []).length) localStorage.setItem(PRE_LEAGUES, was);
    save(m); return m;
  } catch (e) { return s; }
}

// ---------- damaged saves (called by heal in store.js) ----------
export function healLeagues(s, statOK) {
  const was = JSON.stringify([s.leagues, s.activeLeague, s.scoring]);
  if ('scoring' in s && !SCORING.some(x => x[0] === s.scoring)) delete s.scoring;
  if (!('leagues' in s)) return false;
  const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d;
  const names = (a, all, d) => { const g = Array.isArray(a) ? a.filter(x => all.includes(x)) : []; return g.length ? g : d; };
  const seen = new Set();
  s.leagues = (Array.isArray(s.leagues) ? s.leagues : []).filter(l => isObj(l) && isStr(l.id) && l.id && !seen.has(l.id) && seen.add(l.id));
  for (const l of s.leagues) {
    if (!isStr(l.name) || !l.name.trim()) l.name = 'My league';
    if (l.host && !hostName(l.host)) l.host = null;
    if (l.pic && !/^data:image\//.test(l.pic)) l.pic = null;
    if (!SCORING.some(x => x[0] === l.scoring)) l.scoring = 'Roto';
    if (!DRAFTS.some(x => x[0] === l.draft)) l.draft = 'Snake';
    const k = isObj(l.keep) ? l.keep : DEFAULT_KEEP;
    l.keep = { on: k.on !== false, reg: num(k.reg, 1, 30, 6), na: num(k.na, 0, 10, 0), ...(k.dyn && { dyn: true }), ...(k.all && { all: true }) };
    if ('hit' in l || 'pit' in l) { l.hit = names(l.hit, HIT, [...HIT5]); l.pit = names(l.pit, PIT, [...PIT5]); }
    if ('points' in l && !(isObj(l.points) && ['hit', 'pit'].every(g => Array.isArray(l.points[g]) && l.points[g].every(x => Array.isArray(x) && isStr(x[0]) && Number.isFinite(x[1]))))) delete l.points;
    if (l.id === s.activeLeague) { for (const x of ['teams', 'keeperOf', 'keepers', 'prices', 'cols']) delete l[x]; continue; }
    l.teams = (Array.isArray(l.teams) ? l.teams : []).filter(t => isObj(t) && isStr(t.id) && isStr(t.name));
    l.keeperOf = Object.fromEntries(Object.entries(isObj(l.keeperOf) ? l.keeperOf : {}).filter(([id, x]) => BY_ID[id] && isObj(x)));
    l.keepers = (Array.isArray(l.keepers) ? l.keepers : Object.keys(l.keeperOf)).filter(id => BY_ID[id]);
    if (!isObj(l.prices)) l.prices = {};
    if ('cols' in l && !(isObj(l.cols) && ['hitters', 'pitchers'].every(g => Array.isArray(l.cols[g]) && l.cols[g].length && l.cols[g].every(statOK(g))))) delete l.cols;
  }
  // The league being viewed is missing. If its teams are still here, ensureLeague gives them a league again; otherwise show the first one left.
  if (!s.leagues.some(l => l.id === s.activeLeague)) {
    s.activeLeague = '';
    if (s.leagues.length && !(s.keeperTeams || []).length && s.lists && keepers(s)) take(s, s.leagues[0].id);
  }
  return JSON.stringify([s.leagues, s.activeLeague, s.scoring]) !== was;
}
