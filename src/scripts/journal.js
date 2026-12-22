// The journal: one entry per day, saved in this browser's localStorage under KEY.
// Changing KEY or the field ids in F would hide entries people already wrote.
import * as habits from './habit-store.js';
{
const $=i=>document.getElementById(i);
const M=['mPray','thanks1','thanks2','thanks3','word','vWhen','vDo','neighbor','task','first','start','well'];
const E=['ePray','mercy','progress','exam','entrust'];
const F=M.concat(E);
const LBL={mPray:'Morning prayers',thanks1:'Thankful',thanks2:'Thankful',thanks3:'Thankful',word:'Word',vWhen:'Virtue, when',vDo:'I will',neighbor:'Neighbour',task:'Most important task',first:'First action',start:'Start time',well:'Well-being',ePray:'Evening prayers',mercy:'Mercy seen',progress:'Progress',exam:'Examination',confess:'Bring to confession',entrust:'Entrusted'};
const KEY='orthodox-journal-v1';
const pad=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const shift=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ds(d)};
const nice=s=>parse(s).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
const short=s=>parse(s).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const filled=(o,keys)=>!!o&&keys.some(k=>o[k]);
let entries={};
try{entries=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}
let cur=habits.dayOf(),timer=null,dirty=false;
let st;const status=t=>{$('status').textContent=t;clearTimeout(st);if(t&&t!=='Saving…')st=setTimeout(()=>{$('status').textContent=''},1800)};
const keepLocal=()=>{try{localStorage.setItem(KEY,JSON.stringify(entries));document.dispatchEvent(new Event('journal:saved'))}catch(e){status('Could not save. This browser may be blocking storage.')}};

function fill(){
 const o=entries[cur]||{};
 for(const k of F){const el=$(k);if(el.type==='checkbox')el.checked=!!o[k];else el.value=o[k]||''}
}
function collect(){
 const o={...entries[cur],d:cur,t:Date.now()};
 for(const k of F){const el=$(k);o[k]=el.type==='checkbox'?el.checked:el.value}
 return o;
}
function save(){
 clearTimeout(timer);timer=null;
 if(!dirty)return;
 dirty=false;
 entries[cur]=collect();keepLocal();
 status('Saved');
 side();
}
function go(d){
 save();cur=d;
 $('pick').value=d;
 const t=habits.dayOf();
 $('dlabel').textContent=d===t?'Today, '+nice(d):nice(d);
 $('today').hidden=view==='h'||d===t;
 fill();side();progress();status('');
 document.dispatchEvent(new CustomEvent('journal:date',{detail:d}));
}
// Three views: the journal (j), habits (b) and past entries (h). The journal shows the
// morning or the evening page, picked by the time of day until you choose the other.
const HASH={j:'',b:'#habits',h:'#past'};
const slotNow=()=>{const h=new Date().getHours();return h>=habits.DAY_STARTS&&h<15?'m':'e'};
let view='j',part=slotNow(),slot=part,day=cur,hiddenAt=0;
const fromHash=()=>Object.keys(HASH).find(v=>HASH[v]===location.hash);
function render(){
 const j=view==='j',b=view==='b',h=view==='h',m=part==='m';
 for(const[id,v]of[['tj','j'],['tb','b'],['th','h']]){$(id).setAttribute('aria-selected',view===v);$(id).tabIndex=view===v?0:-1}
 $('tm').setAttribute('aria-pressed',m);$('te').setAttribute('aria-pressed',!m);
 $('tj').dataset.part=part;
 $('parts').hidden=!j;$('form').hidden=!j;$('pm').hidden=!m;$('pe').hidden=m;$('habits').hidden=!b;$('past').hidden=!h;
 // Past entries aren't about one day, so the date controls step aside.
 document.querySelector('.datenav').hidden=h;$('dlabel').hidden=h;$('today').hidden=h||cur===habits.dayOf();
 document.querySelector('.sky').dataset.mode=h?'h':b?'b':part;
 $('htitle').textContent=h?'Past entries':b?'Habits':m?'Morning':'Evening';
 $('hlead').textContent=h?'Your days, all in one place.':b?'Small faithful steps, day by day.':m?'Begin with your morning prayers.':'Begin with your evening prayers.';
 progress();
}
// Opens a view. Each change of view is a history entry, so the Back button works.
function open(v){
 const changed=v!==view;
 if(changed)history.pushState(null,'',HASH[v]||location.pathname+location.search);
 view=v;render();
 // Start the new view at its top if the last one was scrolled further down.
 const top=document.querySelector('.flow').offsetTop;
 if(changed&&scrollY>top)scrollTo(0,top);
}
// A new morning, evening or day: follow it, unless you're reading another date or in the middle of typing.
function follow(away){
 const t=habits.dayOf(),s=slotNow();
 if(t===day&&s===slot)return;
 const a=document.activeElement,typing=!!a&&a.matches('input,textarea,select');
 if(document.querySelector('dialog[open]')||(typing&&!away))return;
 const onToday=cur===day;
 day=t;slot=s;
 if(!onToday)return;
 if(typing)a.blur();
 part=s;
 if(cur!==t)go(t);
 render();
}
function progress(){
 const o=collect(),keys=part==='m'?M.slice(1):E.slice(1);
 const groups=part==='m'?[['thanks1','thanks2','thanks3'],['word'],['vWhen','vDo'],['neighbor'],['task','first','start'],['well']]:[['mercy'],['progress'],['exam'],['entrust']];
 document.querySelectorAll('#'+(part==='m'?'pm':'pe')+' .part').forEach((li,i)=>li.classList.toggle('done',groups[i].some(k=>o[k])));
}
function side(){
 const t=habits.dayOf();
 const days=[];for(let i=13;i>=0;i--)days.push(shift(t,-i));
 $('days').innerHTML=days.map(d=>{const o=entries[d];return '<button type="button" data-d="'+d+'" class="'+(d===cur?'on':'')+'" aria-label="'+esc(nice(d))+'">'+parse(d).toLocaleDateString(undefined,{weekday:'narrow'})+' '+parse(d).getDate()+'<span class="dots"><i class="'+(filled(o,M)?'f':'')+'"></i><i class="e '+(filled(o,E)?'f':'')+'"></i></span></button>'}).join('');
 let s=0,d=t;
 if(!filled(entries[d],F))d=shift(d,-1);
 while(filled(entries[d],F)){s++;d=shift(d,-1)}
 $('streak').textContent=s;
 const all=Object.keys(entries).filter(k=>filled(entries[k],F)).sort().reverse();
 $('total').textContent=all.length;
 const q=$('search').value.trim().toLowerCase();
 const hits=all.filter(k=>!q||F.some(f=>typeof entries[k][f]==='string'&&entries[k][f].toLowerCase().includes(q)));
 $('hist').innerHTML=hits.length?hits.slice(0,100).map(k=>{const o=entries[k];const snip=[o.thanks1,o.word,o.exam,o.mercy,o.task].find(Boolean)||'';return '<li><button type="button" data-d="'+k+'"><strong>'+esc(short(k))+'</strong><span>'+esc(snip)+'</span></button></li>'}).join(''):'<li class="empty">'+(q?'No entries match.':'Nothing written yet. Fill in Morning or Evening and the day shows up here.')+'</li>';
}
function rows(){
 return Object.keys(entries).filter(k=>filled(entries[k],F)).sort().reverse().map(k=>{const r={Date:k};for(const f of F){const v=entries[k][f];if(v)r[LBL[f]+(f.startsWith('thanks')?' '+f.slice(-1):'')]=v===true?'Yes':v}return r});
}
function asText(){
 return rows().map(r=>Object.entries(r).map(([k,v])=>k==='Date'?'## '+short(v):k+': '+v).join('\n')).join('\n\n');
}

