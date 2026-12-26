// The Filter sheet (also Find’s stat lines) and the Categories sheet.
import { html, useState, useLayoutEffect } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { SPORTS, PLAYERS } from '../data.js';
import { ms, motion, cb } from '../motion.js';
import { adpMeta } from '../sources/adp.js';
import { cx, statLabel, Sheet, reduceMotion } from './shared.js';
import { useReorder } from './gestures.js';
import { statKeys } from './table.js';
import * as S from '../store.js';

// Kyle (Dec 19): Filter sheet = Figma "Filter - Night" (1363:85246) and its Open=True variants. Each row is a block
// that expands in place (one at a time): a segmented control on top, then a grid of choices on a darker panel.
const STAT_NAME = { avg: 'Batting Average', obp: 'On-Base %', slg: 'Slugging %', ops: 'OPS', r: 'Runs', hr: 'Home Runs', rbi: 'RBI', sb: 'Stolen Bases',
  nsb: 'Net Steals', h: 'Hits', pa: 'Plate Appearances', bb: 'Walks', so: 'Strikeouts', tb: 'Total Bases', xbh: 'Extra-Base Hits', b2: 'Doubles', b3: 'Triples',
  wrc: 'wRC+', g: 'Games', age: 'Age', era: 'ERA', whip: 'WHIP', k: 'Strikeouts', w: 'Wins', l: 'Losses', ip: 'Innings', qs: 'Quality Starts', sv: 'Saves',
  hld: 'Holds', svh: 'Saves + Holds', k9: 'K/9', bb9: 'BB/9', kbb: 'K/BB', gs: 'Games Started', hra: 'HR Allowed' };
const statRangeOf = (group, key) => {
  const vals = PLAYERS.filter(p => p.group === group).map(p => p.s[key]).filter(v => v != null && !isNaN(parseFloat(v)));
  const nums = vals.map(parseFloat), dec = Math.max(0, ...vals.map(v => (String(v).split('.')[1] || '').length));
  const lo = Math.min(...nums), hi = Math.max(...nums);
  return { lo, hi, dec: Math.min(dec, 3), step: dec ? Math.pow(10, -Math.min(dec, 3)) : 1 };
};
function FSeg({ opts, val, onPick }) {
  return html`<div class="fseg" style=${`--n:${opts.length};--at:${Math.max(0, opts.findIndex(o => o[0] === val))}`}><i class="fsegbg"></i>
    ${opts.map(([v, l]) => html`<button type="button" class=${cx(v === val && 'on')} aria-pressed=${v === val} onClick=${() => onPick(v)}>${l}</button>`)}</div>`;
}
function DualRange({ lo, hi, step, a, b, onChange }) {
  const pct = v => hi > lo ? (v - lo) / (hi - lo) * 100 : 0;
  return html`<div class="drange" style=${`--a:${pct(a)}%;--b:${pct(b)}%`}><i class="drtrack"></i><i class="drfill"></i>
    <input type="range" min=${lo} max=${hi} step=${step} value=${a} aria-label="Minimum" onInput=${e => onChange(Math.min(+e.target.value, b), b)} />
    <input type="range" min=${lo} max=${hi} step=${step} value=${b} aria-label="Maximum" onInput=${e => onChange(a, Math.max(+e.target.value, a))} /></div>`;
}
// Kyle (Dec 19): share stays on custom lists only; the built-in lists and Rankings have none.
export const BUILTIN_LISTS = new Set(S.initialState().lists.map(l => l.id));
function FBlock({ k, label, value, isSet, open, onTog, children }) {
  return html`<div class=${cx('fblk', open === k && 'open', isSet && 'set')}>
    <button type="button" class="fhd" aria-expanded=${open === k} onClick=${() => onTog(k)}><span>${label}</span><em class="fval">${value}</em><${Icon} n="chevd" s=${24} /></button>
    <div class="fbody" inert=${open !== k}><div class="fin">${children}</div></div></div>`;
}
// Kyle (Dec 22): Find's sliders icon is alive: three tracks whose knobs slide (y = knob centre in the 32 grid).
const SL_HOME = [10, 16, 22];
export const SlIcon = ({ k = SL_HOME, cls }) => html`<svg class=${cx('ic slic', cls)} width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
  ${[8, 16, 24].map((x, i) => html`<g key=${i}><path d=${`M${x} 6V26`} stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    <rect x=${x - 4} y="-2" width="8" height="4" rx="1" fill="currentColor" style=${`transform:translateY(${k[i]}px)`} /></g>`)}</svg>`;
