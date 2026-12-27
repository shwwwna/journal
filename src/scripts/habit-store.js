// Habit data, shared by the page (habits.js, sync.js, journal.js) and the sync server (worker.js). No DOM here.
//
// State, saved under H2KEY and synced as `h2`:
//   items: { id: { text, p, g, o, t, c?, days?, n?, link?, del? } }
//     p: period (d w m q y), or p for a daily habit of the 90-day plan and h for one of its “on a hard day” versions, g: group name ('' for none), o: sort order, t: when last edited, c: when added (built-in ones have none),
//     days: weekdays a daily habit is on (0 = Sunday; absent = every day), n: times per period (absent = once),
//     link: a journal field that ticks it (mPray, ePray, or entry = anything written that day), del: deleted,
//     min: whether a daily habit is on the Minimum list (absent = only if it is in MINIMUM below).
//   ticks: { periodKey: { id: { v, t } } }
//     periodKey is the day (2026-12-21), ISO week (2026-W52), month (2026-12), quarter (2026-Q4) or year (2026).
//     v: true (done), a count, 'skip', or null (cleared). t: when it was set.
//   plan: { field: { v, t } }, the 90-day plan. start: its first day (null = not running), title, who (“I am becoming
//     someone who”), cues (“My habit cues”). A field nobody has changed is absent, and the page shows its own wording.
// Every item, tick and plan field carries its own time, so two devices merge tick by tick and the later change wins.
// Ids never change after a habit is made, so rewording a habit keeps its history.
//
// The first version (HKEY) stored only { periodKey: { id: true } } with one time for the whole set. It is read once
// to seed the new state and left in place; ids made from the old habit text are kept as they were.
export const HKEY = 'orthodox-journal-habits-v1';
export const HKEY_T = 'orthodox-journal-habits-t';
export const H2KEY = 'orthodox-journal-habits-v2';
export const LEGACY_SEEN = 'orthodox-journal-habits-lt'; // time of the newest old-format set already folded in
export const PERIODS = { d: 'Daily', w: 'Weekly', m: 'Monthly', q: 'Quarterly', y: 'Yearly' };
export const LINKS = { mPray: 'Morning prayers said', ePray: 'Evening prayers said', entry: 'Wrote in the journal' };

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// [text, extras]. A habit whose wording changed since the first version keeps the id made from its old text (`was`).
const LIST = {
  d: {
    'Mental and physical health': ['Get out of bed, make it, and stay out of bed during waking hours', 'Shower and maintain personal hygiene', 'Get 10–15 minutes of natural light', 'Eat balanced meals and drink enough water', 'Take prescribed medication as directed', 'Walk or exercise for 10–20 minutes', 'Check in with your mood', ['Journal for 5 minutes', { link: 'entry' }], 'Have meaningful human interaction', 'Enjoy 15–30 minutes of relaxation or recreation', 'Prepare for sleep without doomscrolling'],
    'Discipline and productivity': ['Plan three daily priorities', 'Complete essential work responsibilities', 'Keep your workspace organized', 'Record daily financial transactions', "Prepare tomorrow's priorities"],
    'Professional development': ['Study a professional skill when scheduled', 'Practice what you learn through exercises or projects'],
    'Orthodox Christian faith': [['Morning prayers', { link: 'mPray' }], 'Read Scripture for 10 minutes', 'Practice the Jesus Prayer', ['Evening prayers and reflection', { link: 'ePray' }]],
  },
  w: {
    'Health': [['Strength training', { n: 2, was: 'Strength training 2–3 times' }], 'Take one longer outdoor walk', 'Review mental health and well-being'],
    'Discipline and household': ['Clean and organize your living space', 'Do laundry and household maintenance', 'Plan meals and groceries', 'Plan the coming week'],
    'Professional and financial': [['Focused study sessions', { n: 4, was: 'Complete 4–5 focused study sessions' }], ['Work on practical projects', { n: 2, was: 'Work on practical projects 2–3 times' }], 'Review professional progress', 'Review income, expenses, and savings'],
    'Faith': ['Attend Sunday Divine Liturgy', 'Read spiritual literature', 'Participate in church community'],
    'Relationships and personal well-being': ['Spend quality time with family', 'Connect with friends or other people', 'Do something enjoyable', 'Take guilt-free rest'],
  },
  m: { '': ['Calculate savings and net worth', 'Review budget and financial goals', 'Evaluate career progress and employability', 'Review completed projects and acquired skills', 'Review mental health and treatment progress', 'Evaluate physical health and fitness', 'Reflect on spiritual growth', 'Check household supplies and maintenance', 'Declutter digital files and subscriptions', 'Plan a meaningful family or personal activity'] },
  q: { '': ['Review long-term career direction', 'Evaluate professional skills and knowledge gaps', 'Review emergency fund and financial security', 'Evaluate physical and mental health progress', 'Reflect on spiritual life and church participation', 'Review relationships and lifestyle', 'Adjust goals and routines'] },
  y: { '': ['Complete preventive health and dental checkups', 'Review long-term financial goals', 'Review career and professional development plans', 'Evaluate household needs and living arrangements', 'Reflect on spiritual growth', 'Set goals for the coming year', 'Take a proper vacation or extended rest'] },
};
// The daily minimum until you choose your own: the few built-in habits to keep on any day.
const MINIMUM = new Set(['Get out of bed, make it, and stay out of bed during waking hours', 'Eat balanced meals and drink enough water', 'Take prescribed medication as directed', 'Morning prayers', 'Evening prayers and reflection'].map(slug));
export const isMin = (id, it) => it.p === 'd' && (it.min ?? MINIMUM.has(id));
export function defaults() {
  const items = {};
  let o = 0;
  for (const [p, groups] of Object.entries(LIST))
    for (const [g, list] of Object.entries(groups))
      for (const e of list) {
        const [text, x = {}] = Array.isArray(e) ? e : [e];
        const { was, ...rest } = x;
        let id = slug(was || text);
        if (items[id]) id = p + '-' + id; // the same wording in two periods ("Reflect on spiritual growth")
        items[id] = { text, p, g, o: o++, t: 0, ...rest };
      }
  return items;
}
// A day runs until 4 in the morning, so writing after midnight still belongs to the evening before.
export const DAY_STARTS = 4;
// The journal's date (YYYY-MM-DD) for a moment in time.
export function dayOf(t = Date.now()) {
  const d = new Date(t);
  if (d.getHours() < DAY_STARTS) d.setDate(d.getDate() - 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// The 90-day plan's own list, added when the plan is first started. Like the built-in list it has t: 0, so starting on a
// second device never undoes a habit reworded or deleted on the first.
export const PLAN_DAYS = 90;
const PLAN_LIST = {
  p: ['No phone for the first 30 minutes', 'One hard thing before emails', 'Start for 5 minutes, even unmotivated', 'Wait 2 minutes before I grab my phone', '15 minutes on something I love', 'One task at a time, no second screen', 'Social apps off by 8 PM', 'Read 60 min before bed'],
  h: ['1 page counts', '5 minutes counts', 'A short walk counts', 'One email counts', 'Starting again counts'],
};
export function planItems() {
  const items = {};
  for (const [p, list] of Object.entries(PLAN_LIST)) list.forEach((text, o) => { items[(p === 'p' ? 'plan-' : 'hard-') + slug(text)] = { text, p, g: '', o, t: 0 }; });
  return items;
}
const PLAN_FIELDS = { start: 10, title: 80, who: 1000, cues: 1000 }; // the longest each may be
export const isDate = (v) => typeof v === 'string' && /^2\d{3}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export const newId = () => 'h-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---- checking and merging (also run on the server, so never trust the shape) ----
const ID = /^[a-z0-9-]{1,80}$/;
const PKEY = /^\d{4}(-\d{2}(-\d{2})?|-W\d{2}|-Q[1-4])?$/;
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
export function clean(h) {
  const out = { items: {}, ticks: {}, plan: {} };
  if (!obj(h)) return out;
  for (const [id, it] of Object.entries(obj(h.items) ? h.items : {})) {
    if (!ID.test(id) || !obj(it)) continue;
    const x = { text: String(it.text ?? '').slice(0, 200), p: Object.hasOwn(PERIODS, it.p) || Object.hasOwn(PLAN_LIST, it.p) ? it.p : 'd', g: String(it.g ?? '').slice(0, 80), o: Number(it.o) || 0, t: Number(it.t) || 0 };
    if (Array.isArray(it.days)) {
      const d = [...new Set(it.days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
      if (d.length && d.length < 7) x.days = d;
    }
    const n = Math.floor(Number(it.n));
    if (n >= 2 && n <= 99) x.n = n;
    if (Object.hasOwn(LINKS, it.link)) x.link = it.link;
    if (typeof it.min === 'boolean') x.min = it.min;
    if (it.del) x.del = true;
    if (Number(it.c) > 0) x.c = Number(it.c);
    out.items[id] = x;
  }
  for (const [k, row] of Object.entries(obj(h.ticks) ? h.ticks : {})) {
    if (!PKEY.test(k) || !obj(row)) continue;
    const r = {};
    for (const [id, tk] of Object.entries(row)) {
      if (!ID.test(id) || !obj(tk)) continue;
      const v = tk.v;
      if (v === true || v === null || v === 'skip' || (Number.isInteger(v) && v >= 0 && v <= 99)) r[id] = { v, t: Number(tk.t) || 0 };
    }
    if (Object.keys(r).length) out.ticks[k] = r;
  }
  for (const [f, max] of Object.entries(PLAN_FIELDS)) {
    const x = obj(h.plan) && h.plan[f];
    if (!obj(x)) continue;
    const v = typeof x.v === 'string' ? x.v.slice(0, max) : null;
    out.plan[f] = { v: f === 'start' && !isDate(v) ? null : v, t: Number(x.t) || 0 };
  }
  return out;
}
// b replaces a when it is newer; on a tie the larger value wins, so every device settles on the same result.
const beats = (b, a) => !a || b.t > a.t || (b.t === a.t && JSON.stringify(b) > JSON.stringify(a));
export function merge(a, b) {
  const items = { ...a.items };
  for (const [id, it] of Object.entries(b.items)) if (beats(it, items[id])) items[id] = it;
  const ticks = {};
  for (const k of new Set([...Object.keys(a.ticks), ...Object.keys(b.ticks)])) {
    const row = { ...a.ticks[k] };
    for (const [id, tk] of Object.entries(b.ticks[k] || {})) if (beats(tk, row[id])) row[id] = tk;
    ticks[k] = row;
  }
  const plan = { ...a.plan };
  for (const [f, x] of Object.entries(b.plan)) if (beats(x, plan[f])) plan[f] = x;
  return { items, ticks, plan };
}
const periodOf = (k) => (/W/.test(k) ? 'w' : /Q/.test(k) ? 'q' : k.length === 10 ? 'd' : k.length === 7 ? 'm' : 'y');
// Fold in an old-format set ({ periodKey: { id: true } }) saved at time t, without undoing anything changed later.
export function absorbOld(s, old, t) {
  if (!obj(old)) return s;
  const ticks = { ...s.ticks };
  for (const [k, row] of Object.entries(old)) {
    if (!PKEY.test(k) || !obj(row)) continue;
    const p = periodOf(k);
    for (let id of Object.keys(row)) {
      if (row[id] !== true || !ID.test(id)) continue;
      if (s.items[id] && s.items[id].p !== p && s.items[p + '-' + id]) id = p + '-' + id; // see defaults()
      const cur = ticks[k]?.[id];
      if (!cur || cur.t < t) ticks[k] = { ...ticks[k], [id]: { v: true, t } };
    }
  }
  return { ...s, ticks };
}

// ---- local storage ----
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export function load() {
  const s = read(H2KEY);
  if (obj(s)) return clean(s);
  // First run of this version on this device: start from the built-in list and the old ticks.
  const t = Number(localStorage.getItem(HKEY_T)) || 1;
  const seeded = absorbOld({ items: defaults(), ticks: {}, plan: {} }, read(HKEY), t);
  try { localStorage.setItem(LEGACY_SEEN, String(t)); } catch {}
  save(seeded);
  return seeded;
}
export function save(s) { try { localStorage.setItem(H2KEY, JSON.stringify(s)); return true; } catch { return false; } }
