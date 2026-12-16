/* Evaluation months, independent of capture date and delivery week. */
(()=>{
'use strict';
const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const q=id=>document.getElementById(id);
const COMBINED_MONTH='Noviembre-diciembre',COMBINED_PERIOD='2026-11',JANUARY_START='2026-12-14',DELETED_ACTIVITY='6672b982-b5b0-45fe-83a8-55ef14e43749';
function combinedScope(shift,cycle='2026-2027'){return String(shift||'').trim().toLowerCase()==='matutino'&&String(cycle)==='2026-2027'}
function canonicalPeriod(shift,p,date=''){return combinedScope(shift)&&p==='2026-12'?(date>=JANUARY_START?'2027-01':COMBINED_PERIOD):p}
function explicitMonth(m){return combinedScope(m.shift,m.cycle)&&['noviembre','diciembre','noviembre-diciembre'].includes(String(m.month||'').toLowerCase())}
async function purgeDeletedActivity(){
 if(typeof ensureDB==='function')await ensureDB();
 if(!db||typeof db.transaction!=='function')return;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction(['activities','activityRecords'],'readwrite');
  tx.objectStore('activities').delete(DELETED_ACTIVITY);
  const records=tx.objectStore('activityRecords'),cursor=records.openCursor();
  cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;const value=c.value;if(String(value.activityId||value.activity_id||String(value.key||'').split('|')[0])===DELETED_ACTIVITY)c.delete();c.continue()};
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
let inflight=null,lastRead=0,methods=[],activities=[],actTicket=0,gridTicket=0;
function methodPeriod(m){
 if(explicitMonth(m))return COMBINED_PERIOD;
 const index=months.findIndex(n=>n.toLowerCase()===String(m.month||'').toLowerCase());
 const start=Number(String(m.cycle||'').slice(0,4));
 return index<0||!start?'':String(index<7?start+1:start)+'-'+String(index+1).padStart(2,'0');
}
function activityPeriod(a){
 if(/^\d{4}-\d{2}$/.test(a.evaluationPeriod||''))return canonicalPeriod(a.shift,a.evaluationPeriod,a.date||'');
 const assigned=methods.find(m=>m.assignments?.[a.id]&&sameShift(m.shift,a.shift)&&activityMatchesGroup(a,m.group));
 return canonicalPeriod(a.shift,(assigned&&methodPeriod(assigned))||String(a.date||'').slice(0,7),a.date||'');
}
function label(period,shift){if(combinedScope(shift)&&period===COMBINED_PERIOD)return COMBINED_MONTH;const [year,month]=period.split('-');return (months[Number(month)-1]||'Sin mes')+' '+year}
function hint(prefix,message){
 let el=q(prefix+'MonthHelp');if(!el){el=document.createElement('p');el.id=prefix+'MonthHelp';el.className='hint';q(prefix+'Week')?.closest('.card')?.after(el)}
 el.textContent=message;
}
async function pull(force=false){
 if(inflight)return inflight;
 if(!force&&Date.now()-lastRead<30000)return;
 inflight=(async()=>{
  if(!window.ProfeSupabase)throw Error('Conecta con el servidor para consultar los meses.');
  const [aa,mm]=await Promise.all([
   ProfeSupabase.select('activities','select=*&order=activity_date.desc'),
   ProfeSupabase.select('methodologies','select=*&order=created_at.desc')
  ]);
  if(!Array.isArray(aa)||!Array.isArray(mm))throw Error('El servidor no devolvió las evaluaciones.');
  if(typeof ensureDB==='function')await ensureDB();
  await purgeDeletedActivity();
  activities=aa.filter(r=>String(r.id)!==DELETED_ACTIVITY).map(r=>({...r.data,id:r.id,name:r.title??r.data?.name,date:r.activity_date??r.data?.date,dueDate:r.due_date??r.data?.dueDate,group:r.group_name,shift:r.shift,evaluationMode:r.evaluation_type||r.data?.evaluationMode||'delivery',closed:!!r.closed}));
  methods=mm.map(r=>({...r.data,id:r.id,group:r.group_name,shift:r.shift,month:r.month,cycle:r.cycle,quarter:r.quarter,closed:!!r.closed}));
  // Batch local writes; never wait for the 3A audit before showing the month.
  await new Promise((resolve,reject)=>{
    try{
      const first=store('activities','readwrite');
      const tx=first.transaction;
      for(const a of activities)first.put(a);
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error('No se pudo guardar la caché de actividades'));
      tx.onabort=()=>reject(tx.error||new Error('Se canceló la caché de actividades'));
    }catch(e){reject(e)}
  });
  await new Promise((resolve,reject)=>{
    try{
      const first=store('methodologies','readwrite');
      const tx=first.transaction;
      for(const m of methods)first.put(m);
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error('No se pudo guardar la caché de metodologías'));
      tx.onabort=()=>reject(tx.error||new Error('Se canceló la caché de metodologías'));
    }catch(e){reject(e)}
  });
  // The audit is a background reconciliation, never a prerequisite for the selector.
  Promise.resolve().then(async()=>{
    try{
      const remote=await window.ProfeSupabase?.rpc('teacher_activity_records_audit',{p_group_name:'3A'});
      if(!Array.isArray(remote))return;
      const allowed=new Set(activities.filter(a=>String(a.group)==='3A'&&String(a.shift).toLowerCase()==='vespertino').map(a=>String(a.id)));
      const records=[];
      for(const row of remote){
        const aid=String(row.activity_id||''),sid=String(row.student_id||'');
        if(!allowed.has(aid)||!/^301[0-9]{3}$/.test(sid))continue;
        const record={key:aid+'|'+sid,activityId:aid,studentId:sid,status:row.delivered===true?'yes':row.delivered===false?'no':undefined,timestamp:row.updated_at||row.delivery_date||new Date().toISOString()};
        if(typeof row.score==='number')record.score=row.score;
        records.push(record);
      }
      if(!records.length)return;
      await new Promise((resolve,reject)=>{
        const first=store('activityRecords','readwrite'),tx=first.transaction;
        for(const record of records)first.put(record);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error);
        tx.onabort=()=>reject(tx.error);
      });
    }catch(e){console.warn('Auditoría de 3A no bloqueante:',e)}
  });
  lastRead=Date.now();
 })();
 try{await inflight}finally{inflight=null}
}
async function scoped(prefix){
 const shift=q(prefix+'Shift').value,group=q(prefix+'Group').value;
 // Server cache is authoritative; no stale deleted activities in selectors.
 return activities.filter(a=>sameShift(a.shift,shift)&&activityMatchesGroup(a,group));
}
function chooseMonth(prefix,acts){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const el=q(prefix+'Week'),shift=q(prefix+'Shift').value,old=canonicalPeriod(shift,el.value,today),periods=[...new Set(acts.map(activityPeriod).filter(p=>/^\d{4}-\d{2}$/.test(p)))].sort().reverse();
 const current=canonicalPeriod(shift,today.slice(0,7),today);
 el.innerHTML=periods.length?periods.map(p=>'<option value="'+p+'">'+safe(label(p,shift))+'</option>').join(''):'<option value="">Sin actividades</option>';
 if(periods.includes(old))el.value=old;else if(periods.includes(current))el.value=current;
 hint(prefix,combinedScope(shift)&&el.value===COMBINED_PERIOD?'Noviembre y diciembre se evalúan juntos. Enero es independiente desde la portada del 14 de diciembre.':'Se muestran todas las actividades del mes. Una entrega atrasada conserva su mes de evaluación; selecciona el mes original para registrarla.');
 return acts.filter(a=>activityPeriod(a)===el.value).sort(activitySort);
}
refreshActivitySelectors=async function(){
 if(!db||!q('actWeek'))return;
 const ticket=++actTicket;
 try{await pull()}catch(e){hint('act','No se pudo consultar el servidor: '+e.message);return}
 if(ticket!==actTicket)return;
 const aa=chooseMonth('act',await scoped('act')).filter(a=>(a.evaluationMode||'delivery')==='delivery'||((a.evaluationMode||'delivery')==='numeric'&&String(a.type||'').toLowerCase()==='examen'));
 const sel=q('actSelect'),old=sel.value;
 sel.innerHTML=aa.length?aa.map(a=>'<option value="'+safe(a.id)+'">'+safe(a.name)+' · '+safe(a.date||'')+((a.evaluationMode||'delivery')==='numeric'?' · Calificar':'')+'</option>').join(''):'<option value="">Sin actividades para escáner en este mes</option>';
 if(aa.some(a=>a.id===old))sel.value=old;
 for(const id of ['actScan','actRegister','actClose','actReopen'])if(q(id))q(id).disabled=!aa.length;
 if(activityScanMode()==='multi')await renderActivityMultiChoices();else await refreshActivityStats();
};
refreshGridWeeks=async function(){
 if(!db||!q('gridWeek'))return;
 const ticket=++gridTicket;
 try{await pull()}catch(e){hint('grid','No se pudo consultar el servidor: '+e.message);return}
 if(ticket!==gridTicket)return;
 chooseMonth('grid',await scoped('grid'));await renderActivityGrid();
};
currentDeliveryActivities=async function(){return (await scoped('act')).filter(a=>activityPeriod(a)===q('actWeek').value&&(a.evaluationMode||'delivery')==='delivery').sort(activitySort)};
currentWeekActivities=async function(){return (await scoped('grid')).filter(a=>activityPeriod(a)===q('gridWeek').value).sort(activitySort)};
const originalChoices=renderActivityMultiChoices;
renderActivityMultiChoices=async function(){const result=await originalChoices.apply(this,arguments);const box=q('actMultiChoices');if(box&&!box.querySelector('input'))box.textContent=box.textContent.replace(/esta semana/g,'este mes');return result};
const originalAssignments=renderMethodologyAssignments;
renderMethodologyAssignments=async function(){
 try{await pull()}catch(e){console.warn(e.message)}const id=q('calcMethodology')?.value;
 await originalAssignments.apply(this,arguments);
 if(q('calcMethodology')?.value!==id)return;
 const m=await req(store('methodologies').get(id));if(!m)return;
 const period=methodPeriod(m),byId=new Map(activities.map(a=>[a.id,a]));
 q('methodologyAssignments')?.querySelectorAll('[data-assignment]').forEach(el=>{
  const a=byId.get(el.dataset.assignment);
  // Keep any explicit legacy assignment, so saving cannot discard it.
  if(a&&activityPeriod(a)!==period&&!m.assignments?.[a.id])el.closest('.assignment-row')?.remove();
 });
 let note=q('methodologyPeriodHelp');if(!note){note=document.createElement('p');note.id='methodologyPeriodHelp';note.className='hint';q('methodologyAssignments')?.before(note)}
 note.textContent='Evaluación de '+label(period,m.shift)+'. Las entregas tardías no cambian de mes. Guarda las asignaciones antes de calcular.';
};
const originalCalculationSelectors=refreshCalculationMethodologies;
refreshCalculationMethodologies=async function(){try{await pull()}catch(e){console.warn(e.message)}return originalCalculationSelectors.apply(this,arguments)};
const originalMethods=renderMethodologies;
renderMethodologies=async function(){try{await pull()}catch(e){console.warn(e.message)}updateMethodMonths();return originalMethods.apply(this,arguments)};
// Creation/edit already reads the server before listing. Invalidate this cache too.
const originalActivities=renderActivities;
renderActivities=async function(){return originalActivities.apply(this,arguments)};
function bind(){
 for(const id of ['actShift','gridShift','calcMetShift']){
  const prefix=id.replace('Shift',''),el=q(id);if(el)el.onchange=()=>fillGroups(prefix).catch(console.error);
 }
 for(const id of ['actGroup','actWeek'])if(q(id))q(id).onchange=()=>refreshActivitySelectors().catch(console.error);
 for(const id of ['gridGroup','gridWeek'])if(q(id))q(id).onchange=()=>refreshGridWeeks().catch(console.error);
 if(q('calcMetGroup'))q('calcMetGroup').onchange=()=>refreshCalculationMethodologies().catch(console.error);
 if(q('calcMethodology'))q('calcMethodology').onchange=()=>renderMethodologyAssignments().catch(console.error);
}

