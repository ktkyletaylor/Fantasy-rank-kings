// The Rankings tab, tiers, and the sheets that open from it (positions, tier names, photo view stat).
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../vendor/preact-htm.js';
import { useSlideSelect } from './slidesel.js';
import { Icon } from '../icons.js';
import { SPORTS, BY_ID, PIPELINE, etaGroup } from '../data.js';
import { tipSeen, tipsAuto } from '../tour.js';
import { Presence, ms, ease } from '../motion.js';
import { AdRow, adEvery } from '../ads.js';
import { isAuction, priceOf, isSetPrice, byPrice, playRows, snapRows } from '../auction.js';
import { useRankRoll, FilterChips } from '../moments.js';
import { nm, cx, statLabel, VLABEL, isV, useAdp, adpGap, Sheet, Header, IconBtn, TextBtn, haptic, TIERDRAG, reduceMotion } from './shared.js';
import { colsFor, applyV, LeadBtn, ColHead, leadersOf, sortByV, useRowWindow, rkCell, posPick, posCycler, PlayerRow, sortByPct, sortByStat, rowActions, statKeys } from './table.js';
import { useReorder, SEAM0, usePullDown, useTierSpread, holdTierDrag, holdLift, tierSwipe, TierSeam, tierFold, unfoldRows } from './gestures.js';
import { LeagueBtn } from './leagues.js';
import * as S from '../store.js';
import { snapBoard, swapBoard } from './boardswap.js';

let pullTipPlayed = false; const TIP_PLAYS = 4;   // the Pull to open positions reveal: once per launch, at most 4 launches

