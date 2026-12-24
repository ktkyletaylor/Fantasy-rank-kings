// Names for tiers (Kyle, Dec 24): every new tier gets its own real name, never "Lower" or "Fringe" plus the tier above.
// Each name has a depth: 0 = the very best few, 1 = from about the 4th player, 2 = 9th, 3 = 17th, 4 = 31st, 5 = 51st, 6 = 76th,
// 7 = 101st, 9+ = the end of the board. A name is only suggested between tiers it belongs between, so names always run best to worst.
import { COLLECTIONS } from './tiersets.js';
const STARTS = [0, 3, 8, 16, 30, 50, 75, 100, 150, 220, 310];
export const levelOf = n => { const i = STARTS.findIndex(x => x > n); return i < 0 ? 10 : i - 1 + (n - STARTS[i - 1]) / (STARTS[i] - STARTS[i - 1]); };

// The sets' own names (data.js TIER_SYSTEMS), in-between ones included.
const SET_DEPTH = {
  classic: { 'The Unmatched': 0, 'The Elite': 1, 'The Near Elite': 2, 'Every Day Starters': 3, 'Solid Contributors': 4, 'Upside Plays': 5, 'Late-Round Values': 6, 'Bench Depth': 7 },
  scouting: { 'The Unmatched': 0, 'Super Stars': 0.1, 'Stars': 1, 'Rising Stars': 2, 'Reliable Starters': 3, 'Solid Contributors': 4, 'Useful Pieces': 5, 'Sleepers': 6, 'Long Shots': 7, 'Deep Cuts': 8 }
};
for (const c of COLLECTIONS) SET_DEPTH[c.id] = c.depth;
// Shared by every named set. There are at least as many between two Classic tiers as players in the top 16, so one-player
// tiers up there still get a name each. All of them suit veterans and young players, hitters and pitchers.
const BETWEEN = [
  ['The Untouchables', 0.2], ['Franchise Players', 0.4], ['The Difference Makers', 0.6], ['First-Round Locks', 0.8],
  ['Game Breakers', 1.15], ['Household Names', 1.3], ['Cornerstones', 1.45], ['Proven Stars', 1.6], ['Star Power', 1.75], ['Knocking on the Door', 1.9],
  ['Premium Picks', 2.1], ['Big-Time Producers', 2.2], ['High-End Starters', 2.3], ['Proven Producers', 2.4], ['Top Targets', 2.5], ['Building Blocks', 2.6], ['Roster Anchors', 2.7], ['Set and Forget', 2.8], ['Trusted Regulars', 2.9],
  ['Rock Solid', 3.1], ['Dependable Starters', 3.2], ['High Floors', 3.3], ['Steady Producers', 3.4], ['Safe Picks', 3.5], ['Quiet Producers', 3.6], ['The Glue', 3.7], ['Good Value', 3.8], ['Steady Hands', 3.9],
  ['Fair Price', 4.1], ['Underrated', 4.2], ['Good, Not Great', 4.3], ['Steady Options', 4.4], ['Middle of the Pack', 4.55], ['Flex Options', 4.7], ['Bounce-Back Bets', 4.8], ['High Ceilings', 4.9],
  ['Boom or Bust', 5.1], ['Matchup Plays', 5.2], ['Under the Radar', 5.3], ['Sneaky Value', 5.45], ['Worth a Shot', 5.6], ['Second Chances', 5.75], ['Toss-Ups', 5.9],
  ['Depth Pieces', 6.1], ['Buy Low', 6.2], ['Bargain Bin', 6.35], ['Wait and See', 6.5], ['Roster Fillers', 6.65], ['Dart Throws', 6.8], ['Fill-Ins', 6.9],
  ['Stash and See', 7.15], ['Injury Insurance', 7.3], ['Deep Stashes', 7.5], ['Deep Sleepers', 7.7], ['Final Fliers', 7.9],
  ['Deep League Only', 8.2], ['Last Call', 8.4], ['Waiver Watch', 8.6], ['Long Odds', 8.8], ['Off the Radar', 9.2], ['Do Not Draft', 9.6]
];
export const POOL = Object.fromEntries(BETWEEN), ALL = Object.assign({}, POOL, ...Object.values(SET_DEPTH));
export const isLibraryName = name => name in ALL;
const depthIn = (sys, name) => { const own = SET_DEPTH[sys.id] || {}; return name in own ? own[name] : ALL[name]; };

