// Past seasons on the player card: any season, Career, Best 3 years and Career bests.
// Data: data/history.json (built by frk-history/build.py), loaded the first time a card opens.
// Totals are stored per season; every rate (AVG, ERA...) is worked out from totals, never averaged from rates.
import { useState, useEffect, useLayoutEffect, useRef } from './vendor/preact-htm.js';
import { ms } from './motion.js';

export const NOW = 2026;
const D = '–';
const sum = (rows, k) => rows.reduce((t, r) => t + (r[k] || 0), 0);

// ---------------------------------------------------------------- data
let DATA = null, loading = null;
const loadHistory = () => loading || (loading = fetch(new URL('../data/history.json', import.meta.url))
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(d => { DATA = d; })
  .catch(() => { loading = null; }));   // offline before it was ever saved: the card keeps showing this season, next card tries again
// Kyle (Dec 24): 2026 minor league lines for prospects (data/minors-2026.json, from FanGraphs, private use only; how it was
// made: /mnt/project-files/frk-history/minors-2026.json). Shown only under the right-hand menu's "Minors", labelled with the
// level, so they never sit beside major league numbers unmarked.
let MINORS = null;
const loadMinors = () => MINORS ? Promise.resolve() : fetch(new URL('../data/minors-2026.json', import.meta.url)).then(r => r.ok ? r.json() : null).then(d => { MINORS = d; }).catch(() => { });

/** Both files, for screens that draw outside the player card (keeper cards). Never rejects. */
export const loadSeasons = () => Promise.all([DATA ? null : loadHistory(), loadMinors()]);
/** His 2026 minor league rows as stored in data/minors-2026.json, 'MiLB' = all levels together; null if none. */
export const minorsOf = p => (MINORS && (p.group === 'pitchers' ? MINORS.pit : MINORS.bat)[p.id]) || null;

const ROWS = {};
/** A player's MLB seasons, oldest first: [{ y, team, g, ... }]. */
function seasonsOf(p) {
  if (!DATA) return [];
  if (ROWS[p.id]) return ROWS[p.id];
  const cols = p.group === 'pitchers' ? DATA.pit : DATA.bat;
  return ROWS[p.id] = (DATA.players[p.id] || []).map(([y, team, ...v]) => ({ y, team, ...Object.fromEntries(cols.map((c, i) => [c, v[i]])) }));
}

// ---------------------------------------------------------------- numbers
const f3 = n => n.toFixed(3).replace(/^0/, '');
const div = (a, b, f) => b ? f(a / b) : D;
const ipText = outs => `${Math.floor(outs / 3)}.${outs % 3}`;

/** One stat line from any set of seasons. per = 1 for totals, 3 for a yearly average over three seasons. */
function lineOf(p, rows, per = 1) {
  if (!rows.length) return {};
  const t = k => sum(rows, k), n = v => String(Math.round(v / per));
  if (p.group === 'pitchers') {
    const outs = t('outs'), ip = outs / 3, bb = t('bb'), k = t('k');
    const known = c => rows.every(r => r[c] != null);
    return {
      g: n(t('g')), gs: n(t('gs')), ip: ipText(Math.round(outs / per)), w: n(t('w')), l: n(t('l')), sv: n(t('sv')), k: n(k), bb: n(bb), h: n(t('h')), er: n(t('er')), hra: n(t('hr')),
      qs: known('qs') ? n(t('qs')) : D, hld: known('hld') ? n(t('hld')) : D, svh: known('hld') ? n(t('sv') + t('hld')) : D,
      era: div(t('er') * 9, ip, v => v.toFixed(2)), whip: div(bb + t('h'), ip, v => v.toFixed(2)), k9: div(k * 9, ip, v => v.toFixed(1)),
      bb9: div(bb * 9, ip, v => v.toFixed(1)), hr9: div(t('hr') * 9, ip, v => v.toFixed(1)), kbb: ip ? (k / Math.max(bb, 1)).toFixed(2) : D
    };
  }
  const ab = t('ab'), h = t('h'), bb = t('bb'), tb = h + t('b2') + 2 * t('b3') + 3 * t('hr');
  const obp = [h + bb + t('hbp'), ab + bb + t('hbp') + t('sf')], ops = ab && obp[1] ? obp[0] / obp[1] + tb / ab : null;
  return {
    g: n(t('g')), pa: n(t('pa')), r: n(t('r')), h: n(h), b2: n(t('b2')), b3: n(t('b3')), hr: n(t('hr')), rbi: n(t('rbi')), sb: n(t('sb')), cs: n(t('cs')), nsb: n(t('sb') - t('cs')),
    bb: n(bb), so: n(t('so')), tb: n(tb), xbh: n(t('b2') + t('b3') + t('hr')), avg: div(h, ab, f3), obp: div(obp[0], obp[1], f3), slg: div(tb, ab, f3), ops: ops == null ? D : f3(ops)
  };                                    // no wRC+: the history source does not have it, so past views show a dash
}

