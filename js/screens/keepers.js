// Keeper teams, picking a team for a keeper, and the keeper cards.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { TEAM_NAME, SPORTS, BY_ID, LEAGUE } from '../data.js';
import { PREDICT_SEASON } from '../sharecard.js';
import { IMG, nm, posLabel, cx, PHOTOS, silOf, Sheet } from './shared.js';
import { CARD_STAT_ORDER, bioOf } from './card.js';
import { ms } from '../motion.js';
import { Logo } from './leagues.js';
import * as S from '../store.js';

// ---------------------------------------------------------------- Profile

// ---------------------------------------------------------------- Keeper teams (Kyle, Dec 19)
// Adding a keeper asks which team keeps him, and in which kind of slot. The league says how many (Kyle's: 6 regular, 2 NA).
const slotTxt = (s, c) => { const m = S.keepLimit(s); return m.reg === Infinity ? `${c.reg + c.na} kept` : `${c.reg}/${m.reg}${m.na || c.na ? ` · NA ${c.na}/${m.na}` : ''}`; };
const limitTxt = s => { const m = S.keepLimit(s); return m.reg === Infinity ? 'Teams can keep everyone.' : `Each team keeps ${m.na ? `${m.reg + m.na}: ${m.reg} regular and ${m.na} NA` : m.reg}.`; };
// Kyle (Dec 22): the cards button on a Keepers team header (it replaced the 6/6 count) opens that team as cards in clear
// cases. The cards live in js/keepercards.js + css/keepercards.css, loaded the first time; this hands them the live team.
// Kyle (Dec 26, "not sure I love this icon... a fun little Easter egg"): no icon. The button is the team's own first two cards,
// tiny and tilted. The one in front is the card that opens first.
export function KcMini({ s, ids }) {
  const na = id => !!s.keeperOf?.[id]?.na, two = [...ids.filter(id => !na(id)), ...ids.filter(na)].slice(0, 2).reverse();
  return html`<span class="kcmini" aria-hidden="true">${two.map(id => { const p = BY_ID[id];
    return html`<i key=${id} style=${{ background: S.teamColor(p.team) }}><img src=${PHOTOS[id] || (p.img ? IMG(id) : silOf(p))} alt="" loading="lazy" draggable="false" /></i>`; })}</span>`;
}
export function KeeperCards({ s, ui, team, ids, onClose }) {
  const ref = useRef(null), ics = useRef(null);
  useEffect(() => {
    let stop = null, gone = false; const back = document.activeElement;
    const card = id => { const p = BY_ID[id], g = SPORTS.baseball.groups[p.group], ord = CARD_STAT_ORDER[p.group] || [];
      const keys = [...ord.map(k => g.stats.find(x => x[1] === k)).filter(Boolean), ...g.stats.filter(x => !ord.includes(x[1]) && x[1] !== 'age')];
      return { id, bio: bioOf(p), first: p.first, last: p.last, team: p.team, club: TEAM_NAME[p.team] || p.team, color: S.teamColor(p.team), pos: p.pos, age: p.age, rank: S.overallRank(s, id), na: !!s.keeperOf?.[id]?.na,
        src: PHOTOS[id] || (p.img ? IMG(id) : silOf(p)), stats: parseFloat(p.s.g) >= 0 ? keys.map(([l, k]) => [l, p.s[k] ?? '–']) : null }; };
    const cards = ids.map(card), svg = [...ics.current.children].map(x => x.outerHTML);
    import('../keepercards.js').then(m => m.mountKeeperCards(ref.current, {
      team: { name: team.name, season: PREDICT_SEASON, limit: S.keepLimit(s), players: [...cards.filter(c => !c.na), ...cards.filter(c => c.na)] },
      icons: { crown: svg[0], close: svg[1], left: svg[2], right: svg[3] }, done: onClose
    })).then(f => { gone ? f() : stop = f; }).catch(() => { if (!gone) { onClose(); ui.toast('The cards could not load. Try again.'); } });
    return () => { gone = true; stop && stop(); back && back.isConnected && back.focus({ preventScroll: true }); };
  }, []);
  return html`<div style="position:absolute;inset:0"><span hidden ref=${ics}><${Icon} n="crown" /><${Icon} n="close" s=${30} /><${Icon} n="chevl" /><${Icon} n="chevr" /></span><div class="kcards" ref=${ref}></div></div>`;
}

