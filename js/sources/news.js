// Fantasy Rank Kings: player news source adapters.
// Every adapter returns the same normalised events, newest first:
// { event_id, provider, headline, short_note, category, status, priority, published_at, source_url, sample, mine }
// category: injury | transaction | lineup | recap | rumor | link
// status:   confirmed | report | rumor | saved
// A licensed feed (RotoWire News.php, FantasyPros /mlb/news) slots in as another adapter, fetched on a
// server with a secret key. Never synthesise a factual headline: the sample adapter only shows
// clearly labelled placeholders that make no claim about the player.

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const H = 3600e3;

// SAMPLE DATA: placeholders that show the layout of each kind of update. They say nothing real.
const TEMPLATES = [
  { category: 'injury', status: 'confirmed', priority: 1, headline: 'Sample injury update',
    short_note: 'Placeholder. A real injury report would say what happened, the expected timeline and how it changes fantasy value.' },
  { category: 'transaction', status: 'confirmed', priority: 2, headline: 'Sample transaction',
    short_note: 'Placeholder. Trades, call-ups, demotions and signings would appear like this, with the date they became official.' },
  { category: 'lineup', status: 'report', priority: 2, headline: 'Sample role report',
    short_note: 'Placeholder. A reported change in batting order, rotation spot or bullpen role would show here, credited to its source.' },
  { category: 'rumor', status: 'rumor', priority: 3, headline: 'Sample rumor',
    short_note: 'Placeholder. Unconfirmed reports get their own label so they never read like official news.' },
  { category: 'recap', status: 'confirmed', priority: 3, headline: 'Sample game recap',
    short_note: 'Placeholder. Routine recaps stay low-key and never trigger a news dot.' }
];
function sampleFeed(pid, now) {
  const h = hash(pid);
  if (h % 5 === 0) return [];                             // some players have nothing, to show the empty state
  const n = 1 + (h >> 3) % 3, ages = [2, 26, 74, 150];
  return Array.from({ length: n }, (_, i) => {
    const t = TEMPLATES[(h + i * 2) % TEMPLATES.length];
    return { ...t, event_id: `sample-${pid}-${i}`, provider: 'Sample data', published_at: new Date(now - (ages[i] + (h % 7)) * H).toISOString(), source_url: null, sample: true };
  });
}
// Links you save yourself on a player card (a small hand-picked feed; the publisher keeps the story).
function linkFeed(links) {
  return (links || []).map((l, i) => {
    let host = ''; try { host = new URL(l.url).hostname.replace(/^www\./, ''); } catch (e) { host = 'Link'; }
    return { event_id: `link-${i}-${l.at}`, provider: host, headline: l.title || host, short_note: '', category: 'link', status: 'saved', priority: 3,
      published_at: new Date(l.at).toISOString(), source_url: l.url, sample: false, mine: true, idx: i };
  });
}

export const NEWS_SOURCES = {
  sample: { id: 'sample', name: 'Sample news + your links', sample: true, load: (pid, links, now) => [...linkFeed(links), ...sampleFeed(pid, now)] },
  links: { id: 'links', name: 'Your links only', sample: false, load: (pid, links) => linkFeed(links) },
  off: { id: 'off', name: 'Off', sample: false, off: true, load: () => [] }
  // rotowire: { id: 'rotowire', name: 'RotoWire', load: pid => fetch(`/api/news?player=${pid}`).then(r => r.json()) }   // later, via a server
};
export const NEWS_CHOICES = [['sample', 'Sample'], ['links', 'My links'], ['off', 'Off']];

export async function loadNews(sourceId, pid, links) {
  const src = NEWS_SOURCES[sourceId] || NEWS_SOURCES.sample;
  try {
    const items = await src.load(pid, links, Date.now());
    return { source: src, items: items.sort((a, b) => b.published_at.localeCompare(a.published_at)), error: null };
  } catch (e) { return { source: src, items: [], error: 'News could not be loaded right now.' }; }
}

export const CATEGORY = { injury: 'Injury update', transaction: 'Transaction', lineup: 'Role change', recap: 'Game recap', rumor: 'Rumor', link: 'Saved link' };
export const STATUS = { confirmed: 'Confirmed', report: 'Report', rumor: 'Rumor', saved: 'Saved by you' };
export function ago(iso, now = Date.now()) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24); if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
// A news dot only for real, high-impact, recent updates (never for samples, recaps or your own links).
export const hasHot = items => items.some(x => !x.sample && !x.mine && x.priority === 1 && Date.now() - Date.parse(x.published_at) < 48 * H);