export function Rankings({ s, set, ui }) {
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState([]);
  const board = s.board;
  const tableRef = useRef(null), folds = useRef(null);
  useLayoutEffect(() => { folds.current && folds.current(); });   // folded tiers first: the row window measures after it
  const win = useRowWindow(tableRef);
  const sRef = useRef(s); sRef.current = s;
  // Kyle: tap a stat heading to sort by it; tap it again to go back to the rankings.
  const [sort, setSort] = useState(null);                // { group, key }
  useEffect(() => { setSort(null); }, [board, edit]);
  // Kyle: tap the rank heading to switch between overall rank and position rank (the board's position,
  // or the player's main position on Overall / Hitters / Pitchers).
  // Kyle (Dec 24): the Prospects board numbers its players 1 to 17 among themselves unless he taps over to overall rank.
  const pros = board === 'prospects';
  // Kyle (Dec 25, "Should that be one of our ranking options?"): a third number on Prospects, MLB Pipeline's Top 100 rank
  // (– outside it). Tap the heading: Prospect -> Pipeline -> Overall. His order never changes.
  const brm = pros ? (s.prospRank === 'overall' ? 'overall' : s.prospRank === 'pipe' ? 'pipe' : 'pos') : s.boardRankMode === 'pos' ? 'pos' : 'overall';
  const nextBrm = () => set(S.update(s, x => { if (pros) x.prospRank = brm === 'pos' ? 'pipe' : brm === 'pipe' ? 'overall' : 'pos'; else x.boardRankMode = brm === 'pos' ? 'overall' : 'pos'; }));
  const isPosBoard = !['overall', 'hitters', 'pitchers'].includes(board);
  const boardRankOf = id => brm === 'pipe' ? (PIPELINE.ranks[id] && PIPELINE.ranks[id][1]) || '–' : brm === 'pos' ? S.boardRank(s, isPosBoard ? board : posPick(s, id), id) : S.overallRank(s, id);
  // Kyle (Dec 21): a bouncing blue "Pull to open positions" bar teaches the pull until it has been used once.
  const [pullTip, setPullTip] = useState(() => { try { return !localStorage.getItem('frk:pulltip:v1'); } catch (e) { return false; } });
  // Kyle (Dec 22): no dipping arrow. The bar sits fully closed, slides open (pushing the list down like a small pull)
  // to show the words, holds, then slides shut. Once per app launch, at most TIP_PLAYS launches, never after a real pull.
  const tipWait = edit || (tipsAuto() && !tipSeen('rankings'));
  const [tipOpen, setTipOpen] = useState(false);
  useEffect(() => {
    if (!pullTip || tipWait || pullTipPlayed) return;
    let t1, t2, lastScroll = 0; const el = tableRef.current;
    const onS = () => { lastScroll = Date.now(); }; el && el.addEventListener('scroll', onS, { passive: true });
    const busy = () => Date.now() - lastScroll < 900 || document.querySelector('.sheet, .pcard, .dragging, .lifted') || document.hidden;
    const go = () => {
      if (busy()) { t1 = setTimeout(go, 1500); return; }
      let n = 0; try { n = +localStorage.getItem('frk:pulltipn:v1') || 0; } catch (e) { }
      pullTipPlayed = true; if (n >= TIP_PLAYS) return;
      try { localStorage.setItem('frk:pulltipn:v1', String(n + 1)); } catch (e) { }
      setTipOpen(true); t2 = setTimeout(() => setTipOpen(false), matchMedia('(prefers-reduced-motion: reduce)').matches ? 2200 : 2800);
    };
    t1 = setTimeout(go, 1200);
    return () => { clearTimeout(t1); clearTimeout(t2); el && el.removeEventListener('scroll', onS); };
  }, [pullTip, tipWait]);
  usePullDown(tableRef, () => { setTipOpen(false); if (pullTip) { setPullTip(false); try { localStorage.setItem('frk:pulltip:v1', '1'); } catch (e) { } } ui.sheet({ type: 'boards', from: 'pull' }); }, !edit);
  const tierOK = !edit && !S.activeFilterChips(s.filters).length && !sort;
  const landRef = useRef(null), foldRef = useRef(null);
  const [seam, setSeam] = useTierSpread(tableRef, tierOK, null, (n, h) => landRef.current && landRef.current(n, h, false), foldRef);
  // Kyle (Dec 22): the round + (bottom right) adds a tier the same way pulling two rows apart does: the two players
  // nearest the middle of the screen part, the seam opens between them, then the new tier's name is ready to type.
  // It always lands between two players, never right against a tier that is already there.
  // Tells the tips (tour.js) via a 'frk:tierplus' window event; 'frk:tiersaved' fires when any new tier is saved.
  const plusRaf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(plusRaf.current), []);
  // Kyle (Dec 22): adding a tier never brings up the keyboard (tap the name later to rename). The gap opens a little
  // wider than a header, the list moving half up and half down so the spot stays put, holds a beat with the players
  // above and below lit, then settles to header height and the suggested name rises in.
  const SEAM_OPEN = 64;
  const tweenSeam = (from, to, dur, done) => {
    const el = tableRef.current, t0 = performance.now(), E = ease('move'); let last = from;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur), h = from + (to - from) * E(t);
      if (el) el.scrollTop += (h - last) / 2; last = h;
      setSeam(x => x ? { ...x, h, auto: true } : x);
      if (t < 1) plusRaf.current = requestAnimationFrame(step); else done && done();
    };
    cancelAnimationFrame(plusRaf.current); plusRaf.current = requestAnimationFrame(step);
  };
  const openSeam = n => {
    setSeam({ n, h: 0, phase: 'pull', auto: true, plus: true, lit: true });
    tweenSeam(0, SEAM_OPEN, ms('slow'), () => { haptic(); setTimeout(() => landRef.current && landRef.current(n, SEAM_OPEN, true), 380); });
  };
  landRef.current = (n, h, plus) => {
    setSeam(x => x ? { ...x, n, lit: true, phase: 'pull' } : { n, h, phase: 'pull', lit: true });
    tweenSeam(h, 44, ms('base'), () => { setSeam(null); landTier(n, plus); });
  };
  const addTierHere = () => {
    const el = tableRef.current; if (!el || seam) return;
    const r = el.getBoundingClientRect(), mid = r.top + r.height * 0.45, taken = new Set(tiers.map(t => t[0]));
    let n = null, bd = 1e9;
    for (const row of el.querySelectorAll(':scope>.prow[data-n]')) {
      const k = +row.dataset.n, b = row.getBoundingClientRect(), prev = row.previousElementSibling;
      if (!k || k >= ids.length || taken.has(k) || 'shut' in row.dataset || !prev || !prev.classList.contains('prow') || b.bottom < r.top + 60 || b.top > r.bottom - 90) continue;
      const d = Math.abs(b.top - mid); if (d < bd) { bd = d; n = k; }
    }
    if (n == null) for (let k = 1; k < ids.length; k++) if (!taken.has(k)) { n = k; break; }
    if (n == null) return;
    openSeam(n);
    try { dispatchEvent(new CustomEvent('frk:tierplus', { detail: { board, tiers: tiers.length } })); } catch (e) { }
  };
  // Kyle (Dec 22): tap a tier's name to rename it; swipe it left to remove it (see tierSwipe).
  const [tOpenKey, setTOpen] = useState(null); const tOpen = useRef(null);
  const closeOpenTier = () => { const o = tOpen.current; if (o) { o.put(0); tOpen.current = null; setTOpen(null); } };
  useEffect(() => {
    if (!tOpenKey) return;
    const off = e => { const o = tOpen.current; if (o && !(e.target.closest && e.target.closest('.tdel') && o.el.contains(e.target))) { closeOpenTier(); if (o.el.contains(e.target)) TIERDRAG.until = performance.now() + 400; } };
    document.addEventListener('pointerdown', off, true); return () => document.removeEventListener('pointerdown', off, true);
  }, [tOpenKey]);
  useEffect(() => { closeOpenTier(); }, [board, edit]);
  const removeTier = (key, el) => {
    // Slides the rest of the way off, then the gap closes and the rows below rise into it.
    tOpen.current = null; setTOpen(null);
    const face = el.querySelector(':scope>.tface'), del = el.querySelector(':scope>.tdel');
    if (face) face.style.transform = `translateX(${-el.offsetWidth}px)`; if (del) del.style.width = el.offsetWidth + 'px';
    setTimeout(() => { el.style.height = el.offsetHeight + 'px'; el.offsetHeight; el.classList.add('gone'); el.style.height = '0px'; }, ms('base'));
    setTimeout(() => dropTier(key), ms('base') * 2 + 20);
  };
  // Kyle (Dec 22): the name is a read-only field; a tap makes it editable and focuses it inside the tap itself, which is
  // what iOS needs to bring the keyboard up (and keep it up). Done/Enter or tapping away saves.
  const tapTier = (e, key) => {
    const inp = e.currentTarget;
    if ((TIERDRAG.until || 0) > performance.now() || TIERDRAG.on || tOpen.current) return;
    const row = inp.closest('.tier'); row && row.classList.add('renaming');
    inp.readOnly = false; inp.blur(); inp.focus({ preventScroll: true }); const L2 = inp.value.length; try { inp.setSelectionRange(L2, L2); } catch (_) { }
  };
  const endRename = (e, key, name) => {
    const inp = e.currentTarget; if (inp.readOnly) return;
    inp.readOnly = true; const row = inp.closest('.tier'); row && row.classList.remove('renaming');
    const v = inp.value.trim();
    if (!v || v === name) { inp.value = name; if (row) { row.classList.add('tinted'); setTimeout(() => row.classList.remove('tinted'), ms('slow') + 50); } return; }
    renameTier(key, v); const nk = key.slice(0, key.length - name.length) + v;
    setFresh(nk + '~'); setTimeout(() => setFresh(null), ms('slow') + 200);
  };
  const [fresh, setFresh] = useState(null);
  useEffect(() => { tableRef.current && applyV(tableRef.current, 0); }, [board, edit]);
  const adp = useAdp(s);
  const adpOn = !!s.adpCol && adp.meta.id !== 'off';   // Kyle's ADP plan: optional column, default view stays uncluttered
  VLABEL.adp = adp.meta.sample ? 'ADP*' : 'ADP';
  const c = colsFor(s, board, adpOn, true);
  if (adpOn) { c.vk = {}; s.order[s.sport].forEach((id, i) => { const o = adp.rows[id]; c.vk[id] = { adp: o ? o.overall : null, adpd: adpGap(o, i + 1) }; }); }
  // Kyle (Dec 25): the Prospects board leads with MLB Pipeline's ETA year ("–" where we haven't read one).
  if (pros) { c.vk = c.vk || {}; Object.entries(PIPELINE.eta).forEach(([id, y]) => { c.vk[id] = { ...(c.vk[id] || {}), eta: y }; }); }
  useEffect(() => { if (sort && isV(sort.key) && !adpOn) setSort(null); }, [adpOn]);
  const all = S.boardIds(s);
  const ranked = S.applyFilters(s, all);
  // Kyle (Dec 19): a Photo view, like a league leaders board: headshot in the row and one stat column.
  // Tap the stat heading to pick the hitter stat and the pitcher stat, and whether the list is in order by it.
  const photo = s.rowView === 'photo' && !edit;
  // Kyle (Dec 23): in the photo view, switching position cascades the headshots in, top to bottom: each photo rises
  // from below inside its own frame (the .thumb clips it). Fast, and only for rows on screen (the rest fill as you scroll).
  const casBoard = useRef(s.board);
  useLayoutEffect(() => {
    const was = casBoard.current; casBoard.current = s.board;
    if (was !== s.board && swapBoard(tableRef.current)) return;   // Kyle (Dec 23): the list cascades to the new position
    if (!photo || was === s.board || reduceMotion()) return;
    const t = tableRef.current; if (!t) return;
    const go = () => {
      const tr = t.getBoundingClientRect(), D = Math.min(260, ms('base')), easing = getComputedStyle(t).getPropertyValue('--e-enter').trim() || 'ease-out';
      let i = 0;
      t.querySelectorAll('.prow.photo .thumb').forEach(th => {
        const r = th.getBoundingClientRect(); if (r.bottom <= tr.top || r.top >= tr.bottom) return;
        const im = th.querySelector('img,.sil'); if (!im) return;
        // The `translate` property stacks on the image's own centring transform, so a photo still loading (width 0) can't drift sideways.
        const delay = Math.min(i++, 12) * 30, rise = () => im.animate([{ translate: '0 105%' }, { translate: '0 0' }], { duration: D, delay, easing, fill: 'backwards' });
        if (im.tagName !== 'IMG' || (im.complete && im.naturalWidth)) { rise(); return; }
        // A photo still loading waits below its frame and rises once it has loaded and decoded.
        im.style.translate = '0 105%';
        const go2 = () => { im.style.translate = ''; rise(); };
        im.addEventListener('load', () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(go2), { once: true });
        im.addEventListener('error', go2, { once: true });
      });
    };
    requestAnimationFrame(go);
  }, [s.board, photo]);
  const oneKey = g => { if (sort && sort.group === g) return sort.key; const want = (s.oneStat || {})[g], ks = (c.sections.find(x => x.group === g) || {}).keys || [];
    return ks.includes(want) ? want : ks.find(k => k !== 'age' && !isV(k)) || ks.find(k => !isV(k)); };
  const oneSort = photo && !!s.oneSort && !sort;
  const cycleOne = (g, dir) => { const ks = statKeys(s, g), i = ks.indexOf(oneKey(g));
    const k = ks[(i + dir + ks.length) % ks.length]; setSort(null); set(S.update(s, x => { x.oneStat = { ...(x.oneStat || {}), [g]: k }; })); };
  // Kyle (Dec 20): Auction format lists the board by price (highest first) instead of rank; tap a price to set it.
  const auc = isAuction(s) && !edit;
  const ids0 = sort ? (isV(sort.key) ? (c.vk ? sortByV(ranked, sort.key, c.vk) : ranked) : sortByStat(ranked, sort)) : oneSort ? sortByPct(ranked, oneKey) : auc ? byPrice(s, ranked) : ranked;
  // Kyle (Dec 25, "A toggleable tier?"): ETA tiers, switched on in the columns sheet. The board groups by ETA year (his order
  // inside each year, players with no ETA last) under plain headings; his own tiers come back when it's off. No moving here.
  const etaView = pros && s.prospTiers === 'eta' && !sort && !oneSort && !auc;
  const ids = etaView ? ids0.map((id, i) => [id, PIPELINE.eta[id] || 9999, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]) : ids0;
  useLayoutEffect(() => { playRows(tableRef.current); });
  // Kyle (Dec 23): if the rows on screen ever come out in a different order from the saved one (after a move or a board
  // switch), draw the whole list again from scratch. Cheap: one pass over the rows. At most one redraw per order, so it can't loop.
  const [gen, setGen] = useState(0), fixedFor = useRef('');
  useLayoutEffect(() => {
    const t = tableRef.current; if (!t) return;
    const got = t.querySelectorAll(':scope > .prow[data-pid]');
    let bad = got.length !== ids.length;
    for (let i = 0; !bad && i < got.length; i++) if (got[i].dataset.pid !== ids[i]) bad = true;
    if (!bad) return;
    const sig = board + '|' + ids.join();
    if (fixedFor.current === sig) return;
    fixedFor.current = sig; console.warn('Rankings rows were drawn out of order; redrawing'); setGen(g => g + 1);
  });
  useRankRoll(tableRef, [s.sport, board, brm, auc, JSON.stringify(s.posPick || 0)].join('|'), s.order[s.sport].join() + (board === 'prospects' ? '|' + S.boardIds(s, board).join() : ''), boardRankOf);   // Kyle (Dec 23): ranks roll to their new number when a player lands
  const showLead = s.highlight !== false;                // Kyle: Compare's highlight star, next to the filter, toggles the leaders (one setting for both)
  c.leaders = showLead ? leadersOf(ids, c) : null;
  const chips = S.activeFilterChips(s.filters);
  const priceBtn = id => html`<button class=${cx('pricebtn', isSetPrice(s, id) && 'set')} aria-label=${`${nm(BY_ID[id])}, $${priceOf(s, id)}. Tap to set the price.`}
    onClick=${e => { e.stopPropagation(); ui.sheet({ type: 'price', id, fromBoard: true }); }}><sup>$</sup>${priceOf(s, id)}</button>`;
  const filtered = chips.length > 0 || !!sort || oneSort || auc || etaView; // (auction: price sets the order, so no tiers or dragging)
  // a stat sort shows a flat list, like a filter (no tiers, no reordering)
  const tiers = (s.tiers[s.sport] || {})[board] || [];
  const actions = rowActions(s, set, ui);

  // Flat list of tiers + players for editing.
  const items = [];
  // Kyle (Dec 26, "Pinch to collapse a tier!"): a folded tier shows its heading and how many players are inside.
  const shutNames = new Set(filtered ? [] : S.shutTiers(s, board)); let head = null;
  const pushTier = t => { head = { t: 'tier', name: t[1], at: t[0], key: 't' + t[0] + t[1], shut: shutNames.has(t[1]), n: 0 }; items.push(head); };
  ids.forEach((id, i) => {
    if (!filtered) tiers.filter(t => t[0] === i).forEach(pushTier);
    if (etaView && (i === 0 || etaGroup(ids[i - 1]) !== etaGroup(id))) items.push({ t: 'tier', eta: true, name: etaGroup(id), at: i, key: 'eta' + etaGroup(id) });
    if (head) head.n++;
    items.push({ t: 'p', id, key: id, shut: !!(head && head.shut) });
  });
  if (!filtered) tiers.filter(t => t[0] >= ids.length).forEach(pushTier);
  const openTier = name => { if (sNow.current.board === board) set(S.setShut(sNow.current, board, name, false)); };
  // After a move or a removed heading: a tier that would swallow a player you can see opens, so nobody disappears into it.
  const showAll = ns => {
    const l = S.shutTiers(ns, board); if (!l.length || filtered) return ns;
    const seen = new Set(items.filter(x => x.t === 'p' && !x.shut).map(x => x.id)), ts = ns.tiers[ns.sport][board] || [];
    S.boardIds(ns, board).forEach((id, i) => { if (!seen.has(id)) return; const t = ts.filter(x => x[0] <= i).pop(); if (t && l.includes(t[1])) ns = S.setShut(ns, board, t[1], false); });
    return ns;
  };
  const dropped = useRef(null), foldBoard = useRef(null);
  folds.current = () => {
    const t = tableRef.current; if (!t) return;
    const hide = new Set(items.filter(x => x.t === 'p' && x.shut).map(x => x.id)), same = foldBoard.current === board, opened = []; foldBoard.current = board;
    t.querySelectorAll(':scope>.prow[data-pid]').forEach(el => {
      const want = hide.has(el.dataset.pid), had = 'shut' in el.dataset;
      if (want && !had) el.dataset.shut = ''; else if (!want && had) { delete el.dataset.shut; opened.push(el); }
    });
    const d = dropped.current; dropped.current = null;
    if (same && opened.length) unfoldRows(t, opened, d && t.querySelector(`:scope>.prow[data-pid="${CSS.escape(d)}"]`), win.sync);
  };
  const tierAt = y => {                                   // the tier heading over this spot on the screen
    const t = tableRef.current, hs = t ? [...t.querySelectorAll(':scope>.tier[data-key]')].filter(h => h.getBoundingClientRect().top <= y) : [], el = hs[hs.length - 1];
    return el && [el, items.find(x => x.t === 'tier' && !x.eta && x.key === el.dataset.key)];
  };
  foldRef.current = {
    start: y => { const a = tierAt(y); if (!a || !a[1] || a[1].shut) return null; closeOpenTier(); const name = a[1].name;
      return tierFold(tableRef.current, a[0], y, () => { const c = sNow.current; if (c.board === board) set(S.setShut(c, board, name, true)); }, win.sync); },
    open: y => { const a = tierAt(y); if (!a || !a[1] || !a[1].shut || y > a[0].getBoundingClientRect().bottom) return false; haptic(); openTier(a[1].name); return true; }
  };
  const foldBtn = it => html`<button class="tct" tabindex=${it.shut ? 0 : -1} aria-hidden=${!it.shut} aria-label=${`Open ${it.name}, ${it.n} player${it.n === 1 ? '' : 's'}`}
    onPointerDown=${e => e.stopPropagation()} onClick=${() => { if ((TIERDRAG.until || 0) < performance.now()) openTier(it.name); }}><span>${it.n} player${it.n === 1 ? '' : 's'}</span><${Icon} n="down" s=${20} /></button>`;

  const pidx = {}; ids.forEach((id, i) => { pidx[id] = i; });
  const sNow = useRef(s); sNow.current = s;
  const commit = (from, to) => {
    const was = { master: s.order[s.sport].slice(), pros: s.prospOrder, tiers: ((s.tiers[s.sport] || {})[board] || []).map(t => t.slice()) };
    const next = items.slice(); const [m] = next.splice(from, 1);
    if (m.t === 'tier') while (next[to] && next[to].t === 'p' && next[to].shut) to++;   // a heading never lands inside a folded tier
    next.splice(to, 0, m);
    const order = next.filter(x => x.t === 'p').map(x => x.id);
    // one player moved: he goes in front of / behind his new neighbour overall, the players between slide one (store placeInBoard)
    let ns = m.t === 'p' ? S.placeInBoard(s, items.filter(x => x.t === 'p').map(x => x.id), order, m.id, board) : S.writeBoardOrder(s, board, order);
    if (!filtered) {
      let n = 0; const nt = [];
      next.forEach(x => { if (x.t === 'p') n++; else nt.push([n, x.name]); });
      ns = showAll(S.setTiers(ns, board, S.reflowTiers(s, nt)));
    }
    dropped.current = m.t === 'p' ? m.id : null; set(ns);
    // Kyle (Dec 24, "I do see how an undo would be helpful"): every move offers Undo, which slides him back to his old spot.
    const rk = m.t === 'p' && (brm === 'pos' ? S.boardRank(ns, isPosBoard ? board : posPick(ns, m.id), m.id) : S.overallRank(ns, m.id));
    ui.toast(m.t === 'p' ? `Moved ${BY_ID[m.id].last} to ${rk}` : `Moved ${m.name}`, '', { label: 'Undo', run: () => {
      const cur = sNow.current; if (cur.board !== board) return;
      let us = JSON.parse(JSON.stringify(cur)); us.order[us.sport] = was.master;   // the whole overall order, not just this board
      if (was.pros) us.prospOrder = was.pros; else delete us.prospOrder;   // and the Prospects board's own
      if (!filtered) us = S.setTiers(us, board, was.tiers);
      snapRows(); set(us);
      requestAnimationFrame(() => {                       // his old spot may be off screen: glide there
        const t = tableRef.current; if (!t) return;
        const el = t.querySelector(`[data-key="${CSS.escape(m.key)}"]`), h = t.clientHeight;
        const y = el ? el.offsetTop : (from / Math.max(1, items.length)) * t.scrollHeight;
        if (y < t.scrollTop + 60 || y > t.scrollTop + h - 140) t.scrollTo({ top: Math.max(0, y - h / 2), behavior: reduceMotion() ? 'auto' : 'smooth' });
      });
    } });
  };
  const liveR = { rank: boardRankOf, group: id => brm === 'pos' && !isPosBoard ? posPick(s, id) : '',
    after: (rowIds, me) => {   // the numbers rows will show after the drop: try the move on the order, then rank as usual
      // rowIds are only the rows drawn on screen: rebuild the whole list with him beside the same neighbour
      const old = items.filter(x => x.t === 'p').map(x => x.id), k = rowIds.indexOf(me), nids = old.filter(id => id !== me);
      const nb = rowIds[k + 1], pb = rowIds[k - 1];
      nids.splice(nb != null ? nids.indexOf(nb) : pb != null ? nids.indexOf(pb) + 1 : old.indexOf(me), 0, me);
      const ns = board === 'prospects' ? { ...s, prospOrder: nids } : { ...s, order: { ...s.order, [s.sport]: S.placeOrder(s.order[s.sport], old, nids, me) } };
      if (brm === 'pipe') return boardRankOf;   // Pipeline's number doesn't move with his order
      return id => brm === 'pos' ? S.boardRank(ns, isPosBoard ? board : posPick(ns, id), id) : S.overallRank(ns, id);
    } };
  const ro = useReorder(items.length, commit, liveR);
  const tsys = S.tierSystem(s);
  // Numbered / Clubhouse: name by where the tier sits among the others (re-flowed on save anyway).
  const orderName = n => S.presetName(tsys, tiers.filter(t => t[0] < n).length, tiers.length + 1);
  const putTiers = list => S.setTiers(s, board, S.reflowTiers(s, list));

  const addTier = () => {
    const at = sel.length ? Math.min(...sel.map(id => ids.indexOf(id))) : 0;
    const name = suggestTier(at);
    const next = S.reflowTiers(s, [...tiers, [at, name]]);
    set(S.setTiers(s, board, next));
    ui.toast(`Added “${(next.find(t => t[0] === at) || [0, name])[1]}”. Drag it to where the tier starts.`);
  };
  // Kyle: suggest a tier name that fits where the new tier lands. n = how many players sit above it.
  const suggestTier = n => {
    if (tsys.num) return orderName(n);
    return S.suggestTier(s, tiers, n);   // Kyle (Dec 24): always a real name of its own (js/tiernames.js), never "Lower" or "Fringe" + the tier above
  };
  const seamText = useRef(null);
  const moveSeam = e => holdTierDrag(e, tableRef.current, seam.n, n => { setSeam(x => x && { ...x, n }); return null; });
  // Press and hold any row or tier to lift it and move it (commit is the same one Edit mode's grips use).
  const lift = e => { if (seam || (e.currentTarget.classList.contains('tier') && e.currentTarget.classList.contains('shut')) || e.target.closest('.ractions, button:not(.tapfor), input:not([readonly])')) return; holdLift(e, tableRef.current, (from, to) => { commit(from, to); return items[from].key === items[from].id ? items[from].id : null; }, null, liveR); };
  const landTier = (n, viaPlus) => {
    const name = suggestTier(n);
    if (viaPlus && ui.tipOnce) setTimeout(() => ui.tipOnce('tier'), ms('slow'));
    try { dispatchEvent(new CustomEvent('frk:tiersaved', { detail: { board, name } })); } catch (e) { }
    const next = S.reflowTiers(s, [...tiers, [n, name]]);
    set(S.setTiers(s, board, next));
    const nm = (next.find(t => t[0] === n && (t[1] === name || !tiers.some(o => o[0] === n && o[1] === t[1]))) || [n, name])[1];
    setFresh('t' + n + nm); setTimeout(() => setFresh(null), ms('slow') + 400);
  };
  const saveSeam = name => {
    const n = seam.n, viaPlus = !!seam.plus; setSeam(null); seamText.current = null;
    if (viaPlus && ui.tipOnce) setTimeout(() => ui.tipOnce('tier'), ms('slow'));   // first tier from the +: the tier tip teaches +, pull-apart and renaming
    try { dispatchEvent(new CustomEvent('frk:tiersaved', { detail: { board, name } })); } catch (e) { }
    const next = S.reflowTiers(s, [...tiers, [n, name]]);
    set(S.setTiers(s, board, next));
    const nm = (next.find(t => t[0] === n && (t[1] === name || !tiers.some(o => o[0] === n && o[1] === t[1]))) || [n, name])[1];
    setFresh('t' + n + nm); setTimeout(() => setFresh(null), ms('slow') + 200);
  };
  const shutSeam = () => { seamText.current = null; setSeam(x => x && { ...x, h: 0, phase: 'shut' }); setTimeout(() => setSeam(null), ms('base')); };
  const renameTier = (key, name) => { const i = tiers.findIndex(t => ('t' + t[0] + t[1]) === key); if (i >= 0) set(S.nameTier(s, i, name, true)); };
  // Kyle (Dec 24, "lose the dropdown. On tap it goes into an edit mode"): tapping a name types over it, as before, and "Edit"
  // slides in on the right to open the name picker. Anything typed so far is saved first.
  const openNames = (e, it) => {
    const i = tiers.findIndex(t => t[0] === it.at && t[1] === it.name), inp = e.currentTarget.closest('.tier').querySelector('.tn');
    if (inp) inp.blur(); ui.sheet({ type: 'tiername', i });
  };
  const tierName = it => html`<div class="tn2"><input class="tn" readonly tabindex="-1" value=${it.name} aria-label=${`Tier ${it.name}. Tap to rename.`} enterkeyhint="done" autocomplete="off"
                  onMouseDown=${e => { if (e.currentTarget.readOnly) e.preventDefault(); }} onClick=${e => tapTier(e, it.key)}
                  onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.currentTarget.value = it.name; e.currentTarget.blur(); } }}
                  onBlur=${e => endRename(e, it.key, it.name)} /></div><button class="tedit" tabindex="-1" aria-label="Pick a tier name" onPointerDown=${e => e.stopPropagation()} onMouseDown=${e => e.preventDefault()} onClick=${e => openNames(e, it)}>Edit</button>`;
  const dropTier = key => set(showAll(putTiers(tiers.filter(t => ('t' + t[0] + t[1]) !== key))));
  const toggleSel = id => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  useSlideSelect(tableRef, { on: edit, rowSel: '.prow[data-pid]', idOf: r => r.dataset.pid, getSel: () => sel, setSel });   // Kyle (Dec 24): slide on the circles

  const sub = html`
    <${Presence} show=${!!(edit)} render=${m => html`<div class=${cx('editbar', m)}>
      <label class="esel"><b>${s.format === 'H2H Categories' ? 'H2H' : s.format}</b><select class="ovl" aria-label="Scoring and draft" value=${`${S.scoringOf(s)} ${S.draftOf(s)}`} onChange=${e => { const [scoring, draft] = e.target.value.split(' '); set(S.setFormat(s, { scoring, draft })); }}>
        ${S.DRAFTS.flatMap(([d]) => S.SCORING.map(([v, l]) => html`<option value=${`${v} ${d}`} selected=${S.scoringOf(s) === v && S.draftOf(s) === d}>${l}${d === 'Auction' ? ' auction' : ''}</option>`))}</select><${Icon} n="down" s=${24} /></label>
      <button class="esel" onClick=${() => ui.sheet({ type: 'cols', group: c.group || 'hitters', rank: auc ? null : 'board' })}><b>Categories</b><${Icon} n="down" s=${24} /></button>
      <button class="esel" onClick=${() => ui.sheet({ type: 'tiersys' })}><b>Tiers</b><${Icon} n="down" s=${24} /></button>
    </div>`} />
    <${Presence} show=${chips.length > 0} render=${m => html`<div class=${cx('chipbar', m)}>
      <button class="chipx" aria-label="Clear filters" onClick=${() => ui.confirm({ text: 'Are you sure you want to clear the filter?', action: 'Clear filter results', onYes: () => set(S.update(s, x => { x.filters = S.initialState().filters; })) })}><${Icon} n="x" s=${20} /></button>
      <${FilterChips} chips=${chips} onDrop=${(k, n) => set(S.dropFilter(sRef.current, k, n))} />
    </div>`} />`;

  // Ads preview: one ad slot after every round of players (N = league teams), counted on the rows showing.
  const adAfter = new Map(); { const N = adEvery(s); let n = 0; items.forEach(it => { if (it.t !== 'tier' && ++n % N === 0) adAfter.set(it.id, n / N); }); }
  return html`<div class="screen">
    <${Header} title=${S.boardLabel(board)} onTitle=${() => ui.sheet({ type: 'boards' })} sub=${sub}
      right=${html`        ${/* Kyle (Dec 23): Leaders in the filter sheet = photos; the star beside the filter = the gold highlight, in both views */ ''}${!edit && html`<${LeagueBtn} s=${s} ui=${ui} />`}${!edit && !auc && html`<${LeadBtn} s=${s} set=${set} />`}<${IconBtn} n="filter" label="Filter" active=${chips.length > 0} onClick=${() => ui.sheet({ type: 'filter' })} />
        <${TextBtn} onClick=${() => { setEdit(!edit); setSel([]); }}>${edit ? 'Done' : 'Edit'}</${TextBtn}>`} />
    <div class=${cx('pulltip', (!pullTip || tipWait || !tipOpen) && 'off')} aria-hidden="true" onClick=${() => { if (tipOpen) { setTipOpen(false); ui.sheet({ type: 'boards', from: 'pull' }); } }}><div><${Icon} n="down" s=${18} /><span>Pull to open positions</span></div></div>
    <div class="pullhint ball" aria-hidden="true"><i class="pbbg"></i><i class="pblane"><i class="pbroll"><svg class="pbspin" viewBox="0 0 24 24" width="17" height="17"><mask id="pbseam"><rect width="24" height="24" fill="#fff" /><path class="pbsm" d=${SEAM0[0]} fill="none" stroke="#000" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" /><path class="pbtk" d=${SEAM0[1]} fill="none" stroke="#000" stroke-width="0.9" stroke-linecap="round" /></mask><circle cx="12" cy="12" r="11" fill="#fff" mask="url(#pbseam)" /></svg></i></i></div>
    <div class=${cx('scroll body rtable', tierOK && !filtered && 'fabpad', edit && 'editing', c.sections[0] && c.sections[0].group === 'all' && c.sections[0].keys.length === 1 && 'share1')} ref=${tableRef}>
      ${sort && html`<style key="sortcss">${`.rtable .prow .sec${isV(sort.key) ? '' : `[data-g="${sort.group}"]`} .cv[data-k="${sort.key}"]{background:var(--sortcol);align-self:stretch;height:auto;display:flex;align-items:center;justify-content:center}`}</style>`}
      <${ColHead} key="colhead" s=${s} c=${edit || photo ? null : c} onCols=${() => ui.sheet({ type: 'cols', group: c.group || 'hitters', rank: auc ? null : 'board' })}
        right=${photo && (() => { const lbl = [...new Set(c.sections.map(sec => statLabel(sec.group, oneKey(sec.group))))].join(' / ');
          // Kyle (Dec 20): chevron sits right next to the stat; tap the stat to switch in order (best first) vs your rank, tap the chevron to pick the stat.
          return html`<span class="onehead"><button class=${cx('cv', 'sortable', oneSort && 'on')} aria-pressed=${oneSort} aria-label=${`Showing ${lbl}, ${oneSort ? 'in order, best first' : 'in your rank order'}. Tap to switch.`}
            onClick=${() => { setSort(null); set(S.update(s, x => { x.oneSort = !s.oneSort; })); tableRef.current && (tableRef.current.scrollTop = 0); }}>${oneSort && html`<i class="onearr" aria-hidden="true">▼</i>`}${lbl}</button><button class="onechev" aria-label="Choose the stat" onClick=${() => ui.sheet({ type: 'onestat', groups: c.sections.map(x => x.group) })}><${Icon} n="down" s=${16} /></button></span>`; })()}
        label=${edit ? 'Player' : auc ? html`<span class="rmode">Auction value</span>` : html`<button class="rmode" onClick=${nextBrm} aria-label=${`Showing ${brm === 'pipe' ? 'MLB Pipeline' : brm === 'pos' ? (pros ? 'prospect' : 'position') : 'overall'} rank. Tap to switch.`}>${brm === 'pipe' ? 'Pipeline' : brm === 'pos' ? (pros ? 'Prospect' : 'Position') : 'Overall'}</button>`}
        sort=${sort} onSort=${(group, key) => { setSort(x => x && x.group === group && x.key === key ? null : { group, key }); tableRef.current && (tableRef.current.scrollTop = 0); }} />
      ${!ids.length && html`<div class="empty" key="empty"><${Icon} n="find" s=${34} /><p>No players match these filters yet.</p></div>`}
      ${items.flatMap((it, k) => it.t === 'tier'
        ? html`<div class=${cx('tier', it.shut && 'shut', edit && 'editing', !edit && 'swipe', ro.dragging === k && 'lifted', fresh === it.key && 'fresh', fresh === it.key + '~' && 'tinted')} key=${it.key + '~' + gen} data-key=${it.key} ref=${el => { if (el) ro.refs.current[k] = el; }} style=${ro.styleFor(k)}
            data-k=${edit || filtered ? null : k} onPointerDown=${edit || filtered ? null : e => { if (e.target.matches('input:not([readonly])')) return; lift(e); tierSwipe(e, it.key, tOpen, setTOpen, removeTier); }} onContextMenu=${e => !edit && e.preventDefault()}>
            ${it.eta ? html`<div class="tface"><div class="tn2"><span class="tn">${it.name}</span></div></div>` : edit ? html`${tierName(it)}
              <button class="ibtn tdelx" aria-label="Delete tier" onClick=${() => dropTier(it.key)}><${Icon} n="trash" s=${24} /></button>${foldBtn(it)}${ro.handle(k)}`
              : html`<div class="tface">${tierName(it)}${foldBtn(it)}</div><button class="tdel" tabindex=${tOpenKey === it.key ? 0 : -1} onClick=${e => removeTier(it.key, e.currentTarget.closest('.tier'))}>Remove</button>`}
          </div>`
        // Kyle (Dec 23, players "snuck in" between 3 and 4): each player used to render as an unkeyed [seam, row, ad] group,
        // which Preact matches by position, so after a move or a board switch rows could land in the wrong place. Now every
        // row, seam and ad is its own keyed entry in one flat list.
        : [seam && seam.n === pidx[it.id] && html`<${TierSeam} key="seam" seam=${seam} suggest=${suggestTier(seam.n)} text=${seamText} onGrip=${moveSeam} onSave=${saveSeam} onCancel=${shutSeam} />`, html`<${PlayerRow} key=${it.id + '~' + gen} n=${pidx[it.id]} lazy=${pidx[it.id]} win=${win} s=${s} id=${it.id} rank=${auc ? priceBtn(it.id) : rkCell(boardRankOf(it.id), brm === 'pos' && !pros && (isPosBoard ? board : posPick(s, it.id)), brm === 'pos' && !isPosBoard && !edit && posCycler(s, set, it.id))} c=${edit || photo ? null : c}
            photo=${photo} one=${photo && (() => { const p = BY_ID[it.id], k = oneKey(p.group), L = c.leaders && c.leaders[p.group]; return { v: p.s[k], key: k, lead: L && L[k] != null && parseFloat(p.s[k]) === L[k], k: null }; })()}
            onOne=${photo && (dir => cycleOne(BY_ID[it.id].group, dir))}
            rowRef=${el => { if (el) { ro.refs.current[k] = el; if (edit || filtered) { delete el.dataset.k; el.onpointerdown = null; } else { el.dataset.k = k; el.dataset.key = it.key; el.onpointerdown = lift; } } }} style=${ro.styleFor(k)} dragging=${ro.dragging === k}
            onOpen=${edit ? toggleSel : id => ui.push({ type: 'player', id, seq: sort || oneSort ? ids : 'board' })}
            actions=${edit ? null : actions}
            trailing=${edit && html`<button class="selc" aria-label="Select" aria-pressed=${sel.includes(it.id)} onClick=${() => toggleSel(it.id)}><${Icon} n=${sel.includes(it.id) ? 'selected' : 'ring'} s=${32} /></button>${ro.handle(k)}`} />`, adAfter.has(it.id) && html`<${AdRow} key=${'ad-' + it.id + '~' + gen} show=${!!s.ads && !edit && !it.shut} ui=${ui} seed=${adAfter.get(it.id)} />`].filter(Boolean))}
      ${seam && seam.n >= ids.length && html`<${TierSeam} key="seam" seam=${seam} suggest=${suggestTier(seam.n)} text=${seamText} onGrip=${moveSeam} onSave=${saveSeam} onCancel=${shutSeam} />`}
      
    </div>
    <${Presence} show=${tierOK && !filtered && !seam} render=${m => html`<button class=${cx('fab', m)} aria-label="Add a tier" onClick=${addTierHere}><${Icon} n="plus" s=${28} /></button>`} />
    <${Presence} show=${!!(edit && sel.length > 0)} render=${m => html`<div class=${cx('ebar', m)}>
      ${!filtered && html`<button onClick=${addTier}><${Icon} n="pluso" s=${28} />Add tier</button>`}
      <button disabled=${sel.length < 2} onClick=${() => set2Compare(sel)}><${Icon} n="clist" s=${28} />Compare${sel.length ? ` ${sel.length}` : ''}</button>
      <button disabled=${!sel.length} onClick=${() => ui.sheet({ type: 'addto', ids: sel })}><${Icon} n="plusc" s=${28} />Add to list</button>
    </div>`} />
  </div>`;

  function set2Compare(list) {
    const g = BY_ID[list[0]].group;
    setEdit(false); setSel([]);
    ui.goCompare(g, list.filter(id => BY_ID[id].group === g));
  }
}

