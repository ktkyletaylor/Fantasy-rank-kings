// The player card: one card face, swiping between players, and its News, ADP and Experts parts.
import { html, useState, useEffect, useLayoutEffect, useRef } from '../vendor/preact-htm.js';
import { Icon, TinyLock } from '../icons.js';
import { TEAM_NAME, SPORTS, BY_ID, SOURCES, PIPELINE, teamNick } from '../data.js';
import { ms, motion, bezier, cb } from '../motion.js';
import { loadNews, CATEGORY, STATUS, ago, hasHot } from '../sources/news.js';
import { loadExperts } from '../sources/experts.js';
import { isAuction, priceOf, byPrice } from '../auction.js';
import { NOW, KINDS, CARD_EXTRA, EXTRA_INFO, useSeasonView, viewFor, pickYear, pickKind, cardStats, useStatRoll } from '../history.js';
import { useCardRoll } from '../moments.js';
import { nm, posLabel, cx, useAdp, adpGap, gapText, PHOTOS, savePhotos, shrinkImage, useSide, Thumb, ListBadge, Marks, Sheet, reduceMotion, haptic } from './shared.js';
import { leadersOf, pointsRank, rowActions, posPick } from './table.js';
import { InLeagues } from './leagues.js';
import { springRise } from './tabcascade.js';
import { statTap, isHearted, StatHeart } from './hearts.js';   // Kyle (Dec 25): double tap a stat to heart it
import { SideCard } from './sidecard.js';   // the card with the phone held sideways
import { CardBack } from './cardback.js';   // Kyle (Dec 24): full view is the back of the card, with a season-by-season table
import * as S from '../store.js';
// Kyle (Dec 23): the card's big rank shows the same number as the Rankings row it came from. The rank heading
// says Overall -> overall rank on every board; Position -> the board's position (or the player's picked position
// on Overall / Hitters / Pitchers). A player who isn't on the current board shows his overall rank.
const cardRank = (s, id, ib) => {
  if (s.boardRankMode !== 'pos' || !(ib ? ib.has(id) : S.boardIds(s, s.board).includes(id))) return S.overallRank(s, id);
  return S.boardRank(s, ['overall', 'hitters', 'pitchers'].includes(s.board) ? posPick(s, id) : s.board, id);
};

function useExperts(s, id) {
  const src = s.expertSource || 'sample';
  const [res, setRes] = useState(null);
  useEffect(() => { let live = true; loadExperts(src, id).then(r => { if (live) setRes({ ...r, id, src }); }); return () => { live = false; }; }, [src, id]);
  return res && res.id === id && res.src === src ? res : null;
}
// Kyle (Dec 20): every expert and where they rank the player, plus consensus, best and worst. The real board we have
// (Pouliot) stays on its own row; the sample panel is labelled and uses no real names.
function ExpertsTab({ s, ui, p, adp, ao, gap }) {
  const id = p.id, mine = S.overallRank(s, id), ex = useExperts(s, id);
  // Kyle (Dec 21): simpler, roomier, like the Lists tab: section labels, one row per expert (name + outlet), their rank on the
  // right and how far it is from yours underneath (green = they rank him higher, red = lower).
  const delta = r => r == null || r === mine ? html`<small class="xd eq">${r == null ? '' : 'Same as you'}</small>`
    : html`<small class=${cx('xd', r < mine ? 'up' : 'dn')}>${r < mine ? '▲' : '▼'} ${Math.abs(mine - r)}</small>`;
  const row = (key, name, sub, r, cls, extra) => html`<div class=${cx('xprow', cls)} key=${key}>
    <span class="xpw"><b>${name}${extra}</b><small>${sub}</small></span>
    <span class="xpr"><b>${r != null ? '#' + r : '–'}</b>${delta(r)}</span></div>`;
  const off = (s.expertSource || 'sample') === 'off';
  const pub = html`<a class="xplink" href=${SOURCES.ranksUrl} target="_blank" rel="noopener">${row('pub', 'Matthew Pouliot', 'NBC Sports · Dec 6', p.expert ? p.rank : null, 'pub')}</a>`;
  if (off || !ex) return html`<div class="experts x2"><h4 class="xsec">Published</h4>${pub}
    <p class="xnote">${off ? 'The expert panel is off. Turn it on in Profile › Rankings info.' : 'Loading experts…'}</p></div>`;
  const rs = ex.experts.filter(e => e.rank != null);
  return html`<div class="experts x2">
    ${rs.length > 0 && html`<div class="xsum">
      <div class="xyou"><b>#${mine}</b><small>You</small></div><div><b>${ex.consensus.toFixed(1)}</b><small>Consensus</small></div><div><b>#${ex.best}</b><small>Best</small></div><div><b>#${ex.worst}</b><small>Worst</small></div></div>`}
    <h4 class="xsec">Published</h4>${pub}
    <h4 class="xsec">Expert panel${ex.source.sample && html` <i class="smp">Sample</i>`}</h4>
    ${rs.length ? ex.experts.slice().sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)).map(e => row(e.id, e.name, e.outlet, e.rank))
      : html`<p class="xnote">No one on this panel ranks ${p.last}.</p>`}
    ${ex.source.sample && html`<p class="xnote">Sample analysts are made up to show the layout. Pouliot's rank is real.</p>`}</div>`;
}
function useNews(s, id) {
  const src = s.newsSource || 'sample', links = (s.newsLinks || {})[id] || [];
  const lk = JSON.stringify(links);
  const [res, setRes] = useState(null);
  useEffect(() => { let live = true; loadNews(src, id, links).then(r => { if (live) setRes({ ...r, id, src }); }); return () => { live = false; }; }, [src, id, lk]);
  return res && res.id === id && res.src === src ? res : null;
}
const CARDFLIP = { t: 0, r: null, raf: 0, tt: 0 };   // card Up/Down: where each card unit was just before the move

// ---------------------------------------------------------------- Player card

// Player card News tab (Kyle's news plan): what changed, when, how it matters, and where it came from.
// Every item shows its source, time, category and status; sample items are labelled and never claim anything real.
// Kyle (Dec 24 recording): a tapped news row stayed highlighted while he scrolled (iPhone keeps :active during a scroll).
// The tap now flashes the row once instead.
const flashTap = el => { const c = getComputedStyle(el).getPropertyValue('--subtle').trim() || '#EBEEEF'; el.animate([{ backgroundColor: c }, { backgroundColor: 'transparent' }], { duration: ms('base') + 120, easing: 'ease-out' }); };

// Kyle (Dec 25): "articles have a solid color, but then once it's been read or clicked on. It's grayed out." Read stories are
// remembered on this device (newest 500 ids).
const NREAD_KEY = 'frk:newsread:v1';
const NREAD = (() => { try { return JSON.parse(localStorage.getItem(NREAD_KEY)) || []; } catch (e) { return []; } })();
const markRead = id => { if (!id || NREAD.includes(id)) return; NREAD.push(id); if (NREAD.length > 500) NREAD.splice(0, NREAD.length - 500); try { localStorage.setItem(NREAD_KEY, JSON.stringify(NREAD)); } catch (e) {} };
function NewsTab({ s, set, ui, p, news }) {
  const [, bump] = useState(0), read = id => { if (!NREAD.includes(id)) { markRead(id); bump(n => n + 1); } };
  const src = s.newsSource || 'sample';
  const [adding, setAdding] = useState(false), [url, setUrl] = useState(''), [title, setTitle] = useState('');
  const okUrl = (() => { try { const u = new URL(url.trim()); return u.protocol === 'https:' || u.protocol === 'http:'; } catch (e) { return false; } })();
  const save = e => { e.preventDefault(); if (!okUrl) return;
    set(S.update(s, x => { x.newsLinks = { ...(x.newsLinks || {}) }; x.newsLinks[p.id] = [{ url: url.trim(), title: title.trim(), at: Date.now() }, ...(x.newsLinks[p.id] || [])].slice(0, 30); }));
    setUrl(''); setTitle(''); setAdding(false); ui.toast('Link saved on this device.', 'green'); };
  const drop = i => set(S.update(s, x => { x.newsLinks = { ...(x.newsLinks || {}) }; x.newsLinks[p.id] = (x.newsLinks[p.id] || []).filter((_, j) => j !== i); }));
  if (src === 'off') return html`<div class="empty"><${Icon} n="news" s=${34} /><p>Player news is turned off. Turn it back on in Profile › Rankings info.</p></div>`;
  const items = news ? news.items : null;
  return html`<div class="news">
    ${!items ? html`<p class="hint">Loading news…</p>`
      : news.error ? html`<div class="empty"><p>${news.error} Nothing here is out of date: try again in a moment.</p></div>`
      : !items.length ? html`<div class="empty"><${Icon} n="news" s=${34} /><p>No recent updates for ${p.last}. Injuries, transactions and role changes show here with their source and time.</p></div>`
      : items.map(it => it.demo ? html`<button class=${cx('ndemo', NREAD.includes(it.event_id) && 'read')} key=${it.event_id} onClick=${e => { flashTap(e.currentTarget); read(it.event_id); ui.toast('Demo article: not a real story. Real player news comes from a licensed feed later.'); }}>
          <div class="ndsrc"><i class="ndmark" style=${`--oc:${it.outlet.color}`} aria-hidden="true">${it.outlet.mark}</i><b>${it.provider}</b><time datetime=${it.published_at}>${ago(it.published_at)}</time></div>
          <h4>${it.headline}</h4><p>${it.short_note}</p>
        </button>` : html`<article class=${cx('nitem', it.sample && 'sample', 'c-' + it.category, NREAD.includes(it.event_id) && 'read')} key=${it.event_id}>
          <div class="nhd"><b>${CATEGORY[it.category] || it.category}</b><i class=${'nst ' + it.status}>${STATUS[it.status] || it.status}</i><time datetime=${it.published_at}>${ago(it.published_at)}</time></div>
          <h4>${it.headline}</h4>
          ${it.short_note && html`<p>${it.short_note}</p>`}
          <div class="nft"><span class="nsrc">${it.provider}</span>
            ${it.source_url ? html`<a href=${it.source_url} target="_blank" rel="noopener noreferrer" onClick=${() => read(it.event_id)}>${it.mine ? 'Open link' : 'Read full update'}</a>` : html`<span class="nnolink">No source link (sample)</span>`}
            ${it.mine && html`<button class="nrm" onClick=${() => drop(it.idx)}>Remove</button>`}</div>
        </article>`)}
    ${adding ? html`<form class="naddf" onSubmit=${save}>
        <input type="url" inputmode="url" placeholder="Paste an article link" aria-label="Article link" value=${url} onInput=${e => setUrl(e.target.value)} />
        <input placeholder="Headline (optional)" aria-label="Headline" value=${title} onInput=${e => setTitle(e.target.value)} />
        <div class="btnrow"><button type="button" class="ghost" onClick=${() => setAdding(false)}>Cancel</button><button class="primary" type="submit" disabled=${!okUrl}>Save link</button></div></form>`
      : html`<button class="ghost wide nadd" onClick=${() => setAdding(true)}><${Icon} n="pluso" s=${20} />Save a news link</button>`}
    <p class="foot">Links you save stay on this phone and open the publisher's own page.</p>
  </div>`;
}

// ADP details: source, format, league size, date window and sample, so the number is never read without context.
export function AdpSheet({ s, ui, id, onClose }) {
  const adp = useAdp(s), m = adp.meta, o = adp.rows[id], p = BY_ID[id], mine = S.overallRank(s, id);
  const rows = [['Overall ADP', o ? o.overall.toFixed(1) : 'Not drafted'], ['Average round', o ? o.avgRound.toFixed(1) : '–'], ['Drafted in', o ? o.pctDrafted + '% of drafts' : '–'],
    ['Your rank', '#' + mine], ['Source', m.name], ['Drafts', m.draftType || 'Unknown format'], ['League size', m.teams ? m.teams + ' teams' : 'Unknown'], ['Scoring', m.scoring || 'Unknown'],
    ['Date window', m.window || 'Unknown'], ['Sample size', m.sampleSize ? m.sampleSize + ' drafts' : m.sample ? 'None (sample)' : 'Unknown'], ['Updated', m.retrievedAt || (m.sample ? 'Never (sample)' : 'Unknown')]];
  return html`<${Sheet} title="ADP" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${nm(p)} · ADP</b><button class="tbtn" onClick=${close}>Done</button></div>
    ${m.sample && html`<p class="nsample in"><b>Sample data.</b> ${m.note}</p>`}
    ${o && html`<p class=${cx('verdict', adpGap(o, mine) >= 1 && 'hi', adpGap(o, mine) <= -1 && 'lo')}>${gapText(adpGap(o, mine))}</p>`}
    <div class="card flush adpdl">${rows.map(([k, v]) => html`<div class="adpdr"><span>${k}</span><b>${v}</b></div>`)}</div>
    <p class="hint left">ADP is the average pick where other drafters take a player. It is not an expert rank or your rank, and it only means something with its source, dates and format. In a keeper league some players are gone before the draft starts.</p>
    <div class="btnrow"></div>`}
  </${Sheet}>`;
}

