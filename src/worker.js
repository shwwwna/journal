// Account and sync API, served under /api/*. Every other path falls through to the static build.
// KV keys: user:<name> -> { salt, hash }, sess:<token> -> name (expires), data:<name> -> { entries, h2, habits, ht }.
import { clean, merge as mergeHabits } from './scripts/habit-store.js';
const ITER = 100000; // the most PBKDF2 iterations Workers allow
const SESSION_TTL = 60 * 60 * 24 * 365;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, key, 256));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function newSession(env, name) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.JOURNAL.put('sess:' + token, name, { expirationTtl: SESSION_TTL });
  return token;
}
async function who(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  return /^[0-9a-f]{64}$/.test(t) ? env.JOURNAL.get('sess:' + t) : null;
}

// Entries: newest edit of each day wins. Habits (h2): newest change to each habit and each tick wins.
// habits/ht: the old one-piece habit set, still kept for pages on the old version until they update; the newer set wins.
function merge(a, b) {
  const entries = { ...(a.entries || {}) };
  for (const [d, o] of Object.entries(b.entries || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !o || typeof o !== 'object') continue;
    if (!entries[d] || (entries[d].t || 0) < (o.t || 0)) entries[d] = o;
  }
  const newer = (b.ht || 0) > (a.ht || 0);
  return { entries, h2: mergeHabits(clean(a.h2), clean(b.h2)), habits: (newer ? b.habits : a.habits) || {}, ht: Math.max(a.ht || 0, b.ht || 0) };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    let body = {};
    try { body = await req.json(); } catch {}

    if (url.pathname === '/api/signup' || url.pathname === '/api/login') {
      const name = String(body.name || '').trim().toLowerCase();
      const pw = String(body.password || '');
      if (!/^[a-z0-9._-]{3,32}$/.test(name)) return json({ error: 'Use 3–32 letters, numbers, dots, dashes or underscores for the username.' }, 400);
      if (pw.length < 8) return json({ error: 'The password needs at least 8 characters.' }, 400);
      const user = await env.JOURNAL.get('user:' + name, 'json');
      if (url.pathname === '/api/signup') {
        if (user) return json({ error: 'That username is taken.' }, 409);
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        await env.JOURNAL.put('user:' + name, JSON.stringify({ salt, hash: await hashPw(pw, salt) }));
      } else if (!user || !same(await hashPw(pw, user.salt), user.hash)) {
        return json({ error: 'Wrong username or password.' }, 401);
      }
      return json({ name, token: await newSession(env, name) });
    }

    if (url.pathname === '/api/logout') {
      const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
      if (t) await env.JOURNAL.delete('sess:' + t);
      return json({ ok: true });
    }

    if (url.pathname === '/api/sync') {
      const name = await who(req, env);
      if (!name) return json({ error: 'Signed out' }, 401);
      const stored = (await env.JOURNAL.get('data:' + name, 'json')) || {};
      const merged = merge(stored, body);
      await env.JOURNAL.put('data:' + name, JSON.stringify(merged));
      return json(merged);
    }

    return json({ error: 'Not found' }, 404);
  },
};
