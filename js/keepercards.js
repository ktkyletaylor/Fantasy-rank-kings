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
// Calmer along the top so the logo and KEEPER (and the name on the back) stay readable with no shadow on them (Kyle, Dec 26), easing back up with no visible edge.
const quiet = (x, y) => 1 - .65 * Math.exp(-Math.pow(Math.hypot(x / W * .8, y / H * 3.4), 4));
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
    const q = quiet(x * W, y * H), deep = 1 - (1 - q) * .42;           // and a little deeper there, so white type holds on the pale colours
    d[i] = (R + (255 - R) * fold) * deep; d[i + 1] = (G + (255 - G) * fold) * deep; d[i + 2] = (B + (255 - B) * fold) * deep;
    d[i + 3] = 255 * Math.min(.93, A / S + fold * .3) * q;
  }
  g.putImageData(im, 0, 0);
}
// Future Stars: a small engraved gold seal by the shoulder of the NA keepers, like a sticker on the card (Kyle, Dec 27, "Gold",
// picked from six; it replaced a rainbow foil). Lines, rim and lettering light up as the light moves. Lettering shapes from
// Barlow Condensed (SIL Open Font License). Drawn in a 90 by 90 box.
const SEAL = 90, FUTURE = 'M44.4 -55.8H24.9Q24.5 -55.8 24.3 -55.3L22.8 -42.7Q22.8 -42.2 23.2 -42.2H33.9Q34.4 -42.2 34.7 -41.9Q35 -41.5 34.9 -41L33.4 -29.1Q33.4 -28.6 33 -28.2Q32.6 -27.9 32.1 -27.9H21.5Q21.1 -27.9 20.9 -27.4L17.7 -1.2Q17.6 -0.7 17.2 -0.4Q16.9 0 16.4 0H2.6Q2.1 0 1.8 -0.4Q1.5 -0.7 1.6 -1.2L9.9 -68.8Q10 -69.3 10.4 -69.7Q10.7 -70 11.2 -70H46.1Q47.2 -70 47.2 -68.8L45.7 -57Q45.6 -56.5 45.2 -56.2Q44.9 -55.8 44.4 -55.8ZM45.9 -16.9Q45.9 -19.2 46.1 -20.4L52 -68.8Q52.1 -69.3 52.5 -69.7Q52.8 -70 53.3 -70H67.1Q67.6 -70 67.9 -69.7Q68.2 -69.3 68.1 -68.8L62 -18.8L61.9 -17.7Q61.9 -15.7 62.9 -14.6Q63.8 -13.4 65.4 -13.4Q67.3 -13.4 68.6 -14.9Q69.8 -16.4 70.1 -18.8L76.3 -68.8Q76.3 -69.3 76.7 -69.7Q77.1 -70 77.6 -70H91.3Q92.4 -70 92.4 -68.8L86.4 -20.4Q85.2 -10.8 79 -5Q72.7 0.8 63.6 0.8Q55.4 0.8 50.7 -4Q45.9 -8.8 45.9 -16.9ZM141.5 -68.8 140.1 -57Q140 -56.5 139.7 -56.2Q139.3 -55.8 138.8 -55.8H126.7Q126.2 -55.8 126.2 -55.3L119.5 -1.2Q119.5 -0.7 119.1 -0.4Q118.7 0 118.2 0H104.5Q103.4 0 103.4 -1.2L110.1 -55.3Q110.1 -55.8 109.7 -55.8H98.1Q97.6 -55.8 97.3 -56.2Q97 -56.5 97.1 -57L98.5 -68.8Q98.6 -69.3 99 -69.7Q99.4 -70 99.9 -70H140.5Q141 -70 141.3 -69.7Q141.6 -69.3 141.5 -68.8ZM141.5 -16.9Q141.5 -19.2 141.7 -20.4L147.6 -68.8Q147.7 -69.3 148.1 -69.7Q148.4 -70 148.9 -70H162.7Q163.2 -70 163.5 -69.7Q163.8 -69.3 163.7 -68.8L157.6 -18.8L157.5 -17.7Q157.5 -15.7 158.4 -14.6Q159.4 -13.4 161 -13.4Q162.9 -13.4 164.2 -14.9Q165.4 -16.4 165.7 -18.8L171.9 -68.8Q171.9 -69.3 172.3 -69.7Q172.7 -70 173.2 -70H186.9Q188 -70 188 -68.8L182 -20.4Q180.8 -10.8 174.6 -5Q168.3 0.8 159.2 0.8Q151 0.8 146.2 -4Q141.5 -8.8 141.5 -16.9ZM212.3 -1 209 -27.5Q208.9 -27.9 208.5 -27.9H207.1Q206.7 -27.9 206.5 -27.4L203.3 -1.2Q203.2 -0.7 202.9 -0.4Q202.5 0 202 0H188.2Q187.7 0 187.4 -0.4Q187.1 -0.7 187.2 -1.2L195.5 -68.8Q195.6 -69.3 196 -69.7Q196.3 -70 196.8 -70H217.7Q225.4 -70 229.9 -65.1Q234.3 -60.2 234.3 -52Q234.3 -49.6 234.1 -48.3Q233.4 -42.7 230.9 -38.2Q228.3 -33.8 224.4 -31.1Q224.2 -31 224.1 -30.9Q224 -30.7 224.1 -30.5L228.8 -1.4V-1.2Q228.8 0 227.7 0H213.5Q212.4 0 212.3 -1ZM209.9 -55.3 208.2 -41.1Q208.2 -40.6 208.6 -40.6H211.3Q214.3 -40.6 216.2 -43Q218.1 -45.5 218.1 -49.8Q218.1 -52.7 216.8 -54.2Q215.5 -55.8 213.2 -55.8H210.5Q210.1 -55.8 209.9 -55.3ZM277.7 -55.8H258.2Q257.8 -55.8 257.6 -55.3L256.1 -42.7Q256.1 -42.2 256.5 -42.2H267.2Q267.7 -42.2 268 -41.9Q268.3 -41.5 268.2 -41L266.7 -29.1Q266.7 -28.6 266.3 -28.2Q265.9 -27.9 265.4 -27.9H254.8Q254.4 -27.9 254.2 -27.4L252.7 -14.7Q252.5 -14.2 253.1 -14.2H272.6Q273.1 -14.2 273.4 -13.9Q273.7 -13.5 273.6 -13L272.2 -1.2Q272.1 -0.7 271.7 -0.4Q271.3 0 270.8 0H235.9Q235.4 0 235.1 -0.4Q234.8 -0.7 234.9 -1.2L243.2 -68.8Q243.3 -69.3 243.7 -69.7Q244 -70 244.5 -70H279.4Q280.5 -70 280.5 -68.8L279 -57Q278.9 -56.5 278.6 -56.2Q278.2 -55.8 277.7 -55.8Z', STARS = 'M2.6 -15.1Q2.6 -16 2.8 -17.8L3.1 -20.9Q3.2 -21.4 3.6 -21.8Q4 -22.1 4.5 -22.1H18Q19.1 -22.1 19.1 -20.9L18.8 -18.6L18.7 -17.6Q18.7 -15.7 19.6 -14.6Q20.6 -13.4 22.1 -13.4Q24 -13.4 25.4 -14.9Q26.7 -16.5 26.7 -19Q26.7 -20.9 25.2 -22.7Q23.6 -24.5 19.2 -28.1Q15 -31.5 12.5 -34Q10 -36.5 8.2 -40.2Q6.3 -43.8 6.3 -48.5Q6.3 -55 9.2 -60.1Q12.1 -65.2 17.2 -68Q22.3 -70.8 28.7 -70.8Q36.8 -70.8 41.6 -66.2Q46.4 -61.7 46.4 -54.1Q46.4 -53.2 46.2 -51.2L45.9 -48.8Q45.8 -48.3 45.4 -48Q45 -47.6 44.5 -47.6H31.1Q30 -47.6 30 -48.8L30.4 -51.6Q30.6 -53.8 29.7 -55.2Q28.7 -56.6 26.9 -56.6Q25 -56.6 23.6 -54.9Q22.3 -53.2 22.3 -50.6Q22.3 -48.5 23.9 -46.5Q25.4 -44.6 29.5 -41.2Q34.6 -36.9 37.2 -34.2Q39.7 -31.6 41.2 -28.6Q42.8 -25.5 42.8 -21.6Q42.8 -20.8 42.6 -18.8Q41.5 -9.8 35.4 -4.5Q29.2 0.8 20.3 0.8Q12.1 0.8 7.4 -3.6Q2.6 -7.9 2.6 -15.1ZM96.3 -68.8 94.9 -57Q94.8 -56.5 94.5 -56.2Q94.1 -55.8 93.6 -55.8H81.5Q81 -55.8 81 -55.3L74.3 -1.2Q74.3 -0.7 73.9 -0.4Q73.5 0 73 0H59.3Q58.2 0 58.2 -1.2L64.9 -55.3Q64.9 -55.8 64.5 -55.8H52.9Q52.4 -55.8 52.1 -56.2Q51.8 -56.5 51.9 -57L53.3 -68.8Q53.4 -69.3 53.8 -69.7Q54.2 -70 54.7 -70H95.3Q95.8 -70 96.1 -69.7Q96.4 -69.3 96.3 -68.8ZM116.2 -1.1 116 -9.8Q116.1 -10 115.9 -10.2Q115.7 -10.3 115.5 -10.3H105Q104.4 -10.3 104.4 -9.8L102.2 -1.1Q101.9 0 100.8 0H87Q85.8 0 86.2 -1.3L108.5 -68.9Q108.8 -70 109.9 -70H125.7Q126.9 -70 126.9 -68.9L132.5 -1.3V-1Q132.5 0 131.4 0H117.3Q116.2 0 116.2 -1.1ZM108.5 -23.1H115Q115.5 -23.1 115.5 -23.6L114.8 -46.4Q114.8 -46.8 114.6 -46.8Q114.4 -46.8 114.2 -46.4L108.2 -23.6Q108.2 -23.1 108.5 -23.1ZM163.5 -1 160.2 -27.5Q160.1 -27.9 159.7 -27.9H158.3Q157.9 -27.9 157.7 -27.4L154.5 -1.2Q154.4 -0.7 154.1 -0.4Q153.7 0 153.2 0H139.4Q138.9 0 138.6 -0.4Q138.3 -0.7 138.4 -1.2L146.7 -68.8Q146.8 -69.3 147.2 -69.7Q147.5 -70 148 -70H168.9Q176.6 -70 181.1 -65.1Q185.5 -60.2 185.5 -52Q185.5 -49.6 185.3 -48.3Q184.6 -42.7 182.1 -38.2Q179.5 -33.8 175.6 -31.1Q175.4 -31 175.3 -30.9Q175.2 -30.7 175.3 -30.5L180 -1.4V-1.2Q180 0 178.9 0H164.7Q163.6 0 163.5 -1ZM161.1 -55.3 159.4 -41.1Q159.4 -40.6 159.8 -40.6H162.5Q165.5 -40.6 167.4 -43Q169.3 -45.5 169.3 -49.8Q169.3 -52.7 168 -54.2Q166.7 -55.8 164.4 -55.8H161.7Q161.3 -55.8 161.1 -55.3ZM187.2 -15.1Q187.2 -16 187.4 -17.8L187.7 -20.9Q187.8 -21.4 188.2 -21.8Q188.6 -22.1 189.1 -22.1H202.6Q203.7 -22.1 203.7 -20.9L203.4 -18.6L203.3 -17.6Q203.3 -15.7 204.2 -14.6Q205.2 -13.4 206.7 -13.4Q208.6 -13.4 210 -14.9Q211.3 -16.5 211.3 -19Q211.3 -20.9 209.8 -22.7Q208.2 -24.5 203.8 -28.1Q199.6 -31.5 197.1 -34Q194.6 -36.5 192.8 -40.2Q190.9 -43.8 190.9 -48.5Q190.9 -55 193.8 -60.1Q196.7 -65.2 201.8 -68Q206.9 -70.8 213.3 -70.8Q221.4 -70.8 226.2 -66.2Q231 -61.7 231 -54.1Q231 -53.2 230.8 -51.2L230.5 -48.8Q230.4 -48.3 230 -48Q229.6 -47.6 229.1 -47.6H215.7Q214.6 -47.6 214.6 -48.8L215 -51.6Q215.2 -53.8 214.2 -55.2Q213.3 -56.6 211.5 -56.6Q209.6 -56.6 208.3 -54.9Q206.9 -53.2 206.9 -50.6Q206.9 -48.5 208.5 -46.5Q210 -44.6 214.1 -41.2Q219.2 -36.9 221.8 -34.2Q224.3 -31.6 225.9 -28.6Q227.4 -25.5 227.4 -21.6Q227.4 -20.8 227.2 -18.8Q226.1 -9.8 220 -4.5Q213.8 0.8 204.9 0.8Q196.7 0.8 192 -3.6Q187.2 -7.9 187.2 -15.1Z';
let sealArt = null;
function seal(cv, lx, ly) {
  const Z = 4, c = SEAL / 2, R = 40, tau = Math.PI * 2, go = lx * 2.2 + ly * 1.6, lean = -Math.PI / 20, A = sealArt || (sealArt = [new Path2D(FUTURE), new Path2D(STARS)]);
  if (cv.width !== SEAL * Z) cv.width = cv.height = SEAL * Z;
  const g = cv.getContext('2d'); g.setTransform(Z, 0, 0, Z, 0, 0); g.clearRect(0, 0, SEAL, SEAL);
  const ring = (n, out, inn, x, y) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? inn : out; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
  const gold = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
  // the toothed rim: gold that brightens where it faces the light (older phones get a straight sweep)
  const f = g.createConicGradient ? g.createConicGradient(0, c, c) : g.createLinearGradient(5, 5, 85, 85);
  for (let i = 0; i <= 72; i++) f.addColorStop(i / 72, gold([150, 98, 16], [255, 236, 160], Math.pow(Math.abs(Math.cos(i / 72 * tau - go)), 5)));
  ring(20, R + 2.5, R - 1.5, c, c); g.fillStyle = '#080D1B'; g.fill();
  ring(20, R, R - 4, c, c); g.fillStyle = f; g.fill();
  // the engraving: turned ovals, each lit on its own, with a plain band across for the words
  g.save(); g.beginPath(); g.arc(c, c, R - 6, 0, tau); g.fillStyle = '#1A1405'; g.fill(); g.clip(); g.lineWidth = .42;
  for (let k = 0; k < 30; k++) { const t = k / 30 * tau; g.strokeStyle = gold([112, 74, 14], [255, 232, 150], Math.pow(Math.abs(Math.cos(t - go * 1.4)), 4)); g.beginPath(); g.ellipse(c + Math.cos(t) * 13, c + Math.sin(t) * 13, 24, 13, t, 0, tau); g.stroke(); }
  g.translate(c, c); g.rotate(lean); g.fillStyle = '#1A1405'; g.fillRect(-40, -20, 80, 41); g.fillStyle = '#E3B23C'; g.fillRect(-40, -20.6, 80, 1); g.fillRect(-40, 20.4, 80, 1); g.restore();
  // the words, with a glint that slides across them
  const m = c + lx * 40, q = g.createLinearGradient(m - 26, 0, m + 26, 14); q.addColorStop(0, '#E9B93F'); q.addColorStop(.5, '#FFFBE6'); q.addColorStop(1, '#E9B93F'); g.fillStyle = q;
  ring(5, 5.4, 2.2, c - 2, c - 24); g.fill();
  const type = (p, k, dx, dy) => { g.save(); g.translate(c, c); g.rotate(lean); g.scale(k, k); g.translate(dx, dy); g.fill(p); g.restore(); };
  type(A[0], .205, -141, -4); type(A[1], .25, -117, 78);
}
const drawFinish = (name, cv, lx, ly, m) => { if (name === 'foil') foil(cv, lx, ly); else if (name === 'pearl') pearl(cv, lx, ly, m); };

