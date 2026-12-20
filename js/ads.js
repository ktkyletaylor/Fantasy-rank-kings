// Ads preview (Kyle, Dec 20): a Profile switch turns on made-up placeholder ads so Kyle can see what an
// ad-supported version might feel like. Off by default. Every sponsor here is fictional and nothing loads
// from an ad network. Styles live in css/ads.css. Everything slides in and out on the motion tokens.
import { html, useState } from './vendor/preact-htm.js';
import { Icon } from './icons.js';
import { Presence } from './motion.js';

// Fictional sponsors only: no real brands.
export const SAMPLE_ADS = [
  { id: 'dugout', name: 'Dugout Roast', line: 'Coffee strong enough for 7 a.m. waiver runs.', cta: 'Try it', icon: 'flame', c1: '#6B3E1F', c2: '#B9773F' },
  { id: 'bullpen', name: 'Bullpen Gear Co.', line: 'Gloves, bats and caps for your rec league.', cta: 'Shop', icon: 'ball', c1: '#0E5E3A', c2: '#31A906' },
  { id: 'seventh', name: 'Seventh Inning Snacks', line: 'Draft night snack boxes, delivered.', cta: 'Order', icon: 'star', c1: '#8A1C1C', c2: '#D80101' },
  { id: 'scoutpad', name: 'ScoutPad', line: 'The notebook built for deep-league sleepers.', cta: 'Learn more', icon: 'edit', c1: '#19579F', c2: '#4F94E3' }
];
const pick = seed => SAMPLE_ADS[Math.abs(seed) % SAMPLE_ADS.length];
const tapAd = (ui, ad) => ui.toast(`Sample ad. A real ${ad.name} ad would open here.`);

function Mark({ ad, size = 40 }) {
  return html`<span class="admark" style=${`--a1:${ad.c1};--a2:${ad.c2};--asz:${size}px`}><${Icon} n=${ad.icon} s=${Math.round(size * 0.55)} /></span>`;
}

// Banner that rides just above the floating tab bar. show=false slides it back down behind the bar.
export function AdBanner({ show, ui }) {
  const [ad] = useState(() => pick(Math.floor(Math.random() * 1000)));
  return html`<${Presence} show=${show} render=${m => html`<div class=${'adbanner ' + m} role="complementary" aria-label="Sample ad">
    <button class="adbody" onClick=${() => tapAd(ui, ad)}><${Mark} ad=${ad} size=${36} />
      <span class="adtxt"><b>${ad.name}<i class="adtag">Ad</i></b><small>${ad.line}</small></span>
      <span class="adcta">${ad.cta}</span></button>
  </div>`} />`;
}

// In-list ad slot = Kyle's Figma "Ad Dynamic / Size=Compact" (Ads section 1850:62266): a full-width band with a small
// ADVERTISEMENT label over a 120px rounded creative, inset 8px. His Figma creatives use real sports brands; the app keeps
// the same layout with made-up sponsors so nothing here passes for a real company's ad.
// It opens like a seam (height grows) instead of popping in, and closes the same way in reverse.
export const SLOT_ADS = [
  { id: 'dugout', kind: 'stream', word: 'DUGOUT', mark: 'PASS', cta: 'Subscribe now', sil: 1 },
  { id: 'bullpen', kind: 'paper', word: 'The Bullpen Daily', line: 'Baseball coverage, every pitch.\nDeep dives. No box-score filler.', cta: 'Subscribe today' },
  { id: 'diamond', kind: 'picks', word: 'DIAMOND PICKS', line: 'Daily fantasy contests, every slate', cta: 'Claim offer', sil: 3 },
  { id: 'crown', kind: 'league', word: 'Crown League', line: 'Free season-long leagues for your crew', cta: 'Join free', sil: 2 }
];
export function AdRow({ show, ui, seed = 0 }) {
  const ad = SLOT_ADS[Math.abs(seed) % SLOT_ADS.length];
  const tap = () => ui.toast(`Sample ad. A real sponsor's page would open here.`);
  return html`<${Presence} show=${show} render=${m => html`<div class=${'adrowwrap ' + m}><div class="adslot" role="complementary" aria-label="Sample advertisement">
    <span class="adslotlbl">Advertisement</span>
    <button class=${'adcre k-' + ad.kind} onClick=${tap}>
      ${ad.kind === 'stream' && html`<i class="adwedge"></i>`}
      ${ad.sil && html`<img class="adsil" src=${`img/sil/sil${ad.sil}.webp`} alt="" />`}
      <span class="adcopy"><b class="adword">${ad.word}${ad.mark && html`<em>${ad.mark}</em>`}</b>
        ${ad.line && html`<small>${ad.line.split('\n').map((t, i) => html`${i ? html`<br/>` : ''}${t}`)}</small>`}
        <span class="adpill">${ad.cta}</span></span>
    </button>
  </div></div>`} />`;
}

// Kyle (Dec 20): one ad per draft round, so an ad follows every N players where N = teams in the league
// (his keeper teams list; 12 if none are set up). Counted on the players actually showing, so with keepers
// hidden the ads still land roughly where each round ends.
export const adEvery = s => Math.max(4, (s.keeperTeams || []).length || 12);
