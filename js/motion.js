// Motion system: one set of tokens (3 durations, 3 easing curves) drives every animation in the app,
// in CSS (as custom properties on .app) and in JS (ms() and ease()). Kyle tunes them in Profile › Motion.
import { useState, useEffect } from './vendor/preact-htm.js';

export const MOTION_KEY = 'frk:motion:v3';
// Kyle (Dec 20): "I want gentle for my motion" — the Gentle preset is the default (key bumped so phones pick it up).
// Kyle (Dec 20, later): "pick it up. Just a bit": Gentle durations about 12% shorter, same curves.
export const MOTION_DEFAULT = {
  fast: 195,                 // small things: buttons, toggles, rows settling
  base: 370,                 // most things: sheets, bars, screens, toasts
  slow: 545,                 // big moments: Compare cards, results
  enter: [0.25, 0.46, 0.45, 0.94],  // ease-out: things arriving decelerate into place
  exit: [0.55, 0.06, 0.68, 0.19],   // ease-in: things leaving accelerate away
  move: [0.45, 0.05, 0.55, 0.95],   // ease-in-out: things moving from one place to another
};
export const MOTION_PRESETS = {
  Standard: { fast: 160, base: 300, slow: 460, enter: [0.2, 0.8, 0.2, 1], exit: [0.4, 0, 1, 1], move: [0.65, 0, 0.35, 1] },
  iOS: { fast: 200, base: 350, slow: 500, enter: [0.32, 0.72, 0, 1], exit: [0.32, 0, 0.67, 0], move: [0.42, 0, 0.58, 1] },
  Snappy: { fast: 120, base: 220, slow: 340, enter: [0.05, 0.9, 0.1, 1], exit: [0.5, 0, 0.9, 0.4], move: [0.8, 0, 0.2, 1] },
  Gentle: { fast: 195, base: 370, slow: 545, enter: [0.25, 0.46, 0.45, 0.94], exit: [0.55, 0.06, 0.68, 0.19], move: [0.45, 0.05, 0.55, 0.95] },
  Bouncy: { fast: 180, base: 380, slow: 560, enter: [0.34, 1.56, 0.64, 1], exit: [0.36, 0, 0.66, -0.56], move: [0.68, -0.6, 0.32, 1.6] },
};

let M = load();
function load() {
  try { const v = JSON.parse(localStorage.getItem(MOTION_KEY) || 'null'); if (v && v.enter) return { ...MOTION_DEFAULT, ...v }; } catch (e) { }
  return { ...MOTION_DEFAULT };
}
export const motion = () => M;
const listeners = new Set();
export function setMotion(next) {
  M = { ...M, ...next };
  try { localStorage.setItem(MOTION_KEY, JSON.stringify(M)); } catch (e) { }
  applyMotion(); listeners.forEach(f => f(M));
}
export function resetMotion() { try { localStorage.removeItem(MOTION_KEY); } catch (e) { } M = { ...MOTION_DEFAULT }; applyMotion(); listeners.forEach(f => f(M)); }
export function useMotion() {
  const [m, setM] = useState(M);
  useEffect(() => { listeners.add(setM); return () => listeners.delete(setM); }, []);
  return m;
}
export const cb = a => `cubic-bezier(${a.map(n => +(+n).toFixed(3)).join(',')})`;
export function applyMotion(root = document.documentElement) {
  const r = root.style;
  r.setProperty('--m-fast', M.fast + 'ms'); r.setProperty('--m-base', M.base + 'ms'); r.setProperty('--m-slow', M.slow + 'ms');
  r.setProperty('--e-enter', cb(M.enter)); r.setProperty('--e-exit', cb(M.exit)); r.setProperty('--e-move', cb(M.move));
}
export const ms = k => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : M[k]);

// cubic-bezier(x1,y1,x2,y2) as a JS function of progress 0..1, for JS-driven motion.
export function bezier([x1, y1, x2, y2]) {
  const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = a => 3 * a;
  const at = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
  const slope = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const s = slope(t, x1, x2); if (Math.abs(s) < 1e-6) break; t -= (at(t, x1, x2) - x) / s; }
    t = Math.min(1, Math.max(0, t));
    return at(t, y1, y2);
  };
}
export const ease = k => bezier(M[k]);

// Keeps something on screen while it animates out. render(cls) gets 'm-in' or 'm-out'.
export function Presence({ show, render, dur = 'base' }) {
  const [state, setState] = useState(show ? 'in' : 'gone');
  useEffect(() => {
    if (show) { setState('in'); return; }
    if (state === 'gone') return;
    setState('out');
    const t = setTimeout(() => setState('gone'), ms(dur));
    return () => clearTimeout(t);
  }, [show]);
  if (!show && state === 'gone') return null;
  return render(show ? 'm-in' : 'm-out');
}

applyMotion();
