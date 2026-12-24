// The card back (Kyle, Dec 24): a season by season table in the player card's full view, like the back of a baseball card.
// One row per major league season, oldest first, then a career row. His best season in each stat is marked in gold.
// Kyle (Dec 24, "Yes" to a second page for premium): the table has two pages. A sideways swipe on it moves to the second
// page first, like the stat pages; only past the last page does the swipe go on to the next tab (card.js checks
// data-pg). Free users see page 2 blurred behind "Unlock with Premium", the same as the stat pages.
import { html, useState, useEffect, useRef, useLayoutEffect } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { ms, motion, cb } from '../motion.js';
import { NOW, useSeasonView, seasonTable } from '../history.js';
import { haptic } from './shared.js';

// Seven columns a page, so each page fits the card's width.
const COLS = {
  hitters: [[['G', 'g'], ['R', 'r'], ['HR', 'hr'], ['RBI', 'rbi'], ['SB', 'sb'], ['AVG', 'avg'], ['OPS', 'ops']],
    [['PA', 'pa'], ['H', 'h'], ['2B', 'b2'], ['BB', 'bb'], ['SO', 'so'], ['OBP', 'obp'], ['SLG', 'slg']]],
  starters: [[['IP', 'ip'], ['W', 'w'], ['QS', 'qs'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'k9']],
    [['GS', 'gs'], ['L', 'l'], ['H', 'h'], ['BB', 'bb'], ['BB/9', 'bb9'], ['HR/9', 'hr9'], ['K/BB', 'kbb']]],
  relievers: [[['IP', 'ip'], ['W', 'w'], ['SV', 'sv'], ['S+H', 'svh'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip']],
    [['G', 'g'], ['HLD', 'hld'], ['L', 'l'], ['BB', 'bb'], ['K/9', 'k9'], ['BB/9', 'bb9'], ['K/BB', 'kbb']]]
};
const EMPTY = { loading: 'Loading seasons…', failed: 'Seasons need a connection the first time.', none: 'No major league seasons yet.' };

function Table({ p, t, cols, label, hide }) {
  const many = t.rows.length > 1, span = many ? `${t.rows.length} yrs` : '1 yr';
  return html`<table aria-label=${label} aria-hidden=${hide ? 'true' : null} inert=${hide || null}>
    <thead><tr><th scope="col">Year</th>${cols.map(([l, k]) => html`<th scope="col" key=${k}>${l}</th>`)}</tr></thead>
    <tbody>${t.rows.map(r => html`<tr key=${r.y} class=${r.y === NOW ? 'now' : ''}><th scope="row"><b>${r.y}</b><small>${r.team}</small></th>
      ${cols.map(([, k]) => { const best = many && t.best[k] === r.y; return html`<td key=${k}>${best ? html`<em aria-label=${`${r.vals[k]}, career best`}>${r.vals[k]}</em>` : r.vals[k] ?? '–'}</td>`; })}</tr>`)}</tbody>
    <tfoot><tr><th scope="row"><b>Career</b><small>${span}</small></th>${cols.map(([, k]) => html`<td key=${k}>${t.career[k] ?? '–'}</td>`)}</tr></tfoot>
  </table>`;
}

// Kyle (Dec 24, "Let me scroll all the way"): the card's header shrinks over its first stretch of scrolling. A short career
// gave less scrolling than that, so the header stopped half shrunk. When there is anything to scroll, make sure there is
// enough to finish the shrink. Worked out from the content's own height, so the scroll never jumps.
const BAR = 72;                          // the shrunk header (BAND in card.js)
function useFullScroll(ref) {
  useLayoutEffect(() => {
    const sec = ref.current, b = sec && sec.closest('.scroll.body'), h = b && b.querySelector(':scope>.pchead');
    if (!h || !window.ResizeObserver) return;
    const fit = () => {
      const bs = getComputedStyle(b), last = sec.lastElementChild; if (!last) return;
      const own = last.offsetTop + last.offsetHeight - sec.offsetTop + parseFloat(getComputedStyle(sec).paddingBottom);
      const over = sec.offsetTop + own + parseFloat(bs.paddingBottom) - b.clientHeight, need = parseFloat(bs.paddingTop) + h.offsetHeight - BAR;
      sec.style.minHeight = over > 1 && over < need ? Math.ceil(own + need - over) + 'px' : '';
    };
    const ro = new ResizeObserver(fit); [b, h, ...sec.children].forEach(n => ro.observe(n)); fit();
    return () => ro.disconnect();
  });
}

export function CardBack({ s, p, ui }) {
  const sec = useRef(null); useFullScroll(sec);
  useSeasonView();                       // loads the history file and redraws once it is in
  const t = seasonTable(p), [pg, setPg] = useState(0), box = useRef(null), track = useRef(null), at = useRef(0);
  at.current = pg;
  // Follows the finger sideways (no scroller, so the header row can stay pinned while the card scrolls); a vertical move
  // is left to the card. Past the first or last page the table stays put and card.js takes the swipe to the next tab.
  useEffect(() => {
    const el = box.current, tr = track.current; if (!el || !tr) return;
    let g = null;
    const put = (x, anim) => { tr.style.transition = anim ? `transform ${ms('base')}ms ${cb(motion().move)}` : 'none'; tr.style.transform = `translateX(${x}px)`; };
    const start = e => { g = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, live: false, dx: 0 } : null; };
    const move = e => {
      if (!g) return; const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
      if (!g.live) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.2 || (dx < 0 ? at.current >= 1 : at.current <= 0)) { g = null; return; }
        g.live = true;
      }
      e.cancelable && e.preventDefault(); g.dx = dx;
      const W = el.clientWidth, x = Math.max(-W, Math.min(0, -at.current * W + dx)); put(x, false);
    };
    const end = e => {
      if (!g || !g.live) { g = null; return; } const W = el.clientWidth, fast = Math.abs(g.dx) / Math.max(1, e.timeStamp - g.t) > 0.4;
      const go = (Math.abs(g.dx) > W * 0.3 || (fast && Math.abs(g.dx) > 24)) ? (g.dx < 0 ? 1 : 0) : at.current; g = null;
      put(-go * W, true); if (go !== at.current) { haptic(6); setPg(go); }
    };
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [!!t.rows]);
  const turn = i => { const tr = track.current, el = box.current; if (!tr || !el || i === pg) return;
    tr.style.transition = `transform ${ms('base')}ms ${cb(motion().move)}`; tr.style.transform = `translateX(${-i * el.clientWidth}px)`; setPg(i); };
  if (!t.rows) return html`<section class="cback" ref=${sec}><p class="cbnone" role="status">${EMPTY[t.state]}</p></section>`;
  const set = COLS[p.group === 'hitters' ? 'hitters' : t.relief ? 'relievers' : 'starters'], many = t.rows.length > 1, locked = !s.premium;
  const name = `${p.first} ${p.last}, season by season`;
  return html`<section class="cback" ref=${sec}>
    <div class="cbpages" ref=${box} data-pg=${pg} data-last="1">
      <div class="cbtrack" ref=${track}>
        <div class="cbpage"><${Table} p=${p} t=${t} cols=${set[0]} label=${name} hide=${pg !== 0} /></div>
        <div class=${locked ? 'cbpage cblock' : 'cbpage'}><${Table} p=${p} t=${t} cols=${set[1]} label=${`${name}, more stats`} hide=${locked || pg !== 1} />
          ${locked && html`<button class="sunlock" onClick=${() => ui.toast('Premium preview: turn it on in Profile › App previews.')}><${Icon} n="crown" s=${20} /><b>Unlock with Premium</b></button>`}</div>
      </div>
    </div>
    <div class="cbfoot">${many ? html`<p class="cbkey"><i></i>Career best</p>` : html`<span></span>`}
      <div class="cbdots" role="tablist">${[0, 1].map(i => html`<button key=${i} role="tab" aria-selected=${i === pg} aria-label=${i ? 'More season stats' : 'Season stats'} class=${i === pg ? 'on' : ''} onClick=${() => turn(i)}><i></i></button>`)}</div></div>
  </section>`;
}
