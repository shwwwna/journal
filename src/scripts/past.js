// The Past tab: a month calendar, that month's entries to read in place, and search across every day.
// It only reads entries. journal.js owns them, and passes in how to get them and how to open a day for writing.
import { dayOf } from './habit-store.js';

// The parts of the morning (m) and evening (e) page, named as they are there, with the fields in each.
// In the same order as the page. neighbor, first and start are no longer asked; they stay so older entries can be read,
// and Neighbour comes last because it has no place on the page.
export const PARTS = {
  m: [['Thanksgiving', ['thanks1', 'thanks2', 'thanks3']], ['Word for the day', ['word']], ['Virtue', ['vWhen', 'vDo']], ['Priorities', ['task', 'first', 'start']], ['Well-being', ['well']], ['Neighbour', ['neighbor']]],
  e: [['Thanksgiving', ['mercy']], ['Progress', ['progress']], ['Examination', ['exam']], ['Entrusting', ['entrust']]],
};
const HALF = { m: 'Morning', e: 'Evening' };
const PRAY = { m: ['mPray', 'Morning prayers said'], e: ['ePray', 'Evening prayers said'] };
const LEAD = { vWhen: 'When', vDo: 'I will', first: 'First action', start: 'Start time' }; // fields that need a word before them
// What a closed day shows: the first of these that was written. Examination is the most private, so it comes last.
const PEEK = { m: ['word', 'vDo', 'task', 'neighbor', 'well', 'vWhen', 'first', 'start'], e: ['mercy', 'progress', 'entrust', 'exam'] };
const PAGE = 50; // search results shown at a time

const $ = (i) => document.getElementById(i);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const fmt = (s, o) => parse(s).toLocaleDateString(undefined, o);
const longDate = (d) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const monthName = (m) => fmt(m, { month: 'long', year: 'numeric' });
const step = (m, n) => { const d = parse(m); d.setMonth(d.getMonth() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

const val = (o, f) => {
  const v = typeof o?.[f] === 'string' ? o[f].trim() : '';
  const t = f === 'start' && /^(\d\d):(\d\d)/.exec(v);
  return t ? new Date(2000, 0, 1, t[1], t[2]).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : v;
};
const wrote = (o, h) => !!o && (o[PRAY[h][0]] === true || PARTS[h].some(([, fs]) => fs.some((f) => val(o, f))));

// Search ignores case, accents and curly quotes. Folding keeps the length, so a match's place in the folded text is its place in the original.
const fold = (t) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u00c0-\u1fff]/g, (c) => c.normalize('NFD')[0]);
const finder = (words) => new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
function mark(text, re) {
  if (!re) return esc(text);
  let html = '', at = 0;
  for (const m of fold(text).matchAll(re)) { html += esc(text.slice(at, m.index)) + '<mark>' + esc(text.slice(m.index, m.index + m[0].length)) + '</mark>'; at = m.index + m[0].length; }
  return html + esc(text.slice(at));
}
// The text around its first match, starting a few words before it.
function around(text, re) {
  const t = text.replace(/\s+/g, ' '), i = fold(t).search(re);
  return i > 32 ? '…' + t.slice(t.indexOf(' ', i - 24) + 1 || i) : t;
}