// Fantasy points, the same estimate as ptsOf() in app.js (ESPN standard scoring).
const points = (p, r) => p.group === 'pitchers'
  ? r.outs + r.k + 2 * r.w - 2 * r.l + 5 * r.sv + 2 * (r.hld || 0) - r.h - 2 * r.er - r.bb
  : r.h + r.b2 + 2 * r.b3 + 3 * r.hr + r.r + r.rbi + r.bb + r.sb - r.so;

/** Best three seasons in a row: the most fantasy points. A year he missed entirely does not break the run. */
function best3(p, rows) {
  let top = null;
  for (let i = 0; i + 3 <= rows.length; i++) {
    const run = rows.slice(i, i + 3), v = sum(run.map(r => ({ v: points(p, r) })), 'v');
    if (!top || v >= top.v) top = { v, run };
  }
  return top && top.run;
}

// Career bests. Rates, and counts where lower is better, need a real season behind them:
// 300 plate appearances, 100 innings, or 40 innings in relief. 2020 was 60 games of 162, so its bar is lower to match.
const LOW = { hitters: ['so', 'cs'], pitchers: ['era', 'whip', 'bb9', 'hr9', 'l', 'bb', 'h', 'er', 'hra'] };
const LOW_RATES = ['era', 'whip', 'bb9', 'hr9'];
const RATES = ['avg', 'obp', 'slg', 'ops', 'k9', 'kbb'];
const enough = (p, r) => {
  const k = r.y === 2020 ? 60 / 162 : 1;
  return p.group === 'pitchers' ? r.outs / 3 >= (r.gs * 2 < r.g ? 40 : 100) * k : r.pa >= 300 * k;
};
function bests(p, rows) {
  const vals = {}, years = {}, lines = rows.map(r => [r, lineOf(p, [r])]);
  for (const k of Object.keys(lines.length ? lines[0][1] : {})) {
    const low = LOW[p.group].includes(k), bar = low || RATES.includes(k);
    let top = null;
    for (const [r, l] of lines) {
      const v = k === 'ip' ? r.outs : parseFloat(l[k]);
      if (Number.isNaN(v) || (bar && !enough(p, r)) || (low && r.y === 2020 && !LOW_RATES.includes(k))) continue;   // fewest strikeouts in 60 games is no best
      if (!top || (low ? v <= top.v : v >= top.v)) top = { v, show: l[k], y: r.y };
    }
    vals[k] = top ? top.show : D;
    if (top && (top.v || low)) years[k] = top.y;    // "0 saves" is not a best worth dating
  }
  return { vals, years };
}

