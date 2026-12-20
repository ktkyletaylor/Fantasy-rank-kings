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

// A sponsored row that sits inside a list, styled like the rows around it. It opens like a seam (height grows)
// rather than popping in, and closes the same way in reverse.
export function AdRow({ show, ui, seed = 1, variant = 'row' }) {
  const ad = pick(seed);
  return html`<${Presence} show=${show} render=${m => html`<div class=${'adrowwrap ' + m}><div class=${'adrow ' + variant}>
    <button class="adbody" onClick=${() => tapAd(ui, ad)}><${Mark} ad=${ad} size=${variant === 'boxed' ? 44 : 40} />
      <span class="adtxt"><b>${ad.name}</b><small>${ad.line}</small></span>
      <span class="adcta">${ad.cta}</span></button>
    <span class="adlabel">Sponsored · sample</span>
  </div></div>`} />`;
}
