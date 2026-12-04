(()=>{
'use strict';
const $=s=>document.querySelector(s);
const DAYS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
let schedule=null,timer=null;
function mexicoParts(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
 const map=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 const dow={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[map.weekday];
 return {dow,minutes:Number(map.hour)*60+Number(map.minute)};
}
function toMin(s){const m=String(s||'').match(/(\d{1,2}):(\d{2})/);return m?Number(m[1])*60+Number(m[2]):null}
function parseRange(s){const p=String(s||'').split(/[–-]/);return {start:toMin(p[0]),end:toMin(p[1])}}
function todayISO(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function itemsForDay(dow){
 if(!schedule||dow<1||dow>5)return [];
 const col=dow-1,out=[];
 const titular=schedule.titular||[];
 if(titular[0]){const r=parseRange(titular[0]);out.push({name:'Tutoría / Titularidad',range:titular[0],...r})}
 const times=schedule.times||[],grid=schedule.grid||[];
 for(let i=0;i<times.length;i++){
   const r=parseRange(times[i]);out.push({name:grid[i]?.[col]||'Clase',range:times[i],...r});
   if(i===2 && schedule.recess?.[0]){const rr=parseRange(schedule.recess[0]);out.push({name:'Receso',range:schedule.recess[0],...rr})}
   if(i===4 && schedule.recess?.[1]){const rr=parseRange(schedule.recess[1]);out.push({name:'Receso',range:schedule.recess[1],...rr})}
 }
 if(titular[1]){const r=parseRange(titular[1]);out.push({name:'Titularidad / salida',range:titular[1],...r})}
 return out.sort((a,b)=>a.start-b.start);
}
function render(){
 const box=$('#thirdACurrentCard');if(!box)return;
 const cur=$('#thirdACurrentSubject'),time=$('#thirdACurrentTime'),next=$('#thirdANext');
 if(!schedule){cur.textContent='Cargando…';time.textContent='';next.textContent='';return}
 const {dow,minutes}=mexicoParts();
 if(dow===0||dow===6){cur.textContent='Sin jornada';time.textContent='Fin de semana';next.textContent='';return}
 const items=itemsForDay(dow);
 const current=items.find(x=>minutes>=x.start&&minutes<x.end);
 const upcoming=items.find(x=>x.start>minutes);
 if(current){
   cur.textContent=current.name;time.textContent=current.range;
   next.textContent=upcoming?'Sigue: '+upcoming.name+' · '+upcoming.range:'Jornada por terminar';
 }else if(upcoming){
   cur.textContent=minutes<items[0].start?'Aún no inicia':'Cambio de clase';
   time.textContent=minutes<items[0].start?'Jornada vespertina':'';
   next.textContent='Sigue: '+upcoming.name+' · '+upcoming.range;
 }else{
   cur.textContent='Jornada finalizada';time.textContent='';next.textContent='';
 }
}
async function load(){
 try{
  if(!window.ProfeSupabase)return;
  const d=await window.ProfeSupabase.rpc('teacher_daily_task_load',{p_date:todayISO()});
  if(d?.schedule){schedule=d.schedule;render()}
 }catch(e){const cur=$('#thirdACurrentSubject');if(cur)cur.textContent='Horario no disponible'}
}
function build(){
 const host=$('#homeScheduleWidget');if(!host||$('#thirdACurrentCard'))return;
 const card=document.createElement('div');card.id='thirdACurrentCard';card.className='third-a-current-card';card.setAttribute('aria-live','polite');
 card.innerHTML=`<style>
 .welcome-left{gap:10px;align-items:stretch!important}
 .third-a-current-card{min-width:155px;max-width:190px;padding:11px 12px;border-radius:16px;background:rgba(255,255,255,.92);border:1px solid rgba(0,0,0,.08);box-shadow:0 5px 18px rgba(0,0,0,.06);align-self:center}
 .third-a-current-card .k{font-size:.65rem;font-weight:900;letter-spacing:.08em;opacity:.6}
 .third-a-current-card .s{font-size:1.05rem;font-weight:900;line-height:1.08;margin-top:4px}
 .third-a-current-card .t{font-size:.76rem;font-weight:700;opacity:.7;margin-top:4px}
 .third-a-current-card .n{font-size:.69rem;line-height:1.2;margin-top:8px;padding-top:7px;border-top:1px solid rgba(0,0,0,.08)}
 @media(max-width:720px){.third-a-current-card{min-width:140px;max-width:165px;padding:9px 10px}.third-a-current-card .s{font-size:.96rem}}
 </style>
 <div class="k">3.º A AHORA</div><div id="thirdACurrentSubject" class="s">Cargando…</div><div id="thirdACurrentTime" class="t"></div><div id="thirdANext" class="n"></div>`;
 host.insertAdjacentElement('afterend',card);render();load();
 if(timer)clearInterval(timer);timer=setInterval(()=>{render();if(Date.now()%300000<60000)load()},60000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();