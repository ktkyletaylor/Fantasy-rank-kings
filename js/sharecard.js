// Fantasy Rank Kings: shareable graphics (Kyle, Dec 21).
// Draws a Compare card ("Who would you rather have?") or a Prediction card (5 stacked players) on a canvas,
// in the app's look: team-colour panels, player photos, navy frame. Sized for Instagram, X and Facebook.
// Photos are the app's own files (same origin), so the canvas stays exportable.

export const SHARE_SIZES = [
  { id: 'portrait', label: 'Feed', sub: 'IG · FB 4:5', w: 1080, h: 1350 },
  { id: 'square', label: 'Square', sub: 'IG · FB 1:1', w: 1080, h: 1080 },
  { id: 'story', label: 'Story', sub: 'IG · FB 9:16', w: 1080, h: 1920 },
  { id: 'wide', label: 'Post', sub: 'X · FB 16:9', w: 1200, h: 675 }
];

// Kyle (Dec 21): preseason award picks or top-5 picks. Award + league, read by the card's header.
export const PREDICTIONS = [
  ['al-mvp', 'AL MVP', 'hitters'], ['nl-mvp', 'NL MVP', 'hitters'],
  ['al-cy', 'AL Cy Young', 'pitchers'], ['nl-cy', 'NL Cy Young', 'pitchers'],
  ['al-roy', 'AL Rookie of the Year'], ['nl-roy', 'NL Rookie of the Year'],
  ['top5', 'Top 5 picks'], ['hr', 'Home run leaders', 'hitters'], ['k', 'Strikeout leaders', 'pitchers'], ['custom', 'Your own']
];
export const PREDICT_SEASON = 2027;

const NAVY = '#03102E', NAVY2 = '#111B30', GOLD = '#FABD1B', PILL = '#EBEEEF', INK = '#15223D';
const FONT = '"Avenir Next", Figtree, "Helvetica Neue", Arial, sans-serif';
const font = (w, px) => `${w} ${Math.round(px)}px ${FONT}`;

const imgCache = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (!imgCache.has(src)) imgCache.set(src, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }));
  return imgCache.get(src);
}
// photo(p) gives the player's own photo, ESPN headshot, then their silhouette.
async function photoFor(p, photo) {
  for (const src of photo(p)) { const im = await loadImg(src); if (im) return im; }
  return null;
}

// The few stats that say the most, per player type (5x5 cats, as the card's first stat row).
export function keyStats(p) {   // Kyle (Dec 21): the 5x5 categories, same set on the share image and the locked cards
  const s = p.s || {};
  const keys = p.group === 'pitchers' ? [['W', 'w'], ['SV', 'sv'], ['K', 'k'], ['ERA', 'era'], ['WHIP', 'whip']] : [['R', 'r'], ['HR', 'hr'], ['RBI', 'rbi'], ['SB', 'sb'], ['AVG', 'avg']];
  return keys.map(([l, k]) => [l, s[k]]);
}

