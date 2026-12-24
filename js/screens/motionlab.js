// Profile > Motion controller.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { motion, setMotion, resetMotion, useMotion, MOTION_PRESETS, bezier, cb } from '../motion.js';
import { cx } from './shared.js';

// ---------------------------------------------------------------- Motion lab
// Kyle: "a controller that will allow me to tweak some of the ease in ease outs to lock it in for our animations".
// Every animation in the app reads these tokens, so a change here is live everywhere.
const CURVES = [['enter', 'Enter', 'Things arriving: sheets, screens, bars, toasts'], ['exit', 'Exit', 'Things leaving: closing, dismissing, going back'], ['move', 'Move', 'Things moving across: stat columns, reordering, toggles']];
// Kyle: pick a speed and a feel separately and try them, instead of dragging curve handles.
const SPEEDS = [['Very quick', { fast: 100, base: 180, slow: 280 }], ['Quick', { fast: 130, base: 240, slow: 360 }], ['Standard', { fast: 160, base: 300, slow: 460 }],
  ['Relaxed', { fast: 200, base: 380, slow: 560 }], ['Slow', { fast: 260, base: 500, slow: 740 }]];
const FEELS = [...Object.entries(MOTION_PRESETS).map(([n, v]) => [n === 'Standard' ? 'Smooth' : n, { enter: v.enter, exit: v.exit, move: v.move }]),
  ['Linear', { enter: [0, 0, 1, 1], exit: [0, 0, 1, 1], move: [0, 0, 1, 1] }]];
const DURS = [['fast', 'Fast', 'Buttons, toggles, rows settling'], ['base', 'Base', 'Sheets, bars, screens, toasts'], ['slow', 'Slow', 'Compare cards, results']];

