// My leagues (Kyle, Dec 24): the setup pages, the list in Profile, the "Which league?" sheet, and league logos.
// The setup pages do three jobs: a first league, another league, and editing one. League data itself is in js/leagues.js.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { BY_ID } from '../data.js';
import { ms } from '../motion.js';
import { cx, nm, Thumb, Sheet } from './shared.js';
import * as S from '../store.js';
import * as B from '../backup.js';

// A league's picture: the person's own if they picked one, otherwise the logo of the site it is played on.
// The site logos are trademarks: fine in Kyle's private version, but they need permission or a stand-in before a public launch.
const SITES = ['yahoo', 'espn', 'cbs', 'fantrax'];
export const Logo = ({ l, s = 40 }) => { const src = l.pic || (SITES.includes(l.host) && `img/sites/${l.host}.png`);
  return html`<span class="lglogo" style=${`--s:${s}px`} aria-hidden="true">${src ? html`<img src=${src} alt="" />` : html`<${Icon} n="trophy" s=${Math.round(s * .6)} />`}</span>`; };

// Cut to a square and shrink, so a photo takes a few KB of the phone's storage instead of a few MB.
async function shrink(file, size = 160) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = size; x.fillStyle = '#fff'; x.fillRect(0, 0, size, size);
    x.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, size, size);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(url); }
}
function LogoPicker({ l, put, toast }) {
  const input = useRef();
  const pick = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const pic = await shrink(f); put(d => { d.pic = pic; }); } catch (err) { toast('That picture couldn’t be opened. Try another one.'); } };
  return html`<div class="lg-pick"><${Logo} l=${l} s=${56} /><div><button class="lg-link" onClick=${() => input.current.click()}>${l.pic ? 'Change picture' : 'Use your own picture'}</button>
    ${l.pic && html`<button class="lg-link" onClick=${() => put(d => { d.pic = null; })}>${SITES.includes(l.host) ? 'Back to the site’s logo' : 'Remove picture'}</button>`}</div>
    <input ref=${input} class="lg-file" type="file" accept="image/*" aria-label="League picture" tabindex="-1" onChange=${pick} /></div>`;
}

function Stepper({ value, min, max, step = 1, onChange, label }) {
  return html`<div class="lg-step" role="group" aria-label=${label}>
    <button aria-label=${`Fewer: ${label}`} disabled=${value <= min} onClick=${() => onChange(Math.max(min, value - step))}><i></i></button>
    <b aria-live="polite">${value}</b>
    <button aria-label=${`More: ${label}`} disabled=${value >= max} onClick=${() => onChange(Math.min(max, value + step))}><i></i><i class="up"></i></button></div>`;
}
const Switch = ({ on, label, onClick }) => html`<button role="switch" aria-checked=${!!on} aria-label=${label} class=${cx('lg-switch', on && 'on')} onClick=${onClick}><i></i></button>`;
const Seg = ({ opts, value, onPick, label }) => html`<div class="lg-seg" role="group" aria-label=${label} style=${`--n:${opts.length};--i:${Math.max(0, opts.findIndex(o => o[0] === value))}`}>
  <span class="lg-puck"></span>${opts.map(([v, l]) => html`<button aria-pressed=${v === value} class=${cx(v === value && 'on')} onClick=${() => onPick(v)}>${l}</button>`)}</div>`;
// Opens and closes by sliding, never by fading.
const Fold = ({ open, children }) => html`<div class=${cx('lg-fold', open && 'open')} inert=${!open}><div>${children}</div></div>`;

const STEPS = ['host', 'basics', 'scoring', 'teams'], PAGES = ['host', 'review', 'basics', 'scoring', 'teams'];
const TITLES = {
  host: ['Where do you play?', 'You can set up any league, on any site.'],
  basics: ['The basics', 'You can change any of this later.'],
  scoring: ['Scoring', 'How does your league keep score?'],
  teams: ['Team names', 'Only yours matters now. The rest can wait.'],
  review: ['Edit league', '']
};
const copy = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
let KEPT = null;   // a half-finished new league, so closing setup by accident doesn't lose it (until the app closes)

