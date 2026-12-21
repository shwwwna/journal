// The journal: one entry per day, saved in this browser's localStorage under KEY.
// Changing KEY or the field ids in F would hide entries people already wrote.
import { HKEY, loadHabits } from './habits.js';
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
let cur=ds(new Date()),timer=null,dirty=false;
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
 const t=ds(new Date());
 $('dlabel').textContent=d===t?'Today, '+nice(d):nice(d);
 $('today').hidden=d===t;
 fill();side();progress();status('');
 document.dispatchEvent(new CustomEvent('journal:date',{detail:d}));
}
let part='m';
function tab(which){
 if(which==='m'||which==='e')part=which;
 const m=which==='m',e=which==='e',h=which==='h',b=which==='b';
 $('tm').setAttribute('aria-selected',m);$('te').setAttribute('aria-selected',e);$('tb').setAttribute('aria-selected',b);$('th').setAttribute('aria-selected',h);
 $('pm').hidden=!m;$('pe').hidden=!e;$('past').hidden=!h;$('habits').hidden=!b;$('form').hidden=h||b;
 document.querySelector('.sky').dataset.mode=e?'e':(m?'m':part);
 $('htitle').textContent=h?'Past entries':b?'Habits':m?'Morning':'Evening';
 $('hlead').textContent=h?'Your days, all in one place.':b?'Small faithful steps, day by day.':m?'Begin with your morning prayers.':'Begin with your evening prayers.';
 progress();
}
function progress(){
 const o=collect(),keys=part==='m'?M.slice(1):E.slice(1);
 const groups=part==='m'?[['thanks1','thanks2','thanks3'],['word'],['vWhen','vDo'],['neighbor'],['task','first','start'],['well']]:[['mercy'],['progress'],['exam'],['entrust']];
 document.querySelectorAll('#'+(part==='m'?'pm':'pe')+' .part').forEach((li,i)=>li.classList.toggle('done',groups[i].some(k=>o[k])));
}
function side(){
 const t=ds(new Date());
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
$('today').addEventListener('click',()=>go(ds(new Date())));
$('pick').addEventListener('change',e=>{if(e.target.value)go(e.target.value)});
$('tm').addEventListener('click',()=>tab('m'));
$('te').addEventListener('click',()=>tab('e'));
$('th').addEventListener('click',()=>tab('h'));
$('tb').addEventListener('click',()=>tab('b'));
document.querySelector('.tabs').addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;const ids=['tm','te','tb','th'],i=ids.findIndex(x=>$(x).getAttribute('aria-selected')==='true'),n=ids[(i+(e.key==='ArrowRight'?1:3))%4];$(n).click();$(n).focus()});
const jump=e=>{const b=e.target.closest('[data-d]');if(!b)return;go(b.dataset.d);tab(part);scrollTo({top:0,behavior:'smooth'})};
$('days').addEventListener('click',jump);
$('hist').addEventListener('click',jump);
$('search').addEventListener('input',side);
$('copy').addEventListener('click',()=>{save();const t=asText();if(!t){status('Nothing to copy yet');return}navigator.clipboard.writeText(t).then(()=>status('All entries copied')).catch(()=>status('Copy was blocked by the browser'))});
$('backup').addEventListener('click',()=>{save();const b=new Blob([JSON.stringify({...entries,_habits:loadHabits()},null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='journal-backup-'+ds(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);status('Backup downloaded')});
$('restore').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const o=JSON.parse(await f.text());let n=0;if(o._habits&&typeof o._habits==='object'){const h=loadHabits();for(const k in o._habits){const v=o._habits[k];if(v&&typeof v==='object'){h[k]=Object.assign(h[k]||{},...Object.keys(v).filter(x=>v[x]===true).map(x=>({[x]:true})))}}try{localStorage.setItem(HKEY,JSON.stringify(h));localStorage.setItem('orthodox-journal-habits-t',String(Date.now()))}catch(e){}document.dispatchEvent(new Event('journal:habits-restored'))}for(const d in o){if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&o[d]&&typeof o[d]==='object'&&(!entries[d]||(entries[d].t||0)<(o[d].t||0))){const c={d,t:Number(o[d].t)||Date.now()};for(const k of F){const v=o[d][k];if(typeof v==='string'||typeof v==='boolean')c[k]=v}entries[d]=c;n++}}keepLocal();fill();side();status(n+' day'+(n===1?'':'s')+' restored')}catch(err){status('That file is not a journal backup')}e.target.value=''});
addEventListener('pagehide',save);
document.addEventListener('journal:synced',()=>{try{entries=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}if(!dirty&&!timer)fill();side();progress()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});


tab(new Date().getHours()<15?'m':'e');
go(cur);
try{navigator.storage?.persist?.()}catch(e){}
}
