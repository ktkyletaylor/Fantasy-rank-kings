// Kyle (Dec 22): the public "Who you got?" page a shared vote link opens. Rendered here so link previews get the image and title.
import { getStore } from '@netlify/blobs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const page = (status, head, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#03102E">${head}<style>${CSS}</style></head><body>${body}</body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' } });

const CSS = `*{box-sizing:border-box}html,body{margin:0;background:#03102E;color:#fff;font:16px/1.35 "Avenir Next",Figtree,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 20px) 16px calc(env(safe-area-inset-bottom) + 28px)}
h1{font-size:28px;font-weight:800;text-align:center;margin:4px 0 16px}
.img{width:100%;height:auto;aspect-ratio:16/9;border-radius:14px;display:block;background:#0B1A3A}
.picks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0 8px}
.pk{position:relative;overflow:hidden;border:0;border-radius:14px;padding:16px 12px;min-height:84px;color:#fff;background:var(--c);font:inherit;text-align:center;cursor:pointer;transition:transform 195ms cubic-bezier(.2,.8,.2,1)}
.pk:active{transform:scale(.97)}.pk small{display:block;font-size:14px;opacity:.85}.pk b{display:block;font-size:22px;font-weight:800;letter-spacing:.01em;text-transform:uppercase;line-height:1.1}
.pk .pc{position:absolute;right:10px;top:8px;font-weight:800;font-size:15px;transform:translateY(-140%);transition:transform 370ms cubic-bezier(.2,.8,.2,1)}
.voted .pk .pc{transform:none}.pk.me{box-shadow:inset 0 0 0 3px #fff}
.bar{height:10px;border-radius:5px;background:#ffffff1f;overflow:hidden;display:flex;margin-top:6px}
.bar i{display:block;height:100%;width:50%;background:var(--ca);transition:width 545ms cubic-bezier(.2,.8,.2,1)}.bar i+i{background:var(--cb)}
.meta{display:flex;justify-content:space-between;color:#B9C3D6;font-size:14px;margin-top:8px}
.hint{color:#B9C3D6;font-size:14px;text-align:center;margin:10px 0 0;min-height:19px}
.cta{display:flex;align-items:center;justify-content:center;gap:10px;margin:28px 0 0;padding:14px;border-radius:12px;background:#2172D1;color:#fff;text-decoration:none;font-weight:700}
.cta img{width:28px;height:28px;border-radius:7px}
.miss{text-align:center;padding-top:30vh}`;

export default async (req, ctx) => {
  const id = ctx.params?.id || '';
  const origin = new URL(req.url).origin;
  const poll = /^[a-z0-9]{8}$/.test(id) ? await getStore({ name: 'polls', consistency: 'strong' }).get(`p/${id}`, { type: 'json' }).catch(() => null) : null;
  if (!poll) return page(404, '<title>Poll not found · Fantasy Rank Kings</title>', '<main class="miss"><h1>This poll is gone</h1><a class="cta" href="/">Open Fantasy Rank Kings</a></main>');
  const { a, b } = poll, nm = p => `${p.first} ${p.last}`.trim();
  const title = `${poll.title} ${nm(a)} or ${nm(b)}?`;
  const img = poll.img ? `${origin}/api/poll/${id}/img` : '';
  const head = `<title>${esc(title)} · Fantasy Rank Kings</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="Fantasy Rank Kings"><meta property="og:url" content="${esc(`${origin}/p/${id}`)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="Tap to vote and see who people picked.">
${img ? `<meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="675">` : ''}
<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${esc(title)}">${img ? `<meta name="twitter:image" content="${esc(img)}">` : ''}
<link rel="icon" href="/img/app/icon-192.png">`;
  const btn = (k, p) => `<button class="pk" data-k="${k}" style="--c:${esc(p.color)}"><span class="pc" id="pc${k}">–</span><small>${esc(p.first)}</small><b>${esc(p.last)}</b><small>${esc(p.team)} · ${esc(p.pos)}</small></button>`;
  const body = `<main id="m" style="--ca:${esc(a.color)};--cb:${esc(b.color)}"><h1>${esc(poll.title)}</h1>
${img ? `<img class="img" src="${esc(img)}" alt="${esc(title)}" width="1200" height="675">` : ''}
<div class="picks">${btn('a', a)}${btn('b', b)}</div>
<div class="bar" aria-hidden="true"><i id="ba"></i><i id="bb"></i></div>
<div class="meta"><span id="tot">Tap a player to vote</span><span id="chg"></span></div>
<p class="hint" id="hint"></p>
<a class="cta" href="/"><img src="/img/app/icon-192.png" alt="">Make your own on Fantasy Rank Kings</a></main>
<script>
(() => {
  const id = ${JSON.stringify(id)}, KEY = 'frk:vote:' + id, m = document.getElementById('m');
  let mine = null; try { mine = localStorage.getItem(KEY); } catch (e) {}
  const show = v => {
    const t = (v.a || 0) + (v.b || 0), pa = t ? Math.round(v.a / t * 100) : 50;
    document.getElementById('pca').textContent = pa + '%'; document.getElementById('pcb').textContent = (100 - pa) + '%';
    document.getElementById('ba').style.width = pa + '%'; document.getElementById('bb').style.width = (100 - pa) + '%';
    document.getElementById('tot').textContent = t === 1 ? '1 vote' : t + ' votes';
    document.getElementById('chg').textContent = mine ? 'Tap the other to change' : '';
    m.classList.toggle('voted', !!mine);
    document.querySelectorAll('.pk').forEach(b => b.classList.toggle('me', b.dataset.k === mine));
  };
  const hint = t => { document.getElementById('hint').textContent = t; };
  fetch('/api/poll/' + id).then(r => r.json()).then(d => d.votes && (mine ? show(d.votes) : null)).catch(() => {});
  let busy = false;
  document.querySelectorAll('.pk').forEach(b => b.addEventListener('click', async () => {
    const pick = b.dataset.k; if (busy || pick === mine) return; busy = true; hint('');
    try {
      const r = await fetch('/api/poll/' + id + '/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pick, prev: mine }) });
      const d = await r.json(); if (!r.ok) throw 0;
      mine = pick; try { localStorage.setItem(KEY, pick); } catch (e) {}
      show(d.votes);
    } catch (e) { hint('Your vote didn\\'t go through. Try again.'); }
    busy = false;
  }));
})();
</script>`;
  return page(200, head, body);
};

export const config = { path: '/p/:id' };