// lid: a league other than the one being viewed. Everything below works on that league, and saving goes back to the view.
export function KeeperSheet({ s: s0, set: set0, ui, ids, lid, onClose }) {
  const [league, setLeague] = useState(lid || s0.activeLeague);
  const s = S.switchLeague(s0, league), set = ns => set0(S.switchLeague(ns, s0.activeLeague)), pickable = (s0.leagues || []).filter(l => l.keep.on);
  const cur = ids.length === 1 ? s.keeperOf?.[ids[0]] : null;
  const kept = ids.length === 1 && S.inList(s, 'keepers', ids[0]);
  const lim = S.keepLimit(s), hasNa = lim.na > 0 && lim.na !== Infinity;
  const [naOn, setNa] = useState(!!cur?.na), na = hasNa && naOn;
  const [name, setName] = useState('');
  const teams = s.keeperTeams || [];
  const who = ids.length === 1 ? BY_ID[ids[0]].last : `${ids.length} players`;
  const pick = (t, close) => {
    set(S.assignKeepers(s, ids, t.id, na));
    ui.toast(`${who} kept by ${t.name}${na ? ' (NA)' : ''}`, 'green'); close();
  };
  const add = () => { const n = name.trim(); if (!n) return; set(S.addKeeperTeam(s, n)[0]); setName(''); };
  return html`<${Sheet} title="Keeper team" onClose=${onClose}>${close => html`
    <div class="shead light"><span></span><b>${kept ? 'Keeper team' : `Keep ${who}`}</b><button class="tbtn" onClick=${close}>Cancel</button></div>
    <p class="hint left">Which team keeps ${ids.length === 1 ? nm(BY_ID[ids[0]]) : 'these players'}? ${limitTxt(s)}</p>
    ${pickable.length > 1 && html`<div class="lg-tabs" role="group" aria-label="League">${pickable.map(l => html`<button key=${l.id} class=${cx(l.id === league && 'on')} aria-pressed=${l.id === league} onClick=${() => { setLeague(l.id); setNa(!!S.leagueView(s0, l).keeperOf[ids[0]]?.na); }}><${Logo} l=${l} s=${28} /><span>${l.name}</span></button>`)}</div>`}
    ${hasNa && html`<div class="seg in">${[[false, 'Regular'], [true, 'NA']].map(([v, l]) => html`<button class=${cx(na === v && 'on')} onClick=${() => setNa(v)}>${l}</button>`)}</div>`}
    <div class="card flush ktlist">${teams.map(t => {
      const room = S.teamRoom(s, t.id, na, ids), here = cur && cur.team === t.id && !!cur.na === na && kept;
      return html`<button class="lrow" key=${t.id} disabled=${room < ids.length && !here} onClick=${() => pick(t, close)}>
        <b>${t.name}${t.mine && html`<i class="mine">You</i>`}</b><span class="cnt">${room < ids.length && !here ? `${na ? 'NA' : 'Regular'} full` : slotTxt(s, S.teamCounts(s, t.id))}</span>
        ${here ? html`<${Icon} n="checkc" s=${28} />` : html`<${Icon} n="pluso" s=${28} cls="mute" />`}</button>`; })}
      <form class="ktadd" onSubmit=${e => { e.preventDefault(); add(); }}><input id="keepTeamName" value=${name} onInput=${e => setName(e.target.value)} placeholder="Add a team" aria-label="New team name" />
        <button class="tbtn" type="submit" disabled=${!name.trim()}>Add</button></form></div>
    <div class="btnrow">${league === s0.activeLeague && html`<button class="ghost" onClick=${() => { close(); setTimeout(() => ui.push({ type: 'keepteams', k: 'keepteams' }), 240); }}>Manage teams</button>`}
      ${kept && html`<button class="ghost danger" onClick=${() => { set(S.toggleInList(s, 'keepers', ids, false)); ui.toast(`${who} removed from Keepers`); close(); }}>Not a keeper</button>`}</div>`}
  </${Sheet}>`;
}