// A name for a new tier with n players above it, given the board's tiers ([playersAbove, name]). Tiers with a typed name have
// no depth, so the nearest known tier on each side sets the range.
export function suggestName(sys, tiers, n) {
  const used = new Set(tiers.map(t => t[1])), own = SET_DEPTH[sys.id] || {};
  const known = tiers.map(t => [t[0], depthIn(sys, t[1])]).filter(t => t[1] != null).sort((a, b) => a[0] - b[0]);
  const above = known.filter(t => t[0] <= n).pop(), below = known.find(t => t[0] > n);
  let lo = above ? above[1] : -1, hi = below ? below[1] : 99, want = levelOf(n);
  if (above && below && lo < hi) want = lo + (hi - lo) * (n - above[0]) / (below[0] - above[0]);
  if (lo >= hi) { lo = -1; hi = 99; }                       // tiers dragged out of order: go by how deep this one starts
  const free = Object.entries({ ...POOL, ...own }).filter(x => !used.has(x[0]));
  const fits = free.filter(x => x[1] > lo && x[1] < hi);
  const near = list => list.sort((a, b) => Math.abs(a[1] - want) - Math.abs(b[1] - want))[0];
  // The set's own names come first: the next one when adding below the last tier, otherwise one that belongs about here.
  const mine = fits.filter(x => x[0] in own);
  if (sys.theme && mine.length) return near(mine)[0];
  const last = !below && above && sys.id !== 'classic', next = last ? mine.sort((a, b) => a[1] - b[1])[0] : near(mine);
  if (next && Math.abs(next[1] - want) <= (last ? 1.6 : 0.6)) return next[0];
  const pick = near(fits) || near(free);
  return pick ? pick[0] : `Tier ${tiers.filter(t => t[0] <= n).length + 1}`;
}

// Names for a whole board with more tiers than the set has names: the set's names go to the tiers whose depth suits them
// best, in order, and the shared names fill the rest. ats = where each tier starts. Returns one name per tier.
export function nameBoard(sys, base, ats) {
  if (base.length > ats.length) {                           // fewer tiers than names: the best-suited ones, in order
    const L = ats.map(levelOf), D = base.map(x => depthIn(sys, x)), mm = {};
    const go = (i, k) => i === ats.length ? [0] : base.length - k < ats.length - i ? [Infinity] : mm[i + '_' + k] || (mm[i + '_' + k] = (() => {
      const a = go(i + 1, k + 1), b = go(i, k + 1), c = Math.abs(L[i] - D[k]) + a[0]; return c <= b[0] ? [c, k, a] : b; })());
    const out = []; for (let r = go(0, 0); r && r.length > 1; r = r[2]) out.push(base[r[1]]); return out;
  }
  const T = ats.length, K = base.length, memo = new Map();
  const best = (i, k) => {                                  // cheapest way to place names k.. on tiers i..
    if (k === K) return [0, null];
    if (T - i < K - k) return [Infinity, null];
    const key = i * 100 + k; if (memo.has(key)) return memo.get(key);
    const take = Math.abs(levelOf(ats[i]) - depthIn(sys, base[k])) + best(i + 1, k + 1)[0], skip = best(i + 1, k)[0];
    const r = take <= skip ? [take, true] : [skip, false]; memo.set(key, r); return r;
  };
  const out = ats.map(() => null);
  for (let i = 0, k = 0; k < K; i++) if (best(i, k)[1]) out[i] = base[k++];
  ats.forEach((at, i) => { if (!out[i]) out[i] = suggestName(sys, ats.map((a, j) => [a, out[j]]).filter(t => t[1]), at); });
  return out;
}

// "Lower Lower Near Elite" or "Fringe Stars": built by the app before Dec 24 from one of its own names. Typed names don't match.
export const isStacked = name => /^((Lower|Fringe) )+/.test(name) && (r => r in ALL || 'The ' + r in ALL || r === 'Game Changers' || /^Tier \d+$/.test(r))(name.replace(/^((Lower|Fringe) )+/, ''));
export function unstack(sys, tiers) {
  let out = tiers.slice().sort((a, b) => a[0] - b[0]);
  out.forEach((t, i) => { if (isStacked(t[1])) out[i] = [t[0], suggestName(sys, out.filter((x, j) => j !== i && !isStacked(x[1])), t[0])]; });
  return out;
}