$('form').addEventListener('input',()=>{dirty=true;progress();status('Saving…');clearTimeout(timer);timer=setTimeout(save,700)});
$('form').addEventListener('change',()=>{if(dirty)save()});
$('form').addEventListener('submit',e=>e.preventDefault());
$('prev').addEventListener('click',()=>go(shift(cur,-1)));
$('next').addEventListener('click',()=>go(shift(cur,1)));
$('today').addEventListener('click',()=>go(habits.dayOf()));
$('pick').addEventListener('change',e=>{if(e.target.value)go(e.target.value)});
$('tm').addEventListener('click',()=>{part='m';open('j')});
$('te').addEventListener('click',()=>{part='e';open('j')});
// Tapping the tab you're already on goes back to the top.
for(const[id,v]of[['tj','j'],['tb','b'],['th','h']])$(id).addEventListener('click',()=>{if(view===v)scrollTo({top:0,behavior:'smooth'});else open(v)});
document.querySelector('.tabs').addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const ids=['tj','tb','th'],i=ids.findIndex(x=>$(x).getAttribute('aria-selected')==='true'),n=ids[(i+(e.key==='ArrowRight'?1:2))%3];$(n).click();$(n).focus()});
addEventListener('popstate',()=>{const v=fromHash();if(v){view=v;render()}});
const jump=e=>{const b=e.target.closest('[data-d]');if(!b)return;go(b.dataset.d);open('j');scrollTo({top:0,behavior:'smooth'})};
$('days').addEventListener('click',jump);
$('hist').addEventListener('click',jump);
$('search').addEventListener('input',side);
$('copy').addEventListener('click',()=>{save();const t=asText();if(!t){status('Nothing to copy yet');return}navigator.clipboard.writeText(t).then(()=>status('All entries copied')).catch(()=>status('Copy was blocked by the browser'))});
$('backup').addEventListener('click',()=>{save();const b=new Blob([JSON.stringify({...entries,_habits2:habits.load()},null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='journal-backup-'+ds(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);status('Backup downloaded')});
$('restore').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const o=JSON.parse(await f.text());let n=0;if(o._habits2||o._habits){/* _habits2: this version's habits; _habits: ticks from older backups, added where this device has none */let h=habits.load();if(o._habits2)h=habits.merge(h,habits.clean(o._habits2));if(o._habits)h=habits.absorbOld(h,o._habits,1);habits.save(h);document.dispatchEvent(new Event('journal:habits-restored'))}for(const d in o){if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&o[d]&&typeof o[d]==='object'&&(!entries[d]||(entries[d].t||0)<(o[d].t||0))){const c={d,t:Number(o[d].t)||Date.now()};for(const k of F){const v=o[d][k];if(typeof v==='string'||typeof v==='boolean')c[k]=v}entries[d]=c;n++}}keepLocal();fill();side();status(n+' day'+(n===1?'':'s')+' restored')}catch(err){status('That file is not a journal backup')}e.target.value=''});
addEventListener('pagehide',save);
document.addEventListener('journal:synced',()=>{try{entries=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}if(!dirty&&!timer)fill();side();progress()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();save()}else follow(Date.now()-hiddenAt>18e5)});
setInterval(()=>follow(false),60000);

view=fromHash()||'j';
go(cur);
render();
try{navigator.storage?.persist?.()}catch(e){}
}
