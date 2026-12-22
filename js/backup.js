// Export / Import (Kyle, Dec 21: harden before the friends beta). Everything a person makes lives only in this
// phone's browser storage, so Profile › Backup can save it all to one file and bring it back on any device.
// A backup file holds the main state (rankings, tiers, lists, predictions, keepers, settings) plus the
// smaller per-device extras (own photos, motion values, tips seen, the mock account). No password is ever stored.
// Older "Copy backup" text (the bare state) still restores.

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
    return { state: d.state, extras, exportedAt: d.exportedAt || null };
  }
  if (validState(d)) return { state: d, extras: {}, exportedAt: null };   // old "Copy backup" text
  throw new Error('That does not look like a Rank Kings backup.');
}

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
export function preRestore() { try { return JSON.parse(ls.get(PRE_RESTORE_KEY) || 'null'); } catch (e) { return null; } }