// knobs follow the first three ranges (low end up the track = higher value); with no ranges they spread when opened
const slKnobs = ranges => [0, 1, 2].map(i => { const r = ranges[i]; if (!r) return [20, 9, 15][i];
  const R = statRangeOf(r.group, r.key), lo = R.lo, hi = R.hi, v = (r.min + r.max) / 2, t = hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : .5;
  return Math.round(24 - t * 16); });
function FSlider({ r, onSet, onDrop }) {
  const R = statRangeOf(r.group, r.key);
  return html`<div class="fslide"><div class="fsl-top"><b>${STAT_NAME[r.key] || statLabel(r.group, r.key)}</b>
      <button type="button" class="fsl-x" onClick=${() => onDrop(r)}>Remove</button></div>
    <div class="fsl-vals"><span>${S.fmtStat(r.min, R.dec)}</span><span>${S.fmtStat(r.max, R.dec)}</span></div>
    <${DualRange} lo=${R.lo} hi=${R.hi} step=${R.step} a=${r.min} b=${r.max} onChange=${(a, b) => onSet(r, a, b)} /></div>`;
}
// Kyle (Dec 21): Find leads with stat lines ("a guy that hits .300 and steals 20+"). Each chip sets one range:
// 'min' = at least the value, 'max' = at most (ERA, WHIP). Hitting and pitching lines don't mix.
const STAT_LINES = [
  ['hitters', 'avg', 'min', 0.3, '.300+ AVG'], ['hitters', 'sb', 'min', 20, '20+ SB'], ['hitters', 'hr', 'min', 30, '30+ HR'],
  ['hitters', 'r', 'min', 90, '90+ Runs'], ['hitters', 'rbi', 'min', 90, '90+ RBI'], ['hitters', 'ops', 'min', 0.85, '.850+ OPS'],
  ['pitchers', 'era', 'max', 3, 'ERA under 3.00'], ['pitchers', 'whip', 'max', 1.1, 'WHIP under 1.10'], ['pitchers', 'k', 'min', 180, '180+ K'],
  ['pitchers', 'w', 'min', 12, '12+ Wins'], ['pitchers', 'sv', 'min', 20, '20+ Saves'], ['pitchers', 'k9', 'min', 10, '10+ K/9']
];
export function FilterSheet({ s, set, ui, onClose, find }) {
  const f = s.filters;
  const put = (k, v) => set(S.update(s, x => { x.filters[k] = v; }));
  const [open, setOpen] = useState(null);
  const tog = k => setOpen(o => o === k ? null : k);
  const pl = S.posList(f), grp = f.grp || 'all';
  const ranges = f.ranges || [];
  const [slOn, setSlOn] = useState(!find || reduceMotion());
  // Kyle (Dec 22): opened from Find's dark "Find a player who…" button, the sheet grows out of the button (clip), and the
  // button's icon and title travel to their places in the header; closing is the exact reverse back into the button.
  useLayoutEffect(() => {
    if (!find || reduceMotion()) return;
    const sh = document.querySelector('.sheet.fsfull'), bar = () => document.querySelector('.findt .slbar');
    if (!sh || !bar()) return;
    const D = ms('base'), E = cb(motion().move);
    const parts = () => { const btn = bar().querySelector('.slstart') || bar(), b = btn.getBoundingClientRect(), a = sh.getBoundingClientRect();
      return { clip: `inset(${b.top - a.top}px ${a.right - b.right}px ${a.bottom - b.bottom}px ${b.left - a.left}px round 12px)`,
        pairs: [[btn.querySelector('.slic'), sh.querySelector('.slhead .slic')], [btn.querySelector('b'), sh.querySelector('.slhead h3')]] }; };
    const fly = (src, dst) => { const r1 = src.getBoundingClientRect(), r2 = dst.getBoundingClientRect(), k = r1.height / r2.height;
      return `translate(${r1.left - r2.left}px,${r1.top - r2.top}px) scale(${k})`; };
    const run = back => { const { clip, pairs } = parts(), o = { duration: D, easing: E, fill: back ? 'forwards' : 'backwards' };
      const f = [{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }];
      sh.animate(back ? f.reverse() : f, o);
      pairs.forEach(([src, dst]) => { if (!src || !dst) return; dst.style.transformOrigin = '0 0';
        const k = [{ transform: fly(src, dst) }, { transform: 'none' }]; dst.animate(back ? k.reverse() : k, o); }); };
    sh.style.animation = 'none'; run(false); requestAnimationFrame(() => setSlOn(true));
    const mo = new MutationObserver(() => { if (!sh.classList.contains('out') || sh.dataset.back) return; sh.dataset.back = 1;
      const B = bar(); if (!B || !B.getBoundingClientRect().height || sh.style.transform) { sh.style.animation = ''; return; }   // dragged down or no button: plain slide
      sh.querySelectorAll('.slhead .slic rect').forEach((r, i) => { r.style.transform = `translateY(${SL_HOME[i]}px)`; }); run(true); });
    mo.observe(sh, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  const [pickG, setPickG] = useState('hitters');
  const [editKey, setEditKey] = useState(null);           // the range being set inside the Stat Range block
  // Age: All / Under / Over / Between over a grid of ages 18-45
  const ag = typeof f.age === 'object' && f.age ? f.age : { m: 'all' };
  const ages = Array.from({ length: 28 }, (_, i) => 18 + i);
  const ageTap = n => {
    if (ag.m === 'all') return put('age', { m: 'under', a: n });
    if (ag.m !== 'between') return put('age', { m: ag.m, a: ag.a === n ? null : n });
    if (ag.a == null || (ag.b != null && ag.b !== ag.a)) return put('age', { m: 'between', a: n, b: n });
    put('age', { m: 'between', a: Math.min(ag.a, n), b: Math.max(ag.a, n) });
  };
  const ageCell = n => {
    if (ag.a == null || ag.m === 'all') return '';
    const [lo, hi] = ag.m === 'under' ? [ages[0], ag.a] : ag.m === 'over' ? [ag.a, ages[ages.length - 1]] : [ag.a, ag.b ?? ag.a];
    if (n < lo || n > hi) return '';
    if (lo === hi) return 'sel';
    return n === lo ? 'sel l' : n === hi ? 'sel r' : 'sel c';
  };
  // Position: All / Hitters / Pitchers, then any positions (several at once)
  const posAll = grp === 'pitchers' ? ['SP', 'RP'] : grp === 'hitters' ? ['C', '1B', '2B', 'SS', '3B', 'OF', 'DH'] : ['C', '1B', '2B', 'SS', '3B', 'OF', 'DH', 'SP', 'RP'];
  const togPos = x => { const n = pl.includes(x) ? pl.filter(y => y !== x) : [...pl, x]; put('pos', n.length ? n : 'all'); };
  const setGrp = g => set(S.update(s, x => { x.filters.grp = g; const keep = S.posList(x.filters).filter(p => g === 'all' || SPORTS.baseball.groups[g].positions.includes(p)); x.filters.pos = keep.length ? keep : 'all'; }));
  // Stat ranges
  const putRange = (group, key, min, max, dec) => set(S.update(s, x => {
    const rs = (x.filters.ranges || []).filter(r => !(r.group === group && r.key === key));
    rs.push({ group, key, min, max, dec, label: statLabel(group, key) }); x.filters.ranges = rs; }));
  const dropRange = (group, key) => set(S.update(s, x => { x.filters.ranges = (x.filters.ranges || []).filter(r => !(r.group === group && r.key === key)); }));
  const pickStat = key => { const R = statRangeOf(pickG, key); if (!ranges.some(r => r.group === pickG && r.key === key)) putRange(pickG, key, R.lo, R.hi, R.dec); setEditKey(pickG + ':' + key);
    setTimeout(() => { const el = document.querySelector('.fblk.open .fslide'); el && el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60); };
  const onSet = (r, a, b) => putRange(r.group, r.key, a, b, r.dec), onDrop = r => { dropRange(r.group, r.key); setEditKey(null); };
  const lineOn = ([g, k, way, v]) => ranges.some(r => r.group === g && r.key === k && (way === 'min' ? Math.abs(r.min - v) < 1e-9 : Math.abs(r.max - v) < 1e-9));
  const togLine = L => { const [g, k, way, v] = L, R = statRangeOf(g, k);
    if (lineOn(L)) return dropRange(g, k);
    set(S.update(s, x => { const rs = (x.filters.ranges || []).filter(r => r.group === g && r.key !== k);   // a pitching line clears hitting ranges, and back
      rs.push({ group: g, key: k, min: way === 'min' ? v : R.lo, max: way === 'max' ? v : R.hi, dec: R.dec, label: statLabel(g, k) }); x.filters.ranges = rs;
      // Kyle (Dec 21): a hitting line can't be hidden by a pitchers-only group or a pitcher position left on from Rankings (and back)
      if (x.filters.grp && x.filters.grp !== 'all' && x.filters.grp !== g) x.filters.grp = 'all';
      const keep = S.posList(x.filters).filter(q => (['SP', 'RP', 'P'].includes(q)) === (g === 'pitchers'));
      if (keep.length !== S.posList(x.filters).length) x.filters.pos = keep.length ? keep : 'all'; })); };
  const nMatch = S.applyFilters(s, S.boardIds(s, 'overall')).length;
  // Kyle (Dec 21): "it seems like there are no players". When the stat line alone finds players but the other filters
  // (age, position, league, bats, throws, keepers) hide them all, say so and offer to clear those.
  const nLine = find && !nMatch && ranges.length ? S.applyFilters({ ...s, filters: { ...S.initialState().filters, ranges } }, S.boardIds(s, 'overall')).length : 0;
  const clearOthers = () => set(S.update(s, x => { x.filters = { ...S.initialState().filters, ranges: x.filters.ranges }; }));
  const seg3 = (k, opts) => html`<${FSeg} opts=${opts} val=${f[k]} onPick=${v => put(k, v)} />`;
  const ageVal = S.ageLabel(f.age) || 'All Ages';
  const posVal = pl.length ? pl.join(', ') : grp === 'hitters' ? 'Hitters' : grp === 'pitchers' ? 'Pitchers' : 'All Positions';
  const anySet = S.activeFilterChips(f).length > 0;
  const lead = s.highlight !== false, photoV = s.rowView === 'photo';
  const editing = editKey && ranges.find(r => r.group + ':' + r.key === editKey);
  const lineBlock = html`<div class="sline">
        <div class="slhead"><${SlIcon} k=${slOn ? slKnobs(ranges) : SL_HOME} /><h3>Find a player with…</h3></div>
        <div class="slchips">${STAT_LINES.map(L => html`<button type="button" class=${cx('slchip', L[0] === 'pitchers' && 'pit', lineOn(L) && 'on')} aria-pressed=${lineOn(L)} onClick=${() => togLine(L)}>${L[4]}</button>`)}</div></div>`;
  const rangeRows = html`${ranges.map(r => html`<${FBlock} key=${r.group + r.key} open=${open} onTog=${tog} k=${'r:' + r.group + ':' + r.key} label=${STAT_NAME[r.key] || statLabel(r.group, r.key)} value=${`${S.fmtStat(r.min, r.dec)} to ${S.fmtStat(r.max, r.dec)}`} isSet=${true}>
        <${FSlider} r=${r} onSet=${onSet} onDrop=${onDrop} /><//>`)}
      <${FBlock} open=${open} onTog=${tog} k="stat" label=${find ? 'Any other stat' : 'Stat Range'} value=${find ? 'Add' : ranges.length ? `${ranges.length} set` : 'Select'} isSet=${false}>
        <${FSeg} opts=${[['hitters', 'Hitting'], ['pitchers', 'Pitching']]} val=${pickG} onPick=${g => { setPickG(g); setEditKey(null); }} />
        <div class="fgrid c5">${SPORTS.baseball.groups[pickG].stats.map(([l, k]) => html`<button type="button" class=${cx('fcell txt', ranges.some(r => r.group === pickG && r.key === k) && 'sel', editKey === pickG + ':' + k && 'cur')} onClick=${() => pickStat(k)}>${l}</button>`)}</div>
        ${editing && html`<${FSlider} r=${editing} onSet=${onSet} onDrop=${onDrop} />`}<//>`;
  return html`<${Sheet} dark full cls=${find && 'fsfull'} title="Filter" onClose=${onClose}>${close => html`
    <div class="ftop"><button class=${cx('clearall', !anySet && 'off')} disabled=${!anySet} onClick=${() => { setEditKey(null); set(S.update(s, x => { x.filters = S.initialState().filters; })); }}>Clear all</button></div>
    <div class="frows">
      ${find && html`${lineBlock}${rangeRows}<h3 class="fsect">More filters</h3>`}
      ${/* Kyle (Dec 20): the four show/hide switches became four square tiles side by side.
         Kyle (Dec 23): "I miss having a toggle, it's more of a show and hide": each tile shows a small switch, not On/Off. */ ''}
      ${/* Kyle (Dec 26, "Dig it"): three row views, picked at the top of Filter; replaces the Leaders switch tile. Clear all leaves it.
         Standard = 2 stats, initial + last name, photo; Stats = 3 stats, full names; Leaders = one stat, big photo. */ ''}
      ${!find && html`<div class="seg dark frows3">${[['stats', 'Standard'], ['full', 'Stats'], ['photo', 'Leaders']].map(([v, l]) => { const on = (s.rowView === 'full' || s.rowView === 'photo' ? s.rowView : 'stats') === v;
        return html`<button type="button" class=${cx(on && 'on')} aria-pressed=${on} aria-label=${l + ' view'} onClick=${() => set(S.update(s, x => { x.rowView = v; }))}>${l}</button>`; })}</div>`}
      <div class="ftiles">${[
        ['Keepers', 'lock', !!f.keepers, () => put('keepers', !f.keepers), 'Show keepers'],
        ['ADP', 'list', !!s.adpCol, () => { set(S.update(s, x => { x.adpCol = !s.adpCol; })); if (!s.adpCol && adpMeta(s.adpSource).sample) ui.toast('ADP column on. Sample numbers for now, not real drafts.'); }, 'Show ADP column']
      ].map(([l, ic, on, fn, al]) => html`<button type="button" role="switch" aria-checked=${on} aria-label=${al} class=${cx('ftile', on && 'on')} onClick=${fn}>
        ${ic === 'star' ? html`<i class="fhl" aria-hidden="true">42</i>` : html`<${Icon} n=${ic} s=${24} />`}<b>${l}</b><span class=${cx('switch', 'ftsw', on && 'on')} aria-hidden="true"><i></i></span></button>`)}</div>
      <${FBlock} open=${open} onTog=${tog} k="age" label="Age" value=${ageVal} isSet=${!!S.ageLabel(f.age)}>
        <${FSeg} opts=${[['all', 'All'], ['under', 'Under'], ['over', 'Over'], ['between', 'Between']]} val=${ag.m}
          onPick=${m => put('age', m === 'all' ? 'all' : { m, a: ag.a ?? null, b: m === 'between' ? (ag.b ?? ag.a ?? null) : undefined })} />
        <div class="fgrid c7">${ages.map(n => html`<button type="button" class=${cx('fcell', ageCell(n))} onClick=${() => ageTap(n)}>${n}</button>`)}</div><//>
      <${FBlock} open=${open} onTog=${tog} k="pos" label="Position" value=${posVal} isSet=${pl.length > 0 || grp !== 'all'}>
        <${FSeg} opts=${[['all', 'All'], ['hitters', 'Hitters'], ['pitchers', 'Pitchers']]} val=${grp} onPick=${setGrp} />
        <div class="fgrid c5">${posAll.map(x => html`<button type="button" class=${cx('fcell', pl.includes(x) && 'sel')} aria-pressed=${pl.includes(x)} onClick=${() => togPos(x)}>${x}</button>`)}</div><//>
      <${FBlock} open=${open} onTog=${tog} k="league" label="League" value=${{ all: 'All MLB', AL: 'American', NL: 'National' }[f.league]} isSet=${f.league !== 'all'}>
        ${seg3('league', [['all', 'All'], ['AL', 'American'], ['NL', 'National']])}<//>
      <${FBlock} open=${open} onTog=${tog} k="bats" label="Bats" value=${{ all: 'All', L: 'Left', R: 'Right', S: 'Switch' }[f.bats]} isSet=${f.bats !== 'all'}>
        ${seg3('bats', [['all', 'All'], ['L', 'Left'], ['R', 'Right'], ['S', 'Switch']])}<//>
      <${FBlock} open=${open} onTog=${tog} k="throws" label="Throws" value=${{ all: 'All', L: 'Left', R: 'Right' }[f.throws]} isSet=${f.throws !== 'all'}>
        ${seg3('throws', [['all', 'All'], ['L', 'Left'], ['R', 'Right']])}<//>
      ${!find && rangeRows}
    </div>
    ${find ? html`<div class="fshow">${nLine > 0 && html`<p class="fshint">${nLine} ${nLine === 1 ? 'player fits' : 'players fit'} this stat line, but your other filters hide them.</p>`}
      ${nLine > 0 ? html`<button class="primary" onClick=${clearOthers}>Clear other filters</button>`
        : html`<button class="primary" onClick=${close}>${nMatch ? `Show ${nMatch} ${nMatch === 1 ? 'player' : 'players'}` : 'No players match yet'}</button>`}</div>`
      : html`<button class="xround dark" aria-label="Close" onClick=${close}><${Icon} n="close" s=${32} /></button>`}`}
  </${Sheet}>`;
}

export function ColsSheet({ s, set, group: g0, rank, onClose }) {
  // Kyle (Dec 24, "an option in the category icon"): which rank number the list shows. Same setting the column header
  // tap cycles, so the two always agree. Lists: List / Overall / Position. Rankings: the choices its header has.
  const pros = s.board === 'prospects';
  const rankOpts = rank === 'list' ? [['list', 'List'], ['overall', 'Overall'], ['pos', 'Position']]
    : rank === 'board' ? (pros ? [['pos', 'Prospect'], ['pipe', 'Pipeline'], ['overall', 'Overall']] : [['overall', 'Overall'], ['pos', 'Position']]) : null;
  const rankNow = rank === 'list' ? (['list', 'overall', 'pos'].includes(s.listRankMode) ? s.listRankMode : 'list')
    : pros ? (['overall', 'pipe'].includes(s.prospRank) ? s.prospRank : 'pos') : s.boardRankMode === 'pos' ? 'pos' : 'overall';
  const setRank = v => set(S.update(s, x => { if (rank === 'list') x.listRankMode = v; else if (pros) x.prospRank = v; else x.boardRankMode = v; }));
  const [g, setG] = useState(g0);
  const chosen = s.cols[g];
  const toggle = key => set(S.update(s, x => {
    const c = x.cols[g];
    if (c.includes(key)) { if (c.length > 1) x.cols[g] = c.filter(k => k !== key); }
    else x.cols[g] = [...c, key];
  }));
  // Kyle: manage the order. Showing categories sit on top in their column order; drag the grip to move one.
  const ro = useReorder(chosen.length, (from, to) => set(S.update(s, x => { const c = x.cols[g]; const [m] = c.splice(from, 1); c.splice(to, 0, m); })));
  const label = k => SPORTS.baseball.groups[g].stats.find(x => x[1] === k)[0];
  const rest = statKeys(s, g).filter(k => !chosen.includes(k));
  const ro2 = useReorder(rest.length, (from, to) => set(S.update(s, x => {
    const r = rest.slice(); const [m] = r.splice(from, 1); r.splice(to, 0, m);
    x.statOrder = { ...(x.statOrder || {}), [g]: [...x.cols[g], ...r] };
  })));
  return html`<${Sheet} dark expand cls="colsheet" title="Columns" onClose=${onClose}>${close => html`
    <div class="shead"><span></span><b>Categories</b><button class="tbtn" onClick=${close}>Done</button></div>
    ${rankOpts && html`<h3 class="colhd">Rank shown</h3>
    <div class="seg dark colrank">${rankOpts.map(([v, l]) => html`<button class=${cx(rankNow === v && 'on')} aria-pressed=${rankNow === v} onClick=${() => setRank(v)}>${l}</button>`)}</div>`}
    ${pros && rank === 'board' && html`<h3 class="colhd">Tiers</h3>
    <div class="seg dark coltiers">${[['mine', 'My tiers'], ['eta', 'ETA']].map(([v, l]) => { const on = (s.prospTiers === 'eta' ? 'eta' : 'mine') === v;
      return html`<button class=${cx(on && 'on')} aria-pressed=${on} onClick=${() => set(S.update(s, x => { x.prospTiers = v; }))}>${l}</button>`; })}</div>`}
    ${/* Kyle (Dec 24): "if anything it would go here". League format sits with the categories, since both are how the league scores. */ ''}
    ${/* My leagues (Dec 24): how it scores and how it drafts are two settings, saved to the league being viewed. */ ''}
    <h3 class="colhd">Scoring</h3>
    <div class="seg dark colfmt">${S.SCORING.map(([v, l]) => html`<button class=${cx(S.scoringOf(s) === v && 'on')} aria-pressed=${S.scoringOf(s) === v} onClick=${() => set(S.setFormat(s, { scoring: v }))}>${l}</button>`)}</div>
    <h3 class="colhd">Draft</h3>
    <div class="seg dark coldraft">${S.DRAFTS.map(([v, l]) => html`<button class=${cx(S.draftOf(s) === v && 'on')} aria-pressed=${S.draftOf(s) === v} onClick=${() => set(S.setFormat(s, { draft: v }))}>${l}</button>`)}</div>
    ${/* Kyle (Dec 26, "I would want a toggle for age"): one switch for Age, for hitters and pitchers together. */ ''}
    <h3 class="colhd">Age</h3>
    <div class="seg dark colage">${[[true, 'Show'], [false, 'Hide']].map(([v, l]) => { const on = ['hitters', 'pitchers'].some(x => s.cols[x].includes('age')) === v;
      return html`<button class=${cx(on && 'on')} aria-pressed=${on} onClick=${() => set(S.update(s, x => { ['hitters', 'pitchers'].forEach(gg => {
        const c = x.cols[gg].filter(k => k !== 'age'); x.cols[gg] = v ? ['age', ...c] : (c.length ? c : x.cols[gg]); }); }))}>${l}</button>`; })}</div>
    <h3 class="colhd">Stat columns</h3>
    <div class="seg dark">${['hitters', 'pitchers'].map(x => html`<button class=${cx(g === x && 'on')} onClick=${() => setG(x)}>${S.boardLabel(x)}</button>`)}</div>
    <div class="card light colsl">${chosen.map((k, i) => html`<div class=${cx('crow', 'on', ro.dragging === i && 'dragging')} key=${g + k} ref=${el => { if (el) ro.refs.current[i] = el; }} style=${ro.styleFor(i)}>
        <button class="ctog" onClick=${() => toggle(k)} aria-label=${'Hide ' + label(k)}><${Icon} n="checkc" s=${32} /><b>${label(k)}</b>${S.scoresIn(s, g, label(k)) && html`<i class="colscore">Scores</i>`}<small>${i + 1}</small></button>${ro.handle(i)}</div>`)}
      ${rest.map((k, i) => html`<div class=${cx('crow', ro2.dragging === i && 'dragging')} key=${g + k} ref=${el => { if (el) ro2.refs.current[i] = el; }} style=${ro2.styleFor(i)}><button class="ctog" onClick=${() => toggle(k)} aria-label=${'Show ' + label(k)}><${Icon} n="ring" s=${32} cls="mute" /><b>${label(k)}</b>${S.scoresIn(s, g, label(k)) && html`<i class="colscore">Scores</i>`}</button>${ro2.handle(i)}</div>`)}</div>`}
  </${Sheet}>`;
}
