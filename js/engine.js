// Compare engine: ranks a group one head-to-head choice at a time.
// It uses insertion with a pivot, skips any matchup already settled by earlier choices
// (A > B > C means A > C), and keeps the player you just picked on screen whenever a useful
// question still involves them (Kyle: the player you swipe up stays put).
// Each unplaced player remembers its bounds as player ids (the lowest player known to be better, the highest
// known to be worse), so several players can be part-way through their search at once.
// The engine is plain data so it can be saved, undone and restored.

export function createSession(ids) {
  const queue = ids.slice();
  const first = queue.shift();
  const s = { total: ids.length, sorted: [first], queue, cand: null, opp: null, bounds: {}, wins: {}, asked: 0, inferred: 0, placed: [] };
  pick(s, null);
  return s;
}

const clone = s => JSON.parse(JSON.stringify(s));

function beats(s, a, b) {
  // Is a known to outrank b through any chain of choices?
  const seen = new Set(), stack = [a];
  while (stack.length) {
    const id = stack.pop();
    if (id === b) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const lower of s.wins[id] || []) stack.push(lower);
  }
  return false;
}

// Open index range [lo, hi) in sorted where id can still land.
function range(s, id) {
  const b = s.bounds[id] || {};
  return { lo: b.above ? s.sorted.indexOf(b.above) + 1 : 0, hi: b.below ? s.sorted.indexOf(b.below) : s.sorted.length };
}

export const opponent = s => s.cand ? s.opp : null;
export const done = s => !s.cand;
export const placedCount = s => s.sorted.length;

// Kyle (Dec 22): final spots that can no longer change. sorted[i] is locked once every unplaced player is
// known to land either above it or below it; its final rank is i plus those landing above.
// Returns an array of length total: the id at each locked spot, or null.
export function locked(s) {
  const rs = [s.cand, ...s.queue].filter(Boolean).map(u => range(s, u));
  const out = Array(s.total).fill(null);
  s.sorted.forEach((id, i) => {
    let above = 0;
    for (const r of rs) { if (r.hi <= i) above++; else if (r.lo <= i) return; }
    out[i + above] = id;
  });
  return out;
}

// Record the result of cand vs opp, and place cand if its range has closed.
function apply(s, cand, opp, candWins) {
  const b = s.bounds[cand] = s.bounds[cand] || {};
  if (candWins) b.below = opp; else b.above = opp;
  const { lo, hi } = range(s, cand);
  if (lo >= hi) {
    s.sorted.splice(lo, 0, cand);
    s.placed.push({ id: cand, at: lo });
    delete s.bounds[cand];
    s.queue = s.queue.filter(x => x !== cand);
    if (s.cand === cand) s.cand = null;
  }
}

// Choose the next question, keeping `keep` on screen if any useful question involves them.
function pick(s, keep, avoid) {
  for (;;) {
    let cand = null, opp = null;
    const pool = [s.cand, ...s.queue].filter(Boolean);
    if (keep && pool.includes(keep)) {
      const { lo, hi } = range(s, keep); cand = keep; opp = s.sorted[(lo + hi) >> 1];
    } else if (keep && s.sorted.includes(keep)) {
      const k = s.sorted.indexOf(keep);
      // Any player they could still land beside, the one they split best first. So the winner only ever leaves when nothing
      // about them is left to ask, which means their final spot is locked (Compare plays the finish on that).
      let best = 9;
      for (const id of pool) { const { lo, hi } = range(s, id); if (k < lo || k >= hi) continue; const off = Math.abs(k - (lo + hi - 1) / 2) / (hi - lo); if (off < best) { best = off; cand = id; } }
      if (cand) opp = keep;
    }
    if (!cand && pool.length) {
      // Prefer a question without the player who just lost (avoid): he is the one who sinks off the screen.
      for (const id of avoid ? pool : []) {
        if (id === avoid) continue;
        const { lo, hi } = range(s, id), m = (lo + hi) >> 1;
        const k = s.sorted[m] !== avoid ? m : m + 1 < hi ? m + 1 : m - 1 >= lo ? m - 1 : -1;
        if (k >= 0) { cand = id; opp = s.sorted[k]; break; }
      }
      if (!cand) { cand = pool[0]; const { lo, hi } = range(s, cand); opp = s.sorted[(lo + hi) >> 1]; }
    }
    if (!cand) { s.cand = null; s.opp = null; return; }
    if (s.cand !== cand) { s.queue = [s.cand, ...s.queue].filter(x => x && x !== cand); s.cand = cand; }
    s.opp = opp;
    if (beats(s, cand, opp)) { s.inferred++; apply(s, cand, opp, true); continue; }
    if (beats(s, opp, cand)) { s.inferred++; apply(s, cand, opp, false); continue; }
    return;
  }
}

