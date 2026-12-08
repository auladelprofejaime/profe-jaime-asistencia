(()=>{
'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let data={session:{status:'open'},roster:[],checks:[],emails:[]},mode='task',busy=false;
const check=sid=>data.checks.find(x=>x.student_id===sid)||{student_id:sid,task_noted:false,reflection_done:false};
function status(t,bad=false){const e=$('#s3dStatus');if(e){e.textContent=t||'';e.className=bad?'message bad':'message'}}
function messageFor(s,e){
 const missing=[];
 if(e.missing_task)missing.push('no presentó/entregó para revisión su cuaderno de tareas');
 if(e.missing_reflection)missing.push('no presentó/entregó para revisión su cuaderno de tutoría con la reflexión correspondiente');
 const detail=missing.length===2
  ? 'no presentó/entregó para revisión su cuaderno de tareas ni su cuaderno de tutoría con la reflexión correspondiente'
  : missing[0];
 return [
  'Buen día.',
  'Le informo que el día '+$('#s3dDate').value+', '+s.name+' '+detail+'. Esto puede deberse a que no traía el cuaderno o a que no lo entregó al momento de la revisión.',
  'Le solicito de manera atenta su apoyo para dar seguimiento en casa y verificar que cuente con sus cuadernos y los presente cuando se realice la revisión.',
  'Agradezco su atención.',
  'Profe Jaime'
 ].join('\n\n');
}
function render(){
 const closed=data.session?.status==='closed';
 const task=data.roster.filter(s=>check(s.id).task_noted).length,ref=data.roster.filter(s=>check(s.id).reflection_done).length;
 $('#s3dTaskCount').textContent=task+'/'+data.roster.length;$('#s3dReflectionCount').textContent=ref+'/'+data.roster.length;
 $('#s3dModeTask').classList.toggle('active',mode==='task');$('#s3dModeReflection').classList.toggle('active',mode==='reflection');
 $('#s3dScan').disabled=closed||busy;$('#s3dRegister').disabled=closed||busy;$('#s3dClose').hidden=closed;$('#s3dReopen').hidden=!closed;
 $('#s3dSessionBadge').textContent=closed?'Revisión cerrada':'Revisión abierta';
 $('#s3dSessionBadge').className='s3d-badge '+(closed?'closed':'open');
 const q=($('#s3dSearch').value||'').toLocaleLowerCase('es');
 $('#s3dRoster').innerHTML=data.roster.filter(s=>s.name.toLocaleLowerCase('es').includes(q)).map(s=>{
   const c=check(s.id);
   return '<div class="s3d-row"><div><b>'+s.list_number+'. '+esc(s.name)+'</b><small>'+esc(s.institutional_email||'Sin correo institucional')+'</small></div><button type="button" data-s3d-field="task" data-s3d-id="'+esc(s.id)+'" class="'+(c.task_noted?'ok':'missing')+'" '+(closed?'disabled':'')+'>Tarea '+(c.task_noted?'✓':'—')+'</button><button type="button" data-s3d-field="reflection" data-s3d-id="'+esc(s.id)+'" class="'+(c.reflection_done?'ok':'missing')+'" '+(closed?'disabled':'')+'>Reflexión '+(c.reflection_done?'✓':'—')+'</button></div>'
 }).join('');
 const missing=data.roster.filter(s=>{const c=check(s.id);return !c.task_noted||!c.reflection_done});
 $('#s3dMissing').innerHTML=missing.length?missing.map(s=>{const c=check(s.id),bits=[];if(!c.task_noted)bits.push('Tarea');if(!c.reflection_done)bits.push('Reflexión');return '<span>'+esc(s.name)+' · <b>'+bits.join(' + ')+'</b></span>'}).join(''):'<span class="s3d-complete">Todos cumplieron ambos controles.</span>';
 renderEmails();
}
function renderEmails(){
 const box=$('#s3dEmails'),panel=$('#s3dEmailPanel');if(!box||!panel)return;
 panel.hidden=data.session?.status!=='closed';
 if(panel.hidden)return;
 const byId=new Map(data.roster.map(s=>[s.id,s]));
 box.innerHTML=data.emails.length?data.emails.map(e=>{const s=byId.get(e.student_id);if(!s)return '';const body=messageFor(s,e),subject='Seguimiento diario · 3.º A · '+s.name,url='https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(e.recipient)+'&su='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 return '<div class="s3d-email"><div><b>'+esc(s.name)+'</b><small>'+esc(e.recipient)+'</small><span>'+[e.missing_task?'No anotó tarea':'',e.missing_reflection?'No hizo/presentó reflexión':''].filter(Boolean).join(' · ')+'</span></div><a target="_blank" rel="noopener" href="'+url+'">Abrir correo</a></div>'}).join(''):'<p>No hay avisos: todos cumplieron ambos controles.</p>';
}
async function load(){
 if(busy)return;busy=true;status('Cargando revisión…');try{
  data=await window.ProfeSupabase.rpc('teacher_third_a_daily_load',{p_date:$('#s3dDate').value});
  render();status('Revisión actualizada.');
 }catch(e){status('No se pudo cargar: '+(e.message||e),true)}finally{busy=false;render();setTimeout(()=>$('#s3dScan')?.focus(),50)}
}
async function scan(){
 if(busy||data.session?.status==='closed')return;
 const input=$('#s3dScan'),code=input.value.trim();if(!code)return;
 busy=true;input.disabled=true;status('Registrando…');
 try{
  const out=await window.ProfeSupabase.rpc('teacher_third_a_daily_scan',{p_date:$('#s3dDate').value,p_code:code,p_mode:mode});
  data.checks=data.checks.filter(x=>x.student_id!==out.check.student_id).concat(out.check);
  input.value='';render();status('✓ '+out.student.name+' · '+(mode==='task'?'tarea anotada':'reflexión realizada/firmada'));
 }catch(e){status(e.message||String(e),true)}
 finally{busy=false;render();input.disabled=false;input.focus()}
}
async function toggle(id,field){
 if(busy||data.session?.status==='closed')return;const c=check(id),value=field==='task'?!c.task_noted:!c.reflection_done;busy=true;
 try{const row=await window.ProfeSupabase.rpc('teacher_third_a_daily_toggle',{p_date:$('#s3dDate').value,p_student_id:id,p_field:field,p_value:value});data.checks=data.checks.filter(x=>x.student_id!==id).concat(row);render();status('Corrección guardada.')}
 catch(e){status('No se guardó: '+(e.message||e),true)}finally{busy=false;render()}
}
async function closeDay(){
 if(busy)return;
 const date=$('#s3dDate').value;
 const rosterIds=new Set(data.roster.map(s=>String(s.id)));
 const localAttendance=(await all('attendance')).filter(a=>
   a.date===date &&
   rosterIds.has(String(a.studentId)) &&
   String(a.shift||'').toLowerCase().includes('vespertino') &&
   String(a.group||'').replace(/[^0-9A-Za-z]/g,'').toUpperCase()==='3A'
 );
 if(!localAttendance.length){
   status('Antes de cerrar, registra o finaliza la asistencia de 3.º A para esta fecha. Así se evitarán avisos a alumnos que no asistieron.',true);
   return;
 }
 const attendanceMap=new Map(localAttendance.map(a=>[String(a.studentId),String(a.status||'')]));
 const presentCount=data.roster.filter(s=>/^(Presente|Retardo)$/i.test(attendanceMap.get(String(s.id))||'')).length;
 const absentCount=data.roster.filter(s=>/^Falta$/i.test(attendanceMap.get(String(s.id))||'')).length;
 const unconfirmedCount=data.roster.length-presentCount-absentCount;
 const missing=data.roster.filter(s=>{
   if(!/^(Presente|Retardo)$/i.test(attendanceMap.get(String(s.id))||''))return false;
   const c=check(s.id);return !c.task_noted||!c.reflection_done;
 });
 if(!confirm(
   'Cerrar la revisión de '+date+'?\n\n'+
   'Se prepararán '+missing.length+' aviso(s) únicamente para alumnos con asistencia o retardo registrados.\n'+
   'Faltas: '+absentCount+' · Sin asistencia confirmada: '+unconfirmedCount+'.\n\n'+
   'Después ya no se podrán escanear alumnos hasta reabrir.'
 ))return;
 busy=true;
 try{
  const rows=localAttendance.map(a=>({
    student_id:String(a.studentId),
    attendance_date:a.date,
    status:a.status||'Presente',
    notes:a.notes||null
  }));
  await window.ProfeSupabase.upsert('attendance',rows,'student_id,attendance_date');
  await window.ProfeSupabase.rpc('teacher_third_a_daily_close',{p_date:date});
  busy=false;
  await load();
  status('✓ Revisión cerrada. Avisos preparados sólo para alumnos con asistencia confirmada.');
 }catch(e){busy=false;status('No se pudo cerrar: '+(e.message||e),true)}
 finally{busy=false}
}
async function reopen(){
 if(busy||!confirm('¿Reabrir la revisión? Podrás corregir los registros antes de preparar nuevamente los avisos.'))return;
 busy=true;
 try{
  await window.ProfeSupabase.rpc('teacher_third_a_daily_reopen',{p_date:$('#s3dDate').value});
  busy=false;
  await load();
  status('Revisión reabierta.');
 }catch(e){busy=false;status('No se pudo reabrir: '+(e.message||e),true)}
 finally{busy=false}
}
function build(){
 const root=$('#titular');if(!root||$('#s3dCard'))return;
 const card=document.createElement('div');card.id='s3dCard';card.className='card s3d-card';card.innerHTML=`
 <style>
 #s3dCard .s3d-top{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
 #s3dCard .s3d-badge{padding:7px 11px;border-radius:999px;font-weight:900}.s3d-badge.open{background:#e8f6ec;color:#176b37}.s3d-badge.closed{background:#eee;color:#555}
 #s3dCard .s3d-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}.s3d-stat{padding:14px;border:1px solid #ddd;border-radius:14px}.s3d-stat b{display:block;font-size:1.7rem}
 #s3dCard .s3d-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px}.s3d-mode{min-height:54px;font-weight:900}.s3d-mode.active{outline:3px solid rgba(245,196,0,.45);background:#fff7cf}
 #s3dCard .s3d-scan{display:grid;grid-template-columns:1fr auto;gap:8px;margin:12px 0}.s3d-scan input{font-size:1.15rem}
 #s3dCard .s3d-row{display:grid;grid-template-columns:minmax(220px,1fr) 120px 140px;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid #eee}.s3d-row small,.s3d-email small,.s3d-email span{display:block;opacity:.72;margin-top:3px}.s3d-row button.ok{background:#e8f6ec;border-color:#228b47}.s3d-row button.missing{background:#fff;border-color:#ccc}
 #s3dCard .s3d-missing{display:grid;gap:5px;padding:12px;background:#fff8e8;border-radius:12px}.s3d-complete{color:#176b37;font-weight:800}
 #s3dCard .s3d-email{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:11px 0;border-bottom:1px solid #eee}.s3d-email a{white-space:nowrap}
 @media(max-width:650px){#s3dCard .s3d-row{grid-template-columns:1fr 1fr}.s3d-row>div{grid-column:1/-1}#s3dCard .s3d-scan{grid-template-columns:1fr}.s3d-email{align-items:flex-start!important;flex-direction:column}}
 </style>
 <div class="s3d-top"><div><span class="eyebrow">3.º A · TITULARIDAD</span><h2>Revisión diaria</h2><p class="hint">Escanea a quienes sí anotaron la tarea y a quienes sí realizaron/presentaron firmada la reflexión. La asistencia se consultará únicamente al cerrar la revisión del día.</p></div><span id="s3dSessionBadge" class="s3d-badge open">Revisión abierta</span></div>
 <label>Fecha<input type="date" id="s3dDate"></label>
 <div class="s3d-stats"><div class="s3d-stat"><small>Anotaron tarea</small><b id="s3dTaskCount">0/0</b></div><div class="s3d-stat"><small>Reflexión realizada/firmada</small><b id="s3dReflectionCount">0/0</b></div></div>
 <div class="s3d-modes"><button id="s3dModeTask" class="s3d-mode active" type="button">Escanear: anotó tarea</button><button id="s3dModeReflection" class="s3d-mode" type="button">Escanear: reflexión</button></div>
 <div class="s3d-scan"><input id="s3dScan" inputmode="numeric" autocomplete="off" placeholder="Escanea la credencial"><button id="s3dRegister" class="primary" type="button">Registrar</button></div>
 <p id="s3dStatus" class="message" aria-live="polite"></p>
 <details><summary><b>Ver/corregir alumnos</b></summary><label>Buscar<input id="s3dSearch" type="search" placeholder="Nombre"></label><div id="s3dRoster"></div></details>
 <h3>Pendientes actuales</h3><div id="s3dMissing" class="s3d-missing"></div>
 <div class="actions" style="margin-top:14px"><button id="s3dClose" class="primary" type="button">Cerrar revisión del día</button><button id="s3dReopen" class="secondary" type="button" hidden>Reabrir para corregir</button></div>
 <div id="s3dEmailPanel" hidden><hr><h3>Avisos a familias</h3><p class="hint">Cada aviso usa el correo institucional del alumno y menciona únicamente lo que faltó.</p><div id="s3dEmails"></div></div>`;
 root.prepend(card);
 $('#s3dDate').value=today();$('#s3dDate').onchange=load;$('#s3dModeTask').onclick=()=>{mode='task';render();$('#s3dScan').focus()};$('#s3dModeReflection').onclick=()=>{mode='reflection';render();$('#s3dScan').focus()};
 $('#s3dRegister').onclick=scan;$('#s3dScan').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scan()}});$('#s3dSearch').oninput=render;
 $('#s3dRoster').onclick=e=>{const b=e.target.closest('[data-s3d-id]');if(b)toggle(b.dataset.s3dId,b.dataset.s3dField)};
 $('#s3dClose').onclick=closeDay;$('#s3dReopen').onclick=reopen;load();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();