// ---------------------------------------------------------------- the view (shared by every card while cards are open)
export const KINDS = [['season', 'Season'], ['career', 'Career'], ['best3', 'Best 3 years'], ['bests', 'Career bests'], ['minors', 'Minors']];
const HELP = {
  best3: 'Top 3 straight years by points, averaged',
  bests: 'Rates need 300 PA or 100 IP (40 in relief)',
  minors: '2026 minor league stats (FanGraphs)'
};
const START = { kind: 'season', y: NOW };
let VIEW = START;
const subs = new Set(), tell = () => subs.forEach(f => f());
/** The chosen view. It carries over while you swipe from card to card and goes back to this season once the cards close. */
export function useSeasonView() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1); subs.add(f);
    if (!DATA) loadHistory().then(tell);
    if (!MINORS) loadMinors().then(tell);
    return () => { subs.delete(f); setTimeout(() => { if (!subs.size) VIEW = START; }); };
  }, []);
  return VIEW;
}
export const pickYear = y => { VIEW = { kind: 'season', y }; tell(); };
export const pickKind = kind => { VIEW = kind === 'season' ? { ...START } : { kind, y: null }; tell(); return HELP[kind]; };   // a picked Season is his choice, not the default
// Dec 25 (Kyle, on Walcott's card: "When are they gonna get 2026 stats?"): a player with no MLB line opens on his 2026
// minors line (labelled with the level, e.g. "2026 AA") until a view is picked. No minors line (Sato) keeps the season view.
export const hasMinors = p => !!(MINORS && (p.group === 'pitchers' ? MINORS.pit : MINORS.bat)[p.id]);
export const viewFor = (p, view) => view === START && p.prospect && hasMinors(p) ? { kind: 'minors', y: null } : view;

const span = rows => rows.length < 2 ? String(rows[0].y) : `${rows[0].y}–${rows[rows.length - 1].y}`;
/** What the card shows for a view: vals (key -> text), years (key -> season, Career bests only), label for the season menu, and its seasons. */
export function cardStats(p, view) {
  const rows = seasonsOf(p), list = rows.filter(r => r.y !== NOW).map(r => [r.y, r.team]).reverse();
  const out = { vals: {}, years: {}, list, now: view.y === NOW };
  if (view.kind === 'minors') {
    const all = MINORS && (p.group === 'pitchers' ? MINORS.pit : MINORS.bat)[p.id];
    if (!all) { out.label = MINORS ? 'No 2026 minors' : '…'; return out; }
    const lv = all.filter(r => r[0] !== 'MiLB'), r = all.find(x => x[0] === 'MiLB') || lv[0];
    out.label = `2026 ${[...new Set(lv.map(x => x[0]))].join('/')}`;
    if (p.group === 'pitchers') {
      const [, g, gs, ip, w, l, sv, era, whip, k, bb] = r, inn = Math.floor(+ip) + Math.round((+ip % 1) * 10) / 3;
      out.vals = { g: String(g), gs: String(gs), ip, w: String(w), l: String(l), sv: String(sv), era, whip: whip ?? D, k: String(k), bb: String(bb),
        k9: (k * 9 / inn).toFixed(1), bb9: (bb * 9 / inn).toFixed(1), kbb: (k / Math.max(bb, 1)).toFixed(2) };
    } else {
      const [, g, pa, rr, hr, rbi, sb, avg, obp, slg] = r;
      out.vals = { g: String(g), pa: String(pa), r: String(rr), hr: String(hr), rbi: String(rbi), sb: String(sb), avg, obp, slg, ops: (parseFloat(obp) + parseFloat(slg)).toFixed(3).replace(/^0/, '') };
    }
    return out;
  }
  if (view.kind === 'season') {
    out.label = String(view.y);
    out.vals = lineOf(p, rows.filter(r => r.y === view.y));
    if (out.now) out.vals = { ...out.vals, ...p.s };   // this season is the app's own line, exactly as on the boards
  } else if (!rows.length) out.label = DATA ? 'No MLB seasons' : '…';
  else if (view.kind === 'career') { out.label = span(rows); out.vals = lineOf(p, rows); }
  else if (view.kind === 'bests') { out.label = span(rows); Object.assign(out, bests(p, rows)); }
  else {
    const run = best3(p, rows);
    out.label = !run ? 'Under 3 years' : run[2].y - run[0].y === 2 ? span(run) : run.map(r => r.y).join(', ');
    if (run) out.vals = lineOf(p, run, 3);
  }
  return out;
}

