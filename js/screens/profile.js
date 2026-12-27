// The Profile tab: a short menu and the pages it opens (look, rankings info, sport, backup, help, testing), plus team colours.
import { html, useState, useEffect, useRef, useMemo } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { TEAM_NAME, TEAM_COLORS, SPORTS, PLAYERS, BY_ID, SOURCES, LEAGUE } from '../data.js';
import { TIPS } from '../tour.js';
import { getAccount, signOut } from '../account.js';
import { ADP_CHOICES } from '../sources/adp.js';
import { NEWS_CHOICES } from '../sources/news.js';
import { EXPERT_CHOICES } from '../sources/experts.js';
import { CrownSpot } from '../moments.js';
import { cx, Portrait, Sheet, Header, haptic } from './shared.js';
import { MyLeagues } from './leagues.js';
import * as S from '../store.js';
import * as E from '../engine.js';
import * as B from '../backup.js';
import * as Copy from '../claudecopy.js';

// ---------------------------------------------------------------- Find

// Kyle (Dec 21): Import a backup file (or pasted backup text). Shows what's in it before replacing this phone's data;
// the data it replaces is kept so "Undo restore" in Profile can bring it back.
// Kyle (Dec 23): the copies the app keeps by itself (backup.js, autoBackup). Tap one to go back to it; the board you
// have now is set aside first, so going back can be undone the same way.
const AUTO_WHY = { day: 'Start of the day', reset: 'Before a reset', league: 'Before loading a league', leagues: 'Before My leagues', rmleague: 'Before removing a league', import: 'Before an import', restore: 'Before going back', claude: 'In your Claude account' };
export function AutoBackups({ s, set, ui, onClose }) {
  const [far, setFar] = useState([]), acct = Copy.useCopy();
  useEffect(() => { let on = true; Copy.older().then(a => on && setFar(a), () => { }); return () => { on = false; }; }, [acct.on]);
  const list = useMemo(() => [...B.autoBackups(), ...far].sort((a, b) => b.t - a.t).map(x => ({ ...x, s: B.readAuto(x) })).filter(x => x.s), [far]);
  return html`<${Sheet} title="Automatic backups" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Automatic backups</b><button class="tbtn" onClick=${close}>Done</button></div>
    <p class="hint left">Your rankings, tiers and lists are set aside on this phone once a day, and before a reset or an import. Tap one to go back to it.</p>
    <div class="card flush abk">${list.map(x => html`<button class="lrow" key=${x.why + x.t} onClick=${() => ui.confirm({ text: `Go back to ${B.whenText(x.t).replace(/^(Today|Yesterday)/, m => m.toLowerCase())}? What you have now is kept in this list.`, action: 'Go back to this one', onYes: () => {
      B.autoBackup('restore'); set(S.fromSave(x.s)); close(); ui.toast('Your rankings are back', 'green'); } })}>
      <span class="abkw"><b>${B.whenText(x.t)}</b><small>${AUTO_WHY[x.why] || ''} · ${x.s.order.baseball.filter(id => BY_ID[id]).slice(0, 3).map(id => BY_ID[id].last).join(', ')}</small></span><${Icon} n="chevr" s=${24} cls="mute" /></button>`)}</div>
    <p class="hint left">${acct.on ? 'The ones marked “In your Claude account” come back even if this phone loses the rest. Only you can see them.' : 'These live only on this phone. Export a backup file to keep one somewhere else.'}</p>`}
  </${Sheet}>`;
}
export function RestoreSheet({ s, set, ui, onClose }) {
  const [txt, setTxt] = useState('');
  const [got, setGot] = useState(null);
  const [err, setErr] = useState('');
  const read = text => { try { setGot(B.parseBackup(text)); setErr(''); } catch (e) { setGot(null); setErr(e.message); } };
  const pick = async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { read(await f.text()); } catch (x) { setErr('That file could not be read.'); } };
  const go = close => {
    if (!got) return;
    B.keepPreRestore(); B.autoBackup('import');
    const reload = B.restoreExtras(got.extras);
    const st = S.fromSave(got.state);
    S.save(st); set(st); ui.toast('Backup restored', 'green'); close();
    if (reload) setTimeout(() => location.reload(), 1200);
  };
  const when = got && got.exportedAt ? new Date(got.exportedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
  return html`<${Sheet} title="Import backup" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Import backup</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <label class="ghost wide bkfile"><${Icon} n="plus" s=${17} />Choose backup file<input id="restoreFile" type="file" accept=".json,application/json,text/plain" onChange=${pick} /></label>
    <textarea id="restoreText" class="restore" value=${txt} onInput=${e => { setTxt(e.target.value); e.target.value.trim() ? read(e.target.value) : (setGot(null), setErr('')); }} placeholder="Or paste a backup here" aria-label="Backup text"></textarea>
    ${err && html`<p class="hint left bkerr" role="alert">${err}</p>`}
    ${got && html`<p class="hint left bkok">${when ? `Backup from ${when}: ` : 'Backup: '}${B.summarize(got.state)}. Importing replaces the rankings and lists on this phone.</p>`}
    <button id="restoreGo" class="primary wide" disabled=${!got} onClick=${() => go(close)}>Import</button>`}
  </${Sheet}>`;
}

