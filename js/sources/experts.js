// Fantasy Rank Kings: expert rankings source adapters.
// Every adapter returns the same shape for a player:
// { experts: [{ id, name, outlet, rank|null, updated, url, sample }], consensus, best, worst, count, total }
// A licensed feed (for example FantasyPros consensus rankings, which lists each expert's rank) would be fetched on a
// server and slot in here as another adapter. The screens never change.
import { PLAYERS } from '../data.js';

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const unit = (s, k) => (hash(s + ':' + k) % 10000) / 10000;

// SAMPLE PANEL: made-up analysts with made-up ranks, so the tab can show its layout.
// Deliberately no real names: a real person's name next to an invented rank would read as their opinion.
const PANEL = [
  // Kyle (Dec 21): made-up names (fictional, not real analysts) instead of Sample Analyst A-H
  ['a', 'Dez Whitlock', 'Upside lean', 0.9], ['b', 'Marisol Kearney', 'Safe floor', 0.6], ['c', 'Tobin Ashgrove', 'Stats model', 0.4],
  ['d', 'Priya Castellano', 'Prospect fan', 1.2], ['e', 'Hank Rudabaugh', 'Roto specialist', 0.7], ['f', 'Wes Okonkwo-Hale', 'Points leagues', 1.0],
  ['g', 'Lena Brightwater', 'Contrarian', 1.6], ['h', 'Casey Thornbury', 'Keeper focus', 0.8]
];
const ORDER = PLAYERS.slice().sort((a, b) => a.rank - b.rank);
function samplePanel() {
  // Each analyst gets a noisy score per player, then the scores become a 1..N order, so ranks are unique per analyst.
  const boards = {};
  for (const [aid, , , wild] of PANEL) {
    const scored = ORDER.map(p => [p.id, p.rank + (unit(p.id, aid) * 2 - 1) * wild * (3 + p.rank * 0.18)]).sort((x, y) => x[1] - y[1]);
    boards[aid] = {}; let n = 0;
    for (const [pid] of scored) { const p = PLAYERS.find(q => q.id === pid); if (p.rank > 300 && unit(pid, aid + 'x') < 0.6) continue; boards[aid][pid] = ++n; }
  }
  return boards;
}
let BOARDS = null;
function summarise(experts) {
  const r = experts.map(e => e.rank).filter(x => x != null);
  return { experts, count: r.length, total: experts.length,
    consensus: r.length ? Math.round(r.reduce((a, b) => a + b, 0) / r.length * 10) / 10 : null,
    best: r.length ? Math.min(...r) : null, worst: r.length ? Math.max(...r) : null };
}

export const EXPERT_SOURCES = {
  sample: { id: 'sample', name: 'Sample expert panel', sample: true,
    load: async pid => { BOARDS = BOARDS || samplePanel();
      return summarise(PANEL.map(([aid, name, outlet]) => ({ id: aid, name, outlet, rank: BOARDS[aid][pid] ?? null, updated: null, url: null, sample: true }))); } },
  off: { id: 'off', name: 'Off', sample: false, off: true, load: async () => summarise([]) }
  // fantasypros: { id: 'fantasypros', name: 'FantasyPros ECR', load: pid => fetch(`/api/experts?player=${pid}`).then(r => r.json()) }   // later, via a server
};
export const EXPERT_CHOICES = [['sample', 'Sample'], ['off', 'Off']];
export async function loadExperts(sourceId, pid) {
  const src = EXPERT_SOURCES[sourceId] || EXPERT_SOURCES.sample;
  try { return { source: src, ...(await src.load(pid)) }; } catch (e) { return { source: src, ...summarise([]), error: 'Expert ranks could not be loaded right now.' }; }
}