function methodologyMonths(shift,cycle){
 const regular=['Agosto','Septiembre','Octubre','Noviembre','Diciembre','Enero','Febrero','Marzo','Abril','Mayo','Junio'];
 return combinedScope(shift,cycle)?regular.flatMap(x=>x==='Noviembre'?[COMBINED_MONTH]:x==='Diciembre'?[]:[x]):regular;
}
function updateMethodMonths(shift=q('metShift')?.value,cycle=q('metCycle')?.value||'2026-2027'){
 const sel=q('metMonth');if(!sel)return;
 const prev=sel.value,options=methodologyMonths(shift,cycle),desired=combinedScope(shift,cycle)&&['Noviembre','Diciembre',COMBINED_MONTH].includes(prev)?COMBINED_MONTH:prev===COMBINED_MONTH?'Noviembre':prev;
 sel.innerHTML=options.map(x=>'<option value="'+safe(x)+'">'+safe(x)+'</option>').join('');
 if(options.includes(desired))sel.value=desired;
}
if(typeof MONTH_ORDER!=='undefined'&&!MONTH_ORDER.includes(COMBINED_MONTH))MONTH_ORDER.splice(MONTH_ORDER.indexOf('Noviembre')+1,0,COMBINED_MONTH);
if(typeof editMethodology==='function'){
 const previousEditMethod=editMethodology;
 editMethodology=async function(id){const m=await req(store('methodologies').get(id));if(m)updateMethodMonths(m.shift,m.cycle);const result=await previousEditMethod.apply(this,arguments);if(m){updateMethodMonths(m.shift,m.cycle);q('metMonth').value=explicitMonth(m)?COMBINED_MONTH:m.month}return result};
}
if(typeof startNewMonth==='function'){
 startNewMonth=async function(id=null){
  const sourceId=id||q('calcMethodology')?.value;if(!sourceId)return alert('Selecciona una metodología.');
  const m=await req(store('methodologies').get(sourceId));if(!m)return;
  const order=methodologyMonths(m.shift,m.cycle),current=explicitMonth(m)?COMBINED_MONTH:m.month;
  const next=order[(order.indexOf(current)+1)%order.length];
  let chosen=prompt('Escribe el mes que deseas iniciar:',next);if(!chosen)return;
  if(combinedScope(m.shift,m.cycle)&&['noviembre','diciembre','noviembre-diciembre'].includes(chosen.trim().toLowerCase()))chosen=COMBINED_MONTH;
  const stamp=new Date().toISOString();
  const newM={...m,id:crypto.randomUUID(),name:(m.subject||'Evaluación')+' · '+chosen,month:chosen,assignments:{},gradeRecords:{},closed:false,closedAt:null,created:stamp,updated:stamp};
  await put('methodologies',newM);await renderMethodologies();await refreshCalculationMethodologies();q('calcMethodology').value=newM.id;await renderMethodologyAssignments();alert('Se inició '+chosen+' desde cero. El mes anterior permanece guardado.');
 };
}
function wireCombined(){
 updateMethodMonths();
 for(const id of ['metShift','metCycle']){const el=q(id);if(el&&el.dataset.combinedPeriodBound!=='1'){el.dataset.combinedPeriodBound='1';el.addEventListener('change',()=>updateMethodMonths());}}
 purgeDeletedActivity().catch(e=>console.warn('Limpieza de actividad eliminada pendiente:',e));
}

bind();window.addEventListener('load',()=>{bind();wireCombined()});
})();
