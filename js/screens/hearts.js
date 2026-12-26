// Stats to remember. Kyle (Dec 25): "Can you double tap a players stats to heart it!? ... Essentially bookmarking a reason
// why you have a player." Double tap a stat on the player card to heart it; the heart belongs to the number on show, so a
// 2024 home run total and a career one are two different hearts. They live in s.statHearts (saved, backed up and copied
// with everything else): [{ p: player id, k: stat key, l: stat label, v: number as shown, kind, y: the card's view, at: where it came from, t }].
import { html, useRef, useLayoutEffect } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { BY_ID } from '../data.js';
import { Presence, ms } from '../motion.js';
import { pickYear, pickKind } from '../history.js';
import { nm, cx, Thumb, Meta, Header, haptic, reduceMotion } from './shared.js';
import * as S from '../store.js';

// Kyle (Dec 26): the line-icon heart was "too bubbly, needs a little more definition": this one has a deep notch, straight sides and a sharp point.
const Heart = ({ s }) => html`<svg class="ic" width=${s} height=${s} viewBox="-1 -1 26 26" aria-hidden="true"><path d="M12 21.8 2.9 12.2C.4 9.5.4 5.7 2.8 3.5 5.5 1.1 9.7 1.9 12 6.4 14.3 1.9 18.5 1.1 21.2 3.5 23.6 5.7 23.6 9.5 21.1 12.2Z" /></svg>`;
const all = s => s.statHearts || [];
const keyOf = h => [h.p, h.k, h.kind, h.y].join('|');
const same = (h, p, k, view) => h.p === p && h.k === k && h.kind === view.kind && h.y === (view.y ?? null);
const drop = (s, key) => S.update(s, x => { x.statHearts = all(x).filter(h => keyOf(h) !== key); });
const put = (s, h) => S.update(s, x => { x.statHearts = [...all(x).filter(o => keyOf(o) !== keyOf(h)), h]; });
export const isHearted = (s, p, k, view) => all(s).some(h => same(h, p, k, view));

const from = (H, view, yr) => view.kind === 'career' ? `Career, ${H.label}` : view.kind === 'best3' ? `Best 3 years, ${H.label}`
  : view.kind === 'bests' ? (yr ? `Career best, ${yr}` : 'Career best') : H.label;

// One handler for a stat cell: a single tap explains the stat, as before; a second tap on the same one hearts it (or takes the heart off).
let last = { key: '', t: -1e9 };
export function statTap(e, { s, set, ui, id, view, H, k, l, v, info }) {
  const key = [id, k, view.kind, view.y].join('|'), twice = last.key === key && e.timeStamp - last.t < 350;
  last = twice ? { key: '', t: -1e9 } : { key, t: e.timeStamp };
  if (!twice) { if (info) ui.toast(`${l} · ${info}`); return; }
  const was = all(s).find(h => same(h, id, k, view));
  if (was) { set(drop(s, keyOf(was))); ui.toast(`Took the heart off ${was.v} ${l}`); return; }
  if (v === '–') { ui.toast(`No ${l} here to remember`); return; }
  haptic(10);
  const h = { p: id, k, l, v: String(v), kind: view.kind, y: view.y ?? null, at: from(H, view, H.years[k]), t: Date.now() };
  set(put(s, h));
  ui.toast(`Saved ${h.v} ${l} (${h.at})`, '', { label: 'See list', run: () => ui.push({ type: 'hearts' }) });
}

// The little heart in the corner of a stat. It sits on top of the cell, so nothing moves when it comes or goes.
export const StatHeart = ({ on }) => html`<${Presence} show=${on} render=${m => html`<i class=${cx('shrt', m)} role="img" aria-label="Hearted"><${Heart} s=${12} /></i>`} />`;

// Its row on the Lists tab.
export const HeartsRow = ({ s, ui, off }) => html`<button class="lrow hrtrow" disabled=${!!off} onClick=${() => ui.push({ type: 'hearts' })}>
  <span class="lbadge plain hrt" style="--sz:32px"><${Heart} s=${28} /></span><b>Stats to remember</b><span class="cnt">${all(s).length}</span></button>`;

const RETURN = new Set();   // hearts just brought back with Undo: they open up again instead of popping in
function Line({ h, onOpen, onOff }) {
  const el = useRef(null);
  const fold = (a, b, done) => { const n = el.current; if (!n) return done && done(); const H = n.offsetHeight;
    n.style.overflow = 'hidden';
    const an = n.animate([{ height: a * H + 'px' }, { height: b * H + 'px' }], { duration: reduceMotion() ? 0 : ms('base'), easing: 'cubic-bezier(.4,0,.2,1)', fill: done ? 'forwards' : 'none' });
    an.onfinish = () => { n.style.overflow = ''; done && done(); }; };
  useLayoutEffect(() => { if (RETURN.delete(keyOf(h))) fold(0, 1); }, []);
  return html`<div class="hline" ref=${el}><button class="hgo" onClick=${onOpen}><b>${h.v}</b><span>${h.l}</span><small>${h.at}</small></button>
    <button class="hoff" aria-label=${`Take the heart off ${h.v} ${h.l}`} onClick=${() => fold(1, 0, onOff)}><${Heart} s=${24} /></button></div>`;
}

export function Hearts({ s, set, ui }) {
  const sRef = useRef(s); sRef.current = s;
  const by = new Map();
  for (const h of [...all(s)].sort((a, b) => b.t - a.t)) if (BY_ID[h.p]) by.has(h.p) ? by.get(h.p).push(h) : by.set(h.p, [h]);
  const seq = [...by.keys()];
  // n: his card may already be open under this list, so this one needs a name of its own in the stack
  const open = (p, h) => { if (h) h.kind === 'season' ? pickYear(h.y) : pickKind(h.kind); ui.push({ type: 'player', id: p, seq, n: 'h' + Date.now() }); };
  const off = h => { set(drop(sRef.current, keyOf(h)));
    ui.toast(`Took the heart off ${h.v} ${h.l}`, '', { label: 'Undo', run: () => { RETURN.add(keyOf(h)); set(put(sRef.current, h)); } }); };
  return html`<div class="screen hearts">
    <${Header} title=${html`<button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button>`}
      sub=${html`<div class="lhead"><span class="lbadge plain hrt" style="--sz:32px"><${Heart} s=${28} /></span><b>Stats to remember</b><span class="cnt">${all(s).length}</span></div>`} />
    <div class="scroll body">
      ${seq.map(p => html`<section class="hplayer" key=${p}>
        <button class="hwho" onClick=${() => open(p, by.get(p)[0])}><${Thumb} p=${BY_ID[p]} size=${48} /><span><b>${nm(BY_ID[p])}</b><${Meta} p=${BY_ID[p]} /></span></button>
        ${by.get(p).map(h => html`<${Line} key=${keyOf(h)} h=${h} onOpen=${() => open(p, h)} onOff=${() => off(h)} />`)}</section>`)}
      ${!seq.length && html`<div class="empty"><span class="lbadge plain hrt" style="--sz:54px"><${Heart} s=${48} /></span><p>Double tap a stat on a player’s card to heart it. It stays here with the season it came from, so you remember why you like him.</p></div>`}
    </div></div>`;
}