// Blue overlay: board picker (sport is chosen elsewhere, per Kyle) (Figma "Overlay - Position").
export function BoardsSheet({ s, set, ui, onClose, rolled, list, ids }) {
  // Kyle (Dec 24): opened from a list (list = its id), it narrows that list only; positions nobody on it plays are dimmed.
  // Kyle (Dec 21): picking a board slides the white highlight over to it (quick), pauses ~0.4s, then the sheet falls out.
  const wrap = useRef(null), puck = useRef(null), busy = useRef(false);
  const [sel, setSel] = useState(list ? (s.listPos || {})[list] || 'overall' : s.board);
  const has = useMemo(() => { if (!list) return null; const on = new Set(ids || []);
    return b => b === 'overall' || S.boardMembers(b, s.sport).some(p => on.has(p.id)); }, [list]);
  const pick = (b, close) => {
    if (busy.current) return;
    if (b === sel) { close(); return; }
    busy.current = true;
    const W = wrap.current, P = puck.current, at = el => { const r = el.getBoundingClientRect(), w = W.getBoundingClientRect(); return { l: r.left - w.left, t: r.top - w.top, w: r.width, h: r.height, rad: getComputedStyle(el).borderRadius }; };
    const from = W.querySelector('button.on'), to = W.querySelector(`button[data-b="${b}"]`), D = ms('fast');
    const place = g => Object.assign(P.style, { left: g.l + 'px', top: g.t + 'px', width: g.w + 'px', height: g.h + 'px', borderRadius: g.rad });
    if (from && to && P) {
      // Kyle (Dec 23): the highlight slides only between Overall / Hitters / Pitchers. For positions (and between the
      // top row and a position) it doesn't travel: the old one shrinks away in place and the new one grows from its own centre.
      const slide = from.closest('.bgrid.top') && to.closest('.bgrid.top');
      P.style.transition = 'none'; place(at(slide ? from : to)); W.classList.add('moving'); P.getBoundingClientRect();
      const ezIn = getComputedStyle(W).getPropertyValue('--e-enter').trim() || 'ease-out', ezOut = getComputedStyle(W).getPropertyValue('--e-exit').trim() || 'ease-in';
      if (slide) {
        P.style.transition = `left ${D}ms var(--e-move), top ${D}ms var(--e-move), width ${D}ms var(--e-move), height ${D}ms var(--e-move), border-radius ${D}ms var(--e-move)`;
        place(at(to));
      } else {
        const P2 = P.cloneNode(); W.insertBefore(P2, P); Object.assign(P2.style, { left: at(from).l + 'px', top: at(from).t + 'px', width: at(from).w + 'px', height: at(from).h + 'px', borderRadius: at(from).rad });
        P2.animate([{ transform: 'scale(1)' }, { transform: 'scale(0)' }], { duration: D, easing: ezOut, fill: 'forwards' });
        P.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: D, easing: ezIn, fill: 'backwards' });
      }
      // Labels never vanish (Kyle, Dec 21): a blue copy of the labels is clipped to the puck, so text is blue exactly where the puck is and white elsewhere.
      const wr = W.getBoundingClientRect(), ink = document.createElement('div');
      ink.className = 'bink'; ink.setAttribute('aria-hidden', 'true');
      W.querySelectorAll(':scope > .bgrid').forEach(g => { const r = g.getBoundingClientRect(), c = g.cloneNode(true); Object.assign(c.style, { left: r.left - wr.left + 'px', top: r.top - wr.top + 'px', width: r.width + 'px' }); ink.appendChild(c); });
      W.appendChild(ink);
      const clip = g => { const rad = /%$/.test(g.rad) ? parseFloat(g.rad) / 100 * Math.min(g.w, g.h) + 'px' : g.rad; return `inset(${g.t}px ${wr.width - g.l - g.w}px ${wr.height - g.t - g.h}px ${g.l}px round ${rad})`; };
      if (slide) ink.animate([{ clipPath: clip(at(from)) }, { clipPath: clip(at(to)) }], { duration: D, easing: getComputedStyle(W).getPropertyValue('--e-move').trim() || 'ease', fill: 'forwards' });
      else {
        const dot = g => ({ l: g.l + g.w / 2, t: g.t + g.h / 2, w: 0, h: 0, rad: '0px' }), ink2 = ink.cloneNode(true); W.appendChild(ink2);
        ink.animate([{ clipPath: clip(dot(at(to))) }, { clipPath: clip(at(to)) }], { duration: D, easing: ezIn, fill: 'both' });
        ink2.animate([{ clipPath: clip(at(from)) }, { clipPath: clip(dot(at(from))) }], { duration: D, easing: ezOut, fill: 'forwards' });
      }
    }
    setSel(b);
    setTimeout(() => { if (list) set(S.update(s, x => { x.listPos = { ...(x.listPos || {}), [list]: b }; }));
      else { snapBoard(); set(S.update(s, x => { x.board = b; })); } close(); }, D + 420);
  };
  return html`<${Sheet} blue title="Choose rankings" onClose=${onClose}>${close => html`<div class="bwrap" ref=${wrap}><i class="bpuck" ref=${puck} aria-hidden="true"></i>
    <div class="bgrid top four g2">${['overall', 'prospects', 'hitters', 'pitchers'].map(b => html`<button data-b=${b} class=${cx(sel === b && 'on', has && !has(b) && 'none')} onClick=${() => pick(b, close)}>${S.boardLabel(b)}</button>`)}</div>
    <div class="bgrid">${['C', '1B', '2B', 'SS', '3B', 'OF', 'DH', 'UTIL', 'SP', 'RP'].map(b => html`<button data-b=${b} class=${cx(sel === b && 'on', has && !has(b) && 'none')} data-long=${b.length > 2 || undefined} onClick=${() => pick(b, close)}>${b}</button>`)}</div></div>
    <button class=${cx('xround', rolled && 'rollin')} aria-label="Close" onClick=${close}>${rolled && html`<svg class="xseams" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.4c2.3 2.6 2.3 14.6 0 17.2M16.8 3.4c-2.3 2.6-2.3 14.6 0 17.2" /></svg>`}<${Icon} n="close" s=${32} /></button>`}
  </${Sheet}>`;
}

