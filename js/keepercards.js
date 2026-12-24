// Keeper cards (Kyle, Dec 22): a fantasy team's keepers as cards in clear cases. Swipe through them, tap to flip for every
// stat, and tilt the phone (or press, hold and slide) to move the light. Plain DOM: app.js loads this file the first time
// a team is opened and hands it the team, so it always shows the live keepers, ranks, colours and photos.
import { ms, motion, cb } from './motion.js';

const SEEN = 'frk:keepercards:v1';                        // set after the first flip: the tip has done its job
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
// Pearl: a tiny soft image the browser stretches, so the colours melt into each other like the inside of a shell.
const PW = 36, PH = 50;
function pearl(cv, lx, ly) {
  if (cv.width !== PW) { cv.width = PW; cv.height = PH; }
  const g = cv.getContext('2d'), im = g.createImageData(PW, PH), d = im.data, T = Math.PI * 2;
  for (let j = 0, i = 0; j < PH; j++) for (let x0 = 0; x0 < PW; x0++, i += 4) {
    const x = x0 / PW, y = j / PH, p = x * .9 + y * 1.1 + Math.sin(x * 4 + y * 5 + lx * 2) * .16 + lx * .55 + ly * .4;
    const u = (x + y) / 2 - .42 - lx * .38 - ly * .22, a = .1 + .56 * Math.exp(-u * u * 13);
    d[i] = 205 + 50 * Math.cos(T * p); d[i + 1] = 212 + 40 * Math.cos(T * (p + .36)); d[i + 2] = 224 + 31 * Math.cos(T * (p + .68));
    d[i + 3] = 255 * a * quiet(x * W, y * H);
  }
  g.putImageData(im, 0, 0);
}
const drawFinish = (name, cv, lx, ly) => { if (name === 'foil') foil(cv, lx, ly); else if (name === 'pearl') pearl(cv, lx, ly); };

// ---------- One case, front and back ----------
let crown = '';
const cell = ([l, v]) => `<span><b class="${String(v).length > 4 ? 'kc-lg' : ''}">${v}</b><small>${l}</small></span>`;
const label = (p, t, na) => `<div class="kc-label"><span class="kc-cr">${crown}</span><div><b>${esc(t.name)}</b><small>${na ? 'NA keeper' : 'Keeper'} · ${t.season}</small></div><div class="kc-rk"><b>${p.rank}</b><small>Overall</small></div></div><div class="kc-ridge"></div>`;
const RATIO = { sil1: '560/496', sil2: '560/524', sil3: '560/536' };   // the three cap silhouettes' true shapes
const face = p => { const n = /sil[1-3](?=\.webp)/.exec(p.src), r = n && RATIO[n[0]];
  return `<div class="kc-ph ${r ? 'kc-sil' : ''}" ${r ? `style="--ar:${r};--sil:url('${new URL(p.src, document.baseURI).href}')"` : ''}><img src="${p.src}" alt="" draggable="false"></div>`; };
function slab(p, t, k) {
  const na = p.na, size = Math.min(3, 15.5 / (p.last.length * .57)).toFixed(2);
  const name = `<div class="kc-nm"><small>${p.first}</small><b style="font-size:${size}em">${p.last}</b><span>${p.team} • ${p.pos.join('/')}</span></div>`;
  const none = '<p class="kc-none">No MLB stats yet</p>';
  return `<div class="kc-item" data-k="${k}" style="--tc:${p.color}"><div class="kc-fan"><div class="kc-zoom"><div class="kc-flip" role="button" aria-label="${p.first} ${p.last}, flip card">
    <div class="kc-slab kc-f"><div class="kc-rim"><i></i><i></i></div>${label(p, t, na)}<div class="kc-card"><canvas class="kc-shine"></canvas>${name}${face(p)}
      <div class="kc-stats">${p.stats ? p.stats.slice(0, 5).map(cell).join('') : none}</div></div><div class="kc-gloss"><i></i></div><div class="kc-edge"></div></div>
    <div class="kc-slab kc-b" aria-hidden="true"><div class="kc-rim"><i></i><i></i></div>${label(p, t, na)}<div class="kc-card">${name}<div class="kc-bio">${p.club}<br>Age ${p.age ?? '–'}</div><div class="kc-rule"></div>
      <div class="kc-full">${p.stats ? p.stats.map(cell).join('') : none}</div></div><div class="kc-gloss"><i></i></div><div class="kc-edge"></div></div>
  </div></div></div></div>`;
}