// Kyle (Dec 21): league-mates send feedback from Profile. On the live site it goes to Netlify Forms (the hidden
// "feedback" form in index.html; submissions show in Netlify > Forms). Anywhere else, or if that fails, the
// phone's share sheet opens so it can go by text instead.
const FB_KINDS = ['Idea', 'Bug', 'Love it'];
export function FeedbackSheet({ s, ui, onClose }) {
  const [kind, setKind] = useState('Idea');
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState(() => (s.name && s.name !== 'Rank King') ? s.name : '');
  const [busy, setBusy] = useState(false);
  const send = async close => {
    const text = msg.trim(); if (!text || busy) return;
    setBusy(true);
    const data = { 'form-name': 'feedback', kind, message: text, name: who.trim(), device: navigator.userAgent.slice(0, 200) };
    try {
      if (!/netlify\.app$/.test(location.hostname)) throw 0;
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
      if (!r.ok) throw 0;
      ui.toast('Thanks! Your feedback was sent.', 'green'); close(); return;
    } catch (e) { }
    const body = `Fantasy Rank Kings feedback (${kind})${who.trim() ? ' from ' + who.trim() : ''}:\n${text}`;
    try { if (navigator.share) { await navigator.share({ text: body }); close(); return; } } catch (e) { setBusy(false); return; }
    try { await navigator.clipboard.writeText(body); ui.toast('Copied. Paste it in your league chat.', 'green'); close(); }
    catch (e) { ui.toast('Could not send. Try again in a bit.', 'red'); setBusy(false); }
  };
  return html`<${Sheet} title="Send feedback" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Send feedback</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <p class="hint left">What should we add, fix or keep? Every note gets read.</p>
    <div class="seg fbseg">${FB_KINDS.map(k => html`<button class=${cx(kind === k && 'on')} onClick=${() => setKind(k)}>${k}</button>`)}</div>
    <textarea id="fbText" class="restore fbtext" value=${msg} onInput=${e => setMsg(e.target.value)} placeholder=${{ Idea: 'I wish it could…', Bug: 'What happened, and where?', 'Love it': 'What do you like most?' }[kind]} aria-label="Your feedback"></textarea>
    <input id="fbName" class="fbname" value=${who} onInput=${e => setWho(e.target.value)} placeholder="Your name (optional)" aria-label="Your name" autocomplete="name" />
    <button class="primary wide" disabled=${!msg.trim() || busy} onClick=${() => send(close)}>${busy ? 'Sending…' : 'Send'}</button>`}
  </${Sheet}>`;
}

// Kyle (Dec 26, on the top of Profile): "Clear that it's a username? Or name? When your rankings were last updated." He picked
// name, "@username" under it, then "Rankings updated 2h ago". The initials avatar and photo wait for real accounts.
const named = s => !!s.name && s.name !== 'Rank King';
const userOf = s => s.username ?? cleanUser((getAccount() || {}).username || '');
const cleanUser = v => v.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20);
const ago = (t, now = Date.now()) => { const m = Math.floor((now - t) / 6e4), day = lowDay(t).split(',')[0];
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 360 || day === 'today' ? `${Math.floor(m / 60)}h ago` : day === 'yesterday' ? day : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
export function MeSheet({ s, set, onClose }) {
  const [name, setName] = useState(named(s) ? s.name : ''), user = userOf(s);
  const type = v => { setName(v); set(S.update(s, x => { x.name = v.trim() || 'Rank King'; })); };
  const typeUser = e => { const v = cleanUser(e.target.value); e.target.value = v; set(S.update(s, x => { x.username = v; })); };
  const enter = close => e => { if (e.key === 'Enter') close(); };
  return html`<${Sheet} title="Your profile" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Your profile</b><button class="tbtn" onClick=${close}>Done</button></div>
    <label class="melabel" for="displayName">Name</label>
    <input id="displayName" class="fbname" value=${name} maxlength="30" placeholder="Your name" autocomplete="name" enterkeyhint="done" onInput=${e => type(e.target.value)} onKeyDown=${enter(close)} />
    <label class="melabel" for="userName">Username</label>
    <div class="meuser"><span>@</span><input id="userName" class="fbname" value=${user} maxlength="20" placeholder="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" onInput=${typeUser} onKeyDown=${enter(close)} /></div>
    <p class="hint left">Letters, numbers, dots and underscores. Nobody else can see your username yet.</p>`}
  </${Sheet}>`;
}

