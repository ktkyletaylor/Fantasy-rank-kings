// Kyle (Dec 23): bottom tabs keep their sideways slide ("can we still go side to side, but just the list items
// animation after they arrive"). The screen slides in whole with its header; its list items (rows, cards) wait below
// their own band and rise in one after another as the slide lands, like a position change (boardswap.js).
// Each item moves inside its own band (transform + clip-path), so nothing fades or covers a neighbour.
import { ms } from '../motion.js';

const STEP = 22, CAP = 12;
const SKIP = '.fab,.pullhint,.pulltip,.fspanel,.toast,script,style';

// Kyle (Dec 23): rows land with an easy spring, not a slam: a soft rise that runs 2px past its place and settles back.
export const springRise = (el, delay, D) => { const h = el.offsetHeight || 60;
  return el.animate([
    { transform: `translateY(${h}px)`, clipPath: `inset(0 0 ${h}px 0)`, easing: 'cubic-bezier(.25,.9,.35,1)' },
    { transform: 'translateY(-2px)', clipPath: 'inset(0 0 -2px 0)', offset: .68, easing: 'cubic-bezier(.4,0,.4,1)' },
    { transform: 'none', clipPath: 'inset(0 0 0px 0)' }],
    { duration: Math.round(D * 1.7), delay, fill: 'backwards' }); };

// Kyle (Dec 23): "It's just the cards in the list." Only list rows rise in; bars, the Compare photos and the Find card
// ride the sideways slide with their screen. Containers are walked to find the rows inside them.
const ROW = '.prow,.tier,.lrow,.srow,.fsrow';
function items(scr) {
  const sr = scr.getBoundingClientRect(), out = [];
  const on = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > sr.top && r.top < sr.bottom && getComputedStyle(el).visibility !== 'hidden'; };
  const walk = (el, dep) => [...el.children].forEach(c => {
    if (c.matches(SKIP) || !on(c)) return;
    if (c.matches(ROW)) out.push(c); else if (dep < 5 && c.children.length) walk(c, dep + 1);
  });
  [...scr.children].forEach(c => { if (!c.matches(SKIP) && c.matches('.scroll.body') && on(c)) walk(c, 0); });
  return out.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
}

const RUN = new WeakMap();   // screen -> its running animations, so a quick tap back never leaves a half-played list
const stop = scr => { (RUN.get(scr) || []).forEach(a => { try { a.cancel(); } catch (e) { } }); RUN.delete(scr); };

// Kyle (Dec 23, later): on a tab switch the rows come in from the side the new tab sits on (right for a tab to the
// right, left for one to the left), one after another, with the same easy spring: past their place by 3px, then back.
const springSide = (el, delay, D, dir) => { const w = el.offsetWidth || 390, x = dir * Math.round(w * 0.6);
  return el.animate([
    { transform: `translateX(${x}px)`, easing: 'cubic-bezier(.25,.9,.35,1)' },
    { transform: `translateX(${-dir * 3}px)`, offset: .68, easing: 'cubic-bezier(.4,0,.4,1)' },
    { transform: 'none' }],
    { duration: Math.round(D * 1.7), delay, fill: 'backwards' }); };

export function cascadeTabs(oldScr, newScr, dir = 1) {
  if (oldScr) stop(oldScr); stop(newScr);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const D = Math.min(280, ms('base')), lead = Math.round(ms('base') * 0.75);   // starts just before the slide lands
  // Kyle (Dec 23): "I hate it from the side". Rows rise in (springRise); springSide is kept only for reference.
  const ins = items(newScr).map((el, i) => springRise(el, lead + Math.min(i, CAP) * STEP, D));
  RUN.set(newScr, ins);
  Promise.all(ins.map(a => a.finished.catch(() => { }))).then(() => { if (RUN.get(newScr) === ins) RUN.delete(newScr); });
}
