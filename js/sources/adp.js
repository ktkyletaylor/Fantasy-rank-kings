// Fantasy Rank Kings: ADP (average draft position) source adapters.
// The app only talks to this module. Each adapter turns its provider's data into the
// same normalised observation, so a licensed feed (Yahoo draft_analysis, FantasyPros,
// NFBC) can replace the sample adapter later without touching the screens.
// Real feeds must be fetched on a server with the API key kept secret, never in the browser.
//
// Observation: { overall, avgRound, pctDrafted } per player id, plus one meta block:
// { id, name, short, sample, draftType, scoring, teams, window, sampleSize, retrievedAt, url, note }
import { PLAYERS } from '../data.js';

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const unit = (s, k) => (hash(s + ':' + k) % 10000) / 10000;   // 0..1, same every load

// SAMPLE DATA. Not from real drafts: a made-up market built from the expert seed rank plus
// noise, so the screens have something to show. Labelled "Sample" everywhere it appears.
function sampleAdp() {
  const out = {};
  for (const p of PLAYERS) {
    if (!p.expert) continue;                              // ranks 301+ (deep keepers, prospects): not drafted in the sample
    const spread = 2 + p.rank * 0.16;
    const v = Math.max(1, p.rank + (unit(p.id, 'adp') * 2 - 1) * spread);
    out[p.id] = { overall: Math.round(v * 10) / 10, avgRound: Math.round(((v - 1) / 12 + 1) * 10) / 10, pctDrafted: Math.round(Math.max(40, 100 - p.rank / 4)) };
  }
  return out;
}

export const ADP_SOURCES = {
  sample: {
    meta: { id: 'sample', name: 'Sample ADP', short: 'Sample ADP', sample: true, draftType: 'Sample data, not real drafts', scoring: '5x5 roto',
      teams: 12, window: 'None (made-up values)', sampleSize: null, retrievedAt: null, url: null,
      note: 'These numbers are made up so you can see how ADP will look. They do not come from any real drafts.' },
    load: async () => sampleAdp()
  },
  off: { meta: { id: 'off', name: 'Off', short: 'ADP off', sample: false }, load: async () => ({}) }
  // yahoo: { meta: {...}, load: () => fetch('/api/adp?source=yahoo').then(r => r.json()) }   // later, via a server
};
export const ADP_CHOICES = [['sample', 'Sample'], ['off', 'Off']];

const cache = {};
export async function loadAdp(id) {
  const src = ADP_SOURCES[id] || ADP_SOURCES.sample;
  if (!cache[src.meta.id]) cache[src.meta.id] = src.load().catch(() => ({}));   // an unavailable feed never breaks the app
  return { meta: src.meta, rows: await cache[src.meta.id] };
}
export const adpMeta = id => (ADP_SOURCES[id] || ADP_SOURCES.sample).meta;
