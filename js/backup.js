// Export / Import (Kyle, Dec 21: harden before the friends beta). Everything a person makes lives only in this
// phone's browser storage, so Profile › Backup can save it all to one file and bring it back on any device.
// A backup file holds the main state (rankings, tiers, lists, predictions, keepers, settings) plus the
// smaller per-device extras (own photos, motion values, tips seen, the mock account). No password is ever stored.
// Older "Copy backup" text (the bare state) still restores.

import { heal, PRE_LEAGUES } from './store.js';

export const BACKUP_APP = 'fantasy-rank-kings';
export const BACKUP_FORMAT = 1;
const STATE_KEY = 'frk:v2';
// Extras saved alongside the state. Keys must stay in step with the modules that own them.
export const EXTRA_KEYS = ['frk:photos:v1', 'frk:motion:v3', 'frk:tips:v1', 'frk:account:v1', 'frk:sharesize', 'frk:pulltip:v1', 'frk:pulltipn:v1', 'frk:welcome:v1', 'frk:keepercards:v1'];

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
};

export function buildBackup(s) {
  const extras = {};
  for (const k of EXTRA_KEYS) { const v = ls.get(k); if (v != null) extras[k] = v; }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), state: s, extras };
}

const stamp = d => d.toISOString().slice(0, 10);
export const backupFileName = (d = new Date()) => `rank-kings-backup-${stamp(d)}.json`;

// Short human summary of what a state holds, for the export toast and the import preview.
export function summarize(s) {
  const lists = (s.lists || []).filter(l => l.kind !== 'prediction' && !l.system).length;
  const preds = (s.lists || []).filter(l => l.kind === 'prediction').length;
  const players = (s.order && s.order.baseball || []).length;
  const bits = [`${players} ranked players`];
  if (lists) bits.push(`${lists} ${lists === 1 ? 'list' : 'lists'}`);
  if (preds) bits.push(`${preds} ${preds === 1 ? 'prediction' : 'predictions'}`);
  return bits.join(', ');
}

// Save the file. iPhone: the share sheet (Save to Files, AirDrop, Mail). Elsewhere: a normal download.
// Returns 'shared' | 'downloaded' | 'cancelled'; throws if nothing worked.
export async function exportBackup(s) {
  const text = JSON.stringify(buildBackup(s));
  const name = backupFileName();
  const blob = new Blob([text], { type: 'application/json' });
  let file = null;
  try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Rank Kings backup' }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

// Read a backup from pasted text or a file's text. Returns { state, extras, exportedAt } or throws Error(message).
export function parseBackup(text) {
  let d;
  try { d = JSON.parse(String(text || '').trim()); } catch (e) { throw new Error('That does not look like a Rank Kings backup.'); }
  if (d && d.app === BACKUP_APP) {
    if ((d.format || 0) > BACKUP_FORMAT) throw new Error('This backup is from a newer version of the app. Update the app, then try again.');
    if (!validState(d.state)) throw new Error('This backup file is damaged.');
    const extras = {};
    for (const k of EXTRA_KEYS) if (typeof (d.extras || {})[k] === 'string') extras[k] = d.extras[k];
    return { state: healed(d.state), extras, exportedAt: d.exportedAt || null };
  }
  if (validState(d)) return { state: healed(d), extras: {}, exportedAt: null };   // old "Copy backup" text
  throw new Error('That does not look like a Rank Kings backup.');
}

// A backup can hold a damaged setting too; it gets the same repair as a save that is opened (store.js, heal).
const healed = s => { heal(s); return s; };
function validState(s) {
  return !!s && typeof s === 'object' && s.v === 2 && s.order && Array.isArray(s.order.baseball) && Array.isArray(s.lists || []);
}

// Put the extras back. Returns true when one of them needs a reload to take effect (photos, motion).
export function restoreExtras(extras) {
  let reload = false;
  for (const [k, v] of Object.entries(extras || {})) {
    if (!EXTRA_KEYS.includes(k)) continue;
    if (ls.get(k) !== v) { ls.set(k, v); if (k === 'frk:photos:v1' || k === 'frk:motion:v3') reload = true; }
  }
  return reload;
}

// Kept so a restore can be undone: the state that was on the phone just before.
export const PRE_RESTORE_KEY = 'frk:prerestore:v1';
export function keepPreRestore() { const v = ls.get(STATE_KEY); if (v) ls.set(PRE_RESTORE_KEY, v); }
export function preRestore() { try { const s = JSON.parse(ls.get(PRE_RESTORE_KEY) || 'null'); return s && healed(s); } catch (e) { return null; } }

// Kyle (Dec 23): automatic backups. The first time the app is used each day, the board as it was is set aside on this
// phone (the last KEEP_DAYS days that changed), and once more right before a reset, an import or a restore.
// They hold the main state only (rankings, tiers, lists, keepers, settings), newest first: [{ t, why, raw }].
export const AUTO_KEY = 'frk:auto:v1';
const KEEP_DAYS = 5, KEEP_EVENTS = 3;
const dayOf = t => new Date(t).toDateString();
export function autoBackups() { try { const a = JSON.parse(ls.get(AUTO_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function putAuto(list) {   // storage full: give up the oldest ones first
  for (let a = list; a.length; a = a.slice(0, -1)) if (ls.set(AUTO_KEY, JSON.stringify(a))) return a;
  return [];
}
export function autoBackup(why = 'day') {
  const raw = ls.get(STATE_KEY); if (!raw) return false;
  const list = autoBackups(), t = Date.now();
  if (why === 'day' && list.some(x => x.why === 'day' && dayOf(x.t) === dayOf(t))) return false;
  if (list[0] && list[0].raw === raw && why === 'day') return false;
  let d = 0, e = 0;
  return putAuto([{ t, why, raw }, ...list].filter(x => x.why === 'day' ? ++d <= KEEP_DAYS : ++e <= KEEP_EVENTS)).some(x => x.t === t);
}
export function readAuto(x) { try { const s = JSON.parse(x.raw); return validState(s) ? healed(s) : null; } catch (e) { return null; } }
// The board itself matters more than its old copies: drop the oldest copy to make room. False when none are left.
export function freeRoom() { const a = autoBackups(); if (!a.length) { if (!ls.get(PRE_LEAGUES)) return false; try { localStorage.removeItem(PRE_LEAGUES); } catch (e) { } return true; } try { localStorage.removeItem(AUTO_KEY); } catch (e) { } putAuto(a.slice(0, -1)); return true; }
export function whenText(t, now = Date.now()) {
  const time = new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = dayOf(t) === dayOf(now) ? 'Today' : dayOf(t) === dayOf(now - 864e5) ? 'Yesterday' : new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day}, ${time}`;
}