export function createPast({ entries, write }) {
  let month = null; // the month on show, YYYY-MM; null for this month
  let limit = PAGE;
  const opened = new Set(); // days opened for reading
  const last = new Map();
  // Redraw only what changed, so a sync in the background doesn't lose your place.
  const put = (id, html) => { if (last.get(id) !== html) { last.set(id, html); $(id).innerHTML = html; } };

  const written = () => { const all = entries(); return Object.keys(all).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && (wrote(all[d], 'm') || wrote(all[d], 'e'))).sort().reverse(); };

  function tally(days, today) {
    if (!days.length) return 'Your days, all in one place.';
    const has = new Set(days), d = parse(today);
    const key = () => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    let run = 0;
    if (!has.has(today)) d.setDate(d.getDate() - 1); // today can still be written
    while (has.has(key())) { run++; d.setDate(d.getDate() - 1); }
    return count(days.length, 'day') + ' written' + (run > 1 ? ', the last ' + run + ' in a row.' : '.');
  }

  function calendar(shown, first, final, today) {
    let months = '';
    for (let m = final; m >= first; m = step(m, -1)) months += '<option value="' + m + '">' + esc(monthName(m)) + '</option>';
    put('month', months);
    $('month').value = shown;
    $('mprev').disabled = shown <= first;
    $('mnext').disabled = shown >= final;
    const start = parse(shown), n = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    let html = '';
    for (let i = 1; i <= n; i++) {
      const d = shown + '-' + pad(i), o = entries()[d], m = wrote(o, 'm'), e = wrote(o, 'e');
      const what = m && e ? 'morning and evening written' : m ? 'morning written' : e ? 'evening written' : 'nothing written';
      html += '<button type="button" data-d="' + d + '"' + (i === 1 ? ' style="grid-column-start:' + ((start.getDay() + 6) % 7 + 1) + '"' : '') // weeks start on Monday, as in Habits
        + (d === today ? ' aria-current="date"' : '') + (d > today && !m && !e ? ' disabled' : '')
        + ' aria-label="' + esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })) + ', ' + what + '">' + ring(i, m, e) + '</button>';
    }
    put('days', html);
  }
  const ring = (n, m, e) => '<span class="ring' + (m ? ' m' : '') + (e ? ' e' : '') + '" aria-hidden="true">' + n + '</span>';

  function peek(o, h) {
    if (!wrote(o, h)) return '';
    const thanks = h === 'm' ? ['thanks1', 'thanks2', 'thanks3'].map((f) => val(o, f)).filter(Boolean).join('; ') : '';
    const f = PEEK[h].find((x) => val(o, x));
    return '<span class="day__peek">' + esc(thanks || (f ? (f === 'start' ? LEAD.start + ' ' : '') + val(o, f) : PRAY[h][1])) + '</span>';
  }
  // For a search result: the first two parts that matched, and the words around each match.
  function hits(o, re) {
    const found = [];
    for (const h of ['m', 'e']) for (const [name, fs] of PARTS[h]) for (const f of fs) if (found.length < 2 && fold(val(o, f)).search(re) >= 0) found.push('<span class="day__hit"><b>' + name + '</b> ' + mark(around(val(o, f), re), re) + '</span>');
    return found.join('');
  }
  function half(d, o, h, re) {
    const has = wrote(o, h), on = ' the ' + HALF[h].toLowerCase() + ' of ' + longDate(d);
    let html = '<section class="half"><div class="half__top"><h4><i class="ring ' + h + '" aria-hidden="true"></i>' + HALF[h] + '</h4><button type="button" class="pill" data-w="' + h + '" aria-label="' + esc((has ? 'Edit' : 'Write') + on) + '">' + (has ? 'Edit' : 'Write') + '</button></div>';
    if (!has) return html + '<p class="half__none">Nothing written.</p></section>';
    if (o[PRAY[h][0]] === true) html += '<p class="half__pray">' + PRAY[h][1] + '</p>';
    html += '<dl>';
    for (const [name, fs] of PARTS[h]) {
      const lines = fs.filter((f) => val(o, f)).map((f) => '<dd>' + (LEAD[f] ? '<small>' + LEAD[f] + '</small> ' : '') + mark(val(o, f), re) + '</dd>');
      if (lines.length) html += '<div><dt>' + name + '</dt>' + lines.join('') + '</div>';
    }
    return html + '</dl></section>';
  }
  function row(d, re) {
    const o = entries()[d], m = wrote(o, 'm'), e = wrote(o, 'e');
    return '<li><details class="day" data-d="' + d + '"><summary>' + ring(+d.slice(8), m, e)
      + '<span class="day__text"><strong>' + esc(fmt(d, { weekday: 'long' })) + '<span class="visually-hidden">, ' + esc(fmt(d, { month: 'long', day: 'numeric', year: 'numeric' })) + '</span></strong>'
      + (re ? hits(o, re) : peek(o, 'm') + peek(o, 'e')) + '</span></summary><div class="day__body">' + half(d, o, 'm', re) + half(d, o, 'e', re) + '</div></details></li>';
  }
  const list = (days, re) => '<ul class="daylist">' + days.map((d) => row(d, re)).join('') + '</ul>';

  function render() {
    const today = dayOf(), now = today.slice(0, 7), days = written();
    const words = fold($('search').value).split(/\s+/).filter(Boolean);
    $('hlead').textContent = tally(days, today);
    $('search').hidden = !days.length;
    $('cal').hidden = !!words.length;
    if (words.length) {
      const re = finder(words), all = entries();
      const found = days.filter((d) => { const text = fold([...PARTS.m, ...PARTS.e].flatMap(([, fs]) => fs.map((f) => val(all[d], f))).join('\n')); return words.every((w) => text.includes(w)); });
      const groups = new Map();
      for (const d of found.slice(0, limit)) { const m = d.slice(0, 7); groups.set(m, [...(groups.get(m) || []), d]); }
      $('pcount').textContent = found.length ? count(found.length, 'day') + ' found' : 'No days found';
      put('plist', [...groups].map(([m, ds]) => '<h3>' + esc(monthName(m)) + '</h3>' + list(ds, re)).join('')
        + (found.length > limit ? '<button type="button" class="btn" id="pmore">Show ' + Math.min(PAGE, found.length - limit) + ' more</button>' : '')
        + (found.length ? '' : '<p class="muted">Try fewer words, or another spelling.</p>'));
    } else {
      // From the first day written to this month, or further on if a later day was written ahead.
      const first = days.length ? days.at(-1).slice(0, 7) : now, final = days.length && days[0].slice(0, 7) > now ? days[0].slice(0, 7) : now;
      const from = first < now ? first : now, shown = month && month >= from && month <= final ? month : now;
      calendar(shown, from, final, today);
      const these = days.filter((d) => d.startsWith(shown)), before = days.find((d) => d < shown);
      $('pcount').textContent = these.length ? count(these.length, 'day') + ' written' : 'Nothing written';
      put('plist', (these.length ? list(these) : '<p class="muted">' + (days.length ? 'No entries in ' + esc(monthName(shown)) + '.' : 'Fill in Morning or Evening and the day shows up here.') + '</p>')
        + (before ? '<button type="button" class="btn" id="pback" data-m="' + before.slice(0, 7) + '">Go to ' + esc(monthName(before.slice(0, 7))) + '</button>' : ''));
    }
    for (const el of rows()) el.open = opened.has(el.dataset.d);
    allLabel();
  }
  const rows = () => [...$('plist').querySelectorAll('.day')];
  function allLabel() {
    const r = rows();
    $('pall').hidden = r.length < 2;
    $('pall').textContent = r.every((el) => el.open) ? 'Close all' : 'Open all';
  }
  const show = (m) => { month = m; render(); };

  $('wdays').innerHTML = [1, 2, 3, 4, 5, 6, 7].map((i) => '<span>' + new Date(2024, 0, i).toLocaleDateString(undefined, { weekday: 'narrow' }) + '</span>').join(''); // 1 Jan 2024 was a Monday
  $('month').addEventListener('change', (e) => show(e.target.value));
  $('mprev').addEventListener('click', () => show(step($('month').value, -1)));
  $('mnext').addEventListener('click', () => show(step($('month').value, 1)));
  $('search').addEventListener('input', () => { limit = PAGE; render(); });
  // A written day opens below for reading; an empty one opens in the journal for writing.
  $('days').addEventListener('click', (e) => {
    const d = e.target.closest('[data-d]')?.dataset.d;
    if (!d) return;
    const el = rows().find((x) => x.dataset.d === d);
    if (!el) { write(d); return; }
    el.open = true;
    el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.querySelector('summary').focus({ preventScroll: true });
  });
  $('plist').addEventListener('toggle', (e) => { opened[e.target.open ? 'add' : 'delete'](e.target.dataset.d); allLabel(); }, true);
  $('plist').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.w) write(b.closest('.day').dataset.d, b.dataset.w);
    else if (b.id === 'pback') { show(b.dataset.m); $('cal').scrollIntoView({ block: 'start' }); $('month').focus({ preventScroll: true }); }
    else if (b.id === 'pmore') { const n = limit; limit += PAGE; render(); rows()[n]?.querySelector('summary').focus({ preventScroll: true }); }
  });
  $('pall').addEventListener('click', () => { const r = rows(), open = !r.every((el) => el.open); for (const el of r) el.open = open; });
  return render;
}