// job = { edit: league id } or { ids: players waiting to be kept }. onDone(league id, the league) runs once the pages have slid away.
export function LeagueSetup({ s, set, ui, job, onClose, onDone }) {
  const editing = !!job.edit, first = editing ? 'review' : 'host';
  const [draft, setDraft] = useState(() => editing ? S.draftOfLeague(s, job.edit) : KEPT || S.newDraft(s));
  const [hist, setHist] = useState([first]);
  const [shown, setShown] = useState(false), [leaving, setLeaving] = useState(false);
  const [paste, setPaste] = useState(null), [sure, setSure] = useState(false), [copied, setCopied] = useState(false);
  const busy = useRef(false), box = useRef();
  const step = hist[hist.length - 1];
  useEffect(() => { let b; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShown(true)); }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); }; }, []);
  const go = p => setHist(h => [...h, p]);
  const leave = then => { if (busy.current) return; busy.current = true; document.activeElement?.blur(); setLeaving(true); setTimeout(() => { onClose(); then && then(); }, ms('slow')); };
  const back = () => hist.length > 1 ? setHist(h => h.slice(0, -1)) : leave();
  const esc = useRef(); esc.current = back;
  useEffect(() => { const k = e => e.key === 'Escape' && esc.current(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const put = f => { const d = copy(draft); f(d); setDraft(d); if (!editing) KEPT = d; };
  const save = () => leave(() => { KEPT = null; const [ns, id] = S.saveLeague(s, draft); set(ns); onDone(id, ns.leagues.find(l => l.id === id)); });
  const remove = () => leave(() => { B.autoBackup('rmleague'); set(S.removeLeague(s, job.edit)); ui.toast(`${draft.name} removed`, '', { label: 'Undo', run: () => set(s) }); });

  // Keeper teams (Kyle, Dec 25: inside each league) opens over Profile; anything changed here first is saved on the way.
  const kept = Object.keys(draft.keeperOf).length;
  const keepTeams = () => leave(() => { set(S.saveLeague(s, draft)[0]); ui.push({ type: 'keepteams', k: 'keepteams', lid: job.edit }); });
  const views = S.leagueViews(s), other = !editing && views.length ? S.leagueView(s, S.activeLeague(s) || s.leagues[0]) : null;
  const toggleCat = (side, c) => { const has = draft[side].includes(c); if (has && draft[side].length === 1) return ui.toast('A league needs at least one category here'); put(d => { d[side] = has ? d[side].filter(x => x !== c) : [...d[side], c]; }); };
  const lastKept = draft.teams.reduce((m, t, i) => Object.values(draft.keeperOf).some(k => k.team === t.id) ? i + 1 : m, 0);
  const minTeams = Math.min(draft.teams.length, Math.max(4, lastKept)), setTeams = n => put(d => { d.teams = S.makeTeams(n, d.teams); });
  const mineKnown = !!draft.teams[0]?.mine;
  const applyPaste = () => {
    const names = paste.split(/\n|,/).map(x => x.trim()).filter(Boolean);
    if (names.length) put(d => {
      const mine = d.teams[0].name.trim().toLowerCase(), rest = names.filter(n => n.toLowerCase() !== mine).slice(0, S.MAX_TEAMS - 1);
      if (rest.length + 1 > d.teams.length) d.teams = S.makeTeams(rest.length + 1, d.teams);
      rest.forEach((n, i) => { d.teams[i + 1].name = n; });
    });
    setPaste(null);
  };

  const cta = { host: [!!draft.host, 'Next', () => go('basics')], basics: [true, 'Next', () => go('scoring')], scoring: [true, 'Next', () => go('teams')], teams: [true, 'Save league', save], review: [true, 'Done', save] };
  if (editing) for (const k of STEPS) cta[k] = [true, 'Done', back];
  const row = (label, value, page) => html`<button class="lg-row" onClick=${() => { if (page === 'scoring' && !draft.hit) put(d => { d.hit = [...S.HIT5]; d.pit = [...S.PIT5]; }); go(page); }}><b>${label}</b><span>${value}</span><${Icon} n="chevr" s=${24} cls="mute" /></button>`;
  const wait = job.ids && job.ids.length ? BY_ID[job.ids[0]] : null;

  const body = {
    host: () => html`
      ${wait && html`<div class="lg-wait"><${Thumb} p=${wait} size=${84} /><p><b>${job.ids.length > 1 ? `Your ${job.ids.length} players are next` : `${nm(wait)} is next`}</b>Keepers belong to a league, so set yours up first. Then pick who keeps ${job.ids.length > 1 ? 'them' : 'him'}.</p></div>`}
      ${S.HOSTS.map(([id, name, sub]) => html`<button class=${cx('lg-opt', draft.host === id && 'on')} key=${id} aria-pressed=${draft.host === id} onClick=${() => put(d => { d.host = id; })}><${Logo} l=${{ host: id }} s=${40} /><span><b>${name}</b>${sub && html`<small>${sub}</small>`}</span><i class="lg-radio"></i></button>`)}
      ${other && html`<div class="lg-copy"><span><b>Same rules as ${other.name}?</b><small>${other.teams.length} teams, ${S.catsText(other)}</small></span><${Switch} label=${`Copy the rules from ${other.name}`} on=${copied} onClick=${() => { const on = !copied; setCopied(on); const o = on ? copy(other) : S.newDraft(s);
        put(d => { Object.assign(d, { scoring: o.scoring, draft: o.draft, hit: o.hit || [...S.HIT5], pit: o.pit || [...S.PIT5], points: o.points || copy(S.POINTS), keep: o.keep }); d.teams = S.makeTeams(Math.max(2, o.teams.length), d.teams); }); }} /></div>`}`,
    basics: () => html`<div class="lg-panel"><${LogoPicker} l=${draft} put=${put} toast=${ui.toast} />
        <label class="lg-f"><b>League name</b><input id="lgName" value=${draft.name} placeholder=${draft.host && draft.host !== 'other' ? `${S.hostName(draft.host)} league` : 'My league'} autocomplete="off" maxlength="40" onInput=${e => put(d => { d.name = e.target.value; })} /></label>
        ${editing && html`<label class="lg-f lg-site"><b>Site</b><span>${S.hostName(draft.host) || 'Choose'}</span><${Icon} n="down" s=${24} cls="mute" /><select id="lgHost" class="ovl" aria-label="Site" value=${draft.host || ''} onChange=${e => put(d => { d.host = e.target.value; })}>
          ${!draft.host && html`<option value="" disabled>Choose</option>`}${S.HOSTS.map(([id, n]) => html`<option key=${id} value=${id} selected=${draft.host === id}>${n}</option>`)}</select></label>`}
        <div class="lg-f"><b>Teams</b><${Stepper} label="teams" value=${draft.teams.length} min=${minTeams} max=${S.MAX_TEAMS} onChange=${setTeams} /></div></div>
      ${!editing && html`<div class="lg-quick">${[8, 10, 12, 14, 15].map(n => html`<button class=${cx(draft.teams.length === n && 'on')} aria-label=${`${n} teams`} onClick=${() => setTeams(n)}>${n}</button>`)}</div>`}
      <div class="lg-panel"><div class="lg-pad"><h3>League type</h3><${Seg} label="League type" value=${S.leagueType(draft)} opts=${S.TYPES.map(t => [t, t])} onPick=${t => { if (t === S.leagueType(draft)) return; if (t === 'Redraft' && Object.keys(draft.keeperOf).length) return ui.toast('Remove this league’s keepers first'); put(d => S.setType(d, t)); }} />
          <small class="lg-under">${{ Redraft: 'Everyone starts over each year.', Keeper: 'Teams hold on to a few players from last year.', Dynasty: 'Teams keep their whole roster, year after year.' }[S.leagueType(draft)]}</small></div>
        <${Fold} open=${!!draft.keep.dyn}><div class="lg-f"><span><b>Limit keepers</b><small>Off means teams can keep everyone</small></span><${Switch} label="Limit keepers" on=${!draft.keep.all} onClick=${() => put(d => { d.keep.all = !d.keep.all; })} /></div><//>
        <${Fold} open=${draft.keep.on && !draft.keep.all}><div class="lg-f"><b>Keepers per team</b><${Stepper} label="keepers per team" value=${draft.keep.reg} min=${1} max=${30} onChange=${n => put(d => { d.keep.reg = n; })} /></div>
        <div class="lg-f"><span><b>Extra NA keepers</b><small>Minor leaguers, on top of the rest</small></span><${Stepper} label="extra NA keepers" value=${draft.keep.na} min=${0} max=${10} onChange=${n => put(d => { d.keep.na = n; })} /></div><//></div>`,
    scoring: () => html`<div class="lg-panel lg-pad"><${Seg} label="Scoring type" value=${draft.scoring} opts=${S.SCORING} onPick=${v => put(d => { d.scoring = v; })} /><small class="lg-under">${S.SCORING.find(x => x[0] === draft.scoring)[2]}</small></div>
      ${draft.scoring !== 'Points' ? draft.hit && html`<div class="lg-panel lg-pad"><div class="lg-head"><h3>Categories</h3><b class="lg-tally">${draft.hit.length}x${draft.pit.length}</b>
          ${!(same(draft.hit, S.HIT5) && same(draft.pit, S.PIT5)) && html`<button class="lg-link" onClick=${() => put(d => { d.hit = [...S.HIT5]; d.pit = [...S.PIT5]; })}>Back to 5x5</button>`}</div>
        ${[['hit', 'Hitting', S.HIT], ['pit', 'Pitching', S.PIT]].map(([k, l, all]) => html`<h4>${l}</h4><div class="lg-chips">${all.map(c => html`<button aria-pressed=${draft[k].includes(c)} aria-label=${`${l} ${c}`} class=${cx(draft[k].includes(c) && 'on')} onClick=${() => toggleCat(k, c)}>${c}</button>`)}</div>`)}</div>`
      : html`<div class="lg-panel"><div class="lg-head lg-in"><h3>Point values</h3><small>Starts with ESPN’s standard</small></div>
        ${[['hit', 'Hitting'], ['pit', 'Pitching']].map(([k, l]) => html`<h4 class="lg-in">${l}</h4>${draft.points[k].map(([c, v], i) => html`<div class="lg-f slim"><b>${c}</b><${Stepper} label=${`${l} ${c} points`} value=${v} step=${.5} min=${-20} max=${20} onChange=${n => put(d => { d.points[k][i][1] = n; })} /></div>`)}`)}</div>`}
      <div class="lg-panel lg-pad"><h3>Draft</h3><${Seg} label="Draft type" value=${draft.draft} opts=${S.DRAFTS} onPick=${v => put(d => { d.draft = v; })} /><small class="lg-under">${draft.draft === 'Auction' ? 'Your rankings show prices instead of rank for this league.' : 'Teams take turns picking.'}</small></div>`,
    teams: () => html`<div class="lg-panel">${mineKnown ? html`<label class="lg-f"><b>Your team</b><input id="tm0" value=${draft.teams[0].name} placeholder="My team" autocomplete="off" maxlength="40" onInput=${e => put(d => { d.teams[0].name = e.target.value; })} /></label>`
        : html`<label class="lg-f lg-site"><b>Your team</b><span>Choose</span><${Icon} n="down" s=${24} cls="mute" /><select id="lgMine" class="ovl" aria-label="Your team" value="" onChange=${e => put(d => { const i = d.teams.findIndex(t => t.id === e.target.value); if (i < 0) return; const [t] = d.teams.splice(i, 1); d.teams.unshift({ ...t, mine: true }); })}>
          <option value="" disabled>Choose</option>${draft.teams.map((t, i) => html`<option key=${t.id} value=${t.id}>${S.teamLabel(t, i)}</option>`)}</select></label>`}</div>
      <div class="lg-head lg-out"><h3>${mineKnown ? 'Everyone else' : 'All teams'}</h3>${mineKnown && html`<button class="lg-link" onClick=${() => setPaste(paste === null ? '' : null)}>${paste === null ? 'Paste a list' : 'Never mind'}</button>`}</div>
      <${Fold} open=${paste !== null}><div class="lg-panel lg-pad"><label for="pasteBox">One team name per line</label><textarea id="pasteBox" rows="4" value=${paste || ''} placeholder=${'Moonshots\nDirt Dogs\nRally Caps'} onInput=${e => setPaste(e.target.value)}></textarea><button class="lg-fill" disabled=${!(paste || '').trim()} onClick=${applyPaste}>Fill in the names</button></div><//>
      <div class="lg-panel">${draft.teams.map((t, i) => (i || !mineKnown) && html`<label class="lg-f slim" key=${t.id}><i>${i + 1}</i><input id=${'tm' + i} aria-label=${`Team ${i + 1} name`} value=${t.name} placeholder=${`Team ${i + 1}`} autocomplete="off" maxlength="40" onInput=${e => put(d => { d.teams[i].name = e.target.value; })} /></label>`)}</div>`,
    review: () => html`<div class="lg-panel lg-check"><${LogoPicker} l=${draft} put=${put} toast=${ui.toast} />
        ${row('Name', draft.name.trim() || 'Not named', 'basics')}${row('Site', S.hostName(draft.host) || 'Not set', 'basics')}${row('Teams', draft.teams.length, 'basics')}${row('Your team', mineKnown ? S.teamLabel(draft.teams[0], 0) : 'Not picked', 'teams')}
        ${row('Scoring', S.catsText(draft), 'scoring')}${row('Draft', draft.draft, 'scoring')}${row('League type', S.keepText(draft), 'basics')}
        ${draft.keep.on && html`<button id="lgKeepTeams" class="lg-row" onClick=${keepTeams}><b>Keeper teams</b><span>${kept} ${kept === 1 ? 'keeper' : 'keepers'}</span><${Icon} n="chevr" s=${24} cls="mute" /></button>`}</div>
      <button class="lg-text" onClick=${() => sure ? remove() : setSure(true)}>${sure ? 'Tap again to remove it and its keepers' : 'Remove this league'}</button>`
  };
  return html`<div class=${cx('lgset', shown && !leaving && 'in')} ref=${box} role="dialog" aria-label=${editing ? 'Edit league' : 'League setup'}>
    ${PAGES.filter(p => editing ? p !== 'host' : p !== 'review').map(id => { const i = hist.indexOf(id), pos = id === step ? 'cur' : i >= 0 ? 'past' : 'next', n = STEPS.indexOf(id), [ok, label, act] = cta[id];
      // Editing: the title shares the line with the buttons, so the whole card fits on a phone.
      return html`<section key=${id} class=${cx('lg-page', pos)} style=${`z-index:${i >= 0 ? i + 1 : 9}`} inert=${id !== step}>
        <header class=${cx('lg-top', editing && 'slim')}><div>${id === first ? !editing && html`<span class="hole"></span>` : html`<button class="lg-round" aria-label="Back" onClick=${back}><${Icon} n="chevl" s=${26} /></button>`}
          ${editing ? html`<h2>${TITLES[id][0]}</h2>` : html`<div class="lg-prog" role="img" aria-label=${`Step ${n + 1} of 4`}>${STEPS.map((_, k) => html`<i class=${cx(k <= n && 'on')}></i>`)}</div>`}
          <button class="lg-round" aria-label="Close" onClick=${() => leave()}><${Icon} n="close" s=${26} /></button></div>
          ${!editing && html`<h2>${TITLES[id][0]}</h2><p>${TITLES[id][1]}</p>`}</header>
        <div class="lg-body">${body[id]()}</div>
        <div class=${cx('lg-cta', ok && 'on')} inert=${!ok}><button onClick=${act}>${label}</button></div></section>`; })}
  </div>`;
}

// ---------------------------------------------------------------- the list in Profile, and switching
const Two = ({ l }) => html`<b class="lg-two"><span>${l.name}</span><small>${S.leagueLine(l)}</small></b>`;
export function MyLeagues({ s, ui }) {
  const ls = S.leagueViews(s), many = ls.length > 1;
  return html`<h3 class="sect">My leagues</h3>
    <div class="card flush" id="myLeagues">${ls.map(l => html`<button class="lrow lg-l" key=${l.id} onClick=${() => ui.league({ edit: l.id })}><${Logo} l=${l} s=${40} /><${Two} l=${l} />${many && l.id === s.activeLeague && html`<span class="cnt">Showing</span>`}<${Icon} n="chevr" s=${24} cls="mute" /></button>`)}
      <button class="lrow addlist lg-l" onClick=${() => ui.league({})}><span class="lg-plus"><${Icon} n="plusc" s=${28} /></span><b>${ls.length ? 'Add a league' : 'Set up a league'}</b></button></div>
    <p class="hint left lg-note">${ls.length ? 'Tap a league for its teams, keepers and scoring.' : 'You don’t need a league to rank players. Set one up when you want keepers and your own scoring.'}</p>`;
}
// Kyle: which league is showing, and the way to change it, is its logo among the header icons, so it takes no extra row.
export const LeagueBtn = ({ s, ui }) => { const l = S.activeLeague(s);
  return l && s.leagues.length > 1 ? html`<button class="ibtn lg-btn" aria-label=${`League: ${l.name}. Change league`} onClick=${() => ui.sheet({ type: 'leagues' })}><${Logo} l=${l} s=${28} /></button>` : null; };
export function LeagueSheet({ s, set, ui, onClose }) {
  const go = (l, close) => { close(); if (l.id !== s.activeLeague) { set(S.switchLeague(s, l.id)); ui.toast(`Showing ${l.name}`); } };
  return html`<${Sheet} title="Which league?" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>Which league?</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <p class="hint left">Keepers, scoring and prices follow the league you pick.</p>
    <div class="card flush lg-sheet">${S.leagueViews(s).map(l => html`<button class="lrow lg-l" key=${l.id} aria-pressed=${l.id === s.activeLeague} onClick=${() => go(l, close)}><${Logo} l=${l} s=${40} /><${Two} l=${l} />${l.id === s.activeLeague && html`<${Icon} n="checkc" s=${28} />`}</button>`)}
      <button class="lrow addlist lg-l" onClick=${() => { close(); setTimeout(() => ui.league({}), ms('base')); }}><span class="lg-plus"><${Icon} n="plusc" s=${28} /></span><b>Add a league</b></button></div>`}
  </${Sheet}>`;
}
// The player card, with two leagues or more: who keeps him in each one. Tap a league to change it there.
export const InLeagues = ({ s, ui, id }) => html`<h4 class="lsec">In your leagues</h4>${S.leagueViews(s).map(l => { const t = S.teamIn(l, id), kept = l.keepers.includes(id);
  return html`<button class="lrow lg-l" key=${l.id} disabled=${!l.keep.on} onClick=${() => ui.keep([id], l.id)}><${Logo} l=${l} s=${32} /><b class="lg-two"><span>${l.name}</span><small>${kept ? `${t ? t.name : 'Kept, no team yet'}${l.keeperOf[id]?.na ? ' · NA' : ''}` : l.keep.on ? 'Not kept' : 'No keepers in this league'}</small></b><${Icon} n=${kept ? 'lock' : 'pluso'} s=${kept ? 24 : 32} cls=${kept ? '' : 'mute'} /></button>`; })}`;
