// The Habits tab: tick habits off, look back over the last few weeks, and edit the list.
// The data, its storage and its merging live in habit-store.js.
import { load, save, PERIODS, LINKS, newId } from './habit-store.js';

const JKEY = 'orthodox-journal-v1'; // the journal's entries, read so linked habits tick themselves
const CLOSED = 'orthodox-journal-habits-closed'; // groups folded shut, as "period:group"
const SPAN = { d: 14, w: 8, m: 6, q: 4, y: 3 }; // how many periods the history shows
const NOUN = { d: ['day', 'days'], w: ['week', 'weeks'], m: ['month', 'months'], q: ['quarter', 'quarters'], y: ['year', 'years'] };
const THIS = { d: 'today', w: 'this week', m: 'this month', q: 'this quarter', y: 'this year' };
const EVERY = { d: 'a day', w: 'a week', m: 'a month', q: 'a quarter', y: 'a year' };
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first, as ISO weeks are
const WD = (n, style) => new Date(2024, 0, 7 + n).toLocaleDateString(undefined, { weekday: style }); // 7 Jan 2024 was a Sunday

const $ = (i) => document.getElementById(i);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ds = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
function isoWeek(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = t.getUTCFullYear(); return [y, Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)]; }
function periodKey(p, s) {
  const d = parse(s), y = d.getFullYear(), m = d.getMonth() + 1;
  if (p === 'd') return s;
  if (p === 'w') { const [wy, w] = isoWeek(d); return wy + '-W' + pad(w); }
  if (p === 'm') return y + '-' + pad(m);
  if (p === 'q') return y + '-Q' + Math.ceil(m / 3);
  return String(y);
}
function periodLabel(p, s) {
  const d = parse(s), m = d.getMonth() + 1;
  if (p === 'd') return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  if (p === 'w') { const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); const f = (x) => x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); return 'Week of ' + f(mon) + ' – ' + f(sun); }
  if (p === 'm') return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  if (p === 'q') return 'Q' + Math.ceil(m / 3) + ' ' + d.getFullYear();
  return String(d.getFullYear());
}
// The column heading for one period in the history.
function colLabel(p, s) {
  const d = parse(s);
  if (p === 'd') return d.toLocaleDateString(undefined, { weekday: 'narrow' }) + '<br>' + d.getDate();
  if (p === 'w') return 'W' + isoWeek(d)[1];
  if (p === 'm') return d.toLocaleDateString(undefined, { month: 'short' });
  if (p === 'q') return 'Q' + Math.ceil((d.getMonth() + 1) / 3);
  return String(d.getFullYear()).slice(2);
}
// The date i periods before s.
function back(p, s, i) {
  const d = parse(s);
  if (p === 'd') d.setDate(d.getDate() - i);
  else if (p === 'w') d.setDate(d.getDate() - 7 * i);
  else { d.setDate(1); if (p === 'y') d.setFullYear(d.getFullYear() - i); else d.setMonth(d.getMonth() - (p === 'q' ? 3 : 1) * i); }
  return ds(d);
}

let s = load(), per = 'd', day = null, view = 'check', journal = null, editing = null, ours = false;
const gone = new Set(); // habits deleted since the edit list was opened: still shown there, with Undo
const drafts = {}; // half-typed new habits, as "period:group", kept when the list is redrawn
let closed = new Set(); try { closed = new Set(JSON.parse(localStorage.getItem(CLOSED)) || []); } catch {}
const entries = () => { if (!journal) { try { journal = JSON.parse(localStorage.getItem(JKEY)) || {}; } catch { journal = {}; } } return journal; };
const wrote = (o) => !!o && Object.entries(o).some(([k, v]) => k !== 'd' && typeof v === 'string' && v.trim());