// lid: the league to show (Kyle, Dec 25: keeper teams live inside each league). One that isn't being viewed is changed in place:
// it is switched to only for the change, and the league being viewed comes straight back.
export function KeeperTeams({ s: s0, set: set0, ui, lid }) {
  const away = lid && s0.activeLeague && lid !== s0.activeLeague && (s0.leagues || []).some(l => l.id === lid);
  const s = away ? S.switchLeague(s0, lid) : s0, set = away ? ns => set0(S.switchLeague(ns, s0.activeLeague)) : set0;
  const [name, setName] = useState('');
  const teams = s.keeperTeams || [];
  const add = () => { const n = name.trim(); if (!n) return; set(S.addKeeperTeam(s, n)[0]); setName(''); };
  const del = t => { const n = S.teamKeepers(s, t.id).length;
    ui.confirm({ text: `Remove “${t.name}”?${n ? ` Its ${n} keeper${n === 1 ? '' : 's'} go back to the open pool.` : ''}`, action: 'Remove team', danger: true, onYes: () => { set(S.removeKeeperTeam(s, t.id)); ui.toast(`${t.name} removed`); } }); };
  return html`<div class="screen">
    <div class="pcnav"><button class="iback" aria-label="Back" onClick=${ui.pop}><${Icon} n="chevl" s=${32} /></button><b>Keeper teams</b><span style="width:32px"></span></div>
    <div class="scroll body">
      <p class="hint left">${teams.some(t => t.id === 't1' && t.name === LEAGUE.mine) ? `${LEAGUE.name}: ${LEAGUE.asOf}, not final declarations. ` : teams.length ? '' : 'Add the teams in your league, then keep players from their cards. '}${limitTxt(s)} Tap a name to rename it.</p>
      ${teams.map(t => { const ks = S.teamKeepers(s, t.id), c = S.teamCounts(s, t.id);
        const kseq = teams.flatMap(x => S.teamKeepers(s, x.id));   // Kyle (Dec 22): full card view with peeks, as in the rankings
        return html`<div class="kteam" key=${t.id}>
          <div class="kthead"><input class="ktname" value=${t.name} aria-label="Team name" onChange=${e => { const v = e.target.value.trim(); if (v) set(S.renameKeeperTeam(s, t.id, v)); else e.target.value = t.name; }} />
            ${t.mine && html`<i class="mine">You</i>`}<span class=${cx('ktcnt', c.reg >= S.keepLimit(s).reg && c.na >= S.keepLimit(s).na && 'full')}>${slotTxt(s, c)}</span>
            <button class="ibtn sm danger" aria-label=${'Remove ' + t.name} onClick=${() => del(t)}><${Icon} n="trash" s=${22} /></button></div>
          ${ks.length ? ks.map(pid => { const p = BY_ID[pid], na = s.keeperOf[pid]?.na;
            return html`<div class="ktrow" key=${pid}><button class="ktp" onClick=${() => ui.push({ type: 'player', id: pid, seq: kseq })}><b>${nm(p)}</b><small>${p.team} · ${posLabel(p)}</small></button>
              <button class=${cx('ktslot', na && 'na')} aria-label=${na ? 'Move to a regular slot' : 'Move to an NA slot'} onClick=${() => {
                if (S.teamRoom(s, t.id, !na, [pid]) < 1) { ui.toast(`${t.name} has no open ${na ? 'regular' : 'NA'} slot`); return; }
                set(S.assignKeepers(s, [pid], t.id, !na)); }}>${na ? 'NA' : 'REG'}</button></div>`; })
            : html`<p class="ktempty">No keepers yet. Add one from a player card.</p>`}
        </div>`; })}
      <form class="ktadd solo" onSubmit=${e => { e.preventDefault(); add(); }}><input id="addTeamName" value=${name} onInput=${e => setName(e.target.value)} placeholder="Add a team" aria-label="New team name" />
        <button class="primary" type="submit" disabled=${!name.trim()}>Add team</button></form>
    </div>
  </div>`;
}
