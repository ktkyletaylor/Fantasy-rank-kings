// The card back (Kyle, Dec 24): a season by season table in the player card's full view, like the back of a baseball card.
// One row per major league season, oldest first, then a career row. His best season in each stat is marked in gold.
import { html } from '../vendor/preact-htm.js';
import { NOW, useSeasonView, seasonTable } from '../history.js';

// Seven columns at most, so the table always fits the card: a sideways swipe there belongs to the card's tabs.
// Only stats from the card's free first page, plus playing time.
const COLS = {
  hitters: [['G', 'g'], ['R', 'r'], ['HR', 'hr'], ['RBI', 'rbi'], ['SB', 'sb'], ['AVG', 'avg'], ['OPS', 'ops']],
  starters: [['IP', 'ip'], ['W', 'w'], ['QS', 'qs'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'k9']],
  relievers: [['IP', 'ip'], ['W', 'w'], ['SV', 'sv'], ['S+H', 'svh'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip']]
};
const EMPTY = { loading: 'Loading seasons…', failed: 'Seasons need a connection the first time.', none: 'No major league seasons yet.' };

export function CardBack({ p }) {
  useSeasonView();                       // loads the history file and redraws once it is in
  const t = seasonTable(p);
  if (!t.rows) return html`<section class="cback"><p class="cbnone" role="status">${EMPTY[t.state]}</p></section>`;
  const cols = COLS[p.group === 'hitters' ? 'hitters' : t.relief ? 'relievers' : 'starters'], many = t.rows.length > 1;
  const span = many ? `${t.rows.length} yrs` : '1 yr';
  return html`<section class="cback"><table aria-label=${`${p.first} ${p.last}, season by season`}>
    <thead><tr><th scope="col">Year</th>${cols.map(([l, k]) => html`<th scope="col" key=${k}>${l}</th>`)}</tr></thead>
    <tbody>${t.rows.map(r => html`<tr key=${r.y} class=${r.y === NOW ? 'now' : ''}><th scope="row"><b>${r.y}</b><small>${r.team}</small></th>
      ${cols.map(([, k]) => { const best = many && t.best[k] === r.y; return html`<td key=${k}>${best ? html`<em aria-label=${`${r.vals[k]}, career best`}>${r.vals[k]}</em>` : r.vals[k] ?? '–'}</td>`; })}</tr>`)}</tbody>
    <tfoot><tr><th scope="row"><b>Career</b><small>${span}</small></th>${cols.map(([, k]) => html`<td key=${k}>${t.career[k] ?? '–'}</td>`)}</tr></tfoot>
  </table>${many && html`<p class="cbkey"><i></i>Career best</p>`}</section>`;
}