// Kyle (Dec 20): the player card is a vertical stack of whole cards (the one above, this one, the one below), each one
// unit: its name, photo, details, stats, tabs, background and controls are clipped inside its own bounds. Moving between
// players runs on ONE shared progress value f (a fractional place in the list). From f come every card's height and
// position: the card that leaves shrinks from expanded to compact while the next grows from compact to expanded, both
// on the same easing, and each card sits at the live edge of its neighbour, so the gap never changes on any frame.
// The header parts (rank, name, team line, photo) glide between their compact and expanded spots on the same value.
// Dragging a peek follows the finger; letting go completes or reverses the same transition. Back is the exact inverse.
const CU_GAP = 8;
const MM_PARTS = ['.pcrkt', '.pcid h2', '.pcid .meta', '.pcphoto .thumb'];
// Kyle (Dec 24, "can the rank be right justified"): on the card, the peeks and the scrolled bar the rank's last digit sits
// this far before the name (the card's grid column gap, css .pcid column-gap).
// Kyle (Dec 24, "I like age, but I also like seeing birthday. Do we need AL or NL"): birthdays and MLB debut years, from
// ESPN's public team rosters and player pages (how: /mnt/project-files/frk-bio/). {mlbam: ['YYYY-MM-DD', debutYear or 0]}.
// Age is worked out from the birthday, so it stays right. If the file can't load, the card shows the old age.
const BIO = await fetch(new URL('../../data/bio.json', import.meta.url)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const bioOf = p => { const b = p && ((p.mlbam && BIO[p.mlbam]) || BIO['@' + p.id]); const bt = ((p && BIO['@' + p.id]) || [])[2] || ''; if (!b) return { age: p && p.age, bt };   // '@id' rows: players with no MLBAM id, and missing bats/throws (Dec 25)
  const [y, m, d] = b[0].split('-').map(Number), now = new Date(), age = now.getFullYear() - y - ((now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) ? 1 : 0);
  return { age, born: `${MON[m - 1]} ${d}, ${y}`, debut: b[1] || 0, bt: b[2] || bt }; };
const RK_GAP = 14;
// Kyle (Dec 24, Detmers peek): the Target/Avoid mark is drawn behind the photo box (.pcphoto::before) but peeks shrink and
// move only the headshot inside it, so the mark stayed full size at the bottom of the box and peeked out as slivers at the
// card's edge. The mark now gets the headshot's own move and scale (translate/scale about the headshot's top-left corner).
// k = 1: beside the name (peek, or the shrunk header); k = 0: in the keeper tag (open card). Uses the larger of the swipe's
// and the scroll's values, so either can bring it back to the name.
// Kyle (Dec 25, picked "1"): the open card shows the lock on the keeper tag (beside the team name); peeks show it after the name.
// As a peek grows into the open card, the name's lock shrinks to nothing in place (and grows back as it closes, or as the
// header shrinks on scroll). k = 1: full size beside the name; 0: gone. No travel, no wipe, no fade.
function setLock(lk) { if (!lk) return;
  const k = Math.max(lk._kc ?? (lk.closest('.pcard.cu.main') ? 0 : 1), lk._ks || 0);
  // Kyle (Dec 25, "Can we still keep a lock icon next to the name" / "I want it in both"): the lock stays beside the name on every
  // card, open or peeking, and the centred team badge on the photo has its own. It never hides, so it never moves in a swipe.
  void k; lk.style.transform = ''; lk.style.clipPath = ''; }
// Kyle (Dec 25, picked "Centered"): the keeper team badge sits on the photo, paired with NA and centred under the face. It belongs to
// the open card: as a card turns into a peek (c) or its header shrinks on scroll (t) it sinks under its own bottom edge (a mask,
// never a fade or a grow) and rises back the same way. NA stays on the peeks.
function setBadge(kc) { if (!kc) return;
  const v = 1 - Math.min(1, Math.max(kc._kc ?? (kc.closest('.pcard.cu.main') ? 0 : 1), kc._ks || 0)), d = (1 - v) * (kc.offsetHeight + 2);
  kc.style.transform = d > 0.05 ? `translateY(${d.toFixed(2)}px)` : ''; kc.style.clipPath = d > 0.05 ? `inset(-2px -2px ${(d + 2).toFixed(2)}px -2px)` : '';
  kc.style.visibility = v <= 0.001 ? 'hidden' : ''; }
function mkFollow(th, dx, dy, s) {
  const ph = th.closest('.pcphoto'); if (!ph) return;
  // Kyle (Dec 25, "The na should not disappear as it goes from main card to peeking card"): the keeper NA badge rides the
  // headshot too: its bottom-right corner follows the photo's, and it shrinks less than the photo (down to 70%) so it stays readable.
  const na = ph.querySelector(':scope>.pcbadges');   // the team badge + NA pair (the badge itself hides on peeks; NA rides along)
  if (na) { if (!dx && !dy && s === 1) { na.style.transform = ''; na.style.transformOrigin = ''; }
    else { let ox = 0, oy = 0; for (let e = th; e && e !== ph; e = e.offsetParent) { ox += e.offsetLeft; oy += e.offsetTop; }
      const ax = na.offsetLeft, ay = na.offsetTop + na.offsetHeight, s2 = Math.max(0.7, s);   // its bottom centre (the pair is centred with translate:-50%)
      na.style.transformOrigin = '50% 100%'; na.style.transform = `translate(${(dx + (ax - ox) * (s - 1)).toFixed(2)}px, ${(dy + (ay - oy) * (s - 1)).toFixed(2)}px) scale(${s2.toFixed(4)})`; } }
  if (!dx && !dy && s === 1) { if (ph._mkf) { ph.style.removeProperty('--mkx'); ph.style.removeProperty('--mky'); ph.style.removeProperty('--mks'); ph._mkf = 0; } return; }
  const cs = getComputedStyle(ph, '::before'); if (cs.content === 'none') return;
  let ox = 0, oy = 0; for (let e = th; e && e !== ph; e = e.offsetParent) { ox += e.offsetLeft; oy += e.offsetTop; }
  const w = parseFloat(cs.width) || 0, h = parseFloat(cs.height) || 0, cl = ph.offsetWidth / 2 + w / 2, ct = ph.offsetHeight + (-parseFloat(cs.bottom) || 0) - h / 2;   // the mark's layout centre (left:50%, bottom:-n)
  ph.style.setProperty('--mkx', (dx + (ox - cl) * (1 - s)).toFixed(2) + 'px'); ph.style.setProperty('--mky', (dy + (oy - ct) * (1 - s)).toFixed(2) + 'px'); ph.style.setProperty('--mks', s.toFixed(4)); ph._mkf = 1;
}   // Kyle (Dec 24): "8 more pixels between text block and rank"
const lerp = (a, b, t) => a + (b - a) * t;
// Kyle (Dec 20): small photos line up with the centre of the big photo. The big one is drawn right-aligned inside its box
// (object-fit contain), so find where the picture itself sits: cx = its centre measured from the box's left edge.
const photoCx = th => { const r = th.getBoundingClientRect(), im = th.querySelector('img');
  if (!im || im.classList.contains('own')) return { r, cx: r.width / 2 };
  const ar = im.naturalWidth ? im.naturalWidth / im.naturalHeight : 432 / 342,   // not loaded yet: the headshots are all 432x342 (Kyle, Dec 22: a late photo must not move sideways)
    cw = Math.min(r.width, r.height * ar);
  return { r, cx: r.width - cw / 2 }; };
// Kyle (Dec 20, premium): free users see page 2 blurred behind "Unlock with Premium"; Premium (no ads) unlocks it.
function StatPages({ children, locked, onUnlock, one, note }) {
  const cells = [].concat(children || []).filter(Boolean), per = 10, pages = [];
  for (let i = 0; i < cells.length; i += per) pages.push(cells.slice(i, i + per));
  const [pg, setPg] = useState(0), ref = useRef(null);
  if (pages.length < 2) return html`<div class="sgrid">${cells}</div>${note && html`<div class="sdots snote">${note}</div>`}`;
  const go = i => { const el = ref.current; el && el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };
  // Kyle (Dec 21): in the card's full view every stat sits on one page (pages stacked, no swiping, no dots).
  if (one) return html`<div class="spages one">${pages.map((cs, i) => i > 0 && locked
      ? html`<div class="spage slock" key=${i} aria-label="More stats: Premium"><div class="sgrid" aria-hidden="true" inert>${cs}</div>
          <button class="sunlock" onClick=${onUnlock}><${Icon} n="crown" s=${20} /><b>Unlock with Premium</b><small>Extra stats and no ads</small></button></div>`
      : html`<div class="sgrid spage" key=${i}>${cs}</div>`)}</div>
    <div class=${cx('sdots sdfold', note && 'snote')} aria-hidden="true">${note || pages.map((_, i) => html`<button key=${i} tabindex="-1" class=${cx(i === 0 && 'on')}><i></i></button>`)}</div>`;   // Kyle (Dec 23): folds away with the expand instead of vanishing
  return html`<div class="spages" ref=${ref} onScroll=${e => { const el = e.currentTarget, i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (i !== pg) setPg(i); }}>
      ${pages.map((cs, i) => i > 0 && locked
        ? html`<div class="spage slock" key=${i} aria-label=${`Stats page ${i + 1}: Premium`}><div class="sgrid" aria-hidden="true" inert>${cs}</div>
            <button class="sunlock" onClick=${onUnlock}><${Icon} n="crown" s=${20} /><b>Unlock with Premium</b><small>Extra stats and no ads</small></button></div>`
        : html`<div class="sgrid spage" key=${i} aria-label=${`Stats page ${i + 1} of ${pages.length}`}>${cs}</div>`)}</div>
    <div class=${cx('sdots', note && 'snote')} role=${note ? null : 'tablist'}>${note || pages.map((_, i) => html`<button key=${i} role="tab" aria-selected=${i === pg} aria-label=${`Stats page ${i + 1}`} class=${cx(i === pg && 'on')} onClick=${() => go(i)}><i></i></button>`)}</div>`;   // Kyle (Dec 24): a prospect's "no stats yet" line takes the dots' place, so the card is no taller
}
export const CARD_STAT_ORDER = {
  hitters: ['r', 'hr', 'rbi', 'sb', 'avg', 'obp', 'slg', 'ops', 'nsb', 'wrc', 'h', 'b2', 'b3', 'xbh', 'tb', 'g', 'pa', 'bb', 'so'],
  pitchers: ['w', 'sv', 'k', 'era', 'whip', 'qs', 'svh', 'k9', 'kbb', 'bb9', 'g', 'gs', 'ip', 'l', 'hld', 'bb', 'hra']
};
const cardStatInfo = k => STAT_INFO[k] || EXTRA_INFO[k];
const STAT_INFO = {
  'hitters.age': 'Age on Opening Day', 'hitters.g': 'Games played', 'hitters.pa': 'Plate appearances', 'hitters.r': 'Runs scored',
  'hitters.h': 'Hits', 'hitters.hr': 'Home runs', 'hitters.rbi': 'Runs batted in', 'hitters.sb': 'Stolen bases',
  'hitters.nsb': 'Net stolen bases: steals minus times caught stealing', 'hitters.bb': 'Walks drawn', 'hitters.so': 'Strikeouts (lower is better)',
  'hitters.tb': 'Total bases: 1 per single, 2 per double, 3 per triple, 4 per homer', 'hitters.xbh': 'Extra-base hits: doubles, triples and homers',
  'hitters.b2': 'Doubles', 'hitters.b3': 'Triples', 'hitters.avg': 'Batting average: hits per at-bat', 'hitters.obp': 'On-base percentage: how often he reaches base',
  'hitters.slg': 'Slugging: total bases per at-bat', 'hitters.ops': 'OPS: on-base plus slugging', 'hitters.wrc': 'wRC+: overall hitting, park-adjusted. 100 is league average; 150 is 50% better',
  'pitchers.age': 'Age on Opening Day', 'pitchers.g': 'Games pitched', 'pitchers.gs': 'Games started', 'pitchers.ip': 'Innings pitched (.1 and .2 are thirds)',
  'pitchers.w': 'Wins', 'pitchers.l': 'Losses (lower is better)', 'pitchers.qs': 'Quality starts: 6+ innings, 3 or fewer earned runs', 'pitchers.k': 'Strikeouts',
  'pitchers.sv': 'Saves', 'pitchers.hld': 'Holds: protecting a lead in relief without finishing the game', 'pitchers.svh': 'Saves plus holds',
  'pitchers.era': 'ERA: earned runs allowed per 9 innings (lower is better)', 'pitchers.whip': 'WHIP: walks plus hits per inning (lower is better)',
  'pitchers.k9': 'Strikeouts per 9 innings', 'pitchers.bb9': 'Walks per 9 innings (lower is better)', 'pitchers.kbb': 'Strikeouts per walk',
  'pitchers.bb': 'Walks allowed (lower is better)', 'pitchers.hra': 'Home runs allowed (lower is better)'
};

// Kyle (Dec 22): no white keylines on the card's Target/Avoid marks. Instead the green or red shifts lighter when the
// team colour is close to it (a green team gets a bright green ring, a red team a light red one), so it never gets lost.
const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0, 0, 0]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const cdist = (a, b) => { const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b), rm = (r1 + r2) / 2; return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2); };
const bestOf = (tc, opts) => cdist(opts[0], tc) > 260 ? opts[0] : opts.reduce((a, b) => cdist(b, tc) > cdist(a, tc) ? b : a);
const markShades = tc => `--tc:${tc};--mkt:${bestOf(tc, ['#31A906', '#7CF05A'])};--mkr:${bestOf(tc, ['#D80101', '#FF7A7A'])}`;
// Kyle (Dec 24, "should be centered with the height of the image", then picked "2"): the rank, name, team, keeper line
// and details sit centred on the photo's height. A relative offset only, so the card's size and the peeks don't change.
// Kyle (Dec 24 recording, "Text jump"): every card face does this, not only the main one, so a card swiped in already
// has its text in place and nothing drops when it lands.
function centreId(h) {
  const id = h && h.querySelector('.pcid'), ph = h && h.querySelector('.pcphoto'); if (!id || !ph) return;
  id.style.top = '';
  // Kyle (Dec 25): a prospect's team line ("Blue Jays • SP • No. 3 prospect") stays on one line: if a wider font (iPhone's
  // Avenir, or a fallback) makes it overflow, its type steps down until it fits (never below 10px).
  const mt = id.querySelector(':scope>.meta');
  if (mt && mt.querySelector('.mpros')) { mt.style.fontSize = ''; let fs = parseFloat(getComputedStyle(mt).fontSize) || 12; while (mt.scrollWidth > mt.clientWidth + 0.5 && fs > 10) { fs -= 0.5; mt.style.fontSize = fs + 'px'; } }
  // Kyle (Dec 25, "Above the name is my first gut"): the keeper team's tag sits above the name, lined up with it. It takes no
  // room (absolute), so the name, team and details sit in the same spot on every card, kept or not; it scrolls away with the header.
  const kc = id.querySelector(':scope>.kchip'), h2 = id.querySelector(':scope>h2');
  if (kc && h2) { kc.style.left = h2.offsetLeft + 'px'; kc.style.top = (h2.offsetTop - kc.offsetHeight - 8) + 'px'; }
  // Kyle (Dec 25, "Issues with the keeper icon. Showing and hiding"): ONE lock. It sits after the name on the peeks and slides
  // (and resizes) into the keeper tag's lock spot on the open card; the tag keeps an empty spot for it. setLock() moves it.
  const lk = h2 && h2.querySelector('.klock .tiny'), ti = kc && kc.querySelector(':scope>.tiny');
  if (lk) { const P = n => { let x = 0, y = 0; for (let e = n; e && e !== id; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
    if (ti) { const kl = lk.parentElement, [lx, ly] = P(kl), [tx, ty] = P(kc), lh = lk.getBBox ? (parseFloat(getComputedStyle(lk).height) || 16) : 16, th = parseFloat(getComputedStyle(ti).height) || lh;
      // inside each box from rects divided by that box's own on-screen scale (peek transforms skew raw rects)
      const io = (ch, bx) => { const r = ch.getBoundingClientRect(), q = bx.getBoundingClientRect(), k = (q.width / (bx.offsetWidth || 1)) || 1; return [(r.left - q.left) / k, (r.top - q.top) / k]; };
      lk.style.transform = '';   // measure where it really sits
      const [ix, iy] = io(lk, kl), [jx, jy] = io(ti, kc);
      lk._d = { dx: tx + jx - (lx + ix), dy: ty + jy - (ly + iy), s: th / lh }; }
    else lk._d = null; setLock(lk); }
  // the badge pair's centre line = the face's centre (headshots are right-aligned in their box), in layout px so peek transforms don't skew it
  { const bp = ph && ph.querySelector(':scope>.pcbadges'), th = ph && ph.querySelector('.thumb');
    if (bp && th) { let x = 0; for (let e = th; e && e !== ph; e = e.offsetParent) x += e.offsetLeft;
      const im = th.querySelector('img'), W = th.offsetWidth, H = th.offsetHeight, ar = im && im.naturalWidth && !im.classList.contains('own') ? im.naturalWidth / im.naturalHeight : 432 / 342;
      const cx = im && im.classList.contains('own') ? W / 2 : W - Math.min(W, H * ar) / 2; bp.style.left = Math.round(x + cx - (im && im.classList.contains('silimg') ? 12 : 0)) + 'px'; } }
  // layout positions (offsetTop ignores transforms, so a peek's shrunk parts measure where they sit in the full-size card)
  const Y = n => { let y = 0; for (let e = n; e; e = e.offsetParent) y += e.offsetTop; return y; };
  const kids = [...id.children].filter(n => n !== kc && n.offsetHeight && getComputedStyle(n).visibility !== 'hidden'); if (!kids.length) return;
  const t0 = Math.min(...kids.map(Y)), b0 = Math.max(...kids.map(n => Y(n) + n.offsetHeight)), pm = Y(ph) + ph.offsetHeight / 2, hb = Y(h) + h.offsetHeight;
  const off = Math.max(0, Math.min(Math.round(pm - (t0 + b0) / 2), Math.round(hb - 12 - b0)));
  if (off) { id.style.position = 'relative'; id.style.top = off + 'px'; }
}
function CardFace({ s, set, ui, id, main, nav, full, one, onFull, hint, side }) {   // side: held sideways (sidecard.js) - the header stays put, both stat pages stack
  const p = BY_ID[id];
  // Kyle (Dec 23, picked B over the old modal): the card teaches itself. The real stats nudge toward page 2 with one line in
  // the action row ("Swipe the stats for more"); once he swipes the stats, the line changes to "Swipe up for the next player"
  // and the card lifts toward the next player (PlayerCard). Each tip goes by doing it; nothing to dismiss.
  const navEl = useRef(null), [coachSeen, setCoachSeen] = useState(false);
  useEffect(() => { if (hint && hint.in && !coachSeen) setCoachSeen(true); }, [hint && hint.in]);
  useEffect(() => {
    if (!hint || !hint.in || hint.step) return;
    const card = navEl.current && navEl.current.closest('.pcard'), sp = card && card.querySelector('.spages:not(.one)');
    if (!sp) { const t = setTimeout(hint.next, 1600); return () => clearTimeout(t); }
    const onScroll = () => { if (sp.scrollLeft > sp.clientWidth * .5) hint.next(); };
    sp.addEventListener('scroll', onScroll, { passive: true });
    const nudge = () => { if (sp.scrollLeft > 4) return; [...sp.children].forEach(pg => pg.animate([{ transform: 'none' }, { transform: 'translateX(-28%)', offset: .45 }, { transform: 'translateX(-28%)', offset: .55 }, { transform: 'none' }],
      { duration: ms('slow') + 260, easing: cb(motion().move) })); };
    const ts = [setTimeout(nudge, 350), setTimeout(nudge, 350 + ms('slow') + 620), setTimeout(nudge, 6000)];
    return () => { sp.removeEventListener('scroll', onScroll); ts.forEach(clearTimeout); };
  }, [hint && hint.in, hint && hint.step]);
  const [tab, setTab] = useState('Stats');
  const g = SPORTS.baseball.groups[p.group];
  const adp = useAdp(s), ao = adp.rows[id], mine = S.overallRank(s, id), gap = adpGap(ao, mine);
  const news = useNews(s, id);
  const board = s.board;
  const inBoard = S.boardIds(s, board).includes(id);
  const myLists = s.lists.filter(l => l.players.includes(id));
  const actions = rowActions(s, set, ui, p.prospect);   // Kyle (Dec 27, "Do the same on those prospect card"): a prospect's card swaps Avoid for Prospect Watch
  const brd = inBoard ? board : 'overall';
  const on = l => S.inList(s, l, id);
  // Kyle (Dec 22): adding Target/Avoid fades the photo glow in from its centre (his ask: a fade); taking it off shrinks it back.
  const GLOW = { t: '#31A906', a: '#D80101' }, glowK = on('target') ? 't' : on('avoid') ? 'a' : '';
  const glowRef = useRef(null), prevGlow = useRef(glowK), [glowOut, setGlowOut] = useState('');
  // Dec 25 (Kyle: marking a player while reading his News): Down re-orders the cards in the page, and moving the card's node
  // drops its scroll to the top. Keep the reading position: read it before this render and put it back if it was lost.
  const keepB = glowRef.current && glowRef.current.closest('.scroll.body'), keepSt = keepB ? keepB.scrollTop : 0, keepK = useRef('');
  useLayoutEffect(() => { const b = glowRef.current && glowRef.current.closest('.scroll.body'), k = id + '|' + tab;
    if (b && b === keepB && keepK.current === k && keepSt > 0 && b.scrollTop === 0) b.scrollTop = keepSt;
    keepK.current = k; });
  useEffect(() => {
    const was = prevGlow.current; prevGlow.current = glowK; const el = glowRef.current;
    if (was === glowK || !el || reduceMotion()) return;
    el.classList.remove('glowin', 'glowout'); void el.offsetWidth;
    if (glowK) { setGlowOut(''); el.classList.add('glowin'); }
    else { setGlowOut(was); el.classList.add('glowout'); }
    const t = setTimeout(() => { el.classList.remove('glowin', 'glowout'); setGlowOut(''); }, ms('slow') + 80);
    return () => clearTimeout(t);
  }, [glowK]);
  // Kyle (Dec 20): Up / Down say who the player passed: "Moved P. Skenes above C. Sale" in green, "below" in red.
  const sn = q => `${q.first[0]}. ${q.last}`;
  const moveBy = d => {
    const ids = S.boardIds(s, board), i = ids.indexOf(id), other = BY_ID[ids[i + d]];
    if (i < 0 || !other) return;
    // Kyle (Dec 22): the cards trade places for real. Note where every card unit is on screen now (mid-slide included);
    // PlayerCard slides each one from there to its new spot, the passed player behind this card.
    CARDFLIP.t = performance.now(); CARDFLIP.r = {};
    for (const u of document.querySelectorAll('.pushed.card>.pcard.cu[data-pid]')) CARDFLIP.r[u.dataset.pid] = u.getBoundingClientRect().top;
    set(S.moveInBoard(s, board, id, d));
    // Kyle (Dec 20): navy toast, white text, a small green ▲ by whoever went up and a red ▼ by whoever went down.
    const tri = up => html`<i class=${cx('mvtri', up ? 'up' : 'dn')} aria-label=${up ? 'up' : 'down'}></i>`;
    // Kyle (Dec 23): no toast over the peeks. The message takes over the Avoid / Target / Add To part of this card's
    // action row (Up and Down stay put and tappable); each tap updates it, and it slides back down a moment later.
    clearTimeout(CARDFLIP.tt); clearTimeout(mvT.current);
    setMv({ k: (mv ? mv.k : 0) + 1, up: d < 0, msg: html`<b>${sn(p)}${tri(d < 0)}</b><span>${d < 0 ? 'above' : 'below'} ${sn(other)}${tri(d > 0)}</span>` });
    mvT.current = setTimeout(() => { setMv(m => m && { ...m, out: true }); mvT.current = setTimeout(() => setMv(null), ms('base') + 40); }, 2600);
  };
  const [mv, setMv] = useState(null), mvT = useRef(0);
  useEffect(() => () => clearTimeout(mvT.current), []);
  // Kyle: the name stays on one line and is never cut off: shrink its type to fit (down to 17px), and only wrap past that.
  const nameRef = useRef(null);
  // Kyle (Dec 20): once the card scrolls past the header, pin rank, name, team and position at the top so you know who it is.
  const bodyRef = useRef(null), [pinned, setPinned] = useState(false);
  // Kyle (Dec 21): the full view keeps the player details exactly as they were (header and photo hold their size);
  // the extra room goes to the stats, which show on one page.
  const headRef = useRef(null), headH = useRef(0);
  useLayoutEffect(() => {
    const h = headRef.current; if (!h) return;
    clearTimeout(h._rel);
    if (main && full) { if (!h.style.height) { h.style.height = (headH.current || h.offsetHeight) + 'px'; h.style.flexGrow = '0'; } }
    else if (main && h.style.height) h._rel = setTimeout(() => { h.style.height = ''; h.style.flexGrow = ''; }, ms('slow') + 60);   // Kyle (Dec 22): collapsing mirrors expanding: the header holds its size until the card is back to normal
    else { h.style.height = ''; h.style.flexGrow = ''; }
  }, [main, full]);
  // Kyle (Dec 21): switching card tabs slides the content: the old tab leaves toward the side it sits on, the new one comes in from the other.
  const tabAnim = useRef(null), TAB_ORDER = ['Stats', 'News', 'Lists', 'Experts'];
  const switchTab = t => {
    if (t === tab) return;
    const b = bodyRef.current, pt = b && b.querySelector(':scope>.ptabs');
    if (pt && !reduceMotion()) {
      const g = document.createElement('div'); g.className = 'ptghost'; g.setAttribute('aria-hidden', 'true');
      g.style.cssText = `position:absolute;left:0;right:0;top:${pt.offsetTop + pt.offsetHeight}px;pointer-events:none;z-index:0`;
      for (let n = pt.nextElementSibling; n; n = n.nextElementSibling) if (!n.classList.contains('ptghost')) g.appendChild(n.cloneNode(true));
      tabAnim.current = { dir: TAB_ORDER.indexOf(t) > TAB_ORDER.indexOf(tab) ? 1 : -1, g };
    }
    setTab(t);
  };
  // Kyle (Dec 24, "Could we continue swiping left and right between these players detail tabs"): a sideways swipe on the
  // card's content moves to the next or previous tab, with the same slide as tapping it. On Stats the stat pages swipe
  // first; past the last page the swipe carries on into News.
  const tabNow = useRef(); tabNow.current = { tab, switchTab };
  useEffect(() => {
    const b = bodyRef.current; if (!b || !main || side) return;   // sideways, that swipe changes player
    let g = null;
    const start = e => {
      g = null; if (e.touches.length !== 1) return;
      const pt = b.querySelector(':scope>.ptabs'), tg = e.target;
      if (!pt || pt.contains(tg) || !(pt.compareDocumentPosition(tg) & Node.DOCUMENT_POSITION_FOLLOWING) || tg.closest('select, input, textarea, .ractions')) return;
      const sp = tg.closest('.spages:not(.one)'), cp = tg.closest('.cbpages'), t0 = e.touches[0];   // cp: the card back's two table pages swipe first too
      g = { x: t0.clientX, y: t0.clientY, at: performance.now(), sp: sp || cp,
        end: cp ? +cp.dataset.pg >= +cp.dataset.last : sp ? sp.scrollLeft >= sp.scrollWidth - sp.clientWidth * 1.5 : true, first: cp ? +cp.dataset.pg <= 0 : sp ? sp.scrollLeft <= sp.clientWidth * .5 : true };   // Dec 25: by the page it is settling on, so a quick second swipe while the last page snaps in still goes on to News
    };
    const end = e => {
      if (!g) return; const c = e.changedTouches[0], dx = c.clientX - g.x, dy = c.clientY - g.y, dt = performance.now() - g.at; const k = g; g = null;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6 || dt > 700) return;
      if (k.sp && (dx < 0 ? !k.end : !k.first)) return;          // the stat pages had room to move: that swipe was theirs
      const { tab: cur, switchTab: go } = tabNow.current, i = TAB_ORDER.indexOf(cur), j = i + (dx < 0 ? 1 : -1);
      if (j < 0 || j >= TAB_ORDER.length) return;
      haptic(6); go(TAB_ORDER[j]);
    };
    b.addEventListener('touchstart', start, { passive: true }); b.addEventListener('touchend', end, { passive: true });
    return () => { b.removeEventListener('touchstart', start); b.removeEventListener('touchend', end); };
  }, [main]);
  useLayoutEffect(() => {
    const a = tabAnim.current, b = bodyRef.current; tabAnim.current = null;
    if (!a || !b) return;
    b.querySelectorAll(':scope>.ptghost').forEach(n => n.remove());
    const pt = b.querySelector(':scope>.ptabs'); if (!pt) return;
    const fresh = []; for (let n = pt.nextElementSibling; n; n = n.nextElementSibling) fresh.push(n);
    b.appendChild(a.g);
    const W = b.clientWidth, D = ms('base'), easing = getComputedStyle(b).getPropertyValue('--e-move').trim() || 'ease';
    a.g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a.dir * W}px)` }], { duration: D, easing, fill: 'forwards' }).onfinish = () => a.g.remove();
    fresh.forEach(n => n.animate([{ transform: `translateX(${a.dir * W}px)` }, { transform: 'translateX(0)' }], { duration: D, easing }));
  }, [tab]);
  // Kyle (Dec 23, "I don't like this happening"): no second header sliding in over the big photo. Scrolling the card
  // shrinks ONE header, driven by the scroll itself: rank, name and team ride up and scale down into a 72px bar,
  // the photo scales down around its bottom into the bar's corner, the other header lines wipe away under the name.
  // Once the header is that small it stays; .pcpin is only the team-colour backing behind it from then on.
  useLayoutEffect(() => {   // cards next to the main one: text centred before they slide in (the main card does it in its header effect)
    const h = headRef.current; if (!h || main || side) return; centreId(h);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => centreId(h)) : null; ro && ro.observe(h);
    const im = h.querySelector('.pcphoto img'), re = () => centreId(h); im && im.addEventListener('load', re);
    return () => { ro && ro.disconnect(); im && im.removeEventListener('load', re); };
  }, [main, id]);
  useEffect(() => {
    const b = bodyRef.current; setPinned(false); if (!b || !main || side) return;
    const card = b.parentElement, pin = card && card.querySelector('.pcpin'), BAND = 72, K = 60;
    // Kyle (Dec 23, "Player detail has disappeared"): the band that holds the shrunk header used to be .pcpin, a sibling of
    // the scrolling body. On iPhone the body's scroller is its own layer, so the band covered the name and photo inside it.
    // The band now lives inside the body, under the name and photo (z 4 vs 5), and rides the scroll with them.
    const band = b.querySelector(':scope>.pcband') || document.createElement('i');
    let g = null, raf = 0, last = -1;
    const els = () => { const h = b.querySelector(':scope>.pchead'); if (!h) return null;
      return { h, ph: h.querySelector('.pcphoto'), th: h.querySelector('.pcphoto .thumb'), nm: ['.pcrkt', 'h2', '.meta'].map(q => h.querySelector('.pcid>' + q)).filter(Boolean),
        rest: [...h.querySelectorAll('.pcid>.pprank:not([style*="hidden"]),.pcid>dl')], id: h.querySelector('.pcid') }; };   // Kyle (Dec 24 recording): the prospect line wipes away under the name too
    // Kyle (Dec 24, recording: the small header shook while scrolling): on iPhone the scroll runs ahead of any script, so
    // nothing may be held in place by script. The header itself is now position:sticky (the browser holds it) with only its
    // bottom 72px showing once shrunk: its own team colour is the band. Script only shapes the shrink, and once fully
    // shrunk every value it sets stops changing.
    // the header's height can change after it was measured (card sizes settle, photos load): measure again, or it sticks off screen
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (g && g.e.h.offsetHeight !== g.hh) re(); }) : null;
    const stick = e => { if (ro) { ro.disconnect(); ro.observe(e.h); } e.h.style.position = 'sticky'; e.h.style.top = `${BAND - e.h.offsetHeight - (parseFloat(getComputedStyle(b).paddingTop) || 0)}px`; /* sticky counts from the padding edge */ e.h.style.zIndex = '4'; };
    const unstick = e => { e.h.style.position = ''; e.h.style.top = ''; e.h.style.zIndex = ''; };
    const clear = e => { if (!e) return; const was = card.classList.contains('shrunk'); card.classList.remove('shrunk');
      was && [...e.nm, ...e.rest, e.ph, e.id].forEach(n => { if (n) { n.style.translate = ''; n.style.scale = ''; n.style.transformOrigin = ''; n.style.clipPath = ''; n.style.zIndex = ''; } });
      if (pin) { pin.classList.remove('band', 'held'); pin.style.background = ''; } band.style.display = ''; };
    const measure = () => { const e = els(); if (!e || !e.nm.length || !e.th) { g = null; return; } clear(e); unstick(e);   // measured where it sits in the flow
      // Kyle (Dec 24, "should be centered with the height of the image", then picked "2": centre the whole block): the
      // rank, name, team, keeper line and details sit centred on the photo's height. A relative offset only, so the card's
      // size and the peeks don't change with it; measured before the shrink so the pinned header starts from here.
      centreId(e.h);
      const br = b.getBoundingClientRect(), y0 = b.scrollTop, R = n => { const r = n.getBoundingClientRect(); return { L: r.left - br.left, T: r.top - br.top + y0, W: r.width, H: r.height }; };
      const nm = e.nm.map(R), T0 = Math.min(...nm.map(r => r.T)), B0 = Math.max(...nm.map(r => r.T + r.H)), hr = R(e.h), { r: tr, cx: c } = photoCx(e.th);
      // Kyle (Dec 24, "Peek size text"): the pinned rank, name and team line end at the same size and left edge as the
      // peeking cards' (name 19px, team line 13px, rank beside the name), centred in the 72px bar; only the photo shrinks.
      const fz = n => parseFloat(getComputedStyle(n).fontSize) || 16, kind = n => n.classList.contains('pcrkt') ? 'rk' : n.tagName === 'H2' ? 'nm' : 'mt';
      const ix = { rk: -1, nm: -1, mt: -1 }; e.nm.forEach((n, i) => { ix[kind(n)] = i; });
      const hN = ix.nm >= 0 ? e.nm[ix.nm] : e.nm[0], sM = 13 / 15;
      // a long name keeps clear of the shrunk photo: it may stay a little smaller than 19px (Sebastian Walcott + NA)
      const phL = R(e.ph).L, oxA = phL + (tr.left - br.left - R(e.ph).L + c), kk = K / tr.height;
      const picL = oxA + (tr.left - br.left - oxA) * kk + tr.width * kk * 0.18, rg = document.createRange(); rg.selectNodeContents(hN);
      const cw = rg.getBoundingClientRect().width || 1, sN = Math.min(19 / fz(hN), (picL - 8 - R(hN).L) / cw);   // the same team-line scale the peeks use
      const nH = nm[ix.nm >= 0 ? ix.nm : 0].H * sN, mH = ix.mt >= 0 ? nm[ix.mt].H * sM : 0, top1 = Math.round((BAND - (nH + (mH ? 2 + mH : 0))) / 2);
      const nl = nm[ix.nm >= 0 ? ix.nm : 0].L;
      const to = e.nm.map((n, i) => { const k = kind(n), r = nm[i];
        const sR = 19 / fz(n); return k === 'rk' ? { L: nl - RK_GAP - r.W * sR, T: top1 + (nH - r.H * sR) / 2, s: sR } : k === 'nm' ? { L: nl, T: top1, s: sN } : { L: nl, T: top1 + nH + 2, s: sM }; });
      g = { e, nm, to, T0, B0, rest: e.rest.map(R), D: Math.max(1, hr.T + hr.H - BAND), k: K / tr.height, P: Math.max(1, tr.top - br.top + y0 + tr.height - BAND + 6), ox: tr.left - br.left - R(e.ph).L + c, oy: tr.top - br.top + y0 + tr.height - R(e.ph).T };
      if (pin) { pin.classList.add('band'); pin.style.background = getComputedStyle(e.h).backgroundColor; }
      g.hh = e.h.offsetHeight; stick(e); last = -1; apply(); };
    const apply = () => { raf = 0; if (!g || !g.e.h.isConnected) return measure();
      const y0 = Math.max(0, b.scrollTop), y = Math.min(y0, g.D); if (y === last) return; last = y;   // past D the sticky header holds still: so does everything here
      const { e } = g;
      if (y === 0) { { const kc = e.h.querySelector('.pcbadges>.kchip'); if (kc && kc._ks) { kc._ks = 0; setBadge(kc); } } clear(e); if (pin) { pin.classList.add('band'); pin.style.background = getComputedStyle(e.h).backgroundColor; } return; }
      const t = Math.min(1, y / g.D);
      { const kc = e.h.querySelector('.pcbadges>.kchip'); if (kc) { kc._ks = Math.min(1, t * 2.5); setBadge(kc); } }   // the team badge sinks away early as the header shrinks
      card.classList.add('shrunk'); e.id.style.zIndex = '5'; if (e.ph) e.ph.style.zIndex = '5';
      let cut = 0;
      e.nm.forEach((n, i) => { const r = g.nm[i], o = g.to[i], s = 1 + (o.s - 1) * t, L = r.L + (o.L - r.L) * t, T = r.T + (o.T - r.T) * t;
        n.style.scale = s; n.style.transformOrigin = '0 0';
        n.style.translate = `${L - r.L}px ${T - (r.T - y)}px`; cut = Math.max(cut, T + r.H * s); });
      cut += 4;   // the name block's bottom edge: the lines under it wipe away there
      e.rest.forEach((n, i) => { const v = g.rest[i].T - y; n.style.clipPath = `inset(${Math.max(0, Math.min(g.rest[i].H + 2, cut - v))}px -40px -40px -40px)`; });
      if (e.ph) { e.ph.style.transformOrigin = `${g.ox}px ${g.oy}px`; const tp = Math.min(1, y / g.P); e.ph.style.scale = 1 - (1 - g.k) * tp; e.ph.style.translate = `0 ${Math.max(0, y - g.P)}px`; }
      band.style.display = ''; };
    const on = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const re = () => { g = null; on(); };
    const im = b.querySelector('.pcphoto img'); im && im.addEventListener('load', re);
    // the card resets its scroll when it moves to another player; catch that even when no scroll event follows
    const tk = setInterval(() => { if (Math.min(b.scrollTop, g ? g.D : 1e9) !== last) on(); }, 250);
    let n0 = 60; const early = () => { if (n0-- > 0) { if (Math.min(b.scrollTop, g ? g.D : 1e9) !== last) apply(); fr = requestAnimationFrame(early); } }; let fr = requestAnimationFrame(early);
    measure(); b.addEventListener('scroll', on, { passive: true }); addEventListener('resize', re);
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(fr); clearInterval(tk); ro && ro.disconnect(); b.removeEventListener('scroll', on); removeEventListener('resize', re); im && im.removeEventListener('load', re); g && (clear(g.e), unstick(g.e)); };
  }, [main, id]);
  useEffect(() => {
    const h = nameRef.current; if (!h) return;
    const fit = () => {
      h.style.fontSize = ''; h.classList.remove('onel'); h.classList.add('fitting');
      let fs = parseFloat(getComputedStyle(h).fontSize);
      // Kyle (Dec 24): a second name line made one card's header taller and shrank every peek (Sebastian Walcott + NA tag)
      while (h.scrollWidth > h.clientWidth + 1 && fs > 15) { fs -= 1; h.style.fontSize = fs + 'px'; }
      h.classList.toggle('onel', h.scrollWidth <= h.clientWidth + 1); h.classList.remove('fitting');   // fits: stays on one line (balanced wrapping split it anyway)
      // Dec 25: an icon after the name (the Watchlist note; the lock is hidden on the open card) must stay fully clear of the headshot: shrink the name (floor 15px)
      // until the lock ends left of the picture's head area (~28% into the photo). Layout offsets only, so peek transforms don't skew it.
      const kl = [...h.children].filter(n => n.matches('svg.tiny, .klock')).pop(), hd = h.closest('.pchead'), im = hd && hd.querySelector('.pcphoto .thumb');
      if (kl && im && !side && h.classList.contains('onel')) {
        const X = n => { let x = 0; for (let e = n; e && e !== hd; e = e.offsetParent) x += e.offsetLeft; return x; };
        const lim = X(im) + im.offsetWidth * 0.28, end = () => kl.matches('svg') ? X(h) + (kl.getBoundingClientRect().right - h.getBoundingClientRect().left) * (h.offsetWidth / (h.getBoundingClientRect().width || 1)) : X(kl) + kl.offsetWidth - 3;
        while (end() > lim && fs > 15) { fs -= 0.5; h.style.fontSize = fs + 'px'; }
      }
    };
    fit(); document.fonts && document.fonts.ready.then(() => h.isConnected && fit()); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, [id]);
  // Kyle: no "Add photo" button. Double tap the player image to pick your own photo.
  const fileRef = useRef(null), photoTapAt = useRef(0);
  const photoTap = e => { const now = e.timeStamp; if (now - photoTapAt.current < 350) { photoTapAt.current = 0; fileRef.current && fileRef.current.click(); } else photoTapAt.current = now; };
  // Kyle (Dec 22): any past season, Career, Best 3 years or Career bests (js/history.js). The two menus work together:
  // the left one picks the year, the right one how to look at it. The card never changes size, only the numbers roll.
  const view = viewFor(p, useSeasonView()), H = cardStats(p, view);   // no MLB line: opens on his minors line (history.js viewFor)
  useStatRoll(bodyRef, `${id}|${view.kind}|${view.y}`);
  useCardRoll(bodyRef, `${id}|${brd}|${s.boardRankMode}|${s.format}`);
  let cardLead = null;   // stat leaders for the Stats grid (whole board, like Rankings)
  return html`
    <div class="pcnav grabonly"><button class="pcgrab" aria-label="Close player card" onClick=${ui.pop}></button>
      ${nav && html`<button class="pcexp" aria-label=${full ? 'Show players above and below' : 'Expand to single player view'} aria-pressed=${full} onClick=${() => { if (!full && headRef.current) headH.current = headRef.current.offsetHeight; onFull(); }}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${full
          ? html`<path d="M8 3v5H3M12 17v-5h5M8 8 2.5 2.5M12 12l5.5 5.5" />`
          : html`<path d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6" />`}</svg></button>`}</div>
    <div class=${cx('pcpin', pinned && 'on')} aria-hidden=${!pinned}><span class="pinrk">${cardRank(s, id)}</span>
      <span class="pinwho"><b>${nm(p)}</b><small>${TEAM_NAME[p.team] || p.team}<i class="sp"></i>${posLabel(p)}</small></span><span class="pinph"><${Thumb} p=${p} size=${60} /></span></div>
    <div class="scroll body" ref=${bodyRef}><i class="pcband" aria-hidden="true"></i>
      <div class="pchead" ref=${headRef}>
        <div class="pcid"><span class="pcrkt">${isAuction(s) ? html`<sup>$</sup>${priceOf(s, id)}` : html`<span class="rkn">${cardRank(s, id)}</span>`}</span><h2 ref=${nameRef}>${nm(p)}<${Marks} s=${s} id=${id} card /></h2><small class="meta full">${PIPELINE.ranks[id] ? html`${p.team === 'ARI' ? 'D-backs' : teamNick(p.team)}<i class="sp"></i>${posLabel(p)}<i class="sp"></i><span class="mpros" title=${`${PIPELINE.ranks[id][1] ? `No. ${PIPELINE.ranks[id][1]} overall · ` : ''}${PIPELINE.src}, ${PIPELINE.asOf}`}>No. ${PIPELINE.ranks[id][0]} prospect</span>` : html`${TEAM_NAME[p.team] || p.team}<i class="sp"></i>${posLabel(p)}`}</small>
          ${(b => html`<dl><div class="dage"><dt>Age</dt><dd>${b.age}${b.born && html`<span class="dborn"> · ${b.born}</span>`}</dd></div>
            ${(() => { const [bb, tb] = (b.bt || '/').split('/'), bats = p.bats || (p.group === 'hitters' ? bb : ''), thr = p.throws || tb;   // Kyle (Dec 25): fill a missing hand from ESPN; if still unknown, show only the side we know
              return bats && thr ? html`<div><dt>B/T</dt><dd>${bats}/${thr}</dd></div>` : bats ? html`<div><dt>Bats</dt><dd>${bats}</dd></div>` : thr && html`<div><dt>Throws</dt><dd>${thr}</dd></div>`; })()}${''/* Kyle (Dec 24, "not sold on MLB debut"): the debut line is off; bioOf() still has b.debut if it comes back */}</dl>`)(bioOf(p))}
          ${''/* Kyle (Dec 25, "Ya let's see it"): the prospect rank is in the team line now (Tigers • SP • No. 3 prospect) */}
        </div>
        <div class=${cx('pcphoto', (glowK || glowOut || prevGlow.current) && 'mk', (glowK || glowOut || prevGlow.current) === 'a' && 'mka', !glowK && (glowOut || prevGlow.current) && !reduceMotion() && 'glowout')} ref=${glowRef} style=${{ '--glow': GLOW[glowK || glowOut] || 'transparent' }} onClick=${photoTap} title="Double tap to add your own photo">
          <${Thumb} p=${p} size=${160} />
          ${on('keepers') && html`<span class="pcbadges"><button class="kchip" onClick=${e => { e.stopPropagation(); ui.keep([id]); }}><${TinyLock} />${S.keeperTeam(s, id) ? S.keeperTeam(s, id).name : 'Pick a team'}</button>${s.keeperOf?.[id]?.na && html`<em class="pcna" title="Kept in an NA (minor league) spot">NA</em>`}</span>`}   ${''/* Kyle (Dec 25): the keeper NA badge sits on the photo's bottom-right corner, not in the keeper tag */}
          <input ref=${fileRef} class="pcfile" type="file" accept="image/*" aria-label=${PHOTOS[id] ? 'Change photo' : 'Add photo'} onClick=${e => e.stopPropagation()} onChange=${async e => {
            const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
            try { PHOTOS[id] = await shrinkImage(f); } catch (er) { ui.toast('That image could not be read.'); return; }
            if (!savePhotos()) { delete PHOTOS[id]; ui.toast('Not enough room on this device to save the photo.'); return; }
            set(S.update(s, x => { x.photoRev = (x.photoRev || 0) + 1; })); ui.toast('Photo saved on this device.');
          }} />
        </div>
      </div>
      <div class="ranksbar">
        ${isAuction(s) ? html`<button class="rbadp" onClick=${() => ui.sheet({ type: 'price', id })} aria-label="Set auction value"><b>$${priceOf(s, id)}</b><small>Auction</small></button>`
          : html`<div><b data-rr="1">${s.format === 'Points' ? pointsRank(id, S.leaguePoints(s)) : S.overallRank(s, id)}</b><small>${s.format === 'H2H Categories' ? 'H2H' : s.format}</small></div>`}
        ${p.pos.map(ps => html`<div key=${ps}><b data-rr="1">${S.boardRank(s, ps, id)}</b><small>${ps}</small></div>`)}
        <div><b data-rr="1">${S.boardRank(s, p.group, id)}</b><small>${p.group === 'hitters' ? 'Hitter' : 'Pitcher'}</small></div>
        <div><b>${p.expert ? p.rank : '–'}</b><small>Expert</small></div>
        ${adp.meta.id !== 'off' ? html`<button class="rbadp" onClick=${() => ui.sheet({ type: 'adp', id })} aria-label="ADP details"><b>${ao ? Math.round(ao.overall) : '–'}</b><small>ADP<${Icon} n="info" s=${18} /></small></button>`
          : html`<div><b>${myLists.length}</b><small>Lists</small></div>`}
      </div>
      <div class="ptabs" style=${`--ti:${Math.max(0, TAB_ORDER.indexOf(tab))}`}>${['Stats', 'News', 'Lists', 'Experts'].map(t => html`<button class=${cx(tab === t && 'on')} onClick=${() => switchTab(t)}>${t === 'News' && news && hasHot(news.items) && html`<i class="ndot"></i>`}${t}</button>`)}<i class="pind" aria-hidden="true"></i></div>
      ${tab === 'Stats' && html`<div class="sdrop"><label><b>${H.label}</b><select class="ovl" aria-label="Season" value=${view.kind === 'season' ? String(view.y) : ''} onChange=${e => pickYear(+e.target.value)}>
            ${view.kind !== 'season' && html`<option value="" disabled hidden>${H.label}</option>`}
            <option value=${String(NOW)}>${NOW}</option>${H.list.map(([y, tm]) => html`<option key=${y} value=${String(y)}>${y} · ${tm}</option>`)}
            ${view.kind === 'season' && !H.now && !H.list.some(([y]) => y === view.y) && html`<option value=${String(view.y)} disabled>${view.y} · not in MLB</option>`}</select><${Icon} n="down" s=${24} /></label>
          <label><b>${KINDS.find(x => x[0] === view.kind)[1]}</b><select class="ovl" aria-label="Stat view" value=${view.kind} onChange=${e => { const help = pickKind(e.target.value); help && ui.toast(help); }}>${KINDS.map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select><${Icon} n="down" s=${24} /></label></div>
        <${StatPages} one=${side || (main && one)} note=${p.prospect && H.now ? 'No major league stats' : null} locked=${!s.premium} onUnlock=${() => ui.toast('Premium preview: turn it on in Profile › Testing.')}>${(() => {   // Kyle (Dec 20): like stats together, rows line up under the 5x5 column they relate to; no Age (it's in the header)
          cardLead = s.highlight !== false && H.now ? leadersOf(S.boardIds(s, 'overall'), { sections: [{ group: p.group, keys: g.stats.map(x => x[1]) }] }) : null;
          const ord = CARD_STAT_ORDER[p.group] || [];
          return [...ord.map(k => g.stats.find(x => x[1] === k)).filter(Boolean), ...g.stats.filter(x => !ord.includes(x[1]) && x[1] !== 'age'), ...CARD_EXTRA[p.group]];
        })().map(([l, k]) => { const L = cardLead && cardLead[p.group], lead = L && L[k] != null && parseFloat(p.s[k]) === L[k];   // Kyle (Dec 20): same leader highlight as the boards
          const info = cardStatInfo(p.group + '.' + k), v = H.vals[k] ?? '–', yr = H.years[k];
          return html`<div class=${cx(info && 'sinfo')} title=${info || null} onClick=${e => statTap(e, { s, set, ui, id, view, H, k, l, v, info })}><b class=${cx(lead && 'lead')}>${lead ? html`<em>${v}</em>` : v}</b><small>${l === 'SV+HLD' && yr ? 'S+H' : l}${yr && html`<i class="yr"> (’${String(yr).slice(2)})</i>`}</small><${StatHeart} on=${isHearted(s, id, k, view)} /></div>`; })}</${StatPages}>
        ${main && one && !side && html`<${CardBack} s=${s} p=${p} ui=${ui} />`}
`}
      ${tab === 'News' && html`<${NewsTab} s=${s} set=${set} ui=${ui} p=${p} news=${news} />`}
      ${tab === 'Lists' && (() => {   // Kyle (Dec 20): the lists this player is on come first, then the rest to add to, then a new list starting with him
        // Kyle (Dec 21): the Keepers row shows the keeper's league team instead of its place in the list
        // Kyle (Dec 24): "Tapping the list is more about going to the list than removing them": a list he's on opens that
        // list (the card slides away first); the check beside it is its own button and takes him off, with Undo.
        // Kyle (Dec 24): the list opens OVER the card (back returns to this card), and its rows cascade in as it lands
        const openList = l => { ui.push({ type: 'list', id: l.id }); requestAnimationFrame(() => requestAnimationFrame(() => {
          const scr = [...document.querySelectorAll('.stage>.pushed:not(.leaving):not(.card)')].pop(); if (!scr || reduceMotion()) return;
          const D = ms('base'), rows = [...scr.querySelectorAll('.prow,.tier,.lrow')].filter(n => { const r = n.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight; });
          rows.slice(0, 14).forEach((n, i) => springRise(n, Math.round(D * 0.55) + i * 22, D)); })); };
        const takeOff = (e, l) => { e.stopPropagation(); const was = s; set(S.toggleInList(s, l.id, [id]));
          ui.toast(`Removed ${sn(p)} from ${l.name}`, '', { label: 'Undo', run: () => set(was) }); };
        const lrow = l => { const on = l.players.includes(id);
          if (!on) return html`<button key=${l.id} class="lrow" onClick=${() => l.id === 'keepers' ? ui.keep([id]) : set(S.toggleInList(s, l.id, [id]))}>
            <${ListBadge} l=${l} /><b>${l.name}</b><${Icon} n="pluso" s=${32} cls="mute" /></button>`;
          return html`<div key=${l.id} class="lrow lgo" role="button" tabindex="0" aria-label=${`Open ${l.name}`} onClick=${() => openList(l)} onKeyDown=${e => e.key === 'Enter' && openList(l)}>
            <${ListBadge} l=${l} /><b>${l.name}</b><span class="cnt lpos">${l.id === 'keepers' ? (S.keeperTeam(s, id) ? S.keeperTeam(s, id).name : 'Pick a team') : `#${l.players.indexOf(id) + 1} of ${l.players.length}`}</span>
            <button class="lrm" aria-label=${`Remove from ${l.name}`} onClick=${e => takeOff(e, l)}><${Icon} n="checkc" s=${32} /></button></div>`; };
        // Kyle (Dec 22): no Target or Avoid here; the action bar and the marks on the card already show them
        // Two leagues or more (Dec 24): the Keepers row becomes one row per league
        const many = (s.leagues || []).length > 1, cl = s.lists.filter(l => l.id !== 'target' && l.id !== 'avoid' && !(many && l.id === 'keepers'));
        const mine = cl.filter(l => l.players.includes(id)), rest = cl.filter(l => !l.players.includes(id));
        const startNew = () => ui.sheet({ type: 'newlist', then: (ns, nid) => { set(S.toggleInList(ns, nid, [id], true)); ui.toast(`New list started with ${sn(p)}`, 'green'); } });
        return html`<div class="card ltab">
          ${many && html`<${InLeagues} s=${s} ui=${ui} id=${id} />`}
          ${mine.length > 0 && html`<h4 class="lsec">On ${mine.length} list${mine.length > 1 ? 's' : ''}</h4>${mine.map(lrow)}`}
          ${rest.length > 0 && html`<h4 class="lsec">Add to a list</h4>${rest.map(lrow)}`}
          <button class="lrow addlist" onClick=${startNew}><span class="lbadge addb"><${Icon} n="plus" s=${20} /></span><b>New list starting with ${sn(p)}</b></button>
        </div>`; })()}
      ${tab === 'Experts' && html`<${ExpertsTab} s=${s} ui=${ui} p=${p} adp=${adp} ao=${ao} gap=${gap} />`}
    </div>
    <nav class="abar" ref=${navEl}>
      ${actions.watch ? html`<button class=${cx('watch', on('prospects') && 'on')} onClick=${() => actions.watch(id)} aria-label="Prospect Watch"><${Icon} n="binoculars" s=${28} /><small>Watch</small></button>`
        : html`<button class=${cx(on('avoid') && 'on avd')} onClick=${() => actions.avoid(id)}><${Icon} n="avoid" s=${32} /><small>Avoid</small></button>`}
      <button class=${cx(on('target') && 'on tgt')} onClick=${() => actions.target(id)}><${Icon} n="target" s=${32} /><small>Target</small></button>
      <button class="add" onClick=${() => actions.add(id)}><${Icon} n="plusc" s=${32} /><small>Add To</small></button>
      <button disabled=${!inBoard} onClick=${() => moveBy(-1)}><${Icon} n="up" s=${32} /><small>Up</small></button>
      <button disabled=${!inBoard} onClick=${() => moveBy(1)}><${Icon} n="down" s=${32} /><small>Down</small></button>
      ${mv && html`<div class=${cx('abmv', mv.out && 'out')} role="status" aria-live="polite" ref=${el => { if (el && !el.style.getPropertyValue('--abbg')) el.style.setProperty('--abbg', getComputedStyle(el.parentElement).backgroundColor); }}><div class="abmvin"><p key=${mv.k}>${mv.msg}</p></div></div>`}
      ${hint && !mv && (hint.in || coachSeen) && html`<div class=${cx('abmv coach', !hint.in && 'out')} role="status" aria-live="polite" ref=${el => { if (el && !el.style.getPropertyValue('--abbg')) el.style.setProperty('--abbg', getComputedStyle(el.parentElement).backgroundColor); }}><div class="abmvin"><p key=${'c' + hint.step}>${hint.step
        ? html`<b>Swipe up for the next player</b><span>Down goes back</span>` : html`<b>Swipe the stats for more</b><span>There’s a second page</span>`}</p></div></div>`}
    </nav>`;
}

// Kyle (Dec 21, later): taller peeks (were 62px) so the main card has less empty space around its stats.
const CARDHINT = 'frk:cardhint:v1';
// Kyle (Dec 22): the first-card hint teaches three things, one page each, with a small live demo:
// swipe the stats sideways for more, swipe up for the next player, and what the buttons below do.
function CardHint({ hint, p, step, setStep }) {
  const q = hint.next, sn = x => `${x.first[0]}. ${x.last}`;
  const pages = [
    ['Swipe the stats sideways', 'Swipe left on the stats to see the second page, then right to come back.',
      html`<div class="chd chd1"><div class="chpg"><span>R</span><span>HR</span><span>RBI</span><span>SB</span><span>AVG</span><span>OBP</span><span>SLG</span><span>OPS</span><span>BB</span><span>K</span></div><i class="chf"></i></div>`],
    ['Swipe up for the next player', `Swipe the stats up to flip to ${q ? sn(q) : 'the next player'}, or down for the one before.`,
      html`<div class="chd chd2"><span class="chc a"><b>${sn(p)}</b><small>${p.team}<i class="sp"></i>${posLabel(p)}</small></span>${q && html`<span class="chc b"><b>${sn(q)}</b><small>${q.team}<i class="sp"></i>${posLabel(q)}</small></span>`}<i class="chf"></i></div>`],
    ['The buttons below', null, html`<ul class="chd chd3">
      <li><b>Avoid</b>Players you would rather not have</li><li><b>Target</b>Players to keep on your radar</li>
      <li><b>Add To</b>Put him on a list or in Compare</li><li><b>Up · Down</b>Move him one spot in your rankings</li></ul>`],
  ];
  const last = step === pages.length - 1;
  return html`<div class=${cx('chint', 'v2', hint.in && 'in')} role="note">
    <div class="chview"><div class="chtrack" style=${`transform:translateX(${-step * 100}%)`}>
      ${pages.map(([t, d, demo], i) => html`<section class=${cx('chpage', i === step && 'on')} aria-hidden=${i !== step}><b>${t}</b>${d && html`<span>${d}</span>`}${demo}</section>`)}
    </div></div>
    <div class="chfoot"><span class="chdots">${pages.map((_, i) => html`<i class=${cx(i === step && 'on')}></i>`)}</span>
      ${step > 0 && html`<button class="chback" onClick=${() => setStep(step - 1)}>Back</button>`}
      <button onClick=${last ? hint.done : () => setStep(step + 1)}>${last ? 'Got it' : 'Next'}</button></div>
  </div>`;
}
const PEEK_H = 84, PEEK_MAX = 110, PEEK_MIN = 32;   // Kyle (Dec 21): spare height first grows the peeks (up to 110), the rest grows the main card's photo; the 2-row stats keep one size
export const sstep = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function useListFollow(id, id0) {
  // Kyle (Dec 25): "keep scrolling ... I should end up on the list view, on whichever player I just looked at". While the card
  // is up, the list behind it quietly follows the player on the card (centred), so closing the card lands on him.
  useEffect(() => { if (id === id0) return; const r = setTimeout(() => {
    const row = [...document.querySelectorAll(`.prow[data-pid="${CSS.escape(id)}"]`)].reverse().find(n => !n.closest('.pcard, .bghost')); if (!row) return;
    let sc = row.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement; if (!sc) return;
    const a = row.getBoundingClientRect(), b = sc.getBoundingClientRect();
    sc.scrollTop = Math.max(0, sc.scrollTop + a.top - (b.top + b.height / 2 - a.height / 2)); }, ms('base'));
    return () => clearTimeout(r); }, [id]);
}
const cardOrder = (s, seq) => seq === 'board' ? (isAuction(s) ? byPrice(s, S.applyFilters(s, S.boardIds(s, s.board))) : S.boardIds(s, s.board)) : seq && seq.list ? (S.listById(s, seq.list) || { players: [] }).players : seq;
// Upright and sideways are two layouts of the same card. Turning the phone keeps the player you're on.
export function PlayerCard(props) {
  const side = useSide(), cur = useRef(props.id), turned = useRef({ side, n: 0 });
  if (turned.current.side !== side) turned.current = { side, n: turned.current.n + 1 };
  const still = turned.current.n > 0;
  return side ? html`<${SidePlayer} ...${props} id=${cur.current} still=${still} onId=${x => { cur.current = x; }} />` : html`<${UprightCard} ...${props} id=${cur.current} still=${still} onId=${x => { cur.current = x; }} />`;
}
function SidePlayer({ s, set, ui, id: id0, seq, still, onId }) {
  const [id, setId0] = useState(id0), setId = x => { onId(x); setId0(x); };
  useListFollow(id, id0);
  useEffect(() => { set(S.update(s, x => { x.recent = [id, ...x.recent.filter(r => r !== id)].slice(0, 5); })); }, [id]);
  const ib = new Set(S.boardIds(s, s.board));
  return html`<${SideCard} id=${id} setId=${setId} order=${cardOrder(s, seq)} ui=${ui} still=${still} shades=${q => markShades(S.teamColor(q.team))}
    rankOf=${pid => isAuction(s) ? '$' + priceOf(s, pid) : cardRank(s, pid, ib)}
    markOf=${pid => S.inList(s, 'target', pid) ? 't' : S.inList(s, 'avoid', pid) ? 'a' : ''} Face=${SIDEFACE} faceProps=${{ s, set, ui }} />`;
}
const SIDEFACE = props => html`<${CardFace} ...${props} side nav=${false} full=${false} one=${false} hint=${null} />`;
function UprightCard({ s, set, ui, id: id0, seq, still, onId }) {
  const [id, setId0] = useState(id0), setId = x => { onId(x); setId0(x); };
  const [full, setFull] = useState(false);   // Kyle: expand icon = single player detail view, no peeks
  const [oneV, setOneV] = useState(false);   // Kyle (Dec 23): full view's stacked stats; stays on until the collapse has finished
  const [opened, setOpened] = useState(!!still);
  // Kyle (Dec 21): first time a card opens with neighbours, a hint slides up: swipe the stats to flip players; Up/Down re-rank.
  // Goes away for good on "Got it" or the first swipe to another player.
  const [hint, setHint] = useState(() => { try { return !localStorage.getItem(CARDHINT); } catch (e) { return false; } });
  const [hintIn, setHintIn] = useState(false);
  const hintDone = () => { try { localStorage.setItem(CARDHINT, '1'); } catch (e) { } setHintIn(false); setTimeout(() => setHint(false), ms('slow') + 80); };
  const [cstep, setCstep] = useState(0);   // 0: stats tip, 1: next-player tip (Kyle, Dec 23: B)
  useEffect(() => { if (hint && id !== id0) hintDone(); }, [id]);
  useListFollow(id, id0);
  useEffect(() => { set(S.update(s, x => { x.recent = [id, ...x.recent.filter(r => r !== id)].slice(0, 5); })); }, [id]);
  useEffect(() => { const t = setTimeout(() => setOpened(true), ms('slow') + 60); return () => clearTimeout(t); }, []);
  // Kyle: Up / Down on the card re-rank the player, so the neighbours come from the live order, not a snapshot.
  const order = cardOrder(s, seq);
  const at = order ? order.indexOf(id) : -1;
  const idxs = at < 0 ? [] : [at - 2, at - 1, at, at + 1, at + 2].filter(i => i >= 0 && i < order.length);
  const units = useRef({});                         // player id -> unit element
  const L = useRef({ f: 0, fq: 0, run: 0, busy: false, leaving: null, s0: 0, g: null });
  const layerOf = () => { const u = Object.values(units.current).find(el => el && el.isConnected); return u && u.parentElement; };
  const geom = () => {
    const layer = layerOf(); if (!layer) return null;
    if (!L.current.g || L.current.g.vh !== layer.clientHeight || L.current.g.W !== layer.clientWidth || L.current.g.N !== (L.current.N || 0)) {
      const pr = document.createElement('div'); pr.style.cssText = 'position:absolute;visibility:hidden;height:var(--sat);width:var(--sab)'; layer.appendChild(pr);
      const sat = pr.offsetHeight, sab = pr.offsetWidth; pr.remove();
      const bb = Math.round(Math.min(12, sab * 0.35)), vh = layer.clientHeight, N = L.current.N || 0;
      const extra = N ? vh - (sat + PEEK_H + bb) - (PEEK_H + bb) - 2 * CU_GAP - N : 0;   // Kyle (Dec 23): top and bottom peeks show the same height (the top one gets the same bb)
      const P = extra >= 0 ? PEEK_H + Math.min(PEEK_MAX - PEEK_H, Math.floor(extra * 0.25)) : Math.max(PEEK_MIN, PEEK_H + Math.floor(extra / 2));   // short screens: peeks give up room first
      L.current.g = { vh, W: layer.clientWidth, sat, sab, P, bb, N, Ht: sat + P + bb, Hb: P + bb, Tf: sat + 28 };   // Kyle (Dec 21): slimmer peeks (62px), so the main card gets more room   // Kyle (Dec 21): bottom peek about as tall as the top one
    }
    return L.current.g;
  };
  // Where the expanded card sits when player i is the current one (fq blends toward the single-player view).
  // Kyle (Dec 22): the first and last players keep the empty peek space too, so the open card is the same size and in
  // the same spot for every player (the dimmed list shows in the gap).
  const topAt = (G, i, fq) => lerp(order ? G.Ht + CU_GAP : G.Tf, G.Tf, fq);
  const botAt = (G, i, fq) => lerp(order ? G.Hb + CU_GAP : 0, 0, fq);
  // Natural height of the open card's content (header at its own size), so spare room can go to the peeks and the photo.
  // Natural height of a card: its chrome + everything in the body, with the header at its own natural (smallest) height.
  // Kyle (Dec 22): read from the body's scrollHeight so margins, gaps and padding all count, or the card comes out a few px
  // short and the Stats tab scrolls.
  const natural = el => {
    const b = el && el.querySelector('.scroll.body'); if (!b) return 0;
    const hd = b.querySelector(':scope>.pchead'); let hn = 0, hh = 0;
    if (hd) { const cs = getComputedStyle(hd), id2 = hd.querySelector('.pcid');
      hn = Math.max(parseFloat(cs.minHeight) || 0, (id2 ? id2.offsetHeight : 0) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)); hh = hd.offsetHeight; }
    const gh = [...b.children].filter(c => c.classList.contains('ptghost')).reduce((t, c) => t + c.offsetHeight, 0);
    return Math.round((el.offsetHeight ? el.offsetHeight - b.clientHeight : 0) + b.scrollHeight - hh + hn - gh);
  };
  const measure = again => {
    // Kyle (Dec 21): every card's name starts on one shared left edge, so the rank column is as wide as the longest rank on screen.
    const live = Object.values(units.current).filter(el => el && el.isConnected), layer = live[0] && live[0].parentElement;
    // Kyle (Dec 22, "a little jerk of the left hand text"): the rank column widened or narrowed in one frame whenever a
    // card with a longer rank (9 vs 10) came within two cards, so every name hopped ~12px sideways mid-swipe. Now it only
    // ever widens during a card session, and it widens smoothly (--rkd is a registered number that transitions).
    // Kyle (Dec 22, James Wood #8): even the smooth widen moved every name ~11px when #10 came within two cards. Now the
    // column is set once, when the card opens, from the longest rank anywhere in the list you're swiping, so it never changes.
    if (layer && !L.current.rkd && order) { const ib = new Set(S.boardIds(s, s.board));
      L.current.rkd = Math.max(1, ...order.map(x => String(isAuction(s) ? priceOf(s, x) : cardRank(s, x, ib) ?? '').length));
      const pc = layer.closest('.pushed.card') || layer; pc.style.transition = 'none'; layer.style.setProperty('--rkd', L.current.rkd); pc.offsetWidth; pc.style.transition = ''; }
    if (layer) { L.current.rkd = Math.max(L.current.rkd || 1, ...Object.entries(units.current).filter(([, el]) => el && el.isConnected).map(([pid]) => String(isAuction(s) ? priceOf(s, pid) : cardRank(s, pid) ?? '').length));   // Dec 25: from the ranks, not the text: Up/Down's rolling digits held both numbers and set the column to 9 digits wide
      if (layer.style.getPropertyValue('--rkd') !== String(L.current.rkd)) layer.style.setProperty('--rkd', L.current.rkd); }
    for (const [pid, el] of Object.entries(units.current)) {
      if (!el || !el.isConnected) { delete units.current[pid]; continue; }
      const body = el.querySelector('.scroll.body'), ur = el.getBoundingClientRect(), st = body ? body.scrollTop : 0;
      const parts = MM_PARTS.map(q => el.querySelector(q)), more = [...el.querySelectorAll('.pcid .kchip, .pcid dl')];
      [...parts, ...more].forEach(n => { if (n) n.style.transform = ''; });
      // Kyle (Dec 22, cut-off peeks + empty band): the stats' rise-in offsets push the body's scroll height down while a
      // card is moving; a measure taken then made the card think its content was taller, for the whole session.
      el.querySelectorAll('.scroll.body>.spages .sinfo, .scroll.body>.sdots, .pcid>.kchip, .pcid dl>div').forEach(n => { n.style.transform = ''; n.style.clipPath = ''; });
      const ab = el.querySelector('.abar'); if (ab) el.style.setProperty('--abh', ab.offsetHeight + 'px');
      const hd0 = body && body.querySelector(':scope>.pchead');
      const rest = hd0 ? [...body.children].filter(n => hd0.compareDocumentPosition(n) & 4) : [];
      rest.forEach(n => { n.style.transform = ''; });
      el._mm = { body, rest, grab: el.querySelector('.pcnav .pcgrab'), exp: el.querySelector('.pcnav .pcexp'), abar: el.querySelector('.abar'), more, riseD: [...el.querySelectorAll('.pcid>.pprank, .pcid>.kchip, .pcid dl>div')].map(n => ({ n, h: n.offsetHeight + (n.classList.contains('kchip') ? 8 : 0) })), riseS: [...el.querySelectorAll('.scroll.body>.spages .sinfo, .scroll.body>.sdots')].map(n => ({ n, h: n.offsetHeight })),
        parts: parts.map((n, j) => { if (!n) return null; const r = n.getBoundingClientRect(); return { n, l: r.left - ur.left, t: r.top - ur.top + st, w: r.width, h: r.height, cx: j === 3 ? photoCx(n).cx : 0 }; }),
        fs: parseFloat(getComputedStyle(parts[1] || el).fontSize) || 22 };
    }
    // Kyle (Dec 21): measure the natural height AFTER --abh is set, or a new card's first measure is off and its photo jumps size
    { const N = L.current.oneOn ? 0 : natural(units.current[id]); if (N && !L.current.N) L.current.N = N; }   // Kyle (Dec 22): it may only grow (a first read during the opening can come out short, and then Stats scrolls)   // Kyle (Dec 22): measured once per card session (and on resize), so a player with an extra header line can't resize every peek at the end of a swipe
    // Kyle (Dec 22): every card's header (and so its photo) keeps the main card's resting size the whole time, main or peek,
    // so nothing inside a card grows or shrinks by layout during a swipe; only the transforms in apply() move it.
    if (layer && !again) {
      const G = geom(), main = units.current[id], hd = main && main.querySelector('.scroll.body>.pchead');
      let want = '';
      if (G && at >= 0 && L.current.N && hd && !L.current.oneOn) {
        // Fixed for the whole session (N - header = everything below the header, the same for every player), so it never
        // changes between players; it only grows if some player's header text needs more room than that.
        // Kyle (Dec 24, Franklin Arias: "Top and bottom card size is back"): a prospect's extra line made the header taller
        // and every peek gave up that room. Every card now counts room for that line (a hidden stand-in where a player has
        // none), so the peeks are the same size whoever is on screen.
        const hn = (el2, real) => { const h2 = el2 && el2.querySelector('.scroll.body>.pchead'); if (!h2) return 0; const cs = getComputedStyle(h2), pid = h2.querySelector('.pcid');
          let probe = null; const mt = false;   // Dec 25: no separate prospect line any more, so no stand-in
          void real;
          if (mt) { probe = document.createElement('small'); probe.className = 'pprank'; probe.style.visibility = 'hidden'; probe.innerHTML = '<b>No. 1 prospect</b>'; const dl0 = pid.querySelector(':scope>dl'); (dl0 || mt).after(probe); }   // where the real line sits (last, Dec 24)
          const v = Math.max(parseFloat(cs.minHeight) || 0, (pid ? pid.offsetHeight : 0) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)); probe && probe.remove(); return v; };
        // N counts the tallest header any card here needs, so on a short screen the peeks give up that room too and the
        // Stats tab still fits without scrolling (Kyle, Dec 22).
        // rest = everything in a card but its header (the same for every player); need = the tallest header seen so far.
        const hm = hn(main), need = Math.ceil(Math.max(hm, ...Object.values(units.current).filter(u => u && u.isConnected).map(hn)));
        L.current.need = Math.max(L.current.need || 0, need);
        // Kyle (Dec 22, "bottom peek image moving to the right"): rest grew by ~12px after the first swipe (another card's
        // content was taller), which shrank every header and photo at once and slid the photos sideways. Measure it over
        // every card on screen from the start, so it is settled before anything moves.
        // Kyle (Dec 25, "When switching to players after switching to news it breaks the peek size"): only a card showing its
        // Stats tab counts; News, Lists or Experts can be any length (they scroll), and counting them squashed the peeks to slivers.
        for (const u of [main, ...Object.values(units.current)]) { if (!u || !u.isConnected || !u.querySelector('.scroll.body>.spages')) continue; const nat = natural(u); if (nat) L.current.rest = Math.max(L.current.rest || 0, nat - hn(u, true)); }
        const N = L.current.rest + L.current.need;
        if (N !== L.current.N) { L.current.N = N; L.current.g = null; }
        const G2 = geom();
        // Kyle (Dec 22): the spare room goes on top of the tallest header (need), not the main card's own, or the
        // difference was left as an empty band between the page dots and the action bar (about 50px on an iPhone).
        L.current.hh = Math.round(L.current.need + Math.max(0, G2.vh - G2.Ht - G2.Hb - 2 * CU_GAP - L.current.N));
        want = L.current.hh + 'px';
      }
      if (!L.current.oneOn && layer.style.getPropertyValue('--hh') !== want) { if (want) layer.style.setProperty('--hh', want); else layer.style.removeProperty('--hh'); layer.classList.toggle('hh', !!want); measure(true); }
    }
  };
  // Kyle (Dec 23): the full view's extra stat pages rise in from under their own bottom edge (a mask, no fade) as the card
  // grows, and the page dots sink and fold their row shut; fq runs it both ways, so collapsing is the exact reverse.
  const foldStats = (el, fq) => {
    const sp = el.querySelector('.scroll.body .spages.one'); if (!sp) return;
    const dots = sp.nextElementSibling, b = el.querySelector('.scroll.body');
    const d = sstep(fq / 0.55), w = sstep((fq - 0.25) / 0.75);
    if (dots && dots.classList.contains('sdfold')) { const dh = dots._h || (dots._h = dots.offsetHeight);
      dots.style.marginBottom = d ? `${(-d * dh).toFixed(2)}px` : '';
      dots.style.transform = d ? `translateY(${(d * dh * 0.5).toFixed(2)}px)` : ''; dots.style.clipPath = d ? `inset(0 0 ${(d * dh).toFixed(2)}px 0)` : ''; }
    // Kyle (Dec 24): the season table (card back) rises in from its own bottom edge with the extra stat pages
    [...sp.querySelectorAll(':scope>.spage:not(:first-child)'), ...b.querySelectorAll(':scope>.cback')].forEach(n => { const h = n.offsetHeight, k = (1 - w) * h;
      n.style.transform = k > 0.05 ? `translateY(${k.toFixed(2)}px)` : ''; n.style.clipPath = k > 0.05 ? `inset(0 0 ${k.toFixed(2)}px 0)` : ''; });
    if (b && L.current.fs0 && !full) b.scrollTop = L.current.fs0 * fq;   // collapsing from a scrolled full view eases back to the top
  };
  // Lay every card out from the one shared value. Called on each frame of a transition or drag, and after renders.
  const apply = () => {
    const G = geom(); if (!G) return;
    const { f, fq } = L.current;
    if (at < 0) {   // opened on its own (no list around it): just the one card
      const el = units.current[id]; if (!el) return;
      Object.assign(el.style, { top: G.Tf + 'px', height: (G.vh - G.Tf) + 'px', borderRadius: '14px 14px 0 0' }); return;
    }
    const k = Math.max(0, Math.min(order.length - 1, Math.floor(f + 1e-6))), p = k + 1 < order.length ? Math.max(0, f - k) : 0;
    const T = lerp(topAt(G, k, fq), topAt(G, Math.min(k + 1, order.length - 1), fq), p);
    const B = lerp(botAt(G, k, fq), botAt(G, Math.min(k + 1, order.length - 1), fq), p);
    const He = G.vh - T - B;
    const hOf = i => { const e = Math.max(0, 1 - Math.abs(i - f)); return [lerp(i < f ? G.Ht : G.Hb, He, e), e]; };
    const tops = {}; tops[k] = lerp(topAt(G, k, fq), 0, p);
    for (let i = k + 1; i <= at + 2 && i < order.length; i++) tops[i] = tops[i - 1] + hOf(i - 1)[0] + CU_GAP;
    for (let i = k - 1; i >= at - 2 && i >= 0; i--) tops[i] = tops[i + 1] - CU_GAP - hOf(i)[0];
    for (const i of idxs) {
      const el = units.current[order[i]]; if (!el || tops[i] == null) continue;
      const [h, e] = hOf(i), c = 1 - e, above = i < f;
      const shove = i < at ? -fq * (G.Ht + CU_GAP + 30) : i > at ? fq * (G.Hb + CU_GAP + 30) : 0;   // single-player view parks the peeks off screen
      const rt = above ? 14 * e : 14, rb = !above && i !== k ? 14 * e : (i === k && B < 1 ? 0 : 14);
      Object.assign(el.style, { top: (tops[i] + shove) + 'px', height: h + 'px', borderRadius: `${rt}px ${rt}px ${rb}px ${rb}px` });
      const mm = el._mm; if (!mm) continue;
      const st = L.current.leaving === order[i] ? L.current.s0 * e : 0;   // a scrolled card eases back to its top as it leaves
      if (mm.body && L.current.leaving === order[i]) mm.body.scrollTop = st;
      const box = above ? G.Ht : G.Hb, sN = 19 / mm.fs;
      const [rk, name, meta, ph] = mm.parts;
      const tgt = [];   // compact spot for each part: [left, top, scale]
      if (name && meta) {
        const nH = name.h * sN, sM = 13 / 15, mH = meta.h * sM;   // peeks keep a 13px team line
        const midB = G.P / 2 - (nH + 2 + mH) / 2;   // Kyle (Dec 21): bottom peek text centred in its visible 62px, clear of the home bar
        const midT = box - G.P / 2 - (nH + 2 + mH) / 2;   // Kyle (Dec 21): top peek text centred in its visible part too
        const nameT = above ? midT : midB, metaT = above ? midT + nH + 2 : midB + nH + 2;
        const nx = name.l;   // Kyle (Dec 21): peek names keep the main card's left edge, so all three names line up
        tgt[1] = [nx, nameT, sN]; tgt[2] = [nx, metaT, sM];
        if (rk) tgt[0] = [nx - RK_GAP - rk.w * sN, nameT + (nH - rk.h * sN) / 2, sN];   // Kyle (Dec 24): rank right-justified, its last digit RK_GAP before the name
      }
      if (ph) { const kk = (G.P + G.bb) / ph.h;   /* Kyle (Dec 23): both peek photos the same size, filling the visible peek (the top one ends at the status bar) */   /* Kyle (Dec 21): the top peek's photo stays below the status bar, where iOS blurs whatever sits under it */   /* Kyle (Dec 21): peek photos fill the slimmer peeks */ tgt[3] = [ph.l + ph.cx * (1 - kk), box - ph.h * kk, kk]; }   /* Kyle (Dec 21): bottom peek photo sits on the card's bottom edge. Kyle (Dec 22): no sideways nudge any more; it slid right as the card came in */   // Kyle (Dec 20, later): every card's photo shares one vertical centre line, so photos only move up and down
      // Kyle (Dec 22): a card coming up keeps its whole top (rank, name, photo) at peek size as long as it can, then grows
      // on one eased curve; the ranks bar and everything under it ride right under the photo the whole way.
      const kd = c && !above ? Math.max(c, 1 - sstep((1 - c - 0.4) / 0.6)) : c;
      let shift = 0;
      mm.parts.forEach((pt, j) => {
        if (!pt) return;
        // Kyle (Dec 20): the big photo stays put until the card's bottom edge reaches the photo's bottom, then rides that edge
        // down to its compact spot (and the exact inverse when a card grows).
        let k = c;
        if (c && !above) k = kd;
        if (j === 3 && c && tgt[j] && above) { const pb = pt.t - st + pt.h, end = tgt[3][1] + pt.h * tgt[3][2]; const hx = above ? h : h - Math.max(0, box - end) * c; k = pb > end ? Math.max(0, Math.min(1, (pb - hx) / (pb - end))) : c; }
        if (!k || !tgt[j]) { pt.n.style.transform = ''; if (!pt.n.style.scale) pt.n.style.transformOrigin = '';   /* Dec 25 (Kyle: Target while reading News): the scrolled small header owns scale + origin; leave its origin */ if (j === 3) mkFollow(pt.n, 0, 0, 1); return; }
        const [tl, tt, sc] = tgt[j];
        pt.n.style.transformOrigin = '0 0';
        pt.n.style.transform = `translate(${(tl - pt.l) * k}px, ${(tt - pt.t + st) * k}px) scale(${1 + (sc - 1) * k})`;
        if (j === 3) { shift = Math.min(0, (tt - pt.t + st) * k + pt.h * (sc - 1) * k); mkFollow(pt.n, (tl - pt.l) * k, (tt - pt.t + st) * k, 1 + (sc - 1) * k); }   // how far the photo's bottom has risen
      });
      mm.rest.forEach(n => { n.style.transform = shift ? `translateY(${shift.toFixed(2)}px)` : ''; });
      // Kyle (Dec 24): the open card shows the keeper lock once, on the keeper team's tag; the name's lock wipes away (right
      // to left) as a peek grows into the open card, and back in as it shrinks. Its room is kept, so the name never moves.
            { const kc = mm.badge || (mm.badge = el.querySelector('.pcphoto>.pcbadges>.kchip')); if (kc && kc.isConnected) { kc._kc = c; setBadge(kc); } }
      // Kyle (Dec 22): the keeper team, Age/Bats lines and the stats rise into place from under their own bottom edge
      // (a mask, no fade) as the card opens, and sink back the same way as it closes.
      { const wD = !c ? 1 : above ? sstep(1 - c * 3) : sstep((1 - kd - 0.3) / 0.7), wS = c ? sstep((1 - c - 0.35) / 0.65) : 1;
        mm.more.forEach(n => { n.style.opacity = ''; n.style.clipPath = ''; });
        const rise = (list, w) => list.forEach(({ n, h }) => { const d = (1 - w) * h; n.style.transform = d > 0.05 ? `translateY(${d.toFixed(2)}px)` : ''; n.style.clipPath = d > 0.05 ? `inset(0 0 ${d.toFixed(2)}px 0)` : ''; });
        rise(mm.riseD, wD); rise(mm.riseS, wS); }
      // Kyle (Dec 22): the grab handle shrinks into its middle and grows back out; the full-view icon fades (his ask) in place.
      if (mm.grab) mm.grab.style.transform = c ? `translateX(-50%) scaleX(${Math.max(0, 1 - c * 1.6).toFixed(3)})` : '';
      if (mm.exp) { const o = c ? Math.max(0, 1 - c * 2) : 1; mm.exp.style.opacity = o < 1 ? o.toFixed(3) : ''; mm.exp.style.pointerEvents = o < 0.5 ? 'none' : ''; }
      if (mm.abar) mm.abar.style.transform = c ? `translateY(${c * (mm.abar.offsetHeight + 12)}px)` : '';
      if (i === at) foldStats(el, fq);
    }
  };
  const run = (toF, toFq, dur, ease, done) => {
    cancelAnimationFrame(L.current.run);
    const a = { f: L.current.f, fq: L.current.fq }, t0 = performance.now();
    const tick = now => {
      const t = dur > 1 ? Math.min(1, (now - t0) / dur) : 1, k = ease(t);
      L.current.f = lerp(a.f, toF, k); L.current.fq = lerp(a.fq, toFq, k); apply();
      if (t < 1) L.current.run = requestAnimationFrame(tick); else { L.current.run = 0; done && done(); }
    };
    L.current.run = requestAnimationFrame(tick);
  };
  const settle = i => {   // the transition finished on player i
    L.current.busy = false; L.current.leaving = null;
    if (i !== at && order[i]) setId(order[i]); else apply();
  };
  const begin = () => {
    L.current.busy = true;
    const cur = units.current[id], body = cur && cur.querySelector('.scroll.body');
    L.current.leaving = id; L.current.s0 = body ? body.scrollTop : 0;
  };
  const goTo = i => {
    if (L.current.busy || full || i < 0 || !order || i >= order.length || i === at) return;
    begin();
    run(i, L.current.fq, ms('slow') * Math.max(.4, Math.abs(i - L.current.f)), bezier(motion().move), () => settle(i));
  };
  // Drag a peek: it follows the finger, and on release the same transition completes or reverses.
  const grab = (e, i) => {
    if (L.current.busy || full || i === at || e.button > 0) return;
    const dir = i > at ? 1 : -1, y0 = e.clientY, t0 = e.timeStamp, el = e.currentTarget;
    let moved = false, prog = 0, lastY = y0, lastT = t0, vy = 0;
    const span = () => { const G = geom(); return G ? G.vh - topAt(G, at, 0) - botAt(G, at, 0) + CU_GAP : 600; };
    const mv = ev => {
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; begin(); cancelAnimationFrame(L.current.run); try { el.setPointerCapture(ev.pointerId); } catch (er) { } }
      vy = (ev.clientY - lastY) / Math.max(1, ev.timeStamp - lastT); lastY = ev.clientY; lastT = ev.timeStamp;
      prog = Math.max(0, Math.min(1, (dir > 0 ? -dy : dy) / span()));
      L.current.f = at + dir * prog; apply();
    };
    const upx = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', upx); removeEventListener('pointercancel', upx);
      if (!moved) { goTo(i); return; }
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };   // the drag's release is not a tap on the backdrop
      addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
      const fling = (dir > 0 ? -vy : vy) > 0.5, back = (dir > 0 ? vy : -vy) > 0.5;
      const done = !back && (prog > 0.35 || fling), to = done ? at + dir : at;
      run(to, L.current.fq, ms('slow') * Math.max(.25, done ? 1 - prog : prog), bezier(motion().enter), () => settle(to));
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', upx); addEventListener('pointercancel', upx);   // window: a quick flick leaves the peek before capture
  };
  // Kyle (Dec 20): swipe up/down on the stats moves to the player below/above, same transition as dragging a peek.
  L.current.sw = {
    ok: dir => !L.current.busy && !full && !!order && at >= 0 && order[at + dir] != null,
    span: () => { const G = geom(); return G ? G.vh - topAt(G, at, 0) - botAt(G, at, 0) + CU_GAP : 600; },
    begin: () => { begin(); cancelAnimationFrame(L.current.run); },
    to: prog => { L.current.f = at + prog; apply(); },
    end: (dir, prog, vy) => {
      const fling = dir * -vy > 0.3, back = dir * vy > 0.3, done = !back && (prog > 0.15 || fling), to = done ? at + dir : at;
      run(to, L.current.fq, ms('slow') * Math.max(.25, done ? 1 - prog : prog), bezier(motion().enter), () => settle(to));
    }
  };
  // The next-player tip: the card lifts a little toward the next player and settles back, the way a short drag looks (twice).
  useEffect(() => {
    if (!hint || !hintIn || cstep !== 1 || full || !order || order[at + 1] == null) return;
    const lift = () => { if (L.current.busy) return; L.current.busy = true; const D = ms('slow') * 2, t0 = performance.now();
      const fr = now => { const k = Math.min(1, (now - t0) / D), p = .14 * (k < .45 ? sstep(k / .45) : k < .55 ? 1 : 1 - sstep((k - .55) / .45));
        L.current.f = at + p; apply(); if (k < 1) L.current.run = requestAnimationFrame(fr); else { L.current.f = at; apply(); L.current.busy = false; } };
      L.current.run = requestAnimationFrame(fr); };
    const ts = [setTimeout(lift, 500), setTimeout(lift, 500 + ms('slow') * 2 + 1400)];
    return () => ts.forEach(clearTimeout);
  }, [cstep, hintIn, full, at]);
  // Kyle (Dec 23, "too rigid"): one continuous move both ways. Expanding, the extra stats rise in as the card grows and the
  // page dots fold away; collapsing plays it backwards (stats sink, dots unfold, scroll eases back to the top) and only
  // then does the card go back to its paged stats.
  const toggleFull = () => { if (L.current.busy) return; const nf = !full; setFull(nf); L.current.busy = true;
    const b = units.current[id] && units.current[id].querySelector('.scroll.body'); L.current.fs0 = nf ? 0 : (b ? b.scrollTop : 0);
    if (nf) { L.current.oneOn = true; setOneV(true); }
    run(L.current.f, nf ? 1 : 0, ms('slow') * 1.25, bezier(motion().move), () => { L.current.busy = false; if (!nf) { L.current.oneOn = false; L.current.fs0 = 0; setOneV(false); } }); };
  useLayoutEffect(() => {
    if (!L.current.busy) L.current.f = at < 0 ? 0 : at;
    measure(); apply();
  });
  useEffect(() => { const r = () => { L.current.g = null; L.current.N = 0; L.current.rest = 0; L.current.need = 0; L.current.hh = 0; measure(); apply(); };
    try { document.fonts && document.fonts.ready.then(() => { if (L.current.need) r(); }); } catch (e) { }   /* re-measure once web fonts have loaded (text sizes change) */
    // Kyle (Dec 22): re-measure whenever the card's own frame changes size, not only on a window resize (an app viewer can
    // resize or overlay the page without one), so a size taken at a bad moment can't stick for the whole session.
    let q = 0; const rq = () => { cancelAnimationFrame(q); q = requestAnimationFrame(() => { if (L.current.busy) { q = 0; setTimeout(rq, 200); return; } r(); }); };
    let ro = null, seen = 0; const watch = () => { const ly = layerOf(); if (!ly || !window.ResizeObserver) return; ro = new ResizeObserver(() => { const h = ly.clientHeight; if (seen && Math.abs(h - seen) > 1) rq(); seen = h; }); ro.observe(ly); };
    const wt = setTimeout(watch, 0);

    const vv = window.visualViewport; vv && vv.addEventListener('resize', rq);
    addEventListener('resize', r); return () => { removeEventListener('resize', r); vv && vv.removeEventListener('resize', rq); clearTimeout(wt); ro && ro.disconnect(); cancelAnimationFrame(q); cancelAnimationFrame(L.current.run); }; }, []);
  useEffect(() => {   // Kyle (Dec 19): pull the card down to send it back to the list
    const layer = layerOf(); if (!layer) return;
    let el = null, y0 = null, x0 = 0, t0 = 0, d = 0, live = false, stat = false, sdir = 0, sprog = 0, ly = 0, lt = 0, vy = 0;
    const scrolled = n => { for (; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) return true; return false; };
    const paint = v => { el.style.transform = v ? `translateY(${v}px)` : ''; layer.style.backgroundColor = v ? `rgba(0,1,0,${(0.53 * Math.max(0, 1 - v / el.offsetHeight)).toFixed(3)})` : ''; };
    // Kyle (Dec 22, 1:41 screenshot): a swipe must always finish or go back. A second finger used to reset the gesture
    // mid-swipe, so the release never finished it and the card stayed half way. Now a new touch during a live gesture is
    // ignored, and a cancelled touch, or the page being hidden mid-gesture, finishes it from where it is.
    const start = e => { if (live) return; el = e.target.closest && e.target.closest('.cu.main');
      if (!el || L.current.busy || e.touches.length !== 1 || scrolled(e.target) || e.target.closest('input,select,.abar')) { y0 = null; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = e.timeStamp; d = 0; live = false;
      // Kyle (Dec 24, card back: "Let me scroll all the way"): in full view a swipe on the stats scrolls the card; it no
      // longer steps to the next player (there are no peeks to step to there)
      stat = !L.current.oneOn && !!e.target.closest('.spages,.sdots') && (L.current.sw.ok(1) || L.current.sw.ok(-1)); sdir = 0; sprog = 0; ly = y0; lt = t0; vy = 0; };
    const smove = (e, dy, dx) => {   // stats: vertical swipe steps to the next player
      if (!live) { if (Math.abs(dy) + Math.abs(dx) < 8) return; if (Math.abs(dx) > Math.abs(dy)) { y0 = null; return; }
        sdir = dy < 0 ? 1 : -1; if (!L.current.sw.ok(sdir)) { y0 = null; return; } live = true; L.current.sw.begin(); }
      e.cancelable && e.preventDefault();
      const y = e.touches[0].clientY; vy = (y - ly) / Math.max(1, e.timeStamp - lt); ly = y; lt = e.timeStamp;
      sprog = Math.max(0, Math.min(1, -sdir * dy / L.current.sw.span())); L.current.sw.to(sdir * sprog); };
    const move = e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (stat) return smove(e, dy, dx);
      if (!live) { if (Math.abs(dy) + Math.abs(dx) < 8) return; if (dy <= 0 || Math.abs(dx) > dy) { y0 = null; return; } live = true; el.style.transition = 'none'; }
      e.cancelable && e.preventDefault(); d = Math.max(0, dy); paint(d); };
    const end = e => { if (live && e.touches && e.touches.length && e.type === 'touchend') return;   // another finger is still down: wait for the last one
      if (y0 == null || !live) { y0 = null; live = false; return; }
      if (stat) { y0 = null; live = false; L.current.sw.end(sdir, sprog, vy); return; }
      const fast = d / Math.max(1, e.timeStamp - t0) > 0.6; y0 = null; live = false;
      if (d > 120 || (fast && d > 30)) { el.style.setProperty('--dy', d + 'px'); layer.style.backgroundColor = ''; ui.pop(); }
      else { const m = el; m.style.transition = `transform ${ms('base')}ms ${cb(motion().enter)}`; layer.style.transition = `background-color ${ms('base')}ms ${cb(motion().enter)}`; paint(0); setTimeout(() => { m.style.transition = ''; layer.style.transition = ''; }, ms('base')); } };
    layer.addEventListener('touchstart', start, { passive: true }); layer.addEventListener('touchmove', move, { passive: false });
    layer.addEventListener('touchend', end); layer.addEventListener('touchcancel', end);
    const hide = () => { if (live && y0 != null) end({ type: 'touchcancel', timeStamp: performance.now(), touches: [] }); };
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', hide); addEventListener('blur', hide);
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', hide); removeEventListener('blur', hide); layer.removeEventListener('touchstart', start); layer.removeEventListener('touchmove', move); layer.removeEventListener('touchend', end); layer.removeEventListener('touchcancel', end); };
  }, []);
  // Kyle (Dec 22): Up/Down slide the cards to their new places on one curve. The passed card goes behind this one
  // (clipped wherever it overlaps it, corners included, so nothing shows through) and comes out on the other side;
  // the far cards slide out and in. Tapping again mid-slide starts from where the cards are, so it chains.
  useLayoutEffect(() => {
    if (!CARDFLIP.r || performance.now() - CARDFLIP.t > 400) return;
    const from = CARDFLIP.r; CARDFLIP.r = null; cancelAnimationFrame(CARDFLIP.raf);
    if (reduceMotion()) return;
    const mainEl = units.current[id]; if (!mainEl) return;
    const mv = [];
    for (const pid of Object.keys(units.current)) {
      const el = units.current[pid]; if (!el || !el.isConnected || el === mainEl || from[pid] == null) continue;
      el.style.transform = ''; const dy = from[pid] - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) mv.push({ el, dy });
    }
    if (!mv.length) return;
    mainEl.style.zIndex = 3; mv.forEach(m => { m.el.style.zIndex = 1; });
    const D = ms('slow'), t0 = performance.now(), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const frame = now => {
      const k = Math.min(1, (now - t0) / D), e = 1 - ease(k), mr = mainEl.getBoundingClientRect();
      for (const m of mv) {
        const y = m.dy * e; m.el.style.transform = y ? `translateY(${y.toFixed(2)}px)` : '';
        // hide whatever part sits over the featured card (its rounded corners too)
        const r = m.el.getBoundingClientRect(), a = Math.max(r.top, mr.top), b = Math.min(r.bottom, mr.bottom);
        if (b <= a || k >= 1) { m.el.style.clipPath = ''; continue; }
        const cutTop = a - r.top, cutBot = r.bottom - b;
        m.el.style.clipPath = cutTop < 1 ? `inset(${(b - r.top).toFixed(1)}px 0 0 0)` : cutBot < 1 ? `inset(0 0 ${(r.bottom - a).toFixed(1)}px 0)` : 'inset(50% 0 50% 0)';
      }
      if (k < 1) CARDFLIP.raf = requestAnimationFrame(frame);
      else { mainEl.style.zIndex = ''; mv.forEach(m => { m.el.style.zIndex = ''; m.el.style.clipPath = ''; m.el.style.transform = ''; }); }
    };
    CARDFLIP.raf = requestAnimationFrame(frame);
  }, [at, order && order.join()]);
  const nav = !!order && order.length > 1;
  const hintOk = hint && opened && nav && at >= 0 && !full && !document.querySelector('.wiz,.onb');
  useEffect(() => { if (!hintOk || hintIn) return; const t = setTimeout(() => setHintIn(true), 500); return () => clearTimeout(t); }, [hintOk]);
  const unit = (pid, i) => {
    const role = at < 0 || i === at ? 'main' : i < at ? 'above' : 'below', q = BY_ID[pid];
    return html`<div class=${cx('screen pcard cu', role, opened && 'settled', role === 'main' && !full && order && at < order.length - 1 && 'pk-down', !full && order && i < order.length - 1 && 'nl', Math.abs(i - at) > 1 && 'far')} key=${'cu-' + pid} data-pid=${pid} style=${markShades(S.teamColor(q.team))}
      ref=${el => { if (el) units.current[pid] = el; }} aria-hidden=${role !== 'main'} role=${role === 'main' ? null : 'button'} aria-label=${role === 'main' ? null : `Show ${nm(q)}`}
      onPointerDown=${role === 'main' ? null : e => grab(e, i)}>
      <${CardFace} s=${s} set=${set} ui=${ui} id=${pid} main=${role === 'main'} nav=${nav || full} full=${full} one=${oneV} onFull=${toggleFull} hint=${role === 'main' && hint && (hintOk || hintIn) ? { in: hintIn && hintOk, done: hintDone, step: cstep, next: () => setCstep(1) } : null} />
    </div>`;
  };
  return at < 0 ? unit(id, -1) : html`${idxs.map(i => unit(order[i], i))}`;
}
