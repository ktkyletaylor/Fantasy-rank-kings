// Kyle (Dec 24): the tier name picker, opened from "Edit" beside a tier's name or from Tiers in the edit bar. "This tier" = names that suit this spot; "Whole board" = collections.
// The board stays in view above the sheet and changes as you tap, so a name can be tried on before settling.
import { html, useState, useEffect, useLayoutEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { ms } from '../motion.js';
import { cx, Sheet, haptic, reduceMotion } from './shared.js';
import { POOL, levelOf } from '../tiernames.js';
import { makeRoom, leaveRoom } from './gestures.js';
import * as S from '../store.js';

const table = () => document.querySelector('.stage .rtable');
const rows = () => { const t = table(); return t ? [...t.querySelectorAll(':scope > .tier')] : []; };
// Old name rolls up and out, the new one rolls up into place (like the rank numbers).
function roll(el, was, delay) {
  const box = el && el.querySelector('.tn2'), txt = box && box.querySelector('.tn'); if (!txt || reduceMotion()) return;
  const cs = getComputedStyle(txt), o = { duration: ms('base'), delay, easing: cs.getPropertyValue('--e-move').trim() || 'ease-in-out', fill: 'backwards' };
  box.querySelectorAll('.tng').forEach(x => x.remove());
  const g = document.createElement('span'); g.className = 'tng'; g.textContent = was; g.setAttribute('aria-hidden', 'true'); box.appendChild(g);
  txt.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], o);
  g.animate([{ transform: 'none' }, { transform: 'translateY(-110%)' }], { ...o, fill: 'both' }).onfinish = () => g.remove();
}