// winner is the id the user pushed up. Returns a new session object.
export function choose(prev, winner) {
  const s = clone(prev);
  s.placed = [];
  const cand = s.cand, opp = s.opp;
  const loser = winner === cand ? opp : cand;
  (s.wins[winner] = s.wins[winner] || []).push(loser);
  s.asked++;
  const candWon = winner === cand;
  apply(s, cand, opp, candWon);
  pick(s, winner, loser);
  s.lastChoice = { winner, loser, candWon };
  return s;
}

// Kyle (Dec 20): Skip sets the current player aside for this set. They keep their spot on the board and
// return in a later set; whoever else is still unplaced carries on.
export function skip(prev) {
  const s = clone(prev);
  s.placed = [];
  const id = s.cand, opp = s.opp;
  if (!id) return s;
  s.skipped = [...(s.skipped || []), id];
  delete s.bounds[id];
  s.queue = s.queue.filter(x => x !== id);
  s.cand = null; s.opp = null;
  s.total--;
  pick(s, opp);                                          // the other player stays if there is anything left to ask about them
  s.lastChoice = null;
  return s;
}

// Kyle (Dec 23): a set in progress is kept on this phone (one per group), so closing the app partway loses nothing.
// Kept: { group, ids, from, sess, hist, candSide, order (as adjusted on the results screen), t, open }.
// open = the duel was on screen; the app goes straight back into it when it is reopened soon after.
export const SETS_KEY = 'frk:sets:v1';
const FRESH = 30 * 60 * 1000;
let sets = null;
const readSets = () => { if (!sets) { try { sets = JSON.parse(localStorage.getItem(SETS_KEY) || '{}') || {}; } catch (e) { sets = {}; } } return sets; };
const writeSets = () => { try { if (Object.keys(sets).length) localStorage.setItem(SETS_KEY, JSON.stringify(sets)); else localStorage.removeItem(SETS_KEY); return true; } catch (e) { return false; } };
export function keepSet(group, rec) { readSets()[group] = { ...rec, group, t: Date.now() }; return writeSets(); }
export function dropSet(group) { if (readSets()[group]) { delete sets[group]; writeSets(); } }
export function dropAllSets() { sets = {}; writeSets(); }
export function closeSet(group) { const r = readSets()[group]; if (r && r.open) { r.open = false; writeSets(); } }
const usable = (r, known) => !!(r && r.sess && Array.isArray(r.ids) && Array.isArray(r.hist) && r.hist.length && r.ids.every(known));
// The set waiting for this group. Every player in it (skipped ones aside) must still be in the Compare bucket.
export function keptSet(group, bucket, known) {
  const r = readSets()[group];
  if (!usable(r, known)) return null;
  const inSet = [...r.sess.sorted, r.sess.cand, ...r.sess.queue].filter(Boolean);
  return inSet.every(id => bucket.includes(id)) ? r : null;
}
export function openSet(known) { return Object.values(readSets()).find(r => r.open && Date.now() - r.t < FRESH && usable(r, known)) || null; }