// Kyle (Dec 21): choose each club's colour (behind players in Compare, the player card and photos) from three options.
export function TeamColors({ s, set, ui }) {
  const picks = s.teamColors || {};
  const pick = (t, i) => set(S.update(s, x => { x.teamColors = { ...(x.teamColors || {}), [t]: i }; }));
  const all = f => set(S.update(s, x => { x.teamColors = f; }));
  const teams = Object.keys(TEAM_COLORS).sort((a, b) => TEAM_NAME[a].localeCompare(TEAM_NAME[b]));
  const faceOf = useMemo(() => { const m = {}; for (const p of PLAYERS) if (p.img && !m[p.team]) m[p.team] = p; for (const p of PLAYERS) if (!m[p.team]) m[p.team] = p; return m; }, []);   // each club's first player with a headshot
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Team colors</b><span style="width:32px"></span></div>
    <div class="scroll body">
      <p class="hint left">Each club's color sits behind its players in Compare, on the player card and behind photos. Each example shows one of the club's players. Tap the one you like. The gold dot marks the one I would choose.</p>
      <div class="btnrow"><button class="ghost" onClick=${() => { all(Object.fromEntries(teams.map(t => [t, TEAM_COLORS[t][3]]))); ui.toast('Using my picks for every team', 'green'); }}>Use my picks</button>
        <button class="ghost" onClick=${() => { all({}); ui.toast('Back to your default team colors'); }}><${Icon} n="undo" s=${17} />Reset</button></div>
      <div class="tclist">${teams.map(t => { const o = TEAM_COLORS[t], cur = picks[t] ?? o[4], face = faceOf[t];
        return html`<div class="tcteam" key=${t}>
          <div class="tchead"><b>${TEAM_NAME[t]}</b>${face && html`<small>${face.first[0]}. ${face.last}</small>`}</div>
          <div class="tcgrid">${[0, 1, 2].map(i => html`<button class=${cx('tctile', cur === i && 'on')} style=${`--tc:${o[i][1]}`} aria-pressed=${cur === i}
              aria-label=${`${TEAM_NAME[t]}: ${o[i][0]}${o[3] === i ? ' (my pick)' : ''}`} onClick=${() => pick(t, i)}>
            ${face && html`<${Portrait} p=${face} />`}<span class="tcname">${o[i][0]}</span>${o[3] === i && html`<i class="tcmine"></i>`}</button>`)}</div>
        </div>`; })}</div>
    </div>
  </div>`;
}

function AccountRows({ ui }) {   // mock account (js/account.js): no backend, lives on this phone
  const a = getAccount();
  if (!a) return html`<div class="card flush"><button class="lrow" onClick=${() => ui.account('create')}>
      <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="crown" s=${28} /></span><b>Create account</b><${Icon} n="chevr" s=${24} cls="mute" /></button>
    <button class="lrow" onClick=${() => ui.account('login')}>
      <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="lock" s=${28} /></span><b>Log in</b><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`;
  return html`<div class="card flush"><div class="lrow"><span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="crown" s=${28} /></span><b>${a.username}</b><span class="cnt">${a.email || `via ${a.via}`}</span></div>
    <button class="lrow" onClick=${() => { signOut(); ui.toast('Signed out. Your board stays on this phone.'); }}>
      <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="undo" s=${28} /></span><b>Sign out</b><span class="cnt">Preview only</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`;
}

// Kyle (Dec 24): "Can we put my league back in? ... When we ship or send or someone starts their own. We will send a blank."
// One tap loads his league (data.js LEAGUE), in the Claude version only: never on the live site, its preview, or an app build.
const IN_CLAUDE = !/(^|\.)netlify\.app$/.test(location.hostname) && (!!window.claude || window.top !== window.self);   // claude.ai shows the app inside a frame
// Teams, keepers and the league's targets only. Rankings, tiers, Compare and every other list stay, his own targets
// included; a player he has put on Avoid stays there and isn't made a target.
// Loading it again starts that league over. Any other league stays, and his goes beside it (My leagues, Dec 24).
const hisLeague = s => S.leagueViews(s).find(l => l.teams.some(t => t.name === LEAGUE.mine));
function withLeague(s0) {
  const had = hisLeague(s0);
  const s1 = had ? S.switchLeague(s0, had.id) : S.activeLeague(s0) ? S.saveLeague(s0, { ...S.newDraft(s0), host: 'yahoo', name: LEAGUE.name, hit: null, points: undefined, keep: { ...S.DEFAULT_KEEP } })[0] : s0;
  return S.ensureLeague(S.update(s1, x => {
    x.keeperTeams = LEAGUE.teams.map(([name], i) => ({ id: 't' + (i + 1), name, ...(name === LEAGUE.mine ? { mine: true } : {}) }));
    x.keeperOf = {};
    LEAGUE.teams.forEach(([, reg, na], i) => [[reg, false], [na, true]].forEach(([ids, isNa]) => ids.forEach(id => { if (BY_ID[id]) x.keeperOf[id] = { team: 't' + (i + 1), na: isNa }; })));
    S.listById(x, 'keepers').players = Object.keys(x.keeperOf);
    const t = S.listById(x, 'target'), no = S.listById(x, 'avoid').players;
    t.players = [...new Set([...LEAGUE.targets.filter(id => BY_ID[id] && !no.includes(id)), ...t.players])];
  }));
}
function LoadLeague({ s, set, ui }) {
  if (!IN_CLAUDE) return null;
  const go = () => { B.autoBackup('league'); set(withLeague(s)); ui.toast('Teams, keepers and targets loaded', 'green'); };
  return html`<div class="card flush tcentry"><button id="loadLeague" class="lrow" onClick=${() => hisLeague(s) ? ui.confirm({ text: `Start ${LEAGUE.name} over? Its keeper teams and keepers go back to how they were loaded. Your rankings aren’t part of this, so they stay as they are now, like your other lists.`, action: 'Load my league', onYes: go }) : go()}>
    <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="crown" s=${28} /></span><b>Load my league</b><span class="cnt">${LEAGUE.teams.length} teams</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
    <p id="loadLeagueHint" class="hint left">Loads teams, keepers and targets, not your rankings. For those, use Automatic backups or Import in Profile › Backup.</p>`;
}

// Dec 24: a league vanished and nobody could tell whether the phone had erased the save or never kept one. Profile › Backup
// says which: the day this phone's saved data began (a recent day = it was erased), or that nothing can be saved here.
const SINCE_KEY = 'frk:since:v1';
const SINCE = (() => { try { const t = +localStorage.getItem(SINCE_KEY) || Date.now(); localStorage.setItem(SINCE_KEY, t); return t; } catch (e) { return 0; } })();
const sinceText = () => SINCE ? `Saving on this phone since ${new Date(SINCE).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
  : 'This phone isn\'t keeping your changes. Export a backup before you close the app.';

// Kyle (Dec 25, "How can we better organize our profile"): Profile is a short menu. Each row opens its own page (SettingsPage),
// and anything that won't be in the final app sits together on the Testing page, marked with its own color (--test).
// To hide all of it from new users later, set TESTING to false.
const TESTING = true;
const SPORT_ICON = { baseball: 'ball', football: 'football', basketball: 'basketball', hockey: 'hockey' };
const lowDay = t => B.whenText(t).replace(/^(Today|Yesterday)/, m => m.toLowerCase());
const Row = ({ icon, color, label, cnt, bad, ...p }) => html`<button class="lrow" ...${p}>
  ${/* Kyle (Dec 26, Settings): "Don't contain these icons. Style them similar to the way we did lists. But they should all be the same color." */ ''}<span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n=${icon} s=${28} /></span><b>${label}</b>${cnt && html`<span class=${cx('cnt mcnt', bad && 'bad')}>${cnt}</span>`}<${Icon} n="chevr" s=${24} cls="mute" /></button>`;

function SportPage({ s, ui }) {
  const sp = s.sport;
  return html`
      <div class="card flush">${Object.values(SPORTS).map(x => html`<button class="lrow" onClick=${() => x.live ? null : ui.toast(`${x.name} is on the roadmap.`)}>
        <span class="lbadge plain" style=${`--lc:${x.live ? 'var(--ink)' : 'var(--mid)'};--sz:28px`}><${Icon} n=${SPORT_ICON[x.id]} s=${28} /></span>
        <b>${x.name}</b><span class="cnt">${x.live ? (sp === x.id ? 'Active' : '') : 'Coming soon'}</span>${sp === x.id && html`<${Icon} n="check" s=${18} w=${2.6} cls="blue" />`}</button>`)}</div>
      <p class="hint left">Each sport will have its own rankings, stats and colors.</p>`;
}
function LookPage({ s, set, ui }) {
  return html`
      <h3 class="sect">Theme</h3>
      <div class="seg">${[['auto', 'Auto', 'auto'], ['day', 'Day', 'sun'], ['night', 'Night', 'moon'], ['board', 'Board', 'ball']].map(([k, l, i]) => html`<button class=${cx(s.theme === k && 'on')} onClick=${() => set(S.update(s, x => { x.theme = k; }))}><${Icon} n=${i} s=${16} />${l}</button>`)}</div>
      <h3 class="sect">Player cards</h3>
      <div class="seg">${[['white', 'White'], ['team', 'Team color']].map(([k, l]) => html`<button class=${cx((s.cardStyle || 'white') === k && 'on')} onClick=${() => set(S.update(s, x => { x.cardStyle = k; }))}>${l}</button>`)}</div>
      <div class="card flush tcentry"><button class="lrow" onClick=${() => ui.push({ type: 'teamcolors', k: 'teamcolors' })}>
        <span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n="sparkle" s=${28} /></span><b>Team colors</b><span class="cnt">${Object.keys(s.teamColors || {}).length ? 'Your picks' : 'Club colors'}</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
    `;
}
function InfoPage({ s, set }) {
  return html`
      <p class="hint left">Choose what shows on player cards and in Rankings. <b class="testtag">Sample</b> marks made-up information that real sources will replace.</p>
      <div class="dsrc"><b>Player news${(s.newsSource || 'sample') === 'sample' && html`<i class="testtag">Sample</i>`}</b><div class="seg">${NEWS_CHOICES.map(([k, l]) => html`<button class=${cx((s.newsSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.newsSource = k; }))}>${l}</button>`)}</div>
        <small>${{ sample: 'Labeled sample updates plus links you save on player cards.', links: 'Only links you save on player cards.', off: 'The News tab is turned off.' }[s.newsSource || 'sample']}</small></div>
      <div class="dsrc"><b>Expert ranks${(s.expertSource || 'sample') === 'sample' && html`<i class="testtag">Sample</i>`}</b><div class="seg">${EXPERT_CHOICES.map(([k, l]) => html`<button class=${cx((s.expertSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.expertSource = k; }))}>${l}</button>`)}</div>
        <small>${(s.expertSource || 'sample') === 'off' ? 'Only the published Pouliot board shows.' : 'A made-up panel of sample analysts, plus the real Pouliot board.'}</small></div>
      <div class="dsrc"><b>ADP${(s.adpSource || 'sample') === 'sample' && html`<i class="testtag">Sample</i>`}</b><div class="seg">${ADP_CHOICES.map(([k, l]) => html`<button class=${cx((s.adpSource || 'sample') === k && 'on')} onClick=${() => set(S.update(s, x => { x.adpSource = k; }))}>${l}</button>`)}</div>
        <small>${(s.adpSource || 'sample') === 'off' ? 'ADP is hidden on player cards and Rankings.' : 'Made-up sample numbers, not real drafts. Yahoo, FantasyPros or NFBC can plug in once licensed.'}</small></div>
      <h3 class="sect">Where the stats come from</h3>
      <div class="card note"><p><b>2026 stats</b> from ${SOURCES.stats}. <b>Past seasons</b> through 2025 from the <a href="https://sabr.org/lahman-database/" target="_blank" rel="noopener">SABR Lahman Baseball Database</a>, shared under <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>, combined with ESPN for quality starts, holds and 2026. Best 3 years is the three seasons in a row with the most fantasy points (ESPN standard scoring), shown as a yearly average. Career bests in rate stats need 300 plate appearances, 100 innings, or 40 in relief, and less in the short 2020 season. <b>Starting order</b> from ${SOURCES.ranks}. Player photos are placeholders until licensed headshots are in place; a live data feed comes next.</p></div>
    `;
}
function BackupPage({ s, set, ui }) {
  const autos = B.autoBackups(), acct = Copy.useCopy();
  return html`
      <p id="claudeCopy" class="hint left">${acct.on ? `A private copy of your rankings, lists and leagues is kept in your Claude account. Only you can see it. ${acct.err ? 'The latest change isn’t in it yet.' : `Last saved ${B.whenText(acct.t).replace(/^(Today|Yesterday)/, m => m.toLowerCase())}.`} Your own player photos are only in a backup file.`
        : 'Rankings, lists and predictions live only on this phone. Export a backup file now and then (Save to Files), and import it to move to a new phone or after clearing Safari.'}</p>
      <p id="savingSince" class=${cx('hint left', !SINCE && 'bkerr')}>${sinceText()}</p>
      <div class="btnrow"><button id="exportBackup" class="ghost" onClick=${async () => { try { const r = await B.exportBackup(s); if (r !== 'cancelled') ui.toast(r === 'shared' ? 'Backup ready' : 'Backup saved to Downloads', 'green'); } catch (e) { try { await navigator.clipboard.writeText(JSON.stringify(B.buildBackup(s))); ui.toast('Backup copied. Paste it into Notes to keep it.', 'green'); } catch (x) { ui.toast('Export was blocked on this device.', 'red'); } } }}><${Icon} n="share" s=${17} />Export backup</button>
        <button id="importBackup" class="ghost" onClick=${() => ui.sheet({ type: 'restore' })}><${Icon} n="undo" s=${17} />Import</button></div>
      ${(autos.length > 0 || acct.on) && html`<div class="card flush"><button id="autoBackups" class="lrow" onClick=${() => ui.sheet({ type: 'autobk' })}>
        <span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n="undo" s=${28} /></span><b>Automatic backups</b><span class="cnt">${B.whenText(Math.max(acct.on ? acct.t : 0, autos.length ? autos[0].t : 0))}</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`}
      ${B.preRestore() && html`<button class="ghost wide" onClick=${() => ui.confirm({ text: 'Go back to the data you had before the last import?', action: 'Undo import', onYes: () => { const p = B.preRestore(); if (p) { set(S.fromSave(p)); localStorage.removeItem(B.PRE_RESTORE_KEY); ui.toast('Import undone', 'green'); } } })}>Undo last import</button>`}
      <button class="ghost wide danger" onClick=${() => ui.confirm({ text: 'Reset every ranking, list and tier back to the starting board? Your leagues, keepers and targets are cleared too.', action: 'Reset app', danger: true, onYes: () => { B.autoBackup('reset'); E.dropAllSets(); set({ ...S.initialState(), resetAt: Date.now() }); ui.toast('Back to the starting board. Your old one is in Automatic backups.'); } })}>Reset app data</button>
    `;
}
function HelpPage({ ui }) {
  return html`
      <h3 class="sect">Feedback</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.sheet({ type: 'feedback' })}>
        <span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n="edit" s=${28} /></span><b>Send feedback</b><span class="cnt">Ideas, bugs, likes</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <h3 class="sect">See it again</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.onboard()}>
        <span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n="play" s=${28} /></span><b>Replay onboarding</b><${Icon} n="chevr" s=${24} cls="mute" /></button>
        ${TIPS.map(([id, l, d, ic]) => html`<button class="lrow" key=${id} onClick=${() => ui.tip(id)}>
          <span class="lbadge plain" style="--lc:var(--ink);--sz:28px"><${Icon} n=${ic} s=${28} /></span><b>${l} tips</b><${Icon} n="chevr" s=${24} cls="mute" /></button>`)}</div>
    `;
}
function TestingPage({ s, set, ui }) {
  return html`
      <p class="testnote">Tools for trying things out. This page won’t be in the final app.</p>
      ${IN_CLAUDE && html`<h3 class="sect">League</h3>`}
      <${LoadLeague} s=${s} set=${set} ui=${ui} />
      <h3 class="sect">Account</h3>
      <${AccountRows} ui=${ui} />
      <h3 class="sect">Ads</h3>
      <div class="card flush"><div class="adpref"><span><b>Show sample ads</b><small>Your Figma ads, to preview an ad-supported version</small></span>
        <button role="switch" aria-checked=${!!s.ads} aria-label="Show sample ads" class=${cx('switch', s.ads && 'on')} onClick=${() => set(S.update(s, x => { x.ads = !s.ads; if (x.ads) x.premium = false; }))}><i></i></button></div></div>
      <h3 class="sect">Premium</h3>
      <div class="card flush"><div class="adpref"><span><b>Preview as Premium</b><small>No ads, and the extra stats page unlocks. A preview only: nothing is charged.</small></span>
        <button role="switch" aria-checked=${!!s.premium} aria-label="Preview as Premium" class=${cx('switch', s.premium && 'on')} onClick=${() => { const on = !s.premium; set(S.update(s, x => { x.premium = on; if (on) x.ads = false; })); ui.toast(on ? 'Previewing Premium: ads off, extra stats unlocked' : 'Back to the free version'); }}><i></i></button></div></div>
      <h3 class="sect">Motion</h3>
      <div class="card flush"><button class="lrow" onClick=${() => ui.push({ type: 'motion', k: 'motion' })}>
        <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="sparkle" s=${28} /></span><b>Motion controller</b><span class="cnt">Ease and timing</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
      <h3 class="sect">Team colors</h3>
      <div class="card flush"><button id="copyColors" class="lrow" onClick=${async () => { const teams = Object.keys(TEAM_COLORS).sort((a, b) => TEAM_NAME[a].localeCompare(TEAM_NAME[b])), picks = s.teamColors || {};
        const txt = 'Team colors: ' + teams.map(t => `${t} ${TEAM_COLORS[t][picks[t] ?? TEAM_COLORS[t][4]][0]}`).join(', ');
        try { await navigator.clipboard.writeText(txt); ui.toast('Copied. Paste it to Claude to make these the defaults.', 'green'); } catch (e) { ui.toast('Copy was blocked on this device.'); } }}>
        <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="copy" s=${28} /></span><b>Copy my color picks</b><span class="cnt">For Claude</span><${Icon} n="chevr" s=${24} cls="mute" /></button></div>
    `;
}
const PAGES = { look: ['Appearance', LookPage], info: ['Rankings info', InfoPage], sport: ['Sport', SportPage], backup: ['Backup', BackupPage], help: ['Help', HelpPage], testing: ['Testing', TestingPage] };
export function SettingsPage({ page, s, set, ui }) {
  const [title, Body] = PAGES[page];
  return html`<div class=${cx('screen setpage', page === 'testing' && 'testing')}>
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>${title}</b><span style="width:32px"></span></div>
    <div class="scroll body"><${Body} s=${s} set=${set} ui=${ui} /></div>
  </div>`;
}

