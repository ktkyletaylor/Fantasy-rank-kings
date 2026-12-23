// Ads preview (Kyle, Dec 20; creatives Dec 22): a Profile switch shows ads so Kyle can see what an ad-supported
// version might feel like. Off by default. The creatives are Kyle's own Figma ads (Foundation › Ads 1850:62266,
// "Ad Sport Stack" Compact + Square, baseball), exported as images in img/ads. They use real brands, which is fine
// for his private prototype only: take them out before any public release. Nothing links anywhere and nothing loads
// from an ad network. Styles live in css/ads.css. Everything slides in and out on the motion tokens.
import { html, useState, useRef, useLayoutEffect } from './vendor/preact-htm.js';
import { Presence } from './motion.js';

// Yahoo's creative is still an unfinished placeholder in Figma, so it isn't in the rotation yet.
export const CREATIVES = [
  { id: 'espn', name: 'ESPN+' },
  { id: 'athletic', name: 'The Athletic' },
  { id: 'dk', name: 'DraftKings Sportsbook' }
];

// In-list ad slot = Kyle's Figma "Ad Dynamic": a full-width band with a small ADVERTISEMENT label over the creative,
// inset 8px. size 'c' = Compact (377x120), 's' = Square (his bigger version). It opens like a seam (height grows)
// instead of popping in, and closes the same way in reverse.
// Kyle (Dec 23): tapping an ad steps to the next variation (each brand's compact, then its square, then the next
// brand). The box eases to the new height so the rows below slide with it, and the new creative slides in from the
// right as the old one slides out to the left. Nothing links anywhere.
const VARIANTS = CREATIVES.flatMap(c => [{ ...c, size: 'c' }, { ...c, size: 's' }]);
const RATIO = { c: 120 / 377, s: 1 };
const src = v => `img/ads/${v.id}-${v.size}.webp`;
export function AdRow({ show, seed = 0, size = 'c' }) {
  const start = (Math.abs(seed) % CREATIVES.length) * 2 + (size === 's' ? 1 : 0);
  const [i, setI] = useState(start);
  const [prev, setPrev] = useState(null);
  const [w, setW] = useState(0);
  const ro = useRef(null);
  const v = VARIANTS[i % VARIANTS.length];
  // measure the slot's width so its height can ease between sizes (CSS can't animate aspect-ratio)
  const box = el => {
    if (ro.current && ro.current.el === el) return;
    if (ro.current) ro.current.o.disconnect();
    ro.current = null; if (!el) return;
    const o = new ResizeObserver(() => setW(el.clientWidth)); o.observe(el);
    ro.current = { el, o };
  };
  useLayoutEffect(() => () => ro.current && ro.current.o.disconnect(), []);
  // grow/shrink downward from where the ad sits: switch off the browser's scroll anchoring while the size changes
  // (the ad's band is sticky sideways, so Chrome would otherwise anchor on the row below and push the ad up)
  const next = e => {
    const sc = e.currentTarget.closest('.scroll');
    if (sc) { sc.style.overflowAnchor = 'none'; clearTimeout(sc._adT); sc._adT = setTimeout(() => { sc.style.overflowAnchor = ''; }, 900); }
    setPrev({ v, k: i }); setI(i + 1);
  };
  const h = w ? Math.round(w * RATIO[v.size]) : 0;
  return html`<${Presence} show=${show} render=${m => html`<div class=${'adrowwrap ' + (size === 's' ? 'sq ' : '') + m}><div class="adslot" role="complementary" aria-label="Sample advertisement">
    <span class="adslotlbl">Advertisement</span>
    <button ref=${box} class=${'adcre ' + v.size + (h ? ' sized' : '')} style=${h ? `height:${h}px` : ''} onClick=${next} aria-label=${`Sample ad: ${v.name}. Tap for the next ad.`}>
      ${prev && html`<img key=${'o' + prev.k} class="adout" src=${src(prev.v)} alt="" draggable="false" onAnimationEnd=${() => setPrev(null)} />`}
      <img key=${'n' + i} class=${prev ? 'adin' : ''} src=${src(v)} alt="" decoding="async" loading="lazy" draggable="false" />
    </button>
  </div></div>`} />`;
}

// Kyle (Dec 20): one ad per draft round, so an ad follows every N players where N = teams in the league
// (his keeper teams list; 12 if none are set up). Counted on the players actually showing, so with keepers
// hidden the ads still land roughly where each round ends.
export const adEvery = s => Math.max(4, (s.keeperTeams || []).length || 12);
