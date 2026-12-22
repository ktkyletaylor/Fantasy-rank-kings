// Kyle (Dec 22): live "Who you got?" voting. The app makes a poll and shares its link; anyone with the link can vote.
// Routes: POST /api/poll (create) · GET /api/poll/:id (poll + counts) · POST /api/poll/:id/vote · GET /api/poll/:id/img (preview image)
import { getStore } from '@netlify/blobs';

const store = () => getStore({ name: 'polls', consistency: 'strong' });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const str = (v, n) => String(v ?? '').slice(0, n);
const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#153F72';
const side = p => ({ first: str(p?.first, 40), last: str(p?.last, 40), team: str(p?.team, 4), pos: str(p?.pos, 12), color: hex(p?.color) });
const newId = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(8))) s += c[b % c.length]; return s; };
const MAX_IMG = 1_500_000;

export default async (req, ctx) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const { id, action } = ctx.params || {};
  const st = store();
  try {
    if (!id) {
      if (req.method !== 'POST') return json({ error: 'POST a poll' }, 405);
      const body = await req.json().catch(() => null);
      if (!body || !body.a || !body.b) return json({ error: 'Missing players' }, 400);
      const poll = { id: newId(), title: str(body.title, 60) || 'Who you got?', a: side(body.a), b: side(body.b), created: Date.now() };
      const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(body.img || '');
      if (m) {
        const bytes = Uint8Array.from(atob(m[2]), ch => ch.charCodeAt(0));
        if (bytes.length > MAX_IMG) return json({ error: 'Image too big' }, 413);
        await st.set(`img/${poll.id}`, bytes, { metadata: { type: `image/${m[1]}` } });
        poll.img = true;
      }
      await st.setJSON(`p/${poll.id}`, poll);
      await st.setJSON(`v/${poll.id}`, { a: 0, b: 0 });
      return json({ id: poll.id, url: `${new URL(req.url).origin}/p/${poll.id}` }, 201);
    }
    if (!/^[a-z0-9]{8}$/.test(id)) return json({ error: 'Not found' }, 404);
    const poll = await st.get(`p/${id}`, { type: 'json' });
    if (!poll) return json({ error: 'Not found' }, 404);
    if (action === 'img') {
      const r = await st.getWithMetadata(`img/${id}`, { type: 'arrayBuffer' });
      if (!r) return new Response('Not found', { status: 404 });
      return new Response(r.data, { headers: { 'content-type': r.metadata?.type || 'image/png', 'cache-control': 'public, max-age=86400', ...CORS } });
    }
    if (action === 'vote') {
      if (req.method !== 'POST') return json({ error: 'POST a vote' }, 405);
      const { pick, prev } = await req.json().catch(() => ({}));
      if (pick !== 'a' && pick !== 'b') return json({ error: 'Pick a or b' }, 400);
      const v = (await st.get(`v/${id}`, { type: 'json' })) || { a: 0, b: 0 };
      if (prev === 'a' || prev === 'b') { if (prev === pick) return json({ poll, votes: v }); v[prev] = Math.max(0, v[prev] - 1); }
      v[pick] += 1;
      await st.setJSON(`v/${id}`, v);
      return json({ poll, votes: v });
    }
    if (action) return json({ error: 'Not found' }, 404);
    return json({ poll, votes: (await st.get(`v/${id}`, { type: 'json' })) || { a: 0, b: 0 } });
  } catch (e) {
    return json({ error: 'Something went wrong' }, 500);
  }
};

export const config = { path: ['/api/poll', '/api/poll/:id', '/api/poll/:id/:action'] };