export function Profile({ s, set, ui }) {
  const sNow = useRef(s); sNow.current = s;
  const autos = B.autoBackups(), acct = Copy.useCopy();
  const open = page => () => ui.push({ type: 'settings', page, k: page });
  // The Backup row says when the last copy was made, and says so in red when the phone isn't keeping anything.
  const saved = !SINCE ? 'Not saving' : acct.on && acct.err ? 'Latest not saved yet' : acct.on && acct.t ? `Saved ${lowDay(acct.t)}` : autos.length ? `Copied ${lowDay(autos[0].t)}` : 'On this phone';
  return html`<div class="screen">
    <${Header} title="Profile" />
    <div class="scroll body">
      <div class="me">
        <${CrownSpot} earned=${!!s.rankedCount} seen=${!!s.crowned} haptic=${haptic} onSeen=${() => { if (!sNow.current.crowned) set(S.update(sNow.current, x => { x.crowned = 1; })); }} />
        <button class="mego" id="editMe" aria-label=${named(s) ? `Edit your profile, ${s.name}` : 'Add your name and username'} onClick=${() => ui.sheet({ type: 'me' })}>
          <b><span>${named(s) ? s.name : 'Add your name'}</span><${Icon} n="edit" s=${16} /></b>
          <span class="meat">${userOf(s) ? '@' + userOf(s) : 'Add a username'}</span>
          ${s.rankedAt && html`<small id="rankedAt">Rankings updated ${ago(s.rankedAt)}</small>`}
          ${/* Kyle (Dec 26): "Compare sessions can go." The hint stays until the crown is earned. */ ''}${!s.rankedCount && html`<small>Save a Compare set to earn your crown</small>`}</button>
      </div>
      ${/* Kyle (Dec 24): "Should we take the league format out of profile now? Or is that where we can control your leagues" */ ''}
      <${MyLeagues} s=${s} ui=${ui} />
      ${/* Keeper teams open from inside each league. This row is only for older saves whose teams have no league yet. */ ''}
      ${!(s.leagues || []).length && (s.keeperTeams || []).length > 0 && html`<div class="card flush tcentry"><${Row} icon="lock" color="#6B767A" label="Keeper teams" cnt=${`${s.keeperTeams.length} ${s.keeperTeams.length === 1 ? 'team' : 'teams'}`} onClick=${() => ui.push({ type: 'keepteams', k: 'keepteams' })} /></div>`}
      <h3 class="sect">Settings</h3>
      <div class="card flush" id="setMenu">
        <${Row} icon="sun" color="var(--sport)" label="Appearance" cnt=${{ auto: 'Auto', day: 'Day', night: 'Night', board: 'Board' }[s.theme] || 'Auto'} onClick=${open('look')} />
        <${Row} icon="news" color="var(--sport-dark)" label="Rankings info" cnt="News, experts, ADP" onClick=${open('info')} />
        <${Row} icon=${SPORT_ICON[s.sport]} color="var(--sport)" label="Sport" cnt=${SPORTS[s.sport].name} onClick=${open('sport')} />
        <${Row} icon="undo" color="#31A906" label="Backup" cnt=${saved} bad=${!SINCE} onClick=${open('backup')} />
        <${Row} icon="help" color="#6B767A" label="Help" cnt="Feedback, tips" onClick=${open('help')} />
      </div>
      ${TESTING && html`<div class="testcard"><button id="testing" class="lrow" onClick=${open('testing')}>
        <span class="lbadge plain" style="--lc:var(--test);--sz:28px"><${Icon} n="flask" s=${28} /></span><b class="lg-two"><span>Testing</span><small>Won’t be in the final app</small></b><${Icon} n="chevr" s=${24} cls="mute" /></button></div>`}
      <p class="foot">Fantasy Rank Kings · So long spreadsheets.</p>
    </div>
  </div>`;
}