/** The card back: every season with its line, the career line and the season of each best. rows is missing when there is nothing to show. */
export function seasonTable(p) {
  if (!DATA) return { state: loading ? 'loading' : 'failed' };
  const rows = seasonsOf(p);
  if (!rows.length) return { state: 'none' };
  return {
    rows: rows.map(r => ({ y: r.y, team: r.team, vals: { ...lineOf(p, [r]), ...(r.y === NOW ? Object.fromEntries(Object.entries(p.s).filter(x => x[1] !== D)) : {}) } })),   // this season is the app's own line, as on the boards
    career: lineOf(p, rows), best: bests(p, rows).years, relief: p.group === 'pitchers' && sum(rows, 'gs') * 2 < sum(rows, 'g')
  };
}

// Stats only the card shows (they fill its second page): [label, key].
export const CARD_EXTRA = { hitters: [['CS', 'cs']], pitchers: [['H', 'h'], ['ER', 'er'], ['HR/9', 'hr9']] };
export const EXTRA_INFO = {
  'hitters.cs': 'Caught stealing (lower is better)', 'pitchers.h': 'Hits allowed (lower is better)',
  'pitchers.er': 'Earned runs allowed (lower is better)', 'pitchers.hr9': 'Home runs allowed per 9 innings (lower is better)'
};

// ---------------------------------------------------------------- motion
// Kyle: nothing just disappears, and no fades. Changing the view rolls each number: the old one leaves upward, the new one follows it in.
export function useStatRoll(ref, sig) {
  const was = useRef(null);
  useLayoutEffect(() => {
    const root = ref.current; if (!root) return;
    const cells = [...root.querySelectorAll('.sgrid>div')], now = cells.map(c => ({ b: c.querySelector(':scope>b'), lead: !!c.querySelector(':scope>b.lead'), sm: c.querySelector(':scope>small') }));
    const old = was.current;
    was.current = { sig, c: now.map(x => ({ html: x.b && x.b.innerHTML, lead: x.lead, sm: x.sm ? x.sm.textContent : '' })) };
    if (!old || old.sig === sig || old.c.length !== cells.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o = { duration: ms('base'), easing: getComputedStyle(root).getPropertyValue('--e-move').trim() || 'ease' };
    const flat = !!root.closest('.app.board');       // that theme marks leaders without a gold tile
    cells.forEach((cell, i) => {
      const { b, lead, sm } = now[i], a = old.c[i]; if (!b) return;
      if (sm && a.sm !== sm.textContent) {            // a label gaining or losing its year, "RBI (’24)", rolls like the numbers
        const t = document.createElement('small'); t.className = 'hghost'; t.setAttribute('aria-hidden', 'true'); t.textContent = a.sm; t.style.top = sm.offsetTop + 'px'; cell.appendChild(t);
        t.animate([{ transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' }, { transform: 'translateY(-100%)', clipPath: 'inset(100% 0 0 0)' }], { ...o, fill: 'forwards' }).onfinish = () => t.remove();
        sm.animate([{ transform: 'translateY(100%)', clipPath: 'inset(0 0 100% 0)' }, { transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' }], o);
      }
      if (a.lead !== lead && !flat) {                 // the gold leader tile wipes out upward and back down the same way
        const t = document.createElement('i'); t.className = 'hgold'; if (lead) t.classList.add('in'); cell.appendChild(t);
        const f = [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }];
        if (lead) cell.animate([{ backgroundColor: 'transparent' }, { backgroundColor: 'transparent' }], o);
        t.animate(lead ? f.reverse() : f, { ...o, fill: 'forwards' }).onfinish = () => t.remove();
      }
      if (a.html === b.innerHTML) return;
      const g = document.createElement('b'); g.className = 'hghost'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = a.html; g.style.top = b.offsetTop + 'px'; cell.appendChild(g);
      g.animate([{ transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' }, { transform: 'translateY(-100%)', clipPath: 'inset(100% 0 0 0)' }], { ...o, fill: 'forwards' }).onfinish = () => g.remove();
      b.animate([{ transform: 'translateY(100%)', clipPath: 'inset(0 0 100% 0)' }, { transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' }], o);
    });
  });
}