function fitText(ctx, text, weight, px, maxW, min = 10) {
  let sz = px; ctx.font = font(weight, sz);
  while (sz > min && ctx.measureText(text).width > maxW) { sz -= 1; ctx.font = font(weight, sz); }
  return sz;
}
// Kyle (Dec 22): both last names share one size. A long name first gets slightly tighter letters (up to -3% of the
// size) before the pair shrinks to fit it. Returns { size, track: [a, b] } (track = letter spacing in px).
function pairLast(ctx, names, px, maxW) {
  const can = 'letterSpacing' in ctx, set = t => { if (can) ctx.letterSpacing = `${t}px`; };
  const fit = n => {
    set(0); let sz = fitText(ctx, n, 800, px, maxW);
    if (sz < px && can) { set(-px * 0.03); ctx.font = font(800, px); let t = px; while (t > 10 && ctx.measureText(n).width > maxW) { t -= 1; set(-t * 0.03); ctx.font = font(800, t); } if (t > sz) return [t, -t * 0.03]; }
    return [sz, 0];
  };
  const r = names.map(fit), size = Math.min(r[0][0], r[1][0]);
  set(0);
  return { size, track: r.map(([sz, t]) => sz > size ? 0 : t ? -size * 0.03 : 0) };
}
function lastName(ctx, text, x, y, L, i) {
  ctx.font = font(800, L.size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${L.track[i]}px`;
  ctx.fillText(text, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
const shade = (hex, amt) => {   // amt < 0 darkens
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
  r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k);
  return `rgb(${r},${g},${b})`;
};
// Draw a photo so its bottom sits on y, centred on cx, height h (keeps aspect).
function drawPhoto(ctx, im, cx, bottom, h, alpha = 1) {
  if (!im) return;
  const w = h * im.width / im.height;
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(im, cx - w / 2, bottom - h, w, h); ctx.restore();
}

async function brandBar(ctx, x, y, w, h, u) {
  ctx.fillStyle = NAVY; ctx.fillRect(x, y, w, h);
  const icon = await loadImg('img/app/icon-192.png');
  const is = h * 0.56, gap = 14 * u;
  ctx.font = font(700, h * 0.3);
  const label = 'FANTASY RANK KINGS', tw = ctx.measureText(label).width;
  const total = (icon ? is + gap : 0) + tw;
  let cx = x + (w - total) / 2;
  if (icon) { ctx.save(); rr(ctx, cx, y + (h - is) / 2, is, is, is * 0.22); ctx.clip(); ctx.drawImage(icon, cx, y + (h - is) / 2, is, is); ctx.restore(); cx += is + gap; }
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(label, cx, y + h / 2 + 1);
}

// ------------------------------------------------------------------ Compare
// opts: { a, b (players), title, stats: [[label,key,lowerBetter]], color(p), photo(p), w, h }
export async function drawCompare(canvas, o) {
  const { w, h } = o, u = Math.min(w, h) / 1080, wide = w > h;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const [ia, ib] = await Promise.all([photoFor(o.a, o.photo), photoFor(o.b, o.photo)]);
  if (wide) return drawCompareWide(canvas, ctx, o, ia, ib);
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, w, h);
  const th = Math.round((wide ? 92 : 128) * u * (h > 1500 ? 1.25 : 1)), fb = Math.round((wide ? 70 : 92) * u);
  // header
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  fitText(ctx, o.title || 'Who would you rather have?', 700, th * 0.4, w - 80 * u);
  ctx.fillText(o.title || 'Who would you rather have?', w / 2, th / 2 + 2);
  const top = th, bot = h - fb, half = w / 2;
  const sides = [[o.a, ia, 0], [o.b, ib, half]];
  // halves
  sides.forEach(([p, , x]) => { ctx.fillStyle = o.color(p); ctx.fillRect(x, top, half, bot - top); });
  // names
  const nameTop = top + (wide ? 22 : 40) * u;
  let nameBot = nameTop;
  const L = pairLast(ctx, [o.a.last.toUpperCase(), o.b.last.toUpperCase()], (wide ? 64 : 76) * u, half - 70 * u);
  sides.forEach(([p, , x], j) => {
    const cx = x + half / 2, mw = half - 70 * u;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    let y = nameTop;
    const fs = fitText(ctx, p.first, 600, 34 * u, mw); ctx.fillText(p.first, cx, y); y += fs * 1.15;
    const ls = L.size; lastName(ctx, p.last.toUpperCase(), cx, y, L, j); y += ls * 1.05;
    ctx.font = font(600, 28 * u); ctx.globalAlpha = .85; ctx.fillText(`${p.team}  ·  ${p.pos.join('/')}`, cx, y + 4 * u); ctx.globalAlpha = 1;
    nameBot = Math.max(nameBot, y + 4 * u + 34 * u);
  });
  // photos: as wide as the half allows, sitting on the brand bar
  const tall = Math.min(1, Math.max(0, h / w - 1.25)) * 1.0;   // story: bigger photos, bleeding past the half
  const ph = Math.min((half * (0.92 + tall)) * 342 / 432, (bot - nameBot) * (wide ? 0.62 : 0.5));
  const photoTop = bot - ph;
  // stats between names and photos: values in each half, labels on the grey centre pill (the duel's look)
  const avail = photoTop - nameBot - 24 * u, rowH = (wide ? 62 : 84 + tall * 30) * u;
  // Story (Dec 22): at most 6 rows, pinned under the names, so a clear band stays above the faces for a poll sticker.
  const rows = Math.max(0, Math.min(o.stats.length, tall ? 6 : 99, Math.floor(avail / rowH)));
  if (rows) {
    const st = o.stats.slice(0, rows), y0 = nameBot + (tall ? 0 : Math.min((avail - rows * rowH) / 2, 60 * u)) + 12 * u;
    const pw = 108 * u;
    rr(ctx, half - pw / 2, y0 - 10 * u, pw, rows * rowH + 20 * u, pw / 2); ctx.fillStyle = PILL; ctx.fill();
    st.forEach(([label, key, lower], i) => {
      const cy = y0 + rowH * i + rowH / 2;
      ctx.fillStyle = INK; ctx.font = font(700, 26 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, half, cy + 1);
      const va = parseFloat(o.a.s[key]), vb = parseFloat(o.b.s[key]);
      const lead = isNaN(va) || isNaN(vb) || va === vb ? null : ((lower ? va < vb : va > vb) ? 0 : 1);
      [o.a, o.b].forEach((p, j) => {
        const cx = j ? half + half / 2 + pw / 4 : half / 2 - pw / 4;
        if (lead === j) { rr(ctx, cx - 92 * u, cy - rowH * 0.42, 184 * u, rowH * 0.84, 12 * u); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill(); }
        ctx.fillStyle = '#fff'; ctx.font = font(700, (wide ? 40 : 48) * u);
        ctx.fillText(String(p.s[key] ?? '–'), cx, cy + 2);
      });
    });
  }
  // photos + a soft floor shadow
  sides.forEach(([p, im, x]) => {
    ctx.save(); ctx.beginPath(); ctx.rect(x, top, half, bot - top); ctx.clip();
    const g = ctx.createLinearGradient(0, bot - ph * 0.5, 0, bot); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = g; ctx.fillRect(x, bot - ph * 0.5, half, ph * 0.5);
    drawPhoto(ctx, im, x + half / 2, bot, ph, im && im.width === 560 ? 0.35 : 1);
    ctx.restore();
  });
  // "or" on the seam, low on the jerseys (where the app's play button sits)
  const r = 44 * u, cy = bot - Math.min(ph * 0.42, 150 * u);
  ctx.beginPath(); ctx.arc(half, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 16 * u; ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = INK; ctx.font = font(800, 30 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('OR', half, cy + 2);
  await brandBar(ctx, 0, bot, w, fb, u);
  return canvas;
}

// X / Facebook post size (Kyle, Dec 22): stacked stats got too small in a phone feed. Bigger names and faces,
// and one stat strip across the bottom: label on top, the two values under it, the leader on a tile in their team colour.
async function drawCompareWide(canvas, ctx, o, ia, ib) {
  const { w, h } = o, u = h / 675, half = w / 2;
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, w, h);
  const th = Math.round(64 * u), fb = Math.round(46 * u), sh = o.stats.length ? Math.round(150 * u) : 0;   // no stats = clean image (stats in the post text)
  const top = th, bot = h - fb, stripTop = bot - sh;
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  fitText(ctx, o.title || 'Who would you rather have?', 700, 34 * u, w - 60 * u);
  ctx.fillText(o.title || 'Who would you rather have?', w / 2, th / 2 + 2);
  const sides = [[o.a, ia, 0], [o.b, ib, half]];
  sides.forEach(([p, , x]) => { ctx.fillStyle = o.color(p); ctx.fillRect(x, top, half, stripTop - top); });
  // faces first (big, on the strip), names over the top of them
  const ph = (stripTop - top) * 0.84;
  sides.forEach(([p, im, x], j) => {
    ctx.save(); ctx.beginPath(); ctx.rect(x, top, half, stripTop - top); ctx.clip();
    const g = ctx.createLinearGradient(0, stripTop - ph * 0.45, 0, stripTop); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)');
    ctx.fillStyle = g; ctx.fillRect(x, stripTop - ph * 0.45, half, ph * 0.45);
    drawPhoto(ctx, im, x + half * (j ? 0.68 : 0.32), stripTop, ph, im && im.width === 560 ? 0.35 : 1);
    ctx.restore();
  });
  const L = pairLast(ctx, [o.a.last.toUpperCase(), o.b.last.toUpperCase()], 60 * u, half * 0.66);
  sides.forEach(([p, , x], j) => {
    // Kyle (Dec 22): names hug the centre line (left player right-aligned, right player left-aligned)
    const left = j === 0, tx = left ? x + half - 26 * u : x + 26 * u, mw = half * 0.66;
    ctx.textAlign = left ? 'right' : 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 10 * u;
    let y = top + 22 * u;
    const fs = fitText(ctx, p.first, 600, 30 * u, mw); ctx.fillText(p.first, tx, y); y += fs * 1.12;
    const ls = L.size; lastName(ctx, p.last.toUpperCase(), tx, y, L, j); y += ls * 1.08;
    ctx.font = font(600, 24 * u); ctx.globalAlpha = .9; ctx.fillText(`${p.team}  ·  ${p.pos.join('/')}`, tx, y); ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  });
  // OR on the seam
  const r = 34 * u, oy = top + (stripTop - top) * 0.5;
  ctx.beginPath(); ctx.arc(half, oy, r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14 * u; ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = INK; ctx.font = font(800, 24 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('OR', half, oy + 2);
  // stat strip: the 5x5 cats (age drops out when there are more than five)
  ctx.fillStyle = NAVY2; ctx.fillRect(0, stripTop, w, sh);
  let st = o.stats.length > 5 ? o.stats.filter(x => x[1] !== 'age') : o.stats; st = st.slice(0, 5);
  const cw = (w - 40 * u) / st.length;
  st.forEach(([label, key, lower], i) => {
    const cx = 20 * u + cw * i + cw / 2;
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(20 * u + cw * i, stripTop + 22 * u, 2 * u, sh - 44 * u); }
    ctx.fillStyle = '#B9C3D6'; ctx.font = font(700, 24 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, stripTop + 34 * u);
    const va = parseFloat(o.a.s[key]), vb = parseFloat(o.b.s[key]);
    const lead = isNaN(va) || isNaN(vb) || va === vb ? null : ((lower ? va < vb : va > vb) ? 0 : 1);
    [o.a, o.b].forEach((p, j) => {
      const vx = cx + (j ? 1 : -1) * cw * 0.24, vy = stripTop + 96 * u, tw = cw * 0.44, tH = 64 * u;
      if (lead === j) { rr(ctx, vx - tw / 2, vy - tH / 2, tw, tH, 12 * u); ctx.fillStyle = o.color(p); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2 * u; ctx.stroke(); }
      ctx.fillStyle = lead === j ? '#fff' : 'rgba(255,255,255,.78)'; ctx.font = font(lead === j ? 800 : 600, 40 * u);
      fitText(ctx, String(p.s[key] ?? '–'), lead === j ? 800 : 600, 40 * u, tw - 10 * u);
      ctx.fillText(String(p.s[key] ?? '–'), vx, vy + 2);
    });
  });
  await brandBar(ctx, 0, bot, w, fb, u);
  return canvas;
}

// ------------------------------------------------------------------ Prediction
// opts: { players (up to 5), title, eyebrow, color(p), photo(p), w, h }
export async function drawPrediction(canvas, o) {
  const { w, h } = o, u = Math.min(w, h) / 1080, wide = w > h;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const five = [...o.players.slice(0, 5)];
  const ims = await Promise.all(five.map(p => photoFor(p, o.photo)));
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, w, h);
  const hh = Math.round((wide ? 108 : h > 1500 ? 230 : 170) * u), fb = Math.round((wide ? 64 : 92) * u), pad = (wide ? 18 : 28) * u, gap = (wide ? 8 : 12) * u;
  // header: gold eyebrow + big title
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD; ctx.font = font(700, (wide ? 22 : 28) * u);
  const eb = (o.eyebrow || `My ${PREDICT_SEASON} prediction`).toUpperCase();
  ctx.fillText(eb.split('').join(String.fromCharCode(8202)), w / 2, hh * 0.42);
  ctx.fillStyle = '#fff';
  const ts = fitText(ctx, o.title, 800, (wide ? 48 : 68) * u, w - 2 * pad);
  ctx.fillText(o.title, w / 2, hh * 0.42 + ts * 1.05);
  if (o.locked) {   // Kyle (Dec 21): locked-in predictions carry their date, top right like a stamp
    const lt = o.locked.toUpperCase(), fsz = (wide ? 16 : 20) * u;
    ctx.font = font(700, fsz); const lw = ctx.measureText(lt).width, bw = lw + fsz * 2.6, bh = fsz * 1.9;
    const bx = w - pad - bw, by = wide ? 14 * u : 18 * u;
    rr(ctx, bx, by, bw, bh, bh / 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5 * u; ctx.stroke();
    // little padlock
    const lx = bx + fsz * 0.75, ly = by + bh / 2;
    ctx.fillStyle = GOLD; rr(ctx, lx, ly - fsz * 0.15, fsz * 0.8, fsz * 0.62, 2 * u); ctx.fill();
    ctx.beginPath(); ctx.arc(lx + fsz * 0.4, ly - fsz * 0.15, fsz * 0.26, Math.PI, 0); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(lt, bx + fsz * 1.9, ly + 1);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  }
  // five rows
  const n = 5, rh = (h - hh - fb - pad - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const p = five[i], x = pad, y = hh + i * (rh + gap), rw = w - 2 * pad, rad = 18 * u;
    ctx.save(); rr(ctx, x, y, rw, rh, rad); ctx.clip();
    if (!p) {
      ctx.fillStyle = NAVY2; ctx.fillRect(x, y, rw, rh);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = font(600, Math.min(rh * 0.28, 34 * u)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}. Pick a player`, x + rw / 2, y + rh / 2); ctx.restore(); continue;
    }
    const tc = o.color(p);
    const g = ctx.createLinearGradient(x, 0, x + rw, 0); g.addColorStop(0, shade(tc, 0.08)); g.addColorStop(1, shade(tc, -0.22));
    ctx.fillStyle = g; ctx.fillRect(x, y, rw, rh);
    // Kyle (Dec 21): place far left, photo right after it (tucked a little behind the number), then the name
    const big = Math.min(rh * 0.62, 120 * u), fx = x + 26 * u;
    ctx.font = font(800, big); const colW = ctx.measureText('4').width, sufW = big * 0.34;
    const phH = rh * 1.0, phW = phH * 432 / 342, pcx = fx + colW + sufW - 34 * u + phW / 2 - phW * 0.08;   // Kyle: overlap place and photo more
    drawPhoto(ctx, ims[i], pcx, y + rh, phH, ims[i] && ims[i].width === 560 ? 0.35 : 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.save();   // Kyle: no drop shadow on the place
    ctx.fillStyle = i === 0 ? GOLD : '#fff'; ctx.font = font(800, big);
    const num = String(i + 1); ctx.fillText(num, fx, y + rh / 2 + big * 0.36);
    const nw = ctx.measureText(num).width;
    ctx.font = font(700, big * 0.32); ctx.fillText(['ST', 'ND', 'RD', 'TH', 'TH'][i], fx + nw + 4 * u, y + rh / 2 - big * 0.12);
    ctx.restore();
    const tx = pcx + phW * 0.42 + 12 * u, mw = x + rw - tx - 22 * u;
    // Kyle (Dec 21): a prediction shows no stats, just place, photo, name, team and position, bigger.
    const side = false, lines = false;
    const ls = Math.min(rh * 0.3, 74 * u), cs = 0;
    const hF = ls * 0.52 * 1.25, hL = ls * 0.95, hM = ls * 0.46 * 1.5, hS = lines ? cs * 1.5 + ls * 0.25 : 0;
    let ty = y + (rh - (hF + hL + hM + hS)) / 2;
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
    fitText(ctx, p.first, 600, ls * 0.52, mw); ctx.fillText(p.first, tx, ty); ty += hF;
    fitText(ctx, p.last.toUpperCase(), 800, ls, mw); ctx.fillText(p.last.toUpperCase(), tx, ty - ls * 0.08); ty += hL;
    ctx.globalAlpha = .88; ctx.font = font(600, ls * 0.46); ctx.fillText(`${(o.teamName && o.teamName(p.team)) || p.team}  ·  ${p.pos.join('/')}`, tx, ty + ls * 0.1); ctx.globalAlpha = 1; ty += hM;
    if (lines) {
      const st = keyStats(p).filter(([, v]) => v != null && v !== '–');
      let sx = tx; const by = ty + ls * 0.2, bh = cs * 1.5;
      ctx.textBaseline = 'middle';
      st.forEach(([l, v]) => {
        ctx.font = font(700, cs); const vt = String(v), vw = ctx.measureText(vt).width;
        ctx.font = font(600, cs * 0.78); const lw = ctx.measureText(l).width;
        const bw = vw + lw + 22 * u; if (sx + bw > x + rw - 16 * u) return;
        rr(ctx, sx, by, bw, bh, 8 * u); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = font(600, cs * 0.78); ctx.globalAlpha = .8; ctx.fillText(l, sx + 8 * u, by + bh / 2 + 1); ctx.globalAlpha = 1;
        ctx.font = font(700, cs); ctx.fillText(vt, sx + 14 * u + lw, by + bh / 2 + 1);
        sx += bw + 10 * u;
      });
    }
    if (side) {   // right-aligned chips, centred on the row
      const st = keyStats(p).filter(([, v]) => v != null && v !== '–'), bh = cs * 1.9;
      let ex = x + rw - 20 * u; ctx.textBaseline = 'middle';
      [...st].reverse().forEach(([l, v]) => {
        ctx.font = font(700, cs); const vt = String(v), vw = ctx.measureText(vt).width;
        ctx.font = font(600, cs * 0.7); const lw = ctx.measureText(l).width;
        const bw = Math.max(vw, lw) + 24 * u; if (ex - bw < tx + 260 * u) return;
        const bx = ex - bw, by = y + (rh - bh) / 2;
        rr(ctx, bx, by, bw, bh, 10 * u); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.font = font(600, cs * 0.7); ctx.globalAlpha = .8; ctx.fillText(l, bx + bw / 2, by + bh * 0.3); ctx.globalAlpha = 1;
        ctx.font = font(700, cs); ctx.fillText(vt, bx + bw / 2, by + bh * 0.66);
        ex = bx - 10 * u;
      });
      ctx.textAlign = 'left';
    }
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
  await brandBar(ctx, 0, h - fb, w, fb, u);
  return canvas;
}

// Share the PNG through the phone's share sheet (Instagram, X, Facebook, Messages...), else download it.
export async function shareCanvas(canvas, name, text) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], `${name}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { return e && e.name === 'AbortError' ? 'cancelled' : 'failed'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
