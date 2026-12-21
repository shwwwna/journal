// Habit tracker. Ticks are saved in localStorage under HKEY as { periodKey: { habitId: true } },
// where periodKey is the day (2026-12-21), ISO week (2026-W52), month (2026-12), quarter (2026-Q4) or year (2026).
// A habit's id is made from its text, so rewording a habit starts it fresh.
export const HKEY = 'orthodox-journal-habits-v1';
const LIST = {
 d: { name: 'Daily', groups: {
  'Mental and physical health': ['Get out of bed, make it, and stay out of bed during waking hours','Shower and maintain personal hygiene','Get 10–15 minutes of natural light','Eat balanced meals and drink enough water','Take prescribed medication as directed','Walk or exercise for 10–20 minutes','Check in with your mood','Journal for 5 minutes','Have meaningful human interaction','Enjoy 15–30 minutes of relaxation or recreation','Prepare for sleep without doomscrolling'],
  'Discipline and productivity': ['Plan three daily priorities','Complete essential work responsibilities','Keep your workspace organized','Record daily financial transactions',"Prepare tomorrow's priorities"],
  'Professional development': ['Study a professional skill when scheduled','Practice what you learn through exercises or projects'],
  'Orthodox Christian faith': ['Morning prayers','Read Scripture for 10 minutes','Practice the Jesus Prayer','Evening prayers and reflection'] } },
 w: { name: 'Weekly', groups: {
  'Health': ['Strength training 2–3 times','Take one longer outdoor walk','Review mental health and well-being'],
  'Discipline and household': ['Clean and organize your living space','Do laundry and household maintenance','Plan meals and groceries','Plan the coming week'],
  'Professional and financial': ['Complete 4–5 focused study sessions','Work on practical projects 2–3 times','Review professional progress','Review income, expenses, and savings'],
  'Faith': ['Attend Sunday Divine Liturgy','Read spiritual literature','Participate in church community'],
  'Relationships and personal well-being': ['Spend quality time with family','Connect with friends or other people','Do something enjoyable','Take guilt-free rest'] } },
 m: { name: 'Monthly', groups: { '': ['Calculate savings and net worth','Review budget and financial goals','Evaluate career progress and employability','Review completed projects and acquired skills','Review mental health and treatment progress','Evaluate physical health and fitness','Reflect on spiritual growth','Check household supplies and maintenance','Declutter digital files and subscriptions','Plan a meaningful family or personal activity'] } },
 q: { name: 'Quarterly', groups: { '': ['Review long-term career direction','Evaluate professional skills and knowledge gaps','Review emergency fund and financial security','Evaluate physical and mental health progress','Reflect on spiritual life and church participation','Review relationships and lifestyle','Adjust goals and routines'] } },
 y: { name: 'Yearly', groups: { '': ['Complete preventive health and dental checkups','Review long-term financial goals','Review career and professional development plans','Evaluate household needs and living arrangements','Reflect on spiritual growth','Set goals for the coming year','Take a proper vacation or extended rest'] } },
};
const id = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pad = n => String(n).padStart(2, '0');
function isoWeek(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = t.getUTCFullYear(); return [y, Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)]; }
function periodKey(p, s) {
 const [y, m, dd] = s.split('-').map(Number), d = new Date(y, m - 1, dd);
 if (p === 'd') return s;
 if (p === 'w') { const [wy, w] = isoWeek(d); return wy + '-W' + pad(w); }
 if (p === 'm') return y + '-' + pad(m);
 if (p === 'q') return y + '-Q' + Math.ceil(m / 3);
 return String(y);
}
function periodLabel(p, s) {
 const [y, m, dd] = s.split('-').map(Number), d = new Date(y, m - 1, dd);
 if (p === 'd') return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
 if (p === 'w') { const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); const f = x => x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); return 'Week of ' + f(mon) + ' – ' + f(sun); }
 if (p === 'm') return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
 if (p === 'q') return 'Q' + Math.ceil(m / 3) + ' ' + y;
 return String(y);
}
export function loadHabits() { try { return JSON.parse(localStorage.getItem(HKEY)) || {}; } catch { return {}; } }

const $ = i => document.getElementById(i);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let ticks = loadHabits(), per = 'd', day = null;
const keep = () => { try { localStorage.setItem(HKEY, JSON.stringify(ticks)); localStorage.setItem('orthodox-journal-habits-t', String(Date.now())); document.dispatchEvent(new Event('journal:saved')); } catch {} };

function render() {
 if (!day) return;
 const k = periodKey(per, day), done = ticks[k] || {};
 let all = 0, n = 0, html = '';
 for (const [g, items] of Object.entries(LIST[per].groups)) {
  if (g) html += '<h3 class="habits__group">' + esc(g) + '</h3>';
  html += '<ul class="habits__list">' + items.map(t => { const h = id(t); all++; if (done[h]) n++; return '<li><label class="habit"><input type="checkbox" data-h="' + h + '"' + (done[h] ? ' checked' : '') + '><span>' + esc(t) + '</span></label></li>'; }).join('') + '</ul>';
 }
 $('hbody').innerHTML = html;
 $('hperiod').textContent = periodLabel(per, day);
 $('hcount').textContent = n + ' of ' + all;
 $('hbar').style.setProperty('--p', all ? n / all : 0);
 document.querySelectorAll('#hseg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === per));
}
$('hseg').innerHTML = Object.entries(LIST).map(([p, v]) => '<button type="button" data-p="' + p + '">' + v.name + '</button>').join('');
$('hseg').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { per = b.dataset.p; render(); } });
$('hbody').addEventListener('change', e => {
 const h = e.target.dataset.h; if (!h) return;
 const k = periodKey(per, day); ticks[k] = ticks[k] || {};
 if (e.target.checked) ticks[k][h] = true; else delete ticks[k][h];
 if (!Object.keys(ticks[k]).length) delete ticks[k];
 keep(); render();
});
document.addEventListener('journal:date', e => { day = e.detail; render(); });
document.addEventListener('journal:habits-restored', () => { ticks = loadHabits(); render(); });