const css = () => sheet || (sheet = new Promise((ok, no) => {
  const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../css/keepercards.css', import.meta.url).href, onload: ok, onerror: () => { sheet = null; l.remove(); no(new Error('keepercards.css')); } });
  document.head.append(l);
}));

// team = { name, season, limit: {reg, na}, players: [{ first, last, team, club, color, pos, age, rank, na, src, stats: [[label, value]] | null }] }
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
      it.sheen.forEach(s => { s.style.transform = `translate(${(lx * 34).toFixed(2)}%,${(light.y * 38).toFixed(2)}%)`; });
      if (Math.abs(d) < 1.6) rimAt(it, lag.x - d * .8, lag.y);
      // the slivers at the sides redraw every third frame while the light moves; the middle card always does
      if (Math.abs(d) < 1.6 && (Math.abs(d) < .9 || !glide || tick % 3 === 0)) drawFinish(it.finish, it.shine, lx, light.y);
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
      it.flip.classList.toggle('kc-back', to);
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
    rail.innerHTML = cs.map((p, i) => slab(p, t, i)).join('');
    $('dots').innerHTML = cs.map(() => '<i></i>').join('');
    // Kyle: foil for the NA keepers, pearl for everyone else
    items = [...rail.children].map((el, i) => ({ el, finish: cs[i].na ? 'foil' : 'pearl', d: 0, back: false, turning: false, fan: el.querySelector('.kc-fan'), zoom: el.querySelector('.kc-zoom'), flip: el.querySelector('.kc-flip'), shine: el.querySelector('.kc-shine'), rims: [...el.querySelectorAll('.kc-rim')].map(r => r.children), sheen: el.querySelectorAll('.kc-gloss i') }));
    isOpen = true; measure(); paint(); mark(); void deck.offsetHeight; deck.classList.add('kc-on'); $('scrim').classList.add('kc-on'); spread(true, SLOW, ENTER);
    items[0].sheen[0].animate([{ transform: 'translate(-70%,0)' }, { transform: 'translate(0,0)' }], { duration: SLOW * 1.6, delay: BASE, easing: ENTER, fill: 'backwards' });
    $('dclose').focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return; isOpen = false; cancelAnimationFrame(glide); glide = 0; stopTilt(); endHold();
    spread(false, BASE * .8, EXIT);
    deck.style.transform = ''; deck.classList.remove('kc-on', 'kc-drag'); $('scrim').classList.remove('kc-on');
    setTimeout(done, BASE + 40);
  }
  // ---------- Hint line: the old line slides up and out, the new one follows it in ----------
  const TIP = 'Tap to flip. Hold and slide to move the light';
  let tipTimer = 0, learned = false;                      // the tip stays only until the first flip on this device
  try { learned = !!localStorage.getItem(SEEN); } catch (e) { }
  const rest = () => learned ? '' : TIP;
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
  const aimAt = e => { const r = items[cur].el.getBoundingClientRect(); aim(((e.clientX - r.left) / r.width - .5) * 2.2, ((e.clientY - r.top) / r.height - .5) * 2.2); };
  function endHold() { clearTimeout(holdTimer); if (holding) { holding = false; if (!tiltOn) aim(0, 0); } }
  rail.addEventListener('pointerdown', e => {
    const el = e.target.closest('.kc-item'); clearTimeout(holdTimer);
    if (e.pointerType === 'mouse' || !e.isPrimary || !el || +el.dataset.k !== cur) return;
    holdTimer = setTimeout(() => { holding = moved = true; drag = null; aimAt(e); }, 220);
  });
  rail.addEventListener('pointermove', e => {
    if (holding || (e.pointerType === 'mouse' && !e.buttons && items.length && !tiltOn)) aimAt(e);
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
    bas = null; heard = 0; tiltOn = true; addEventListener('deviceorientation', onTilt);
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
    if (!learned) { learned = true; try { localStorage.setItem(SEEN, '1'); } catch (e) { } say(''); }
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

  open();
  if (tiltOk && !$('tilt').hidden) startTilt();
  return () => { isOpen = false; life.abort(); cancelAnimationFrame(glide); removeEventListener('deviceorientation', onTilt); clearTimeout(tipTimer); clearTimeout(holdTimer); };
}