export function TierPick({ s, set, i, onClose }) {
  const one = i != null && i >= 0, [tab, setTab] = useState(one ? 0 : 1);
  const tiers = (s.tiers[s.sport] || {})[s.board] || [], tier = one ? tiers[i] : null, cur = tier ? tier[1] : '';
  const [past, setPast] = useState([]), [draft, setDraft] = useState(null), live = useRef(); live.current = { s, draft, cur };
  const change = next => { setPast(p => [...p, s]); setDraft(null); haptic(); set(next); };
  const undo = () => { const b = past[past.length - 1]; if (!b) return; setPast(past.slice(0, -1)); setDraft(null);
    set(S.update(s, x => { x.tiers = b.tiers; x.tierSet = b.tierSet; x.tierOwn = b.tierOwn; })); };
  const commit = () => { const { s, draft, cur } = live.current, v = (draft || '').trim(); live.current.draft = null; if (v && v !== cur) change(S.nameTier(s, i, v, true)); else setDraft(null); };
  // The sheet grows while you type (css), so its name field stays above the keyboard. The tap must not also make iOS scroll the page to it.
  const own = useRef(null), type = () => { const el = own.current; if (el && document.activeElement !== el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); } };
  const pick = name => { if (own.current) own.current.blur(); if (name !== cur) change(S.nameTier(s, i, name)); else setDraft(null); };

  // Bring the tier into view above the sheet, tinted while its name is being picked.
  useEffect(() => {
    const t = table(), el = rows()[i]; if (!t || !el || !one) return;
    const prev = el.previousElementSibling, lead = i > 0 && prev && prev.classList.contains('prow') ? prev.offsetHeight : 0;
    makeRoom(t, el, 24 + lead, true);
    return () => { leaveRoom(t); rows().forEach(r => r.classList.remove('picking')); };
  }, []);
  const names = tiers.map(t => t[1]), old = useRef(names);
  useLayoutEffect(() => {
    const el = rows(); let k = 0;
    names.forEach((n, j) => { if (old.current[j] !== n) roll(el[j], old.current[j], k++ * 35); });
    old.current = names; if (one && el[i]) el[i].classList.add('picking');
  });

  // Names for this spot. Collections' own names are listed on their own, since they read best beside the rest of their set.
  const at = tier ? levelOf(tier[0]) : 0, sets = S.setsFor(s), here = S.tierSystem(s);
  const plain = { ...POOL }; for (const sys of sets) if (!sys.theme && sys.names) sys.names.forEach((n, k) => { if (n !== 'Rising Stars') plain[n] = plain[n] ?? DEPTH(sys, k); });
  const by = (lo, hi) => Object.entries(plain).filter(([, d]) => d - at > lo && d - at <= hi).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const chip = n => { const j = names.indexOf(n), on = n === cur;
    return html`<button key=${n} class=${cx('tpc', on && 'on', !on && j >= 0 && 'used')} aria-pressed=${on} onClick=${() => pick(n)}>${n}${!on && j >= 0 && html`<small>Swap with tier ${j + 1}</small>`}</button>`; };
  const part = (label, list) => list.length > 0 && html`<h3 class="sect">${label}</h3><div class="tpchips">${list.map(chip)}</div>`;
  const themed = sets.filter(x => x.theme).map(x => [x, x.names.slice().sort((a, b) => Math.abs(x.depth[a] - at) - Math.abs(x.depth[b] - at))[0]]);
  const end = tier ? (tiers[i + 1] ? tiers[i + 1][0] : S.boardIds(s).length) : 0;
  const typed = [...new Set(names.filter(n => S.isTyped(s, n)))];

  return html`<${Sheet} title="Tier names" cls="tierpick" onClose=${() => { if (one && live.current.draft != null) commit(); onClose(); }}>${close => html`
    <div class="shead light"><button class=${cx('tbtn tpundo', past.length && 'show')} disabled=${!past.length} onClick=${undo}>Undo</button><b>Tier names</b><button class="tbtn" onClick=${() => { if (one && draft != null) commit(); close(); }}>Done</button></div>
    ${one && html`<div class="seg">${['This tier', 'Whole board'].map((l, k) => html`<button class=${cx(tab === k && 'on')} aria-pressed=${tab === k} onClick=${() => setTab(k)}>${l}</button>`)}</div>`}
    <div class="tpwin"><div class="tptrack" onMouseDown=${e => { if (e.target.closest('button')) e.preventDefault(); }} style=${`transform:translateX(${one && tab ? '-50%' : '0'});width:${one ? 200 : 100}%`}>
      ${one && html`<div class="tppane" inert=${tab !== 0}>
        <div class="tpown" onMouseDown=${e => { if (document.activeElement !== own.current) e.preventDefault(); }} onClick=${type}><${Icon} n="edit" s=${20} /><input ref=${own} aria-label="Type your own tier name" placeholder="Type your own" maxlength="32" autocomplete="off" enterkeyhint="done"
          value=${draft ?? cur} onInput=${e => setDraft(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); commit(); e.currentTarget.blur(); } }} /></div>
        <p class="tpwhere">${end - tier[0] === 1 ? `Rank ${end}` : `Ranks ${tier[0] + 1} to ${end}`}. Tap a name to try it, or type your own.</p>
        ${part('Right for this spot', by(-0.55, 0.55))}
        ${part('A notch higher', by(-1.3, -0.55))}
        ${part('A notch lower', by(0.55, 1.3))}
        <h3 class="sect">From the collections</h3>
        <div class="tpgrid">${themed.map(([x, n]) => html`<button key=${x.id} class=${cx('tpg', n === cur && 'on')} aria-pressed=${n === cur} onClick=${() => pick(n)}><b>${n}</b><small>${x.label}</small></button>`)}</div>
      </div>`}
      <div class="tppane" inert=${one && tab !== 1}>
        ${typed.length > 0 && html`<p class="tpwhere">Names you typed stay put: ${typed.join(', ')}.</p>`}
        <div class="tpsets">${sets.map(x => { const list = tiers.length ? S.namesFrom(s, x, tiers).map(t => t[1]) : (x.names || ['Tier 1', 'Tier 2', 'Tier 3']), on = here.id === x.id;
          return html`<button key=${x.id} class=${cx('tsopt', on && 'on')} aria-pressed=${on} onClick=${() => change(S.applySet(s, x.id))}>
            <${Icon} n=${on ? 'selected' : 'ring'} s=${28} /><span><b>${x.label}</b><small>${list.map(n => n.replace(/ /g, '\u00a0')).join(' · ')}</small></span></button>`; })}</div>
      </div>
    </div></div>`}
  </${Sheet}>`;
}
const LV = { classic: [0, 1, 2, 3, 4, 5, 6, 7], scouting: [0.1, 1, 2, 3, 5, 7] };
function DEPTH(sys, k) { return (LV[sys.id] || [])[k] ?? k; }
