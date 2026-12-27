// The Find tab: search, stat lines and its columns.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { TEAM_NAME, SPORTS, PLAYERS, BY_ID, TRENDING } from '../data.js';
import { ms, Presence } from '../motion.js';
import { AdRow } from '../ads.js';
import { nm, cx, statLabel, VLABEL, useAdp, adpGap, Thumb, Meta, Marks, Sheet, Header, IconBtn, TextBtn, useSide } from './shared.js';
import { pairUp, applyV, ColHead, useRowWindow, PlayerRow, rowActions, statKeys } from './table.js';
import { SlIcon } from './filters.js';
import { FilterChips } from '../moments.js';
import { useSlideSelect } from './slidesel.js';
import * as S from '../store.js';

// Kyle (Dec 21): Find's stat columns are yours to pick (tap a column name). Up to 3; s.findCols[g] keeps the order you tapped them.
const FIND_MAX = 3;   // a 4th column cuts names short (Kyle: full names on one line)
const FIND_KEYS = (s, g) => { const all = SPORTS.baseball.groups[g].stats.map(x => x[1]), mine = ((s.findCols || {})[g] || []).filter(k => all.includes(k));
  return mine.length ? mine : SPORTS.baseball.groups[g].compare.slice(1, 4); };
export function FindColsSheet({ s, set, group: g0, onClose }) {
  const [g, setG] = useState(g0);
  const cur = FIND_KEYS(s, g);
  const tog = k => set(S.update(s, x => { const c = FIND_KEYS(s, g); x.findCols = { ...(x.findCols || {}),
    [g]: c.includes(k) ? (c.length > 1 ? c.filter(y => y !== k) : c) : [k, ...c].slice(0, FIND_MAX) }; }));   // Kyle (Dec 21): the stat you just picked becomes the first column
  return html`<${Sheet} title="Find columns" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Stat columns</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="onestat">
      <div class="seg fcseg">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => setG(x)}>${x === 'hitters' ? 'Hitters' : 'Pitchers'}</button>`)}</div>
      <p class="hint left">Up to ${FIND_MAX}. The stat you pick goes first.</p>
      <div class="ochips">${statKeys(s, g).map(k => { const i = cur.indexOf(k); return html`<button class=${cx('fp', 'och', i >= 0 && 'on')} aria-pressed=${i >= 0} onClick=${() => tog(k)}>${i >= 0 ? html`<i class="ocn">${i + 1}</i>` : ''}${statLabel(g, k)}</button>`; })}</div>
      ${(s.findCols || {})[g] && html`<button class="tbtn fcreset" onClick=${() => set(S.update(s, x => { x.findCols = { ...(x.findCols || {}) }; delete x.findCols[g]; }))}>Reset to default</button>`}
    </div>`}
  </${Sheet}>`;
}
export function Find({ s, set, ui }) {
  const side = useSide();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  // Kyle (Dec 21): Select mode for adding many players at once (Select all, then Add N to a list / a new list).
  const [picking, setPicking] = useState(false);
  // Kyle (Dec 21): one search icon opposite the title opens a full search panel; recent searches live in there.
  // The panel stays mounted off to the right so the field can take focus inside the tap (iOS only raises the keyboard then).
  const [srch, setSrch] = useState(false);
  const qRef = useRef(null), tblRef = useRef(null), win = useRowWindow(tblRef);
  const openS = () => { setSrch(true); document.querySelector('.app')?.classList.add('srchup'); const el = qRef.current; if (el) { el.closest('.fspanel').inert = false; el.focus({ preventScroll: true }); } };
  const closeS = () => { setSrch(false); setTimeout(() => document.querySelector('.app')?.classList.remove('srchup'), ms('slow')); qRef.current && qRef.current.blur(); setTimeout(() => setQ(''), ms('slow')); };
  useEffect(() => { if (srch) document.querySelector('.app')?.classList.add('srchup'); });   // keep the takeover class through App re-renders
  useEffect(() => () => document.querySelector('.app')?.classList.remove('srchup'), []);
  const tog = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  useSlideSelect(tblRef, { on: picking, rowSel: '.prow[data-pid]', idOf: r => r.dataset.pid, getSel: () => sel, setSel });   // Kyle (Dec 24): slide on the circles
  const lines = s.filters.ranges || [];
  const matches = !q && lines.length ? S.applyFilters(s, S.boardIds(s, 'overall')) : null;   // Kyle (Dec 21): a stat line lists every player who fits, in your rank order
  const res = q ? PLAYERS.map(p => p.id).filter(id => { const p = BY_ID[id]; return (nm(p) + ' ' + p.team + ' ' + (TEAM_NAME[p.team] || '') + ' ' + p.pos.join(' ')).toLowerCase().includes(q.trim().toLowerCase()); }) : [];   // full team name too, so "pirates" works. Kyle (Dec 23): a search looks through every player; the filters don't narrow it
  // Kyle (Dec 21): Find's stats scroll sideways like Rankings. A stat line's own stats lead, then your Find columns
  // (menu in the header opens FindColsSheet), then every other stat to scroll to.
  // Kyle (Dec 22): with no stat line on, Find leads with ADP info: the market's ADP and how far your rank sits from it
  // (+ = you have him higher than the market). A stat line keeps its own stats first, as before.
  const adp = useAdp(s), adpLead = !lines.length && adp.meta.id !== 'off';
  VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  const colsOf = ids => {
    const gs = ['hitters', 'pitchers'].filter(g => ids.some(id => BY_ID[id].group === g));
    const keysOf = g => { const mine = lines.filter(r => r.group === g).map(r => r.key);   // Kyle (Dec 21): the stats you picked in a stat line come first, in your order
      return [...new Set([...mine, ...FIND_KEYS(s, g), ...statKeys(s, g)])]; };
    const c = { group: gs.length === 1 ? gs[0] : null, mixed: gs.length > 1, sections: [...(adpLead ? [{ group: 'all', keys: ['adp', 'adpd'] }] : []), ...(gs.length ? gs : ['hitters']).map(g => ({ group: g, keys: keysOf(g) }))] };
    if (adpLead) { c.vk = {}; ids.forEach(id => { const o = adp.rows[id], r = S.overallRank(s, id); c.vk[id] = { adp: o ? o.overall : null, adpd: r ? adpGap(o, r) : null }; }); }
    if (side && c.mixed) { c.pk = { hitters: keysOf('hitters'), pitchers: keysOf('pitchers') }; pairUp(c); }   // sideways both kinds share one strip, so their columns line up
    return c;
  };
  const block = (title, ids, extra) => {
    const c = picking ? null : colsOf(ids), allOn = ids.length > 0 && ids.every(id => sel.includes(id));
    const right = picking && ids.length > 0 && html`<button class="tbtn fsall" onClick=${() => setSel(x => allOn ? x.filter(id => !ids.includes(id)) : [...new Set([...x, ...ids])])}>${allOn ? 'Deselect all' : 'Select all'}</button>`;
    return html`<${ColHead} s=${s} c=${c} label=${title} right=${right} onCols=${() => ui.sheet({ type: 'findcols', group: (c && c.group) || 'hitters' })} />
      ${ids.map((id, i) => [html`<${PlayerRow} key=${id} lazy=${i} win=${win} s=${s} id=${id} rank=${S.overallRank(s, id) || '–'} c=${c}
        onOpen=${x => picking ? tog(x) : ui.push({ type: 'player', id: x, seq: ids })} actions=${picking ? null : rowActions(s, set, ui)}
        trailing=${picking && html`<span class="selc" aria-hidden="true"><${Icon} n=${sel.includes(id) ? 'selected' : 'ring'} s=${32} /></span>`} />`,
        extra && extra(i)])}`;
  };
  const exitPick = () => { setPicking(false); setSel([]); };
  useEffect(() => { const t = document.querySelector('.findt'); if (t) applyV(t, 0); }, [picking]);   // rows show circles in Select mode: open the name column back up
  const showing = matches;
  // Kyle (Dec 21): search rows are just rank, photo and name/team/position. Tap opens the card; the X takes the row away
  // (from Recent for good, from Results until the search changes).
  const [gone, setGone] = useState([]);
  useEffect(() => setGone([]), [q]);
  const shown = res.filter(id => !gone.includes(id));
  const sList = (title, ids, onX) => html`<div class="sshead">${title}</div>
    <div class="slist">${ids.map(id => { const p = BY_ID[id]; return html`<div class="fsrow" key=${id} role="button" tabindex="0" onClick=${e => { if (e.target.closest('.srx')) return; ui.push({ type: 'player', id, seq: ids }); }}>
      <span class="srk">${S.overallRank(s, id) || '–'}</span><${Thumb} p=${p} size=${52} />
      <span class="who"><b>${nm(p)}<${Marks} s=${s} id=${id} /></b><${Meta} p=${p} /></span>
      <button class="srx" aria-label=${`Remove ${nm(p)}`} onClick=${e => { e.stopPropagation(); onX(id); }}><${Icon} n="close" s=${24} /></button></div>`; })}</div>`;
  return html`<div class="screen">
    <${Header} title="Find" right=${html`<${TextBtn} onClick=${() => picking ? exitPick() : setPicking(true)}>${picking ? 'Done' : 'Select'}</${TextBtn}>`} />
    <div class=${cx('scroll body rtable findt', picking && 'editing')} ref=${tblRef}>
      ${/* Kyle (Dec 23, "still not a fan of this top section"): with a stat line on, it is the same navy chip bar as Rankings and Lists. */ ''}
      ${matches ? html`<div class="chipbar findbar">
          <button class="chipx" aria-label="Clear stat line" onClick=${() => set(S.update(s, x => { x.filters.ranges = []; }))}><${Icon} n="x" s=${20} /></button>
          <${FilterChips} chips=${S.activeFilterChips(s.filters).filter(c => c[0] === 'range')} onDrop=${(k, n) => set(S.dropFilter(s, k, n))} />
          <button class="chip fedit" onClick=${() => ui.sheet({ type: 'filter', from: 'find' })}>Edit</button></div>`
        : html`<div class="slbar"><button class="slstart" onClick=${() => ui.sheet({ type: 'filter', from: 'find' })}><${SlIcon} /><span><b>Find a player with…</b><small>.300+ AVG and 20+ SB</small></span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`}
      ${showing ? html`${block(`Matches (${matches.length})`, showing)}
          ${!showing.length && (() => { const n = S.applyFilters({ ...s, filters: { ...S.initialState().filters, ranges: lines } }, S.boardIds(s, 'overall')).length;
            return n ? html`<div class="empty"><p>${n} ${n === 1 ? 'player fits' : 'players fit'} this stat line, but your other filters (position, age, league…) hide them.</p>
                <button class="ghost" onClick=${() => set(S.update(s, x => { x.filters = { ...S.initialState().filters, ranges: x.filters.ranges }; }))}>Clear other filters</button></div>`
              : html`<div class="empty"><p>Nobody fits that stat line. Loosen one of the numbers.</p></div>`; })()}`
        : block('Trending', TRENDING, i => i === 2 && html`<${AdRow} key="ad" show=${!!s.ads} ui=${ui} seed=${1} size="s" />`)}
      <div class="fabspace"></div>
    </div>
    ${/* Kyle (Dec 25): search moves from the header to a round button, bottom right, like the + on the other tabs. */ ''}
    <${Presence} show=${!picking && !srch} render=${m => html`<button class=${cx('fab', m)} aria-label="Search players" onClick=${openS}><${Icon} n="search" s=${32} /></button>`} />
    <div class=${cx('fspanel', srch && 'on')} aria-hidden=${!srch} inert=${!srch}>
      <div class="fsbar"><label class="search"><${Icon} n="search" s=${24} /><input id="findSearch" ref=${qRef} value=${q} onInput=${e => setQ(e.target.value)} placeholder="Player, team or position" aria-label="Search players" enterkeyhint="search" autocomplete="off" />
        ${q && html`<button class="ibtn sm" aria-label="Clear search" onClick=${() => { setQ(''); qRef.current && qRef.current.focus(); }}><${Icon} n="x" s=${24} /></button>`}</label>
        <button class="tbtn" onClick=${closeS}>Cancel</button></div>
      <div class="scroll body fsres">
        ${srch && (q ? html`${sList(`Results (${shown.length})`, shown, id => setGone(g => [...g, id]))}${!shown.length && html`<div class="empty"><p>No players match “${q}”.</p></div>`}`
          : s.recent.length ? html`${sList('Recent', s.recent.slice(0, 5), id => set(S.update(s, x => { x.recent = x.recent.filter(r => r !== id); })))}
              <div class="frclear"><button class="tbtn" onClick=${() => set(S.update(s, x => { x.recent = []; }))}>Clear recent</button></div>`
          : html`<div class="empty"><p>Search by name, team or position. Players you open show up here.</p></div>`)}
      </div>
    </div>
    ${picking && html`<div class="selbar fsel"><span class="fscount">${sel.length} selected</span>
      <button class="primary" disabled=${!sel.length} onClick=${() => ui.sheet({ type: 'addto', ids: sel })}>Add ${sel.length || ''} to a list</button></div>`}
  </div>`;
}
