// Optional account so the journal follows you across devices. Everything still saves to
// localStorage first; when signed in, local and server copies are merged by /api/sync.
import { HKEY } from './habits.js';
const KEY = 'orthodox-journal-v1', HT = 'orthodox-journal-habits-t', ACC = 'orthodox-journal-account';
const $ = (i) => document.getElementById(i);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let acc = get(ACC, null), timer = null, busy = false, again = false;

function show(msg) {
  $('acct-out').hidden = !!acc;
  $('acct-in').hidden = !acc;
  if (acc) $('acct-name').textContent = acc.name;
  if (msg !== undefined) $('acct-msg').textContent = msg;
}

async function sync() {
  if (!acc) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + acc.token },
      body: JSON.stringify({ entries: get(KEY, {}), habits: get(HKEY, {}), ht: get(HT, 0) }),
    });
    if (res.status === 401) { acc = null; localStorage.removeItem(ACC); show('You were signed out. Sign in again to keep syncing.'); return; }
    if (!res.ok) throw 0;
    const o = await res.json();
    // Merge again locally in case something was written while the request was in flight.
    const local = get(KEY, {});
    for (const [d, e] of Object.entries(o.entries)) if (!local[d] || (local[d].t || 0) < (e.t || 0)) local[d] = e;
    put(KEY, local);
    if ((o.ht || 0) > get(HT, 0)) { put(HKEY, o.habits); put(HT, o.ht); document.dispatchEvent(new Event('journal:habits-restored')); }
    document.dispatchEvent(new Event('journal:synced'));
    show('Synced ' + new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
  } catch {
    show('Offline. Changes are saved here and will sync later.');
  } finally {
    busy = false;
    if (again) { again = false; sync(); }
  }
}
const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 1500); };

async function auth(path) {
  const name = $('acct-user').value, password = $('acct-pw').value;
  show('…');
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password }) });
    const o = await res.json();
    if (!res.ok) { show(o.error || 'Something went wrong.'); return; }
    acc = o; put(ACC, o); $('acct-pw').value = '';
    show('Signed in. Syncing…');
    sync();
  } catch { show('Could not reach the server. Are you online?'); }
}

$('acct-form').addEventListener('submit', (e) => { e.preventDefault(); auth(e.submitter?.id === 'acct-signup' ? '/api/signup' : '/api/login'); });
$('acct-logout').addEventListener('click', () => {
  if (acc) fetch('/api/logout', { method: 'POST', headers: { authorization: 'Bearer ' + acc.token } }).catch(() => {});
  acc = null; localStorage.removeItem(ACC);
  show('Signed out. Your entries stay on this device.');
});
document.addEventListener('journal:saved', soon);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
addEventListener('online', sync);
show('');
sync();