// Kyle (Dec 19): Photo view's stat: one for hitters, one for pitchers, and whether the board is in order by it.
export function OneStatSheet({ s, set, groups, onClose }) {
  const cur = s.oneStat || {};
  const pick = (g, k) => set(S.update(s, x => { x.oneStat = { ...(x.oneStat || {}), [g]: k }; }));
  const keyOf = g => { const st = SPORTS.baseball.groups[g].stats.map(x => x[1]); if (st.includes(cur[g])) return cur[g];
    const ks = [...(s.cols[g] || []), ...st]; return ks.find(k => k !== 'age') || ks[0]; };   // same default as the board
  return html`<${Sheet} title="Photo view stat" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Photo view stat</b><button class="tbtn" onClick=${close}>Done</button></div>
    <div class="onestat">
      <div class="orow top"><span><b>In order</b><small>Best first, instead of your rankings</small></span>
        <button role="switch" aria-checked=${!!s.oneSort} aria-label="In order by this stat" class=${cx('switch', s.oneSort && 'on')} onClick=${() => set(S.update(s, x => { x.oneSort = !s.oneSort; }))}><i></i></button></div>
      ${groups.map(g => html`<h3 class="sect">${g === 'hitters' ? 'Hitters' : 'Pitchers'}</h3>
        <div class="ochips">${statKeys(s, g).map(k => html`<button class=${cx('fp', 'och', keyOf(g) === k && 'on')} aria-pressed=${keyOf(g) === k} onClick=${() => pick(g, k)}>${statLabel(g, k)}</button>`)}</div>`)}
    </div>`}
  </${Sheet}>`;
}
