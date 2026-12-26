// The Share sheet (polls, comparisons, predictions).
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from '../icons.js';
import { TEAM_NAME, SPORTS, BY_ID } from '../data.js';
import { drawCompare, drawPrediction, keyStats, shareCanvas, SHARE_SIZES, PREDICT_SEASON } from '../sharecard.js';
import { IMG, nm, posLabel, cx, statLabel, PHOTOS, silOf, Sheet, lockStamp } from './shared.js';
import * as S from '../store.js';

// Kyle (Dec 21): Compare and Prediction shares are images in the app's look, sized for Instagram, X and Facebook.
// Compare = two players side by side in team colours; Prediction = 5 stacked players with their predicted finish.
// Vote links live on the Netlify site; the app there calls itself, anywhere else (the artifact, local tests) calls the live site.
const VOTE_API = /netlify\.app$|^localhost$/.test(location.hostname) && location.port !== '8765' ? '' : 'https://fantasy-rank-kings.netlify.app';
const SHARE_TITLES = ['Who would you rather have?', 'Who you got?', 'Who goes first?'];
const sharePhoto = p => [PHOTOS[p.id], p.img ? IMG(p.id) : null, silOf(p)].filter(Boolean);
export function ShareSheet({ s, title, ids, poll, list, onClose, ui }) {
  const pred = list && list.kind === 'prediction';
  const graphic = poll || pred;
  const [size, setSize] = useState(() => localStorage.getItem('frk:sharesize') || 'portrait');
  const [ttl, setTtl] = useState(0);
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const cv = useRef(null);
  const sz = SHARE_SIZES.find(x => x.id === size) || SHARE_SIZES[0];
  const qTitle = SHARE_TITLES[ttl];
  useEffect(() => {
    if (!graphic) return;
    let live = true;
    const c = cv.current || (cv.current = document.createElement('canvas'));
    const color = p => S.teamColor(p.team);
    const job = poll ? (() => {
      const a = BY_ID[ids[0]], b = BY_ID[ids[1]];
      const g = a.group === b.group ? SPORTS.baseball.groups[a.group] : null;
      const keys = g ? g.compare.filter(k => k !== 'g' && k !== 'ab') : ['age'];
      const stats = keys.map(k => [statLabel(a.group, k), k, k === 'age' || (g && g.lowerBetter.includes(k))]);
      return drawCompare(c, { a, b, title: qTitle, stats, color, photo: sharePhoto, w: sz.w, h: sz.h });
    })() : drawPrediction(c, { teamName: t => TEAM_NAME[t], players: ids.slice(0, 5).map(id => BY_ID[id]), title: list.predictTitle || list.name, eyebrow: `My ${PREDICT_SEASON} prediction`, locked: list.lockedAt && `Locked in ${new Date(list.lockedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`, color, photo: sharePhoto, w: sz.w, h: sz.h });
    job.then(() => live && setImg(c.toDataURL('image/png'))).catch(() => live && setImg(null));
    return () => { live = false; };
  }, [size, ttl, ids.join(), graphic]);
  const pick = id => { setSize(id); try { localStorage.setItem('frk:sharesize', id); } catch (e) {} };
  const lines = poll
    ? [qTitle, `${nm(BY_ID[ids[0]])} or ${nm(BY_ID[ids[1]])}?`, '', ...ids.slice(0, 2).map(id => { const p = BY_ID[id]; return `${p.last} (${p.team} ${posLabel(p)}): ${keyStats(p).map(([l, v]) => `${v ?? '–'} ${l}`).join(' · ')}`; }), '', 'Made with Fantasy Rank Kings']   // Kyle (Dec 22): stats can ride in the post text
    : pred ? [`My ${PREDICT_SEASON} ${list.predictTitle || list.name} prediction`, ...ids.slice(0, 5).map((id, i) => `${i + 1}. ${nm(BY_ID[id])} (${BY_ID[id].team} · ${posLabel(BY_ID[id])})`), ...(list.lockedAt ? ['', `Locked in ${lockStamp(list.lockedAt)}`] : []), '', 'Made with Fantasy Rank Kings']
    : [`${title} · Fantasy Rank Kings`, ...ids.slice(0, 25).map((id, i) => `${i + 1}. ${nm(BY_ID[id])} (${BY_ID[id].team} · ${posLabel(BY_ID[id])})`)];
  const text = lines.join('\n');
  const copyIt = async () => { try { await navigator.clipboard.writeText(text); ui.toast('Copied. Paste it anywhere.', 'green'); } catch (e) { ui.toast('Copy was blocked. Select the text and copy it.'); } };
  // Kyle (Dec 22): live voting. A vote link opens a public page (netlify/functions) anyone can vote on.
  // That page is public, so its image uses silhouettes, never player photos (ESPN headshots are private use only).
  const [link, setLink] = useState(null);
  useEffect(() => setLink(null), [ttl]);
  const shareLink = async () => {
    if (busy) return; setBusy(true);
    const a = BY_ID[ids[0]], b = BY_ID[ids[1]];
    try {
      let url = link;
      if (!url) {
        const c = document.createElement('canvas');
        const g = a.group === b.group ? SPORTS.baseball.groups[a.group] : null;
        const keys = g ? g.compare.filter(k => k !== 'g' && k !== 'ab') : ['age'];
        const stats = keys.map(k => [statLabel(a.group, k), k, k === 'age' || (g && g.lowerBetter.includes(k))]);
        await drawCompare(c, { a, b, title: qTitle, stats, color: p => S.teamColor(p.team), photo: p => [silOf(p)], w: 1200, h: 675 });
        const who = p => ({ first: p.first, last: p.last, team: p.team, pos: posLabel(p), color: S.teamColor(p.team) });
        const r = await fetch(VOTE_API + '/api/poll', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: qTitle, a: who(a), b: who(b), img: c.toDataURL('image/jpeg', 0.86) }) });
        if (!r.ok) throw new Error('poll');
        url = (await r.json()).url; setLink(url);
      }
      const text = `${qTitle} ${nm(a)} or ${nm(b)}?`;
      try { if (navigator.share) { await navigator.share({ title: text, text, url }); setBusy(false); return; } } catch (e) { if (e && e.name === 'AbortError') { setBusy(false); return; } }
      try { await navigator.clipboard.writeText(url); ui.toast('Vote link copied. Paste it anywhere.', 'green'); } catch (e) { ui.toast(url); }
    } catch (e) { ui.toast('Couldn’t make the vote link. Check your connection and try again.'); }
    setBusy(false);
  };
  const shareImg = async () => {
    if (!cv.current || !img) return;
    setBusy(true);
    const r = await shareCanvas(cv.current, poll ? 'rank-kings-compare' : 'rank-kings-prediction', lines[0]);
    setBusy(false);
    if (r === 'saved') ui.toast('Image saved. Post it from your photos.', 'green');
    if (r === 'failed') ui.toast('Sharing was blocked. Press and hold the image to save it.');
  };
  return html`<${Sheet} dark title="Share" onClose=${onClose}>${close => html`
    <div class="shead"><span></span><b>${poll ? 'Share Compare' : pred ? 'Share prediction' : 'Share your list'}</b><button class="tbtn" onClick=${close}>Done</button></div>
    ${graphic && html`<div class="shimg">
      ${poll && html`<div class="shttl" role="group" aria-label="Question">${SHARE_TITLES.map((t, i) => html`<button class=${cx(ttl === i && 'on')} aria-pressed=${ttl === i} onClick=${() => setTtl(i)}>${t}</button>`)}</div>`}
      <div class="shprev" style=${`--ar:${sz.w}/${sz.h}`}>${img ? html`<img src=${img} alt=${lines.join(' ')} />` : html`<span class="shload">Drawing…</span>`}</div>
      <div class="shsizes" role="group" aria-label="Image size">${SHARE_SIZES.map(x => html`<button class=${cx(size === x.id && 'on')} aria-pressed=${size === x.id} onClick=${() => pick(x.id)}>
        <i style=${`aspect-ratio:${x.w}/${x.h}`}></i><b>${x.label}</b><small>${x.sub}</small></button>`)}</div>
      ${poll && html`<button class="primary wide" disabled=${busy} onClick=${shareLink}><${Icon} n="share" s=${18} />Share a vote link</button>`}
      <button class=${poll ? 'ghost onDark wide' : 'primary wide'} disabled=${!img || busy} onClick=${shareImg}><${Icon} n="share" s=${18} />Share image</button>
      <button class="ghost onDark wide" onClick=${copyIt}><${Icon} n="copy" s=${18} />Copy as text</button>
      <p class="hint">${poll ? 'A vote link opens a page anyone can vote on, with live results. It shows silhouettes instead of player photos.' : 'Press and hold the image to save it to Photos.'}</p>
    </div>`}
    ${!graphic && html`<pre class="sharetext">${text}</pre>
    <button class="primary wide" onClick=${copyIt}><${Icon} n="copy" s=${18} />Copy to share</button>
    <p class="hint">Posting straight to social apps and live polls arrive with accounts.</p>`}`}
  </${Sheet}>`;
}