function keep() {
  if (!save(s)) { $('status').textContent = 'Could not save. This browser may be blocking storage.'; return; }
  ours = true; document.dispatchEvent(new Event('journal:saved')); ours = false;
}
function setTick(k, id, v) {
  const prev = s.ticks[k]?.[id];
  s.ticks[k] = { ...s.ticks[k], [id]: { v, t: Math.max(Date.now(), (prev?.t || 0) + 1) } };
  keep(); render();
}
// Tick or untick the journal's own prayer checkbox for the day on screen; the journal saves it and tells us.
function setJournal(field, on) {
  const el = $(field); if (!el) return;
  el.checked = on;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// Habits of one period, in order, without deleted ones (or with the ones in `also`).
const live = (p, also) => Object.entries(s.items).filter(([id, it]) => (!it.del || also?.has(id)) && it.p === p).sort((a, b) => a[1].o - b[1].o || (a[0] < b[0] ? -1 : 1));
// [[group, [[id, item]…]]…], ungrouped first, then groups in the order of their first habit.
function grouped(list) {
  const m = new Map();
  for (const e of list) { if (!m.has(e[1].g)) m.set(e[1].g, []); m.get(e[1].g).push(e); }
  return [...m].sort((a, b) => (b[0] === '') - (a[0] === ''));
}
const isOn = (it, date) => !(it.p === 'd' && it.days && !it.days.includes(parse(date).getDay()));
function state(id, it, k, date) {
  const v = s.ticks[k]?.[id]?.v ?? null;
  const count = typeof v === 'number' ? v : v === true ? it.n || 1 : 0;
  let done = count >= (it.n || 1), fromJournal = false;
  if (it.link && it.p === 'd') {
    const o = entries()[date];
    if (it.link === 'entry') { fromJournal = wrote(o); done = done || fromJournal; }
    else { fromJournal = !!o?.[it.link]; done = fromJournal; } // the journal's checkbox is the only record
  }
  return { done, count, fromJournal, skip: !done && v === 'skip' };
}
function meta(it, st) {
  const m = [];
  if (st && it.n) m.push(Math.min(st.count, it.n) + ' of ' + it.n + ' times');
  else if (it.n) m.push(it.n + ' times ' + EVERY[it.p]);
  if (it.days) m.push(WEEK.filter((n) => it.days.includes(n)).map((n) => WD(n, 'short')).join(', '));
  if (it.link === 'entry') m.push(st?.fromJournal ? 'Done: you wrote in your journal' : 'Ticks itself when you write in the journal');
  else if (it.link) m.push('Same as “' + LINKS[it.link] + '” in the journal');
  if (st?.skip) m.push('Skipped');
  return m.length ? '<small>' + esc(m.join(' · ')) + '</small>' : '';
}
const groupWrap = (g, inner, count) => g
  ? '<details class="habits__grp" data-g="' + esc(per + ':' + g) + '"' + (closed.has(per + ':' + g) ? '' : ' open') + '><summary><span>' + esc(g) + '</span>' + (count ? '<span class="habits__gcount">' + count + '</span>' : '') + '</summary>' + inner + '</details>'
  : inner;
const icon = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';

function row(id, it, st) {
  const name = esc(it.text);
  let ctl, extra = '';
  if (it.n) {
    const c = Math.min(st.count, it.n);
    ctl = '<button type="button" class="habit__tally" id="hb-' + id + '" data-act="inc" style="--f:' + c / it.n + '" aria-label="' + name + ', ' + c + ' of ' + it.n + (st.done ? '. Done; press to start again' : '. Add one') + '">' + (st.done ? '' : c) + '</button>';
    if (c > 0 && !st.done) extra += '<button type="button" class="habit__less" data-act="dec" aria-label="One less: ' + name + '">−</button>';
  } else {
    ctl = '<input type="checkbox" class="habit__box" id="hb-' + id + '" data-act="tick"' + (st.done ? ' checked' : '') + (st.fromJournal && it.link === 'entry' ? ' disabled' : '') + '>';
  }
  if (!st.done) extra += '<button type="button" class="habit__skip" data-act="skip" aria-pressed="' + st.skip + '" aria-label="Skip ' + THIS[per] + ': ' + name + '">Skip</button>';
  // The text is the control's label, so tapping anywhere on it ticks (or counts) the habit.
  const text = '<label class="habit__text" for="hb-' + id + '"><span class="habit__name">' + name + '</span>' + meta(it, st) + '</label>';
  return '<li class="habit' + (st.done ? ' is-done' : st.skip ? ' is-skip' : '') + '" data-h="' + id + '">' + ctl + text + extra + '</li>';
}

function renderCheck() {
  const k = periodKey(per, day), list = live(per), today = ds(new Date());
  const on = list.filter(([, it]) => isOn(it, day)), off = list.filter(([, it]) => !isOn(it, day));
  let all = 0, n = 0, skipped = 0, html = '';
  for (const [g, items] of grouped(on)) {
    let ga = 0, gn = 0;
    const rows = items.map(([id, it]) => { const st = state(id, it, k, day); if (st.skip) skipped++; else { ga++; if (st.done) gn++; } return row(id, it, st); }).join('');
    all += ga; n += gn;
    html += groupWrap(g, '<ul class="habits__list">' + rows + '</ul>', ga ? gn + ' of ' + ga : '');
  }
  if (!list.length) html = '<p class="habits__empty">No ' + PERIODS[per].toLowerCase() + ' habits yet.</p><button type="button" class="btn" data-act="add">Add a habit</button>';
  if (off.length) html += '<p class="notice habits__off">Not on ' + esc(parse(day).toLocaleDateString(undefined, { weekday: 'long' })) + '’s list: ' + off.map(([, it]) => esc(it.text)).join('; ') + '.</p>';
  $('hbody').innerHTML = html;
  $('hperiod').textContent = periodLabel(per, day);
  $('hcount').textContent = list.length ? n + ' of ' + all + ' done' + (skipped ? ', ' + skipped + ' skipped' : '') : '';
  $('hbar').hidden = !list.length;
  $('hbar').style.setProperty('--p', all ? n / all : 0);
  const finished = all > 0 && n === all;
  $('hdone').hidden = !finished;
  if (finished) $('hdone').textContent = 'Everything done ' + (per === 'd' && day !== today ? 'for this day' : THIS[per]) + '. Glory to God for all things.';
}

// The first period any habit of period p was ticked or skipped: misses before it aren't counted.
function firstKey(p) {
  let first = null;
  for (const [k, row] of Object.entries(s.ticks))
    if ((first === null || k < first) && Object.entries(row).some(([id, tk]) => tk.v !== null && s.items[id]?.p === p)) first = k;
  return first;
}
function renderHistory() {
  const N = SPAN[per], today = ds(new Date()), end = day > today ? today : day, nowKey = periodKey(per, today), first = firstKey(per);
  const cols = []; for (let i = N - 1; i >= 0; i--) { const d = back(per, end, i); cols.push({ d, k: periodKey(per, d) }); }
  // The dots are a picture of the counts beside them, so screen readers get the counts only.
  const grid = (cells) => '<div class="hist__cells" style="--n:' + N + '" aria-hidden="true">' + cells + '</div>';
  let html = '<div class="hist__cols">' + grid(cols.map((c) => '<span>' + colLabel(per, c.d) + '</span>').join('')) + '</div>';
  let hit = 0, of = 0;
  for (const [g, items] of grouped(live(per))) {
    const rows = items.map(([id, it]) => {
      let h = 0, o = 0, sk = 0;
      const cells = cols.map((c) => {
        if (!isOn(it, c.d)) return '<i class="c-off"></i>';
        if (!first || c.k < first || (it.c && c.k < periodKey(per, ds(new Date(it.c))))) return '<i class="c-before"></i>'; // before you began
        const st = state(id, it, c.k, c.d);
        if (st.done) { h++; o++; return '<i class="c-done"></i>'; }
        if (st.skip) { sk++; return '<i class="c-skip"></i>'; }
        if (c.k === nowKey) return '<i class="c-open"></i>'; // still under way: not counted either way
        o++;
        return it.n && st.count ? '<i class="c-part" style="--f:' + st.count / it.n + '"></i>' : '<i></i>';
      }).join('');
      hit += h; of += o;
      const note = o ? h + ' of ' + o + ' ' + NOUN[per][o === 1 ? 0 : 1] : sk ? 'Skipped' : 'Nothing to count yet';
      return '<li class="hist"><p class="hist__top"><span>' + esc(it.text) + '</span><span class="hist__n">' + note + (o && sk ? ', ' + sk + ' skipped' : '') + '</span></p>' + grid(cells) + '</li>';
    }).join('');
    html += groupWrap(g, '<ul class="habits__list hist__list">' + rows + '</ul>', '');
  }
  html += '<p class="notice hist__key" aria-hidden="true"><span><i class="c-done"></i>Done</span><span><i class="c-part" style="--f:.5"></i>Part done</span><span><i class="c-skip"></i>Skipped</span><span><i></i>Missed</span><span><i class="c-off"></i>Not scheduled</span></p>';
  $('hbody').innerHTML = live(per).length ? html : '<p class="habits__empty">No ' + PERIODS[per].toLowerCase() + ' habits yet.</p>';
  $('hperiod').textContent = 'Last ' + N + ' ' + NOUN[per][1];
  $('hcount').textContent = of ? hit + ' of ' + of + ' done. ' + (cols.some((c) => c.k === nowKey) ? 'The current ' + NOUN[per][0] + ' counts once it’s over.' : '') : '';
  $('hbar').hidden = true; $('hdone').hidden = true;
}

// One habit in the edit list: its wording is a text box, saved as you type.
function editRow(id, it, first, last) {
  const name = esc(it.text);
  if (it.del) return '<li class="habit habit--gone" data-h="' + id + '"><span class="habit__text">Deleted “' + name + '”</span><button type="button" class="habit__opt" data-act="undo" aria-label="Undo deleting ' + name + '">Undo</button></li>';
  const btn = (act, label, d, off) => '<button type="button" class="habit__move" data-act="' + act + '" data-label="' + label + '" aria-label="' + label + ': ' + name + '"' + (off ? ' disabled' : '') + '>' + icon(d) + '</button>';
  // The wrapper repeats the text invisibly, so the box grows with it in every browser.
  return '<li class="habit--edit" data-h="' + id + '"><div class="habit__grow" data-v="' + name + '"><textarea rows="1" maxlength="200" enterkeyhint="done" data-act="text" aria-label="Habit">' + name + '</textarea></div>'
    + '<div class="habit__acts">' + (meta(it) || '<small></small>')
    + '<button type="button" class="habit__opt" data-act="edit" data-label="Options" aria-label="Options: ' + name + '">Options</button>'
    + btn('up', 'Move up', 'M12 19V5M6 11l6-6 6 6', first) + btn('down', 'Move down', 'M12 5v14M6 13l6 6 6-6', last)
    + btn('del', 'Delete', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13') + '</div></li>';
}
function renderEdit() {
  const groups = grouped(live(per, gone)), noun = PERIODS[per].toLowerCase() + ' habit';
  if (!groups.length) groups.push(['', []]);
  let html = '';
  for (const [g, items] of groups) {
    const ids = items.filter(([, it]) => !it.del).map(([id]) => id);
    const rows = items.map(([id, it]) => editRow(id, it, id === ids[0], id === ids.at(-1))).join('');
    const label = g ? 'Add to ' + g : 'Add a ' + noun;
    html += groupWrap(g, '<ul class="habits__list">' + rows + '</ul><div class="habits__quick"><input class="field" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" data-act="quick" data-group="' + esc(g) + '" value="' + esc(drafts[per + ':' + g] || '') + '" placeholder="' + esc(label) + '" aria-label="' + esc(label) + '"><button type="button" class="habit__opt" data-act="quickadd" aria-label="' + esc(label) + '">Add</button></div>', '');
  }
  $('hbody').innerHTML = html + '<button type="button" class="btn habits__add" data-act="add">' + icon('M12 5v14M5 12h14') + 'New ' + noun + ' with options</button>';
  $('hperiod').textContent = PERIODS[per] + ' habits';
  $('hcount').textContent = 'Type over a habit to reword it. Changes save as you go.';
  $('hbar').hidden = true; $('hdone').hidden = true;
}
function reword(id, value) {
  const text = value.replace(/\s+/g, ' ').trim().slice(0, 200), it = s.items[id];
  if (!text || !it || text === it.text) return;
  s.items[id] = { ...it, text, t: Date.now() };
  keep();
}
function remove(id) {
  s.items[id] = { ...s.items[id], del: true, t: Date.now() };
  gone.add(id); keep(); render();
}
function undo(id) {
  const { del, ...it } = s.items[id];
  s.items[id] = { ...it, t: Math.max(Date.now(), it.t + 1) };
  gone.delete(id); keep(); render();
}
const lastOrder = () => Math.max(-1, ...Object.values(s.items).map((x) => x.o));
function quickAdd(box) {
  const g = box.dataset.group, text = box.value.replace(/\s+/g, ' ').trim();
  if (text) {
    const t = Date.now();
    s.items[newId()] = { text, p: per, g, o: lastOrder() + 1, t, c: t };
    delete drafts[per + ':' + g];
    keep(); render();
  }
  // Stay in the box, ready for the next one.
  [...$('hbody').querySelectorAll('[data-act="quick"]')].find((x) => x.dataset.group === g)?.focus();
}

function render() {
  if (!day) return;
  // Keep keyboard focus on the same control after the list is redrawn.
  const f = document.activeElement, li = $('hbody').contains(f) ? f.closest('[data-h]') : null;
  const keepFocus = li && [li.dataset.h, f.dataset.act];
  (view === 'history' ? renderHistory : view === 'edit' ? renderEdit : renderCheck)();
  document.querySelectorAll('#hseg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === per));
  document.querySelectorAll('#htools button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === view));
  if (keepFocus) {
    const r = $('hbody').querySelector('[data-h="' + keepFocus[0] + '"]');
    (r?.querySelector('[data-act="' + keepFocus[1] + '"]:not(:disabled)') || r?.querySelector('button:not(:disabled), input:not(:disabled), textarea'))?.focus();
  }
}

// Redraw for a change made elsewhere (a sync, the journal), but never under someone typing in the list.
const refresh = () => { if (!$('hbody').contains(document.activeElement) || !document.activeElement.matches('[data-act="text"], [data-act="quick"]')) render(); };

// Reorder within a group, then renumber the period so the order is exact.
function move(id, by) {
  const it = s.items[id], sib = live(per).filter(([, x]) => x.g === it.g).map(([i]) => i), i = sib.indexOf(id), j = i + by;
  if (j < 0 || j >= sib.length) return;
  [sib[i], sib[j]] = [sib[j], sib[i]];
  const order = grouped(live(per)).flatMap(([g, items]) => (g === it.g ? sib : items.map(([x]) => x)));
  const t = Date.now();
  order.forEach((x, o) => { if (s.items[x].o !== o) s.items[x] = { ...s.items[x], o, t }; });
  keep(); render();
}

// ---- the edit sheet ----
const dlg = $('hedit');
$('he-p').innerHTML = Object.entries(PERIODS).map(([p, n]) => '<option value="' + p + '">' + n + '</option>').join('');
$('he-days').innerHTML = WEEK.map((n) => '<label class="chip"><input type="checkbox" value="' + n + '"><span>' + esc(WD(n, 'short')) + '</span></label>').join('');
$('he-link').innerHTML = '<option value="">No</option>' + Object.entries(LINKS).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
function sheetFields() {
  const p = $('he-p').value, daily = p === 'd';
  $('he-days-f').hidden = !daily; $('he-link-f').hidden = !daily;
  $('he-n-l').textContent = 'Times ' + EVERY[p];
  $('he-groups').innerHTML = [...new Set(live(p).map(([, it]) => it.g).filter(Boolean))].map((g) => '<option value="' + esc(g) + '">').join('');
}
function openSheet(id) {
  editing = id;
  const it = id ? s.items[id] : { text: '', p: per, g: '' };
  $('hedit-title').textContent = id ? 'Edit habit' : 'New habit';
  $('he-text').value = it.text; $('he-p').value = it.p; $('he-g').value = it.g;
  $('he-n').value = it.n || 1; $('he-link').value = it.link || '';
  $('he-days').querySelectorAll('input').forEach((c) => { c.checked = !it.days || it.days.includes(Number(c.value)); });
  $('he-del').hidden = !id;
  sheetFields();
  dlg.returnValue = '';
  dlg.showModal();
}
$('he-p').addEventListener('change', sheetFields);
dlg.addEventListener('close', () => {
  if (dlg.returnValue !== 'save') return;
  const text = $('he-text').value.trim(); if (!text) return;
  const p = $('he-p').value, g = $('he-g').value.trim().slice(0, 80), prev = editing && s.items[editing];
  const n = Math.min(99, Math.max(1, Math.floor(Number($('he-n').value)) || 1));
  const days = [...$('he-days').querySelectorAll('input:checked')].map((c) => Number(c.value)).sort();
  const it = { text: text.slice(0, 200), p, g, o: prev && prev.p === p && prev.g === g ? prev.o : lastOrder() + 1, t: Date.now() };
  if (prev?.c || !prev) it.c = prev?.c || it.t;
  if (p === 'd' && days.length && days.length < 7) it.days = days;
  if (n > 1) it.n = n;
  if (p === 'd' && $('he-link').value) it.link = $('he-link').value;
  s.items[editing || newId()] = it;
  per = p; keep(); render();
});
$('he-del').addEventListener('click', () => {
  dlg.close();
  if (s.items[editing]) remove(editing);
});

// ---- events ----
$('hseg').innerHTML = Object.entries(PERIODS).map(([p, n]) => '<button type="button" data-p="' + p + '">' + n + '</button>').join('');
$('hseg').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { per = b.dataset.p; gone.clear(); render(); } });
$('htools').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { view = view === b.dataset.v ? 'check' : b.dataset.v; gone.clear(); render(); } });
$('hbody').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'add') return openSheet(null);
  if (act === 'quickadd') return quickAdd(b.parentElement.querySelector('input'));
  const id = b.closest('[data-h]')?.dataset.h, it = s.items[id]; if (!it) return;
  const k = periodKey(per, day), v = s.ticks[k]?.[id]?.v ?? null, n = typeof v === 'number' ? v : 0;
  if (act === 'edit') openSheet(id);
  else if (act === 'del') remove(id);
  else if (act === 'undo') undo(id);
  else if (act === 'up' || act === 'down') move(id, act === 'up' ? -1 : 1);
  else if (act === 'skip') setTick(k, id, v === 'skip' ? null : 'skip');
  else if (act === 'dec') setTick(k, id, n > 1 ? n - 1 : null);
  else if (act === 'inc') setTick(k, id, state(id, it, k, day).done ? null : n + 1);
});
$('hbody').addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.act === 'quick') drafts[per + ':' + el.dataset.group] = el.value;
  if (el.dataset.act !== 'text') return;
  const li = el.closest('[data-h]');
  el.parentElement.dataset.v = el.value;
  reword(li.dataset.h, el.value);
  li.querySelectorAll('[data-label]').forEach((b) => b.setAttribute('aria-label', b.dataset.label + ': ' + s.items[li.dataset.h].text));
});
$('hbody').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const act = e.target.dataset.act;
  if (act === 'text') { e.preventDefault(); e.target.blur(); }
  else if (act === 'quick') { e.preventDefault(); quickAdd(e.target); }
});
// Leaving a box shows what was saved: tidied spaces, or the old wording if it was left empty.
$('hbody').addEventListener('focusout', (e) => {
  if (e.target.dataset.act !== 'text') return;
  const it = s.items[e.target.closest('[data-h]').dataset.h];
  if (it) e.target.value = e.target.parentElement.dataset.v = it.text;
});
$('hbody').addEventListener('change', (e) => {
  if (e.target.dataset.act !== 'tick') return;
  const id = e.target.closest('[data-h]').dataset.h, it = s.items[id], k = periodKey(per, day), on = e.target.checked;
  if (it.link === 'mPray' || it.link === 'ePray') {
    if (s.ticks[k]?.[id]?.v === 'skip') setTick(k, id, null);
    setJournal(it.link, on);
  } else setTick(k, id, on || null);
});
$('hbody').addEventListener('toggle', (e) => {
  const g = e.target.dataset?.g; if (!g) return;
  if (e.target.open) closed.delete(g); else closed.add(g);
  try { localStorage.setItem(CLOSED, JSON.stringify([...closed])); } catch {}
}, true);
document.addEventListener('journal:date', (e) => { day = e.detail; render(); });
document.addEventListener('journal:saved', () => { if (!ours) { journal = null; refresh(); } });
document.addEventListener('journal:synced', () => { journal = null; refresh(); });
document.addEventListener('journal:habits-restored', () => { s = load(); refresh(); });
