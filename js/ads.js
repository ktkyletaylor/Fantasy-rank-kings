// Ads preview (Kyle, Dec 20; creatives Dec 22): a Profile switch shows ads so Kyle can see what an ad-supported
// version might feel like. Off by default. The creatives are Kyle's own Figma ads (Foundation › Ads 1850:62266,
// "Ad Sport Stack" Compact + Square, baseball), exported as images in img/ads. They use real brands, which is fine
// for his private prototype only: take them out before any public release. Nothing links anywhere and nothing loads
// from an ad network. Styles live in css/ads.css. Everything slides in and out on the motion tokens.
import { html } from './vendor/preact-htm.js';
import { Presence } from './motion.js';

// Yahoo's creative is still an unfinished placeholder in Figma, so it isn't in the rotation yet.
export const CREATIVES = [
  { id: 'espn', name: 'ESPN+' },
  { id: 'athletic', name: 'The Athletic' },
  { id: 'dk', name: 'DraftKings Sportsbook' }
];

// In-list ad slot = Kyle's Figma "Ad Dynamic": a full-width band with a small ADVERTISEMENT label over the creative,
// inset 8px. size 'c' = Compact (377x120), 's' = Square. It opens like a seam (height grows) instead of popping in,
// and closes the same way in reverse.
export function AdRow({ show, ui, seed = 0, size = 'c' }) {
  const ad = CREATIVES[Math.abs(seed) % CREATIVES.length];
  const tap = () => ui.toast(`Sample ad. ${ad.name} isn't linked in the preview.`);
  return html`<${Presence} show=${show} render=${m => html`<div class=${'adrowwrap ' + (size === 's' ? 'sq ' : '') + m}><div class="adslot" role="complementary" aria-label="Sample advertisement">
    <span class="adslotlbl">Advertisement</span>
    <button class=${'adcre ' + size} onClick=${tap} aria-label=${'Sample ad: ' + ad.name}>
      <img src=${`img/ads/${ad.id}-${size}.webp`} alt="" decoding="async" loading="lazy" draggable="false" />
    </button>
  </div></div>`} />`;
}

// Kyle (Dec 20): one ad per draft round, so an ad follows every N players where N = teams in the league
// (his keeper teams list; 12 if none are set up). Counted on the players actually showing, so with keepers
// hidden the ads still land roughly where each round ends.
export const adEvery = s => Math.max(4, (s.keeperTeams || []).length || 12);