function CurvePad({ k, value, onChange }) {
  const W = 132, H = 132, P = 14, Y0 = -0.6, Y1 = 1.6;     // y can overshoot for bouncy curves
  const X = x => P + x * (W - 2 * P), Y = y => P + (Y1 - y) / (Y1 - Y0) * (H - 2 * P);
  const [x1, y1, x2, y2] = value, f = bezier(value);
  const pts = Array.from({ length: 41 }, (_, i) => `${X(i / 40).toFixed(1)},${Y(f(i / 40)).toFixed(1)}`).join(' ');
  const drag = idx => e => {
    e.preventDefault(); const svg = e.currentTarget.ownerSVGElement; svg.setPointerCapture?.(e.pointerId);
    const mv = ev => {
      const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) / r.width * W, sy = (ev.clientY - r.top) / r.height * H;
      const nx = Math.min(1, Math.max(0, (sx - P) / (W - 2 * P))), ny = Math.min(Y1, Math.max(Y0, Y1 - (sy - P) / (H - 2 * P) * (Y1 - Y0)));
      const v = [...value]; v[idx * 2] = +nx.toFixed(2); v[idx * 2 + 1] = +ny.toFixed(2); value = v; onChange(v);
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  return html`<svg class="cpad" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`${k} curve`}>
    <rect x=${X(0)} y=${Y(1)} width=${X(1) - X(0)} height=${Y(0) - Y(1)} class="cbox" />
    <line x1=${X(0)} y1=${Y(0)} x2=${X(x1)} y2=${Y(y1)} class="carm" /><line x1=${X(1)} y1=${Y(1)} x2=${X(x2)} y2=${Y(y2)} class="carm" />
    <polyline points=${pts} class="cline" />
    <circle cx=${X(x1)} cy=${Y(y1)} r="9" class="chand" onPointerDown=${drag(0)} /><circle cx=${X(x2)} cy=${Y(y2)} r="9" class="chand b" onPointerDown=${drag(1)} />
  </svg>`;
}

export function MotionLab({ ui }) {
  const m = useMotion();
  const card = useRef(null), dot = useRef(null);
  const [loop, setLoop] = useState(false);
  const play = which => {
    const el = card.current, d = dot.current; if (!el) return;
    const mm = motion();
    if (which === 'enter') el.animate([{ transform: 'translateY(115%)' }, { transform: 'none' }], { duration: mm.base, easing: cb(mm.enter), fill: 'both' });
    if (which === 'exit') el.animate([{ transform: 'none' }, { transform: 'translateY(115%)' }], { duration: mm.base, easing: cb(mm.exit), fill: 'both' });
    if (which === 'move' && d) d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(calc(var(--track) - 100%))' }], { duration: mm.slow, easing: cb(mm.move), fill: 'both', direction: d._fwd ? 'reverse' : 'normal' }), d._fwd = !d._fwd;
  };
  useEffect(() => {
    if (!loop) return;
    let i = 0; const seq = ['enter', 'move', 'exit'];
    const tick = () => { play(seq[i++ % 3]); t = setTimeout(tick, Math.max(motion().base, motion().slow) + 500); };
    let t = setTimeout(tick, 50); return () => clearTimeout(t);
  }, [loop]);
  const copy = async () => {
    const txt = `Fantasy Rank Kings motion tokens\nfast ${m.fast}ms · base ${m.base}ms · slow ${m.slow}ms\nenter ${cb(m.enter)}\nexit ${cb(m.exit)}\nmove ${cb(m.move)}\n${JSON.stringify({ fast: m.fast, base: m.base, slow: m.slow, enter: m.enter, exit: m.exit, move: m.move })}`;
    try { await navigator.clipboard.writeText(txt); ui.toast('Motion values copied. Paste them to me to lock them in.', 'green'); } catch (e) { ui.toast('Copy was blocked on this device.'); }
  };
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Motion</b><span style="width:32px"></span></div>
    <div class="mstage">
      <div class="mcard" ref=${card}><span class="rk">1</span><span class="mthumb"></span><span class="who"><b>Preview card</b><small class="meta">Enter · Exit</small></span></div>
      <div class="mtrack"><i ref=${dot}></i></div>
    </div>
    <div class="mplay">${['enter', 'exit', 'move'].map(k => html`<button onClick=${() => play(k)}>${k[0].toUpperCase() + k.slice(1)}</button>`)}
      <button class=${cx(loop && 'on')} onClick=${() => setLoop(!loop)}>${loop ? 'Stop' : 'Loop'}</button></div>
    <div class="scroll body mlab">
      <h3 class="sect">Speed</h3>
      <div class="chips">${SPEEDS.map(([n, v]) => html`<button class=${cx(v.base === m.base && v.fast === m.fast && v.slow === m.slow && 'on')} onClick=${() => { setMotion(v); play('enter'); }}>${n}</button>`)}</div>
      <h3 class="sect">Feel</h3>
      <div class="chips">${FEELS.map(([n, v]) => html`<button class=${cx(['enter', 'exit', 'move'].every(k => v[k].join() === m[k].join()) && 'on')} onClick=${() => { setMotion(v); play('enter'); }}>${n}</button>`)}</div>
      <p class="hint left">Tap a speed and a feel to mix them; the preview plays each time. Then try it on a real sheet.</p>
      <div class="btnrow"><button class="ghost" onClick=${() => ui.sheet({ type: 'boards' })}><${Icon} n="play" s=${17} />Try on a sheet</button></div>
      <h3 class="sect">Fine tune</h3>
      <h3 class="sect sub">Durations</h3>
      <div class="card mcardlist">${DURS.map(([k, l, d]) => html`<label class="mrow"><span><b>${l}</b><small>${d}</small></span>
        <input type="range" min="60" max="900" step="10" value=${m[k]} aria-label=${`${l} duration`} onInput=${e => setMotion({ [k]: +e.target.value })} /><output>${m[k]}ms</output></label>`)}</div>
      <h3 class="sect">Curves</h3>
      <p class="hint left">Drag the two dots to shape each curve. The line is the motion over time: steep means fast, flat means slow.</p>
      ${CURVES.map(([k, l, d]) => html`<div class="card mcurve">
        <${CurvePad} k=${k} value=${m[k]} onChange=${v => setMotion({ [k]: v })} />
        <div class="minfo"><b>${l}</b><small>${d}</small><code>${cb(m[k])}</code>
          <button class="ghost sm" onClick=${() => play(k)}>Try it</button></div>
      </div>`)}
      <div class="btnrow"><button class="ghost" onClick=${copy}><${Icon} n="copy" s=${17} />Copy values</button>
        <button class="ghost" onClick=${() => { resetMotion(); ui.toast('Motion reset to the defaults'); }}><${Icon} n="undo" s=${17} />Reset</button></div>
      <p class="foot">Saved on this device and used by every animation in the app right away.</p>
    </div>
  </div>`;
}
