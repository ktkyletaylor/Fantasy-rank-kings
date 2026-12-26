// Keeper cards (Kyle, Dec 22): a fantasy team's keepers as cards in clear cases. Swipe through them, tap to flip for every
// stat, and tilt the phone (or press, hold and slide) to move the light. Plain DOM: app.js loads this file the first time
// a team is opened and hands it the team, so it always shows the live keepers, ranks, colours and photos.
import { ms, motion, cb } from './motion.js';
import { BY_ID, PIPELINE, teamNick } from './data.js';
import { NOW, loadSeasons, minorsOf, seasonTable } from './history.js';

const SEEN = 'frk:keepercards:v1';                        // which tips are done on this device: '1' = flipped a card, '2' = held and moved one
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let tiltOk = false, sheet = null;

const W = 286, H = 400, COLS = 9, ROWS = 13;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Cracked-ice foil: a jittered triangle mesh. Each facet faces its own way and flashes when the light lines up with it.
const pts = [];
for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++)
  pts.push([(c + (c > 0 && c < COLS ? (rnd() - .5) * .8 : 0)) * W / COLS, (r + (r > 0 && r < ROWS ? (rnd() - .5) * .8 : 0)) * H / ROWS]);
// Calmer behind the name so it stays readable, easing back up with no visible edge.
const quiet = (x, y) => 1 - .65 * Math.exp(-Math.pow(Math.hypot(x / W * 1.25, y / H * 3.4), 4));
const facets = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const a = pts[r * (COLS + 1) + c], b = pts[r * (COLS + 1) + c + 1], d = pts[(r + 1) * (COLS + 1) + c], e = pts[(r + 1) * (COLS + 1) + c + 1];
  for (const t of (rnd() > .5 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]])) {
    const x = (t[0][0] + t[1][0] + t[2][0]) / 3, y = (t[0][1] + t[1][1] + t[2][1]) / 3;
    facets.push({ t, nx: rnd() * 2 - 1, ny: rnd() * 2 - 1, hue: x * .5 + y * .75, q: quiet(x, y) });
  }
}
function foil(cv, lx, ly) {
  if (cv.width !== W * 1.5) { cv.width = W * 1.5; cv.height = H * 1.5; }
  const g = cv.getContext('2d'); g.setTransform(1.5, 0, 0, 1.5, 0, 0); g.clearRect(0, 0, W, H);
  for (const f of facets) {
    const dx = f.nx - lx, dy = f.ny - ly, k = Math.exp(-(dx * dx + dy * dy) * 2.7);
    g.fillStyle = `hsla(${(f.hue + (dx + dy) * 80 + 720) % 360},95%,${64 + k * 12}%,${((.1 + .58 * k) * f.q).toFixed(3)})`;
    g.beginPath(); g.moveTo(...f.t[0]); g.lineTo(...f.t[1]); g.lineTo(...f.t[2]); g.fill();
  }
}
// Pearl: a gradient mesh (Kyle, Dec 26: more mesh-like, more unique). Colour points sit on a bent sheet and melt into each
// other; each drifts its own way with the light, so the colours fold instead of sliding across as one. The player's name
// picks the colours and where the points sit, so every card is its own and always looks the same. Drawn tiny; the browser
// stretches it smooth.
const PW = 40, PH = 56, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const INKS = [
  ['#7DF5D0', '#5FA8FF', '#B58CFF', '#FFF3CF', '#FF8FCB'],   // aurora
  ['#FFB05C', '#FF6A97', '#A56BFF', '#FFEDB8', '#66D0FF'],   // dusk
  ['#4FE3F0', '#3F7BFF', '#8CF2B4', '#F2FBFF', '#C79BFF'],   // lagoon
  ['#FF8FA8', '#FFD36B', '#7FE6C4', '#FFF6EE', '#8B8CFF'],   // sherbet
  ['#D58BFF', '#FF77C8', '#6E8BFF', '#FFE6F6', '#7CF0E6'],   // orchid
  ['#C9F06A', '#46D6A4', '#4CB2FF', '#FFFBD6', '#FFA06B'],   // citrus
];
function meshOf(name, not) {
  let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = (h + 0x6D2B79F5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  let ink = Math.floor(r() * INKS.length); if (ink === not) ink = (ink + 1) % INKS.length;   // never the same colours side by side
  const at = [[.08, .3], [.9, .1], [.5, .02], [.95, .5], [.05, .72], [.62, .4], [.9, .85], [.3, .5]], first = Math.floor(r() * 5);
  return { ink, bend: r() * 6.28, turn: r() < .5 ? -1 : 1, pts: at.map(([x, y], i) => {
    const a = r() * 6.28, go = .2 + r() * .22;
    return { x: x + (r() - .5) * .26, y: y + (r() - .5) * .24, vx: Math.cos(a) * go, vy: Math.sin(a) * go, k: 13 + r() * 12, a: i % 4 === 3 ? .2 : .72 + r() * .22, c: rgb(INKS[ink][(first + i) % 5]) };
  }) };
}
function pearl(cv, lx, ly, m) {
  if (cv.width !== PW) { cv.width = PW; cv.height = PH; }
  const g = cv.getContext('2d'), im = g.createImageData(PW, PH), d = im.data, P = m.pts.map(p => [p.x + lx * p.vx + ly * p.vy, p.y + ly * p.vx * .8 - lx * p.vy * .8, p]);
  for (let j = 0, i = 0; j < PH; j++) for (let x0 = 0; x0 < PW; x0++, i += 4) {
    const x = x0 / (PW - 1), y = j / (PH - 1);
    const u = x + .13 * Math.sin(y * 6.2 + m.bend + lx * 1.5) + .05 * Math.sin(y * 11 - x * 4 + ly * 2), v = y + .1 * Math.sin(x * 5.4 * m.turn + m.bend * 1.7 + ly * 1.4) + .04 * Math.sin(x * 9 + y * 5 - lx * 2);
    let R = 0, G = 0, B = 0, A = 0, S = 1e-6;
    for (const [px, py, p] of P) { const dx = u - px, dy = v - py, w = Math.exp(-(dx * dx + dy * dy * 1.3) * p.k); S += w; A += w * p.a; R += w * p.c[0] * p.c[0]; G += w * p.c[1] * p.c[1]; B += w * p.c[2] * p.c[2]; }   // squared: mixes like light, so no muddy middles
    R = Math.sqrt(R / S); G = Math.sqrt(G / S); B = Math.sqrt(B / S);
    // where the sheet bends toward the light it brightens, softly
    const fold = Math.pow(.5 + .5 * Math.sin((u * 1.1 + v * .9 * m.turn) * 5.2 + m.bend + lx * 1.8 + ly * 1.2), 3) * .34;
    d[i] = R + (255 - R) * fold; d[i + 1] = G + (255 - G) * fold; d[i + 2] = B + (255 - B) * fold;
    d[i + 3] = 255 * Math.min(.93, A / S + fold * .3) * quiet(x * W, y * H);
  }
  g.putImageData(im, 0, 0);
}
const drawFinish = (name, cv, lx, ly, m) => { if (name === 'foil') foil(cv, lx, ly); else if (name === 'pearl') pearl(cv, lx, ly, m); };

// ---------- One case, front and back ----------
let crown = '';
const cell = ([l, v]) => `<span><b class="${String(v).length > 4 ? 'kc-lg' : ''}">${v}</b><small>${l}</small></span>`;
const label = (p, t, na) => `<div class="kc-label"><span class="kc-cr">${crown}</span><div><b>${esc(t.name)}</b><small>${na ? 'NA keeper' : 'Keeper'} · ${t.season}</small></div><div class="kc-rk"><b>${p.rank}</b><small>Overall</small></div></div><div class="kc-ridge"></div>`;
const RATIO = { sil1: '560/496', sil2: '560/524', sil3: '560/536' };   // the three cap silhouettes' true shapes
const face = p => { const n = /sil[1-3](?=\.webp)/.exec(p.src), r = n && RATIO[n[0]];
  return `<div class="kc-ph ${r ? 'kc-sil' : ''}" ${r ? `style="--ar:${r};--sil:url('${new URL(p.src, document.baseURI).href}')"` : ''}><img src="${p.src}" alt="" draggable="false"></div>`; };
function slab(p, t, k, m) {
  const na = p.na, size = Math.min(3, 15.5 / (p.last.length * .57)).toFixed(2);
  const name = `<div class="kc-nm"><small>${p.first}</small><b style="font-size:${size}em">${p.last}</b><span>${p.team} • ${p.pos.join('/')}</span></div>`;
  const none = '<p class="kc-none">No MLB stats yet</p>';
  return `<div class="kc-item" data-k="${k}" style="--tc:${p.color};--g1:${INKS[m.ink][0]};--g2:${INKS[m.ink][4]}"><div class="kc-fan"><div class="kc-zoom"><div class="kc-flip" role="button" aria-label="${p.first} ${p.last}, flip card">
    <div class="kc-slab kc-f"><div class="kc-rim"><i></i><i></i></div>${label(p, t, na)}<div class="kc-card"><canvas class="kc-shine"></canvas>${name}${face(p)}
      <div class="kc-stats">${p.stats ? p.stats.slice(0, 5).map(cell).join('') : none}</div></div><div class="kc-gloss"><i></i><i></i></div><div class="kc-edge"></div></div>
    <div class="kc-slab kc-b" aria-hidden="true"><div class="kc-rim"><i></i><i></i></div>${label(p, t, na)}<div class="kc-card kc-stock"></div><div class="kc-gloss"><i></i><i></i></div><div class="kc-edge"></div></div>
  </div></div></div></div>`;
}

// ---------- The back (Kyle, Dec 26: closer to the back of a baseball card, more detail and design) ----------
// Printed on card stock: a numbered header in the team's colour with the finish still on it, a line of vitals, a short
// résumé, how he measures up, and his record season by season. Everything is worked out from the app's own data.
const TBL = {
  hitters: [['G', 'g'], ['R', 'r'], ['HR', 'hr'], ['RBI', 'rbi'], ['SB', 'sb'], ['AVG', 'avg'], ['OPS', 'ops']],
  pitchers: [['G', 'g'], ['IP', 'ip'], ['W-L', 'w'], ['SV', 'sv'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip']]
};
// Minor league rows: [label, column in data/minors-2026.json]
const MIN = {
  hitters: [['G', 1], ['R', 3], ['HR', 4], ['RBI', 5], ['SB', 6], ['AVG', 7], ['OBP', 8], ['SLG', 9]],
  pitchers: [['G', 1], ['IP', 3], ['W-L', 4], ['SV', 6], ['K', 9], ['ERA', 7], ['WHIP', 8]]
};
const num = v => parseFloat(v), some = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// Who he is measured against: the app's ranked players of his kind with a real 2026 season behind them.
const starter = p => num(p.s.gs) * 2 >= num(p.s.g);
const real = p => p.group === 'pitchers' ? num(p.s.ip) >= (starter(p) ? 80 : 35) : num(p.s.pa) >= 300;
const peers = p => Object.values(BY_ID).filter(q => q.group === p.group && real(q) && (p.group !== 'pitchers' || starter(q) === starter(p)));
const kind = p => p.group !== 'pitchers' ? 'hitters' : starter(p) ? 'starters' : 'relievers';
const BARS = {
  hitters: [['Power', p => num(p.s.slg) - num(p.s.avg)], ['Speed', p => num(p.s.sb) / num(p.s.pa)], ['Contact', p => -num(p.s.so) / num(p.s.pa)], ['Eye', p => num(p.s.bb) / num(p.s.pa)]],
  pitchers: [['Strikeouts', p => num(p.s.k9)], ['Control', p => -num(p.s.bb9)], ['WHIP', p => -num(p.s.whip)], ['Workload', p => num(p.s.ip)]]
};
function bars(p) {
  if (!real(p)) return '';
  const all = peers(p), rows = BARS[p.group].map(([l, f]) => { const v = f(p), o = all.map(f).filter(Number.isFinite); return Number.isFinite(v) && o.length > 5 ? [l, Math.max(1, Math.min(99, Math.round(o.filter(x => x < v).length / (o.length - 1) * 100)))] : null; }).filter(Boolean);
  return rows.length < 3 ? '' : `<div class="kc-sk"><h4>Skills</h4>${rows.map(([l, v]) => `<div class="kc-bar"><small>${l}</small><b>${v}</b><i style="--v:${v}%"></i></div>`).join('')}</div>`;
}
const SAY = {
  hitters: [['hr', v => some(v, 'homer', 'homers')], ['sb', v => some(v, 'steal', 'steals')], ['rbi', v => `${v} RBI`], ['r', v => some(v, 'run', 'runs')], ['avg', v => `${v} average`], ['ops', v => `${v} OPS`]],
  pitchers: [['k', v => some(v, 'strikeout', 'strikeouts')], ['era', v => `${v} ERA`], ['whip', v => `${v} WHIP`], ['sv', v => some(v, 'save', 'saves')], ['w', v => some(v, 'win', 'wins')], ['k9', v => `${v} strikeouts per 9`]]
};
const LOWER = ['era', 'whip'], BEST = { hr: 'homers', sb: 'steals', rbi: 'RBI', r: 'runs', avg: 'average', ops: 'OPS', k: 'strikeouts', era: 'ERA', whip: 'WHIP', sv: 'saves', w: 'wins' };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
function resume(p, t) {
  const out = [], pr = PIPELINE.ranks[p.id], eta = PIPELINE.eta[p.id], minor = minorsOf(p), say = SAY[p.group], many = t.rows && t.rows.length > 1;
  if (pr) out.push(`No. ${pr[0]} ${p.team === 'ARI' ? 'D-backs' : teamNick(p.team)} prospect${pr[1] ? ` and No. ${pr[1]} overall` : ''} (MLB Pipeline).`);
  if (minor && (!t.rows || t.rows.length < 2)) {
    const lv = minor.filter(r => r[0] !== 'MiLB'), a = minor.find(r => r[0] === 'MiLB') || lv[0], at = list(lv.map(r => r[0]));
    out.push(p.group === 'pitchers' ? `${some(+a[9], 'strikeout', 'strikeouts')} in ${String(a[3]).replace(/\.0$/, '')} innings at ${at} in 2026.` : `${some(+a[4], 'homer', 'homers')} and ${some(+a[6], 'steal', 'steals')} in ${some(+a[1], 'game', 'games')} at ${at} in 2026.`);
  }
  if (real(p)) {                                            // where he stood in 2026: his two best marks, if they are worth printing
    const all = peers(p), top = say.map(([k, f]) => { const v = num(p.s[k]), low = LOWER.includes(k); return v > 0 && { tie: all.some(q => q !== p && num(q.s[k]) === v), r: 1 + all.filter(q => low ? num(q.s[k]) < v : num(q.s[k]) > v).length, t: f(p.s[k]) }; }).filter(x => x && x.r <= 25).sort((a, b) => a.r - b.r).slice(0, 2);
    if (top.length) out.push(`2026: ${top.map((x, i) => `${x.t} (${x.tie ? 'tied ' : ''}${nth(x.r)}${i ? '' : ` among ranked ${kind(p)}`})`).join(', ')}.`);
  }
  if (many) {
    const b = Object.keys(BEST).filter(k => say.some(x => x[0] === k) && t.best[k] === NOW).slice(0, 3).map(k => BEST[k]);
    if (b.length && real(p)) out.push(`Career best in ${list(b)}.`);
    const hk = p.group === 'pitchers' ? (t.relief ? 'sv' : 'k') : 'hr', hi = t.rows.find(r => r.y === t.best[hk]);
    if (!b.length && hi && hi.y !== NOW && +hi.vals[hk] > 4) out.push(`Career high of ${hi.vals[hk]} ${BEST[hk]} in ${hi.y}.`);
    const c = t.career, n = t.rows.length;
    if (out.length < 2 || !real(p)) out.push(p.group === 'pitchers' ? `${n} seasons: ${num(c.sv) > num(c.w) ? `${c.sv} saves` : `${c.w}-${c.l}`}, ${c.k} strikeouts, ${c.era} ERA.` : `${n} seasons: ${some(+c.hr, 'homer', 'homers')}, ${some(+c.sb, 'steal', 'steals')}, ${c.avg} average.`);
  } else if (t.rows && t.rows[0].y === NOW) out.push('First year in the majors.');
  if (!t.rows && t.state === 'none') out.push(eta > NOW ? `Expected in the majors in ${eta}.` : 'Still waiting on a first big league game.');
  return out;
}
const table = (first, cols, rows, foot) => `<table><thead><tr>${[...first, ...cols].map(l => `<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.join('')}</tr></tfoot>` : ''}</table>`;
const val = (v, k) => k === 'w' && v.w != null ? `${v.w}-${v.l}` : v[k];
const mval = (r, l, i) => l === 'W-L' ? `${r[4]}-${r[5]}` : r[i];
const td = v => `<td>${v ?? '–'}</td>`;
function record(p, t) {
  const cols = TBL[p.group], mc = MIN[p.group], minor = minorsOf(p); let out = '';
  if (t.rows) {
    const SHOW = 5, cut = t.rows.length > SHOW, rows = cut ? t.rows.slice(-SHOW) : t.rows, many = t.rows.length > 1, gold = many && rows.some(r => cols.some(([, k]) => t.best[k] === r.y));
    out += `<h4>Major league record${gold ? '<small><i></i>Career best</small>' : ''}</h4>` + table(['Year', 'Team'], cols.map(c => c[0]),
      rows.map(r => [`<td>${r.y}</td><td class="${r.team.length > 3 ? 'kc-tms' : ''}">${r.team}</td>`, ...cols.map(([, k]) => many && t.best[k] === r.y ? `<td class="kc-g">${val(r.vals, k)}</td>` : td(val(r.vals, k)))]),
      many && [`<td colspan="2">${cut ? `All ${t.rows.length} yrs` : 'Career'}</td>`, ...cols.map(([, k]) => td(val(t.career, k)))]);
  }
  if (minor && (!t.rows || t.rows.length < 2)) {
    const lv = minor.filter(r => r[0] !== 'MiLB').slice(-4), all = minor.find(r => r[0] === 'MiLB');
    out += '<h4>Minor league record</h4>' + table(['Year', 'Level'], mc.map(c => c[0]), lv.map(r => [`<td>2026</td><td>${r[0]}</td>`, ...mc.map(([l, i]) => td(mval(r, l, i)))]), all && lv.length > 1 && ['<td colspan="2">Total</td>', ...mc.map(([l, i]) => td(mval(all, l, i)))]);
  }
  return out || `<p class="kc-none">${t.state === 'none' ? 'No pro record in the app yet' : 'Past seasons could not load'}</p>`;
}
function backOf(c, team, k) {
  const p = BY_ID[c.id], t = seasonTable(p), b = c.bio || {}, used = [...TBL[p.group].map(x => x[0]), 'W', 'L'];
  const code = (team.name.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g) || ['K']).map(w => w[0].toUpperCase()).join('').slice(0, 3);
  const [bb, tb] = (b.bt || '/').split('/'), bats = p.bats || (p.group === 'hitters' ? bb : ''), thr = p.throws || tb;    // as on the player card: a hand we don't know is left out
  const vit = [['Age', b.age ?? c.age], ['Born', b.born], bats && thr ? ['B/T', `${bats}/${thr}`] : bats ? ['Bats', bats] : ['Throws', thr]].filter(x => x[1]);
  const size = Math.min(2.6, 16 / (c.last.length * .57)).toFixed(2), res = resume(p, t), sk = bars(p);
  const more = c.stats ? c.stats.filter(([l, v]) => !used.includes(l) && v !== '–').slice(0, 12) : [];
  return `<div class="kc-bh"><canvas class="kc-shine"></canvas><div class="kc-bp"><img src="${c.src}" alt="" draggable="false"></div>
      <div class="kc-no"><small>No.</small><b>${code}-${k + 1}</b></div><div class="kc-bn"><small>${c.first}</small><b style="font-size:${size}em">${c.last}</b><span>${c.club} • ${c.pos.join('/')}</span></div></div>
    <div class="kc-vit">${vit.map(([l, v]) => `<span>${l} <b>${v}</b></span>`).join('')}</div>
    <div class="kc-pap"><div class="kc-two ${sk ? '' : 'kc-one'}">${res.length ? `<div class="kc-res"><h4>Résumé</h4>${res.map(x => `<p>${x}</p>`).join('')}</div>` : ''}${sk}</div>
      <div class="kc-rec ${p.group === 'pitchers' ? 'kc-arm' : ''}">${record(p, t)}</div>
      ${more.length ? `<div class="kc-more"><h4>More from 2026</h4><div>${more.map(([l, v]) => `<span><b>${v}</b><small>${l}</small></span>`).join('')}</div></div>` : ''}
      <div class="kc-fine"><span>RNK Kings</span><span>${sk ? `Skills: 2026 percentile vs ranked ${kind(p)}` : `${team.season} keepers`}</span><span>${k + 1} of ${team.players.length}</span></div></div>`;
}

// A short career leaves room on the card, so its type and rows grow to fill it.
function roomy(el) {
  const pap = el.querySelector('.kc-pap'); if (!pap) return;
  const free = () => pap.parentNode.getBoundingClientRect().bottom - pap.lastElementChild.getBoundingClientRect().bottom, z = n => pap.style.setProperty('--z', n);
  pap.style.flex = 'none'; let n = 1.44; z(n);
  while (n > .86 && free() < 4) z((n = +(n - .02).toFixed(2)));
  pap.style.flex = '';
}

const css = () => sheet || (sheet = new Promise((ok, no) => {
  const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../css/keepercards.css', import.meta.url).href, onload: ok, onerror: () => { sheet = null; l.remove(); no(new Error('keepercards.css')); } });
  document.head.append(l);
}));

// team = { name, season, limit: {reg, na}, players: [{ id, bio, first, last, team, club, color, pos, age, rank, na, src, stats: [[label, value]] | null }] }
// icons = { crown, close, left, right } as svg markup. done() runs once the cards have slid away. Returns a clean-up function.
export async function mountKeeperCards(root, { team, icons, done }) {
  await css();
  if (!root.isConnected || !team.players.length) { done(); return () => {}; }
  crown = icons.crown;
  root.innerHTML = `<div class="kc-scrim kr-scrim"></div>
  <section class="kc-deck kr-deck" role="dialog" aria-modal="true" aria-label="Keeper cards">
    <header class="kc-dh"><i class="kc-grab"></i><div><h2 class="kr-dname"></h2><p class="kr-dcount"></p></div>
      <button class="kc-cm kr-tilt" aria-label="Tilt to move the light" aria-pressed="false" hidden><svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="5" width="9" height="16" rx="2" transform="rotate(18 13 13)"/><path d="M3 15.5a11 11 0 0 0 3 5.5M23 10.5a11 11 0 0 0-3-5.5"/></svg></button>
      <button class="kc-x kr-dclose" aria-label="Close cards">${icons.close}</button></header>
    <div class="kc-rail kr-rail" tabindex="-1"></div>
    <div class="kc-foot">
      <div class="kc-pos"><button class="kr-prev" aria-label="Previous card">${icons.left}</button><div class="kc-dots kr-dots" aria-hidden="true"></div><button class="kr-next" aria-label="Next card">${icons.right}</button></div>
      <p class="kc-hint kr-hint" aria-live="polite"></p>
    </div>
  </section>`;
  const $ = n => root.querySelector('.kr-' + n), deck = $('deck'), rail = $('rail');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ENTER = cb(motion().enter), EXIT = cb(motion().exit), MOVE = cb(motion().move), SLOW = ms('slow'), BASE = ms('base');
  const life = new AbortController(), on = (t, f) => addEventListener(t, f, { signal: life.signal });

  let items = [], cur = 0, isOpen = false;
  const pitch = () => items.length > 1 ? items[1].el.offsetLeft - items[0].el.offsetLeft : 1;

  // Position drives everything: neighbours sit back a little and the sheen crosses a card as it passes the middle.
  // The border catches the light on the far side: its main glow runs round the case against the tilt, and a fainter one
  // opposite it travels at another rate, so no two reflections move together.
  let box = { w: 1, h: 1 };
  const onRim = deg => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), t = Math.min(box.w / 2 / Math.max(1e-6, Math.abs(c)), box.h / 2 / Math.max(1e-6, Math.abs(s)));
    return `translate(${(box.w / 2 + c * t).toFixed(1)}px,${(box.h / 2 + s * t).toFixed(1)}px)`;
  };
  function rimAt(it, x, y) {
    const a = onRim(-128 - x * 105 - y * 45), b = onRim(48 - x * 62 + y * 70);
    it.rims.forEach(r => { r[0].style.transform = a; r[1].style.transform = b; });
  }
  const measure = () => { const f = items[0] && items[0].flip; if (f) box = { w: f.offsetWidth, h: f.offsetHeight }; };
  let tick = 0;
  function paint() {
    tick++;
    if (!items.length) return;
    const f = rail.scrollLeft / pitch();
    items.forEach((it, i) => {
      const d = i - f; if (Math.abs(d) > 2.2 && Math.abs(it.d) > 2.2) return;
      it.d = d;
      const near = Math.max(0, 1 - Math.abs(d)), lx = light.x - d, lean = calm ? 0 : 9 * near;
      it.zoom.style.transform = `perspective(1100px) scale(${1 - .07 * Math.min(1, Math.abs(d))}) rotateY(${(light.x * lean).toFixed(2)}deg) rotateX(${(-light.y * lean).toFixed(2)}deg)`;
      // the reflection is two loose pools of light: the second lags and goes its own way, so they part and meet
      it.sheen.forEach((s, n) => { s.style.transform = n % 2 ? `translate(${(-(lag.x - d) * 26).toFixed(2)}%,${(lag.y * 24 + lag.x * 10).toFixed(2)}%) rotate(${(lag.x * 24).toFixed(1)}deg)` : `translate(${(lx * 34).toFixed(2)}%,${(light.y * 38).toFixed(2)}%) rotate(${(light.x * -14).toFixed(1)}deg)`; });
      if (Math.abs(d) < 1.6) rimAt(it, lag.x - d * .8, lag.y);
      // the slivers at the sides redraw every third frame while the light moves; the middle card always does
      if (Math.abs(d) < 1.6 && (Math.abs(d) < .9 || !glide || tick % 3 === 0)) drawFinish(it.finish, it.back && it.shineB ? it.shineB : it.shine, lx, light.y, it.mesh);
    });
    const n = Math.max(0, Math.min(items.length - 1, Math.round(f)));
    if (n !== cur) { turn(items[cur], false); cur = n; mark(); }
  }
  // Flip: edge-on, swap faces, then on round. Only one face is ever visible. Turning back runs the other way.
  const EDGE = a => `perspective(1100px) rotateY(${a}deg)`;
  function turn(it, to = !it.back) {
    if (it.back === to || it.turning) return; it.back = to; it.turning = true;
    const a = to ? 90 : -90, half = SLOW / 2;
    it.flip.animate([{ transform: EDGE(0) }, { transform: EDGE(a) }], { duration: half, easing: EXIT, fill: 'forwards' }).onfinish = e => {
      it.flip.classList.toggle('kc-back', to); paint();
      it.flip.querySelector('.kc-f').setAttribute('aria-hidden', to); it.flip.querySelector('.kc-b').setAttribute('aria-hidden', !to);
      it.flip.animate([{ transform: EDGE(-a) }, { transform: EDGE(0) }], { duration: half, easing: ENTER }).onfinish = () => { it.turning = false; if (it !== items[cur] && it.back) turn(it, false); };
      e.target.cancel();
    };
  }
  function mark() {
    [...$('dots').children].forEach((d, i) => d.classList.toggle('kc-on', i === cur));
    $('prev').disabled = cur === 0; $('next').disabled = cur === items.length - 1;
    items.forEach((it, i) => { it.flip.tabIndex = i === cur ? 0 : -1; });
  }
  const go = i => { if (i >= 0 && i < items.length) rail.scrollTo({ left: i * pitch(), behavior: calm ? 'auto' : 'smooth' }); };
  let raf = 0, glide = 0, drag = null, moved = false;
  const light = { x: 0, y: 0 }, want = { x: 0, y: 0 }, lag = { x: 0, y: 0 };   // lag = the border's own, slower light
  rail.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }, { passive: true });
  on('resize', () => { if (isOpen) { measure(); rail.scrollLeft = cur * pitch(); paint(); } });

  // The cards rise as one stack, then deal out sideways. Closing gathers them back into the stack.
  const spread = (out, ms, easing) => items.forEach((it, i) => {
    const d = i - cur; it.el.style.zIndex = 20 - Math.abs(d); if (Math.abs(d) > 2) return;
    const stacked = `translate(${-d * pitch() + d * 7}px,${Math.abs(d) * -6}px)`;
    it.fan.animate([{ transform: out ? stacked : 'none' }, { transform: out ? 'none' : stacked }], { duration: ms, easing, delay: out ? BASE * .55 : 0, fill: out ? 'backwards' : 'forwards' });
  });
  function open() {
    const t = team, cs = t.players, regs = cs.filter(p => !p.na).length;
    $('dname').textContent = t.name; $('dname').classList.toggle('kc-long', t.name.length > 13);
    $('dcount').textContent = t.limit.reg === Infinity ? `${cs.length} keepers` : `${regs}/${t.limit.reg} keepers${cs.length > regs ? ` · ${cs.length - regs}/${t.limit.na} NA` : ''}`;
    const mesh = []; cs.forEach((p, i) => mesh.push(meshOf(p.first + p.last, i ? mesh[i - 1].ink : -1)));
    rail.innerHTML = cs.map((p, i) => slab(p, t, i, mesh[i])).join('');
    $('dots').innerHTML = cs.map(() => '<i></i>').join('');
    // Kyle: foil for the NA keepers, pearl for everyone else
    items = [...rail.children].map((el, i) => ({ el, mesh: mesh[i], finish: cs[i].na ? 'foil' : 'pearl', d: 0, back: false, turning: false, fan: el.querySelector('.kc-fan'), zoom: el.querySelector('.kc-zoom'), flip: el.querySelector('.kc-flip'), shine: el.querySelector('.kc-shine'), rims: [...el.querySelectorAll('.kc-rim')].map(r => r.children), sheen: el.querySelectorAll('.kc-gloss i') }));
    // The backs need the past seasons file, so they are printed as soon as it is in, long before a card can be flipped.
    loadSeasons().then(() => items.forEach((it, i) => { it.el.querySelector('.kc-stock').innerHTML = backOf(cs[i], t, i); it.shineB = it.el.querySelector('.kc-stock .kc-shine'); roomy(it.el); }));
    isOpen = true; measure(); paint(); mark(); void deck.offsetHeight; deck.classList.add('kc-on'); $('scrim').classList.add('kc-on'); spread(true, SLOW, ENTER);
    items[0].sheen[0].animate([{ transform: 'translate(-70%,0)' }, { transform: 'translate(0,0)' }], { duration: SLOW * 1.6, delay: BASE, easing: ENTER, fill: 'backwards' });
    $('dclose').focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return; isOpen = false; cancelAnimationFrame(glide); glide = 0; endDemo(); stopTilt(); endHold();
    spread(false, BASE * .8, EXIT);
    deck.style.transform = ''; deck.classList.remove('kc-on', 'kc-drag'); $('scrim').classList.remove('kc-on');
    setTimeout(done, BASE + 40);
  }
  // ---------- Hint line: the old line slides up and out, the new one follows it in ----------
  // One line at a time, each gone for good once it has been done. Moving the card comes first: a flip is easy to find.
  const touch = matchMedia('(pointer:coarse)').matches;
  const TIP = { 2: touch ? 'Press and hold, then slide to move the card' : 'Move the mouse over the card to tilt it', 1: 'Tap the card to flip it' };
  let tipTimer = 0, known = '';
  try { known = localStorage.getItem(SEEN) || ''; } catch (e) { }
  const rest = () => !known.includes('2') ? TIP[2] : !known.includes('1') ? TIP[1] : '';
  function learn(k) {
    if (known.includes(k)) return; known += k;
    try { localStorage.setItem(SEEN, known); } catch (e) { }
    say(rest());
  }
  function say(text, back) {
    clearTimeout(tipTimer);
    const h = $('hint'), old = h.lastElementChild, n = document.createElement('span'); if (old && old.textContent === text) return;
    n.textContent = text; h.append(n);
    const o = { duration: BASE, easing: MOVE, fill: 'forwards' };
    if (old) { old.animate([{ transform: 'none' }, { transform: 'translateY(-110%)' }], o).onfinish = () => old.remove(); n.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], o); }
    if (back) tipTimer = setTimeout(() => say(rest()), 5000);
  }
  say(rest());

  // ---------- Light: tilt, a held finger or the mouse set the target, and the light eases after it ----------
  let holding = false, holdTimer = 0, tiltOn = false;
  function aim(x, y) {
    want.x = Math.max(-1, Math.min(1, x)); want.y = Math.max(-1, Math.min(1, y));
    if (!glide && isOpen) glide = requestAnimationFrame(step);
  }
  function step() {
    if (!isOpen) { glide = 0; return; }
    const dx = want.x - light.x, dy = want.y - light.y, rx = want.x - lag.x, ry = want.y - lag.y, still = Math.abs(rx) + Math.abs(ry) < .004, done = Math.abs(dx) + Math.abs(dy) < .004;
    lag.x += still ? rx : rx * .07; lag.y += still ? ry : ry * .07;
    light.x += done ? dx : dx * .16; light.y += done ? dy : dy * .16; 
    const more = !done || !still; if (!more) glide = 0;
    paint(); if (more) glide = requestAnimationFrame(step);
  }
  // Show, then tell: a fingertip presses the first card, slides around and lifts off, and the card follows it.
  // Twice, then only the line stays. Touching the cards ends it at once.
  let demoTimer = 0, demoRaf = 0, tip = null, runs = 0;
  function endDemo() {
    clearTimeout(demoTimer); demoTimer = 0; if (!demoRaf) return;
    cancelAnimationFrame(demoRaf); demoRaf = 0; if (!holding && !tiltOn) aim(0, 0);
    const n = tip; tip = null; n.animate([{ scale: getComputedStyle(n).scale }, { scale: 0 }], { duration: ms('fast'), easing: EXIT, fill: 'forwards' }).onfinish = () => n.remove();
  }
  function demo() {
    demoTimer = 0; if (!isOpen || tiltOn || holding || calm || !touch || known.includes('2')) return;
    const el = items[cur].el, w = el.offsetWidth, h = el.offsetHeight, SLIDE = 2800; let t0 = 0;
    tip = document.createElement('i'); tip.className = 'kc-touch'; tip.setAttribute('aria-hidden', 'true'); el.append(tip);
    tip.animate([{ scale: 0 }, { scale: 1.25, offset: .6 }, { scale: 1 }], { duration: BASE, easing: ENTER });
    const run = now => {
      t0 = t0 || now; const t = Math.max(0, Math.min(1, (now - t0 - BASE) / SLIDE)), a = (t - Math.sin(t * Math.PI * 2) / (Math.PI * 2)) * Math.PI * 2;
      const x = Math.sin(a) * .72, y = Math.sin(a * 2) * .34;
      tip.style.transform = `translate(${x / 2.2 * w}px,${y / 2.2 * h}px)`; aim(x, y);
      if (now - t0 < BASE + SLIDE) demoRaf = requestAnimationFrame(run); else { endDemo(); if (++runs < 2) demoTimer = setTimeout(demo, 2500); }
    };
    demoRaf = requestAnimationFrame(run);
  }
  const aimAt = e => { const r = items[cur].el.getBoundingClientRect(); aim(((e.clientX - r.left) / r.width - .5) * 2.2, ((e.clientY - r.top) / r.height - .5) * 2.2); };
  let from = null, slid = false;                          // a hold counts as learned once the finger has really moved
  function endHold() { clearTimeout(holdTimer); if (holding) { holding = false; if (!tiltOn) aim(0, 0); if (slid && isOpen) learn('2'); } }
  rail.addEventListener('pointerdown', endDemo); rail.addEventListener('scroll', () => { if (isOpen && demoRaf) endDemo(); }, { passive: true });
  rail.addEventListener('pointerdown', e => {
    const el = e.target.closest('.kc-item'); clearTimeout(holdTimer);
    if (e.pointerType === 'mouse' || !e.isPrimary || !el || +el.dataset.k !== cur) return;
    from = e; slid = false; holdTimer = setTimeout(() => { holding = moved = true; drag = null; aimAt(e); }, 220);
  });
  rail.addEventListener('pointermove', e => {
    if (holding || (e.pointerType === 'mouse' && !e.buttons && items.length && !tiltOn)) {
      aimAt(e);
      if (holding && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 24) slid = true;
      if (!holding && e.target.closest('.kc-item')) { from = from || e; if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 80) learn('2'); }
    }
    else if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) clearTimeout(holdTimer);
  });
  rail.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !tiltOn) aim(0, 0); });
  rail.addEventListener('scroll', () => { if (!holding) clearTimeout(holdTimer); }, { passive: true });
  rail.addEventListener('touchmove', e => { if (holding && e.cancelable) e.preventDefault(); }, { passive: false });   // only while holding: swipes stay native
  rail.addEventListener('contextmenu', e => { if (holding) e.preventDefault(); });
  on('pointerup', endHold); on('pointercancel', endHold);

  // Tilt. iPhone hands over motion only after a tap and its own prompt, and never inside claude.ai's frame, so the button
  // shows only in the real app. Once allowed it switches itself back on for the next team opened in this visit.
  let bas = null, heard = 0;
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return; heard++;
    if (!bas) bas = { g: e.gamma, b: e.beta };
    bas.g += (e.gamma - bas.g) * .004; bas.b += (e.beta - bas.b) * .004;      // slowly re-centre on however the phone is being held
    if (!holding) aim((e.gamma - bas.g) / 22, (e.beta - bas.b) / 22);
  }
  function stopTilt() {
    if (tiltOn) { removeEventListener('deviceorientation', onTilt); tiltOn = false; }
    $('tilt').setAttribute('aria-pressed', 'false'); aim(0, 0);
  }
  async function startTilt() {
    try {
      const M = window.DeviceMotionEvent;
      if (!tiltOk && M && M.requestPermission && await M.requestPermission() !== 'granted') return say('Tilt is off. Hold and slide still works', true);
    } catch (e) { return say('Tilt is not available here. Hold and slide works', true); }
    if (!isOpen) return;
    endDemo(); bas = null; heard = 0; tiltOn = true; addEventListener('deviceorientation', onTilt);
    $('tilt').setAttribute('aria-pressed', 'true');
    setTimeout(() => { if (tiltOn && !heard) { stopTilt(); tiltOk = false; say('Tilt is not available here. Hold and slide works', true); } else if (tiltOn) tiltOk = true; }, 1200);
  }
  $('tilt').onclick = () => { if (tiltOn) { stopTilt(); tiltOk = false; } else startTilt(); };
  $('tilt').hidden = !('DeviceOrientationEvent' in window && window.top === window.self && matchMedia('(pointer:coarse)').matches && !calm);
  $('dclose').onclick = close; $('scrim').onclick = close;
  $('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1);
  rail.addEventListener('click', e => {
    const el = e.target.closest('.kc-item'); if (!el || moved) return;
    const k = +el.dataset.k; if (k !== cur) return go(k);
    turn(items[k]);
    learn('1');
  });
  on('keydown', e => {
    if (!isOpen) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('kc-flip')) turn(items[cur]);
    else if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(cur + 1); else if (e.key === 'ArrowLeft') go(cur - 1); else return;
    e.preventDefault();
  });

  // Pull down anywhere on the deck to put it away. Sideways stays native scrolling (touch-action: pan-x).
  deck.addEventListener('pointerdown', e => { moved = false; if (e.isPrimary && !e.target.closest('.kc-x,.kc-cm,.kc-foot')) drag = { y: e.clientY, x: e.clientX, t: e.timeStamp, dy: 0, on: false }; });
  on('pointermove', e => {
    if (!drag) return; const dy = e.clientY - drag.y, dx = e.clientX - drag.x;
    if (!drag.on) { if (Math.abs(dx) > 8 && Math.abs(dx) >= dy) { drag = null; return; } if (dy < 8) return; drag.on = moved = true; deck.classList.add('kc-drag'); }
    drag.dy = Math.max(0, dy); deck.style.transform = `translateY(${drag.dy}px)`;
  });
  const drop = e => {
    if (!drag) return; const d = drag; drag = null; if (!d.on) return;
    deck.classList.remove('kc-drag');
    if (e.type === 'pointerup' && (d.dy > 120 || d.dy / Math.max(1, e.timeStamp - d.t) > .5)) close(); else { void deck.offsetHeight; deck.style.transform = ''; }
  };
  on('pointerup', drop); on('pointercancel', drop);

  open(); demoTimer = setTimeout(demo, SLOW + BASE + 500);
  if (tiltOk && !$('tilt').hidden) startTilt();
  return () => { isOpen = false; life.abort(); cancelAnimationFrame(glide); cancelAnimationFrame(demoRaf); clearTimeout(demoTimer); removeEventListener('deviceorientation', onTilt); clearTimeout(tipTimer); clearTimeout(holdTimer); };
}
