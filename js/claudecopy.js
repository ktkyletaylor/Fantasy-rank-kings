// A private copy of the board in the person's Claude account (Kyle, Dec 24: "Lost my rankings again", the second time in
// one night). Claude's version of the app runs in a frame whose browser storage can go missing, so the phone alone isn't
// enough there. Uses the artifact's db: data/users/<id>/ can be read and changed by that person only, not even by the
// app's owner. On the home-screen app there is no window.claude, and nothing here runs.
//   now      the latest board, saved a moment after each change
//   d-<time> older ones: the last board of each earlier day, and any board this phone was about to write over without
//            having seen it (another phone's, or one from before this phone's storage went missing)
// Rules: read before the first write. A starting board never replaces a saved one. Only copies past KEEP are removed.
import { useState, useEffect } from './vendor/preact-htm.js';
import { initialState } from './store.js';

const SEEN = 'frk:copy:v1', KEEP = 20, WAIT = 1500, MAX = 250 * 1024;
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
const day = t => new Date(t).toDateString();
const pause = n => new Promise(r => setTimeout(r, n));

// Is there anything of the person's own in this state? resetAt: they asked for the starting board themselves.
// The players the app itself starts Compare with (compare.js startCompare) aren't the person's work: without this, only opening
// Compare on a page that lost everything would stop their saved board from coming back.
const lists = s => { const was = Array.isArray(s.compareStart) ? s.compareStart : []; if (!was.length || !Array.isArray(s.lists)) return s.lists;
  return s.lists.map(l => l && l.id === 'compare' && Array.isArray(l.players) && l.players.length === was.length && l.players.every(id => was.includes(id)) ? { ...l, players: [] } : l); };
const own = s => JSON.stringify([s.order, s.tiers, lists(s), s.keeperTeams || [], s.keeperOf || {}, s.prices || {}, s.leagues || [], s.statHearts || []]);
let blank;
export const hasWork = s => !!s.resetAt || own(s) !== (blank = blank || own(initialState()));

// Did this page open with nothing saved? (Read before the app writes anything.) What it then shows is the app's own start,
// which can include a built-in league, so until something is changed it counts as empty too.
const lost = !ls.get('frk:v2'); let first = null;
const empty = s => !hasWork(s) || (lost && !window.claude?.hot?.data?.state && JSON.stringify(s) === first);

let st = { on: false, t: 0, err: '' };            // on: copies are being kept; t: when the last one was saved
const subs = new Set();
const say = x => { st = { ...st, ...x }; subs.forEach(f => f(st)); };
export function useCopy() { const [v, setV] = useState(st); useEffect(() => { subs.add(setV); setV(st); return () => subs.delete(setV); }, []); return v; }

let col = null, last = null, want = null, wrote = '', timer = 0, going = null;
// The store's own answer, not a copy this browser kept from an earlier visit.
async function sure(read) {
  for (let i = 0; i < 6; i++) { try { const r = await read(); if (!r.metadata.fromCache) return r; } catch (e) { if (e && e.code !== 'unavailable') throw e; } await pause(800 * (i + 1)); }
  throw new Error('no answer');
}
const body = (raw, t) => ({ t, rev: t + '-' + Math.random().toString(36).slice(2, 8), raw });
const setAside = async d => { await col.doc('d-' + d.t).set({ t: d.t, rev: d.rev, raw: d.raw });
  const all = (await sure(() => col.get())).docs.filter(x => x.id.startsWith('d-')).sort((a, b) => b.data().t - a.data().t);
  for (const x of all.slice(KEEP)) await col.doc(x.id).delete(); };

async function write() {
  while (want !== null && want !== wrote) {
    const raw = want, d = body(raw, Date.now());
    if (JSON.stringify(d).length > MAX) { say({ err: 'big' }); return; }
    // The day's first change: yesterday's board is set aside before it is replaced.
    if (last && day(last.t) !== day(d.t)) await setAside(last);
    await col.doc('now').set(d);
    last = d; wrote = raw; ls.set(SEEN, d.rev); say({ on: true, t: d.t, err: '' });
  }
}
const push = () => { clearTimeout(timer); if (!col || going) return going;
  going = write().catch(e => { say({ err: (e && e.code) || 'failed' }); if (!e || e.code === 'unavailable') timer = setTimeout(push, 15000); }).finally(() => { going = null; if (want !== wrote && !st.err) push(); });
  return going; };

// Called after every change. Nothing is sent until connect() has read what is there.
export function note(s) { if (first === null) first = JSON.stringify(s); if (!hasWork(s)) return; want = JSON.stringify(s); if (!col) return; clearTimeout(timer); timer = setTimeout(push, WAIT); }
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && col && want !== wrote) push(); });

// read(raw): a saved board, checked and repaired, or null. get(): the board on screen now. back(state, t): put a saved one back. found(state, t): a saved one this phone hasn't seen,
// while the board on screen has work in it too; it is set aside, and can be offered.
export async function connect({ read, get, back, found }) {
  if (!window.claude || !window.claude.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user && await user.id(); if (!id) return;
    const c = db.collection('data/users/' + id), snap = await sure(() => c.doc('now').get());
    if (snap.exists) {
      const d = snap.data(), saved = read(d.raw);
      last = d;
      if (saved && empty(get())) { col = c; wrote = want = d.raw; ls.set(SEEN, d.rev); say({ on: true, t: d.t }); back(saved, d.t); return; }
      if (d.rev !== ls.get(SEEN)) { col = c; await setAside(d); if (saved && d.raw !== JSON.stringify(get())) found(saved, d.t);
        wrote = JSON.stringify(get()); }   // this phone's board goes up with its next change, not just for being opened
      say({ on: true, t: d.t });
    }
    col = c; note(get());
  } catch (e) { say({ err: (e && e.code) || 'failed' }); }
}
// Older copies, newest first, in the shape Automatic backups uses: { t, why, raw }.
export async function older() { if (!col) return []; const r = await sure(() => col.get());
  return r.docs.map(x => x.data()).map(d => ({ t: d.t, why: 'claude', raw: d.raw })).sort((a, b) => b.t - a.t); }