// ---------- One case, front and back ----------
// The front is a classic bordered card (Kyle, Dec 27, picked from ten): cream stock, a picture window that holds the finish and
// a big KEEPER behind the player, then the position in a team colour tab with the name beside it. KEEPER is drawn from Anton
// (SIL Open Font License).
const KEEPER = '<svg class="kc-word" viewBox="3.8 -85.9 269.9 85.9" preserveAspectRatio="none" fill="#fff" aria-hidden="true"><path d="M3.8 0V-85.9H20.8V-51.5L28.8 -85.9H46.1L36.5 -46.6L48.1 0H30.3L20.9 -41.6V0ZM53 0V-85.9H87.4V-69.3H70.5V-52.6H86.7V-36.4H70.5V-16.7H88.5V0ZM96.2 0V-85.9H130.6V-69.3H113.7V-52.6H129.9V-36.4H113.7V-16.7H131.7V0ZM139.3 0V-85.9H162.1Q169.2 -85.9 173.4 -82.8Q177.5 -79.6 179.3 -73.7Q181.1 -67.9 181.1 -59.8Q181.1 -52 179.6 -46.2Q178.1 -40.4 174.2 -37.2Q170.4 -34 163.2 -34H156.2V0ZM156.2 -49.5H157.2Q162 -49.5 163.1 -52.1Q164.2 -54.8 164.2 -60.1Q164.2 -64.9 163.1 -67.6Q162.1 -70.3 158.1 -70.3H156.2ZM188.6 0V-85.9H222.9V-69.3H206V-52.6H222.3V-36.4H206V-16.7H224.1V0ZM231.7 0V-85.9H258.1Q264.7 -85.9 268.1 -82.9Q271.4 -79.9 272.6 -74.5Q273.7 -69.1 273.7 -61.9Q273.7 -54.8 271.9 -50.6Q270.2 -46.4 265.2 -44.8Q269.3 -44 270.9 -40.8Q272.5 -37.6 272.5 -32.5V0H255.6V-33.6Q255.6 -37.4 254.1 -38.3Q252.5 -39.2 249.1 -39.2V0ZM249.2 -54.1H253.4Q256.9 -54.1 256.9 -61.9Q256.9 -66.9 256.1 -68.5Q255.4 -70 253.2 -70H249.2Z"/></svg>';
// Print colours that hold up on cream: a pale team colour (Tampa Bay's light blue) is deepened until it reads.
const lum = c => c.map(v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const ink = (hex, need) => { let c = rgb(hex); while ((lum([246, 241, 230]) + .05) / (lum(c) + .05) < need) c = c.map(v => v * .94); return `rgb(${c.map(Math.round).join()})`; };
// The position tab is a padlock: this is its shackle, standing in the picture (Kyle, Dec 27: a lock "incorporated in a clever way")
const SHACKLE = '<svg class="kc-lock" viewBox="0 0 36 28" fill="none" aria-hidden="true"><path stroke="#F6F1E6" stroke-width="10.5" d="M7 30V17a11 11 0 0 1 22 0v13"/><path stroke="currentColor" stroke-width="6" d="M7 30V17a11 11 0 0 1 22 0v13"/></svg>';
let crown = '';
// The maker's mark: the RNK Kings logo, all white (Kyle, Dec 26)
const LOGO = '<svg viewBox="0 0 159 159" fill="#fff" fill-rule="evenodd" aria-hidden="true"><path d="M24.3382 97.6665H19.538V112.295H0V55.6416H23.7487C32.451 55.6416 38.6829 57.0932 42.4445 59.9963C46.2062 62.8994 48.087 68.2829 48.087 76.1467C48.087 84.0106 46.0097 89.6336 41.855 93.0159L47.4132 112.295H27.5384L24.3382 97.6665ZM24.3675 81.7893C27.0138 81.7893 28.337 79.9009 28.337 76.124C28.337 72.3471 26.8518 70.4586 23.8815 70.4586H19.75V81.7893H24.3675ZM51.5217 55.6416V112.295H70.8725V89.2108L84.8017 112.295H103.902V55.6416H84.5514V77.1191L70.5388 55.6416H51.5217ZM128.399 93.4387V112.295H109.054V55.6416H128.399V75.6817L137.988 55.6416H157.166L144.273 83.0381L158 112.295H138.572L128.399 93.4387ZM124.622 157.136V135.265H110.223L110.281 144.738H112.03V147.662L110.048 147.721C107.911 147.721 106.492 147.029 105.793 145.645C105.093 144.261 104.743 142.048 104.743 139.008C104.743 135.967 104.879 133.842 105.151 132.634C105.346 131.776 105.657 131.201 106.084 130.908C106.512 130.616 107.085 130.363 107.804 130.148C108.523 129.934 110.058 129.827 112.409 129.827C114.76 129.827 118.734 130.08 124.33 130.587V120.353L122.115 119.827C120.638 119.515 118.656 119.193 116.169 118.862C113.682 118.531 111.447 118.365 109.465 118.365C102.82 118.365 98.098 119.866 95.2999 122.868C92.5017 125.87 91.1027 131.133 91.1027 138.657C91.1027 142.321 91.365 145.343 91.8897 147.721C92.4143 150.099 93.3567 152.165 94.7169 153.919C96.0771 155.674 97.9522 156.931 100.342 157.691C102.732 158.451 105.618 158.832 108.999 158.832C112.38 158.832 117.587 158.266 124.622 157.136ZM13.5874 157.971V145.075L20.7324 157.971H34.3784L24.5449 137.962L33.7927 119.226H20.3225L13.5874 132.931V119.226H0V157.971H13.5874ZM35.2378 119.226V157.971H48.9892V119.226H35.2378ZM52.427 157.971V119.226H65.5324L75.189 133.914V119.226H88.5243V157.971H75.3615L65.7623 142.184V157.971H52.427ZM157.387 130.325C151.972 129.744 148.035 129.454 145.577 129.454C143.119 129.454 141.689 129.522 141.285 129.657C140.882 129.793 140.68 130.073 140.68 130.499C140.68 130.925 140.911 131.254 141.372 131.486C141.833 131.718 143.282 132.105 145.721 132.647C148.16 133.189 150.157 133.721 151.712 134.244C153.268 134.766 154.67 135.502 155.918 136.45C157.166 137.398 157.992 138.56 158.395 139.934C158.798 141.308 159 143.156 159 145.478C159 150.278 157.733 153.703 155.198 155.755C152.663 157.806 148.842 158.832 143.734 158.832C141.276 158.832 138.693 158.657 135.985 158.309C133.278 157.961 131.194 157.612 129.735 157.264L127.488 156.742L128.064 146.465C133.94 147.317 138.76 147.742 142.524 147.742C144.521 147.742 145.52 147.297 145.52 146.407C145.52 146.02 145.289 145.739 144.828 145.565C144.367 145.391 143.119 145.149 141.084 144.84C135.707 143.988 132.049 142.662 130.109 140.863C128.17 139.063 127.2 136.111 127.2 132.009C127.2 126.783 128.448 123.203 130.945 121.268C133.441 119.333 137.281 118.365 142.466 118.365C146.115 118.365 150.397 118.733 155.313 119.468L157.733 119.874L157.387 130.325Z"/><path d="M18.9945 21.1326L0 0V47.5483H158V0L138.142 21.1326L118.284 0L98.4262 21.1326L78.5683 0L58.7104 21.1326L38.8525 0L18.9945 21.1326ZM33 20.3502L38.6569 14.6273L44.3137 20.3502H33ZM78.6569 14.6273L73 20.3502L78.6569 26.073L84.3137 20.3502L78.6569 14.6273ZM118.657 26.073L124.314 20.3502H113L118.657 26.073ZM20.7568 36.1991C22.1897 36.1991 23.3514 35.024 23.3514 33.5743C23.3514 32.1246 22.1897 30.9494 20.7568 30.9494C19.3238 30.9494 18.1622 32.1246 18.1622 33.5743C18.1622 35.024 19.3238 36.1991 20.7568 36.1991ZM102.054 33.5743C102.054 35.5072 100.505 37.0741 98.5946 37.0741C96.684 37.0741 95.1351 35.5072 95.1351 33.5743C95.1351 31.6414 96.684 30.0745 98.5946 30.0745C100.505 30.0745 102.054 31.6414 102.054 33.5743ZM59.6757 39.699C63.0192 39.699 65.7297 36.9569 65.7297 33.5743C65.7297 30.1917 63.0192 27.4496 59.6757 27.4496C56.3321 27.4496 53.6216 30.1917 53.6216 33.5743C53.6216 36.9569 56.3321 39.699 59.6757 39.699ZM139.189 37.2682C135.88 39.2011 132.302 39.199 131.197 37.2635C130.093 35.328 131.88 32.1921 135.189 30.2592C138.498 28.3263 142.077 28.3284 143.181 30.2639C144.286 32.1994 142.498 35.3353 139.189 37.2682Z"/></svg>';
const cell = ([l, v]) => `<span><b class="${String(v).length > 4 ? 'kc-lg' : ''}">${v}</b><small>${l}</small></span>`;
const label = (p, t, na) => `<div class="kc-label"><span class="kc-cr">${crown}</span><div><b>${esc(t.name)}</b><small>${na ? 'NA keeper' : 'Keeper'} · ${t.season}</small></div><div class="kc-rk"><b>${p.rank}</b><small>Overall</small></div></div><div class="kc-ridge"></div>`;
const RATIO = { sil1: '560/496', sil2: '560/524', sil3: '560/536' };   // the three cap silhouettes' true shapes
const face = p => { const n = /sil[1-3](?=\.webp)/.exec(p.src), r = n && RATIO[n[0]];
  return `<div class="kc-ph ${r ? 'kc-sil' : ''}" ${r ? `style="--ar:${r};--sil:url('${new URL(p.src, document.baseURI).href}')"` : ''}><img src="${p.src}" alt="" draggable="false"></div>`; };
function slab(p, t, k, m) {
  const pos = p.pos.join('/'), tab = Math.max(5.2, pos.length * .86 + .8).toFixed(2); // a longer position list gets a wider tab
  const na = p.na, size = Math.min(2.7, (24.2 - tab) / (p.last.length * .57)).toFixed(2);
  const name = `<div class="kc-strip"><div class="kc-tab" style="width:${tab}em"><b style="font-size:${Math.min(2, (tab - .6) / (pos.length * .66)).toFixed(2)}em">${pos}</b><small>${p.team}</small>${SHACKLE}</div><div class="kc-nm"><small class="kc-top"><span>${p.first}</span><span class="kc-tm" style="font-size:${Math.max(.62, Math.min(.85, (22.4 - tab - p.first.length * .76) / (t.name.length * .76))).toFixed(2)}em">${esc(t.name)}</span></small><b style="font-size:${size}em">${p.last}</b></div></div>`;
  const none = '<p class="kc-none">No MLB stats yet</p>';
  return `<div class="kc-item" data-k="${k}" style="--tc:${p.color};--pr:${ink(p.color, 4.8)};--tab:${ink(p.color, 3.6)};--g1:${INKS[m.ink][0]};--g2:${INKS[m.ink][4]}"><div class="kc-fan"><div class="kc-zoom"><div class="kc-flip" role="button" aria-label="${p.first} ${p.last}, flip card">
    <div class="kc-slab kc-f"><div class="kc-rim"><i></i><i></i></div>${label(p, t, na)}<div class="kc-card kc-front"><div class="kc-win"><canvas class="kc-shine"></canvas>${KEEPER}</div>${name}<span class="kc-logo">${LOGO}</span>${face(p)}${na ? '<canvas class="kc-future"></canvas>' : ''}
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
      if (Math.abs(d) < 1.6 && (Math.abs(d) < .9 || !glide || tick % 3 === 0)) { drawFinish(it.finish, it.back && it.shineB ? it.shineB : it.shine, lx, light.y, it.mesh); if (it.future && !it.back) seal(it.future, lag.x - d, lag.y); }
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
    items = [...rail.children].map((el, i) => ({ el, mesh: mesh[i], finish: cs[i].na ? 'foil' : 'pearl', d: 0, back: false, turning: false, fan: el.querySelector('.kc-fan'), zoom: el.querySelector('.kc-zoom'), flip: el.querySelector('.kc-flip'), shine: el.querySelector('.kc-shine'), future: el.querySelector('.kc-future'), rims: [...el.querySelectorAll('.kc-rim')].map(r => r.children), sheen: el.querySelectorAll('.kc-gloss i') }));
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
