// Fantasy Rank Kings: player news source adapters.
// Every adapter returns the same normalised events, newest first:
// { event_id, provider, headline, short_note, category, status, priority, published_at, source_url, sample, mine }
// category: injury | transaction | lineup | recap | rumor | link
// status:   confirmed | report | rumor | saved
// A licensed feed (RotoWire News.php, FantasyPros /mlb/news) slots in as another adapter, fetched on a
// server with a secret key. Never synthesise a factual headline: the sample adapter only shows
// clearly labelled placeholders that make no claim about the player.

import { BY_ID, TEAM_NAME } from '../data.js';

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const H = 3600e3;

// DEMO ARTICLES (Kyle, Dec 23: "fake headlines that make this feel more real ... I just want to lock in the ui").
// Made-up outlets, so nothing pretends to be a real publisher. The copy only restates the player's own 2026 line
// from the app's data and claims nothing else about him (no injuries, trades or quotes). Tapping one says it's a demo.
const OUTLETS = [{ name: 'Dugout Daily', mark: 'DD', color: '#2172D1' }, { name: 'Box Score Wire', mark: 'BW', color: '#E2532C' },
  { name: 'The Bullpen Report', mark: 'BR', color: '#16A06B' }, { name: 'Diamond Notes', mark: 'DN', color: '#7A4FD6' }];
const HIT = [
  p => [`${p.last} looks to build on a ${p.s.hr}-homer season`,
    `${p.first} ${p.last} finished 2026 with ${p.s.hr} home runs, ${p.s.rbi} RBI and a ${p.s.avg} average. The ${p.club} will lean on that bat again, and fantasy managers will watch where he hits in the order this spring.`],
  p => [`Draft notes: where ${p.last} fits in 2027`,
    `With ${p.s.r} runs and ${p.s.sb} steals last season, ${p.last} helps roto teams in more than one category. The question for drafters is how much of that ${p.s.ops} OPS carries into a new year.`],
  p => [`${p.club} camp preview: five things to watch`,
    `${p.first} ${p.last} is near the top of the list. After a ${p.s.avg}/${p.s.obp}/${p.s.slg} season, the focus is on keeping that approach steady through a long spring.`],
  p => [`Category check: ${p.last}'s power and speed mix`,
    `${p.s.hr} homers and ${p.s.sb} steals put ${p.last} in a useful spot for balanced builds. Here's how that line compares with other ${p.pos} options on the board.`]
];
const PIT = [
  p => [`${p.last} aims to repeat a ${p.s.era} ERA season`,
    `${p.first} ${p.last} threw ${p.s.ip} innings with ${p.s.k} strikeouts and a ${p.s.whip} WHIP in 2026. The ${p.club} will count on him again, and his workload is the number to watch this spring.`],
  p => [`Draft notes: where ${p.last} fits in 2027`,
    `A ${p.s.k9} K/9 against a ${p.s.bb9} BB/9 makes ${p.last} a steady source of strikeouts. Drafters weighing ${p.pos}s will want to know how that ratio holds up.`],
  p => [`${p.club} pitching preview: what to expect`,
    `${p.first} ${p.last} is one of the names in focus after ${p.s.w} wins and ${p.s.k} strikeouts last season. Here's how the staff lines up heading into camp.`],
  p => [`Category check: ${p.last}'s ratios and volume`,
    `${p.s.era} ERA, ${p.s.whip} WHIP, ${p.s.k} strikeouts. We look at what that line is worth in 5x5 leagues and where ${p.last} sits among ${p.pos}s.`]
];
const PROS = [
  p => [`Prospect watch: ${p.first} ${p.last}`,
    `${p.last} hasn't logged a big-league season yet, which makes him one of the bigger unknowns in the ${p.club}' plans. Here's what fantasy managers should keep an eye on.`],
  p => [`Dynasty notes: is ${p.last} worth a stash?`,
    `At ${p.age}, ${p.first} ${p.last} is a name dynasty players keep circling. We look at where he could fit if the call comes this season.`],
  p => [`${p.club} camp preview: young players to watch`,
    `${p.first} ${p.last} is on the list. Spring is the first chance for many fans to see him up close.`]
];
function sampleFeed(pid, now) {
  const p0 = BY_ID[pid]; if (!p0) return [];
  const p = { ...p0, club: TEAM_NAME[p0.team] || 'club', pos: (p0.pos || [])[0] || (p0.group === 'pitchers' ? 'pitcher' : 'hitter') };
  const set = p0.prospect ? PROS : p0.group === 'pitchers' ? PIT : HIT;
  const h = hash(pid), n = Math.min(set.length, 3 + (h % 2)), ages = [0.4, 6, 27, 76];   // 3 or 4 articles, newest first
  return Array.from({ length: n }, (_, i) => {
    const [headline, short_note] = set[(h + i) % set.length](p), outlet = OUTLETS[(h + i) % OUTLETS.length];
    return { event_id: `demo-${pid}-${i}`, provider: outlet.name, outlet, headline, short_note, category: 'recap', status: 'report', priority: 3,
      published_at: new Date(now - (ages[i] + (h % 5) / 10) * H).toISOString(), source_url: null, sample: true, demo: true };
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
