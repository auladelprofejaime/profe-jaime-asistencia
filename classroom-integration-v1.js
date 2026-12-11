/* Google Classroom integration for Vespertino only.
   OAuth token stays in memory. No client secret is used or stored. */
(function(){
'use strict';

const CLIENT_ID='390372909996-smcd4i972ct5lsnlbm26mev2u6aru9u2.apps.googleusercontent.com';
const SCOPES=[
 'https://www.googleapis.com/auth/classroom.courses.readonly',
 'https://www.googleapis.com/auth/classroom.rosters.readonly',
 'https://www.googleapis.com/auth/classroom.coursework.students',
 'https://www.googleapis.com/auth/classroom.profile.emails'
].join(' ');
const SETTINGS_ID='classroom_integration_v1';
const LOCAL_KEY='profeJaimeClassroomIntegrationV1';
const EVENING_GROUPS=['1C','3A','3B','3C'];

let tokenClient=null;
let accessToken='';
let tokenExpiresAt=0;
let courses=[];
let config={groups:{},published:{}};
let busy=false;

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').trim();
const low=v=>norm(v).toLowerCase();

function setStatus(text,bad=false){
 const el=document.getElementById('classroomStatus');
 if(el){el.textContent=text;el.className=bad?'message bad':'hint';}
}

function loadLocal(){
 try{
  const x=JSON.parse(localStorage.getItem(LOCAL_KEY)||'null');
  if(x&&typeof x==='object')config={groups:x.groups||{},published:x.published||{}};
 }catch(_){}
}
async function loadRemote(){
 loadLocal();
 try{
  if(!window.ProfeSupabase)return;
  const rows=await ProfeSupabase.select('app_settings','select=id,data&id=eq.'+encodeURIComponent(SETTINGS_ID));
  const d=rows?.[0]?.data;
  if(d&&typeof d==='object')config={groups:d.groups||{},published:d.published||{}};
 }catch(e){console.warn('Classroom settings read',e);}
}
async function saveConfig(){
 localStorage.setItem(LOCAL_KEY,JSON.stringify(config));
 try{
  if(window.ProfeSupabase){
   await ProfeSupabase.upsert('app_settings',{id:SETTINGS_ID,data:config},'id');
  }
 }catch(e){console.warn('Classroom settings save',e);}
}

function ensureGoogleScript(){
 return new Promise((resolve,reject)=>{
  if(window.google?.accounts?.oauth2){resolve();return;}
  let s=document.querySelector('script[data-classroom-gis]');
  if(s){
   s.addEventListener('load',resolve,{once:true});
   s.addEventListener('error',()=>reject(new Error('No se pudo cargar Google Identity Services.')),{once:true});
   return;
  }
  s=document.createElement('script');
  s.src='https://accounts.google.com/gsi/client';
  s.async=true;s.defer=true;s.dataset.classroomGis='1';
  s.onload=resolve;
  s.onerror=()=>reject(new Error('No se pudo cargar Google Identity Services.'));
  document.head.appendChild(s);
 });
}

async function initGoogle(){
 await ensureGoogleScript();
 if(tokenClient)return;
 tokenClient=google.accounts.oauth2.initTokenClient({
  client_id:CLIENT_ID,
  scope:SCOPES,
  callback:()=>{}
 });
}

function tokenValid(){
 return !!accessToken && Date.now()<tokenExpiresAt-60000;
}

async function authorize(forceConsent=false){
 await initGoogle();
 if(tokenValid())return accessToken;
 return new Promise((resolve,reject)=>{
  tokenClient.callback=resp=>{
   if(resp?.error){reject(new Error(resp.error_description||resp.error));return;}
   accessToken=resp.access_token||'';
   tokenExpiresAt=Date.now()+Number(resp.expires_in||3600)*1000;
   if(!accessToken){reject(new Error('Google no devolvió un token de acceso.'));return;}
   resolve(accessToken);
  };
  tokenClient.error_callback=err=>reject(new Error(err?.message||err?.type||'No se pudo abrir la autorización de Google.'));
  tokenClient.requestAccessToken({prompt:forceConsent?'consent':''});
 });
}

async function api(path,options={}){
 if(!tokenValid()){
  const err=new Error('CLASSROOM_AUTH_EXPIRED');
  err.code='CLASSROOM_AUTH_EXPIRED';
  throw err;
 }
 const token=accessToken;
 let res;
 let lastErr;
 for(let attempt=0;attempt<3;attempt++){
  try{
   res=await fetch('https://classroom.googleapis.com/v1'+path,{
    ...options,
    headers:{
     'Authorization':'Bearer '+token,
     'Content-Type':'application/json',
     ...(options.headers||{})
    }
   });
   break;
  }catch(e){
   lastErr=e;
   if(attempt<2)await sleep(700*(attempt+1));
  }
 }
 if(!res)throw new Error('Conexión temporal con Google Classroom: '+String(lastErr?.message||lastErr||'Load failed'));
 const text=await res.text();
 let data={};try{data=text?JSON.parse(text):{}}catch(_){data={raw:text};}
 if(!res.ok){
  if(res.status===401){
   accessToken='';tokenExpiresAt=0;
   const err=new Error('CLASSROOM_AUTH_EXPIRED');
   err.code='CLASSROOM_AUTH_EXPIRED';
   throw err;
  }
  const msg=data?.error?.message||('Google Classroom respondió '+res.status);
  throw new Error(msg);
 }
 return data;
}

async function listCourses(){
 const data=await api('/courses?teacherId=me&courseStates=ACTIVE&pageSize=100');
 courses=(data.courses||[]).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es',{numeric:true}));
 return courses;
}

function courseOptions(selected){
 return '<option value="">Sin vincular</option>'+courses.map(c=>'<option value="'+esc(c.id)+'" '+(String(c.id)===String(selected)?'selected':'')+'>'+esc(c.name)+(c.section?' · '+esc(c.section):'')+'</option>').join('');
}

function renderMappings(){
 const box=document.getElementById('classroomMappings');
 if(!box)return;
 box.innerHTML=EVENING_GROUPS.map(g=>'<label>'+esc(g)+'<select data-classroom-group="'+esc(g)+'">'+courseOptions(config.groups?.[g])+'</select></label>').join('');
 box.querySelectorAll('[data-classroom-group]').forEach(sel=>{
  sel.onchange=async()=>{
   config.groups[sel.dataset.classroomGroup]=sel.value||'';
   await saveConfig();
   setStatus('Vínculo de '+sel.dataset.classroomGroup+' guardado.');
  };
 });
}

async function connect(){
 if(busy)return;
 busy=true;
 const b=document.getElementById('classroomConnect');
 if(b)b.disabled=true;
 try{
  setStatus('Abriendo autorización de Google…');
  accessToken='';tokenExpiresAt=0;
  await authorize(true);
  setStatus('Consultando tus clases de Classroom…');
  await listCourses();
  renderMappings();
  if(b)b.textContent='Classroom conectado';
  setStatus('Conectado. Vincula cada grupo vespertino con su clase de Classroom.');
  enhanceActivityRows().catch(e=>console.warn('Classroom activity buttons',e));
 }catch(e){
  console.error(e);setStatus(e.message||String(e),true);
 }finally{busy=false;if(b)b.disabled=false;}
}

function installClassroomStyles(){
 if(document.getElementById('classroomIntegrationStyles'))return;
 const style=document.createElement('style');
 style.id='classroomIntegrationStyles';
 style.textContent=`
  #act-manage{min-width:0!important;max-width:100%!important;overflow-x:hidden!important}
  #classroomPanel{
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    overflow:hidden!important;
    box-sizing:border-box!important;
    contain:inline-size;
  }
  #classroomPanel *{min-width:0!important;max-width:100%;box-sizing:border-box}
  #classroomPanel .section{gap:12px;align-items:flex-start;flex-wrap:wrap}
  #classroomPanel .actions{display:flex;gap:8px;flex-wrap:wrap;max-width:100%}
  #classroomMappings{
    display:flex!important;
    flex-direction:column!important;
    gap:12px;
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    overflow:hidden!important;
  }
  #classroomMappings label{
    display:block!important;
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    overflow:hidden!important;
  }
  #classroomMonthSelect{min-width:180px!important}
  #classroomMonthActivities{margin-top:16px;display:grid;gap:12px}
  .classroom-group-picker{display:flex;gap:14px;flex-wrap:wrap;margin:8px 0 12px}
  .classroom-group-picker label{font-weight:700;display:flex;align-items:center;gap:6px}
  .classroom-month-group{border:1px solid #e4d6b7;border-radius:12px;padding:12px;background:#fffaf0}
  .classroom-month-group h3{margin:0 0 8px 0}
  .classroom-month-list{display:grid;gap:6px}
  .classroom-month-item{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid #eee}
  .classroom-month-item:last-child{border-bottom:none}
  .classroom-month-item small{opacity:.75}
  #classroomMappings select{
    display:block!important;
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    box-sizing:border-box!important;
    overflow:hidden!important;
  }
  #classroomConnect,#classroomPublishExisting,#classroomGradeDecember,#classroomVerifyDecember,#classroomFixSystelarDates{
    width:auto!important;
    max-width:100%!important;
    white-space:normal!important;
  }
 `;
 document.head.appendChild(style);
}

function insertPanel(){
 installClassroomStyles();
 if(document.getElementById('classroomPanel'))return;
 const manage=document.getElementById('act-manage');
 if(!manage)return;
 const panel=document.createElement('div');
 panel.id='classroomPanel';
 panel.className='card';
 panel.innerHTML=
  '<div class="section"><div><h2>Google Classroom · Vespertino</h2>'+
  '<p class="hint">Elige mes, grupo y solo las actividades que quieras sincronizar. Solo Vespertino; Matutino no se modifica.</p></div>'+
  '<div class="actions"><button id="classroomConnect" type="button" class="primary">Conectar Classroom</button><label style="display:flex;align-items:center;gap:8px;font-weight:700">Mes <select id="classroomMonthSelect"></select></label><button id="classroomPublishExisting" type="button" class="secondary">Publicar mes</button><button id="classroomGradeDecember" type="button" class="primary">Calificar mes</button><button id="classroomVerifyDecember" type="button" class="secondary">Verificar mes</button><button id="classroomFixSystelarDates" type="button" class="secondary">Corregir fechas para Systelar</button></div></div>'+
  '<div id="classroomMappings"></div><div id="classroomMonthActivities"></div>'+
  '<p id="classroomStatus" class="hint">Classroom aún no está conectado en esta sesión.</p><div id="classroomVerification" style="overflow-wrap:anywhere"></div>';
 const form=document.getElementById('activityForm');
 manage.insertBefore(panel,form);
 document.getElementById('classroomConnect').onclick=connect;
 document.getElementById('classroomPublishExisting').onclick=publishExistingActivities;
 document.getElementById('classroomGradeDecember').onclick=gradeDecemberActivities;
 document.getElementById('classroomVerifyDecember').onclick=verifyDecember;
 document.getElementById('classroomFixSystelarDates').onclick=fixSystelarDates;
 initMonthSelector();
 renderMappings();
 renderMonthActivities().catch(e=>console.warn('Month activities',e));
}

function activityGroups(a){
 const arr=Array.isArray(a.groups)?a.groups:(a.group?[a.group]:[]);
 return [...new Set(arr.map(norm).filter(Boolean))];
}

async function getActivity(id){
 if(window.ProfeSupabase){
  const rows=await ProfeSupabase.select('activities','select=*&id=eq.'+encodeURIComponent(id));
  if(rows?.length){
   const r=rows[0],d=r.data||{};
   return {...d,id:String(r.id),name:r.title??d.name,shift:r.shift??d.shift,group:r.group_name??d.group,
    groups:d.groups?.length?d.groups:[r.group_name??d.group].filter(Boolean),
    date:r.activity_date??d.date,dueDate:r.due_date??d.dueDate,
    evaluationMode:r.evaluation_type||d.evaluationMode||'delivery'};
  }
 }
 return (await all('activities')).find(x=>String(x.id)===String(id));
}

function dueDateObject(value){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
 if(!m)return undefined;
 return {year:Number(m[1]),month:Number(m[2]),day:Number(m[3])};
}

async function patchCourseWorkDueDate(courseId,courseWorkId,dateValue){
 const due=dueDateObject(dateValue);
 if(!due)throw new Error('Fecha inválida: '+dateValue);
 return api('/courses/'+encodeURIComponent(courseId)+'/courseWork/'+encodeURIComponent(courseWorkId)+'?updateMask=dueDate',{
  method:'PATCH',
  body:JSON.stringify({dueDate:due})
 });
}

async function createCourseWork(courseId,a){
 const body={
  title:String(a.name||'Actividad').slice(0,3000),
  description:'Actividad publicada desde App Docente.',
  workType:'ASSIGNMENT',
  state:'PUBLISHED',
  maxPoints:10
 };
 const due=dueDateObject(a.dueDate);
 if(due){
  const dueStamp=Date.UTC(due.year,due.month-1,due.day,23,59,0);
  const today=new Date();
  const todayUtc=Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate(),0,0,0);
  if(dueStamp>todayUtc)body.dueDate=due;
 }
 const work=await api('/courses/'+encodeURIComponent(courseId)+'/courseWork',{
  method:'POST',body:JSON.stringify(body)
 });
 // For backfilled work, Classroom may reject a past due date at creation time.
 // Once created, set the original App Docente date so external importers
 // such as Systelar see the correct evaluation-period date.
 const originalDate=String(a.dueDate||a.date||'').slice(0,10);
 if(originalDate && !body.dueDate){
  try{
   await patchCourseWorkDueDate(courseId,String(work.id),originalDate);
   work.dueDate=dueDateObject(originalDate);
  }catch(e){
   console.warn('No se pudo restaurar la fecha original de Classroom',a.name,originalDate,e);
  }
 }
 return work;
}

async function publishActivity(id){
 const a=await getActivity(id);
 if(!a)throw new Error('No se encontró la actividad.');
 if(low(a.shift)!=='vespertino')throw new Error('Classroom está habilitado solo para Vespertino.');
 const groups=activityGroups(a);
 const targets=groups.filter(g=>config.groups?.[g]);
 if(!targets.length)throw new Error('Primero vincula el grupo con su Classroom.');

 config.published[id]=config.published[id]||{};
 let created=0,already=0;
 for(const group of targets){
  if(config.published[id][group]?.courseWorkId){already++;continue;}
  const courseId=config.groups[group];
  const work=await createCourseWork(courseId,a);
  config.published[id][group]={courseId,courseWorkId:String(work.id),title:work.title||a.name,createdAt:new Date().toISOString()};
  created++;
  await saveConfig();
 }
 await enhanceActivityRows();
 return {created,already};
}

const MONTH_NAMES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function currentMonthKey(){
 const sel=document.getElementById('classroomMonthSelect');
 return sel?.value || new Date().toISOString().slice(0,7);
}

function currentMonthLabel(){
 const sel=document.getElementById('classroomMonthSelect');
 return sel?.selectedOptions?.[0]?.textContent || currentMonthKey();
}

function initMonthSelector(){
 const sel=document.getElementById('classroomMonthSelect');
 if(!sel||sel.options.length)return;
 const now=new Date();
 const schoolYearStart=now.getMonth()>=7?now.getFullYear():now.getFullYear()-1;
 const months=[];
 let y=schoolYearStart,m=7;
 for(let i=0;i<12;i++){
  months.push({key:y+'-'+String(m+1).padStart(2,'0'),label:MONTH_NAMES[m]+' '+y});
  m++; if(m>11){m=0;y++;}
 }
 sel.innerHTML=months.map(x=>'<option value="'+x.key+'">'+x.label+'</option>').join('');
 const todayKey=new Date().toISOString().slice(0,7);
 sel.value=months.some(x=>x.key===todayKey)?todayKey:months[0].key;
 sel.onchange=()=>renderMonthActivities().catch(e=>setStatus(String(e?.message||e),true));
}

function activityMonth(a){
 return String(a.evaluationPeriod||a.date||a.dueDate||'').slice(0,7);
}

function selectedClassroomGroup(){
 return document.querySelector('input[name="classroomTargetGroup"]:checked')?.value||'';
}

function selectedActivityIds(){
 return [...document.querySelectorAll('[data-classroom-activity-check]:checked')].map(x=>x.value);
}

async function renderMonthActivities(){
 const box=document.getElementById('classroomMonthActivities');
 if(!box)return;
 const monthKey=currentMonthKey();
 const activities=(await allExistingEveningActivities()).filter(a=>activityMonth(a)===monthKey);
 const groups=['1C','3A','3B','3C'];
 const current=selectedClassroomGroup()||groups.find(g=>activities.some(a=>activityGroups(a).includes(g)))||'1C';
 box.innerHTML=
  '<h3 style="margin:0">Actividades de '+esc(currentMonthLabel())+'</h3>'+
  '<div class="classroom-group-picker">'+
  groups.map(g=>'<label><input type="radio" name="classroomTargetGroup" value="'+g+'" '+(g===current?'checked':'')+'> '+g+'</label>').join('')+
  '</div><div id="classroomSelectedGroupActivities"></div>';
 box.querySelectorAll('input[name="classroomTargetGroup"]').forEach(r=>r.onchange=()=>renderSelectedGroupActivities(activities));
 renderSelectedGroupActivities(activities);
}

function renderSelectedGroupActivities(activities){
 const group=selectedClassroomGroup();
 const target=document.getElementById('classroomSelectedGroupActivities');
 if(!target)return;
 const list=activities.filter(a=>activityGroups(a).includes(group));
 target.innerHTML='<div class="classroom-month-group"><h3>'+group+' · '+list.length+' actividad(es)</h3><div class="classroom-month-list">'+
 (list.length?list.map(a=>{
   const published=!!config.published?.[a.id]?.[group]?.courseWorkId;
   return '<label class="classroom-month-item" style="cursor:pointer">'+
    '<span style="display:flex;align-items:flex-start;gap:10px"><input type="checkbox" data-classroom-activity-check value="'+esc(a.id)+'">'+
    '<span>'+esc(a.name||'Actividad')+'<br><small>'+esc(a.date||a.dueDate||'Sin fecha')+'</small></span></span>'+
    '<strong>'+(published?'Classroom ✓':'Pendiente')+'</strong></label>';
 }).join(''):'<span class="hint">Sin actividades en este mes.</span>')+
 '</div></div>';
}

async function selectedMonthActivities(){
 const monthKey=currentMonthKey();
 const group=selectedClassroomGroup();
 const ids=new Set(selectedActivityIds());
 const activities=(await allExistingEveningActivities()).filter(a=>activityMonth(a)===monthKey && activityGroups(a).includes(group));
 return ids.size?activities.filter(a=>ids.has(String(a.id))):[];
}


async function allExistingEveningActivities(){
 if(window.ProfeSupabase){
  const rows=await ProfeSupabase.select('activities','select=*&shift=eq.Vespertino&order=activity_date.asc');
  return (rows||[]).map(r=>{
   const d=r.data||{};
   return {...d,id:String(r.id),name:r.title??d.name,shift:r.shift??d.shift,group:r.group_name??d.group,
    groups:d.groups?.length?d.groups:[r.group_name??d.group].filter(Boolean),
    date:r.activity_date??d.date,dueDate:r.due_date??d.dueDate,
    evaluationMode:r.evaluation_type||d.evaluationMode||'delivery'};
  });
 }
 return (await all('activities')).filter(a=>low(a.shift)==='vespertino');
}

async function publishExistingActivities(){
 if(busy){
  setStatus('Classroom todavía está terminando la conexión. Intenta de nuevo en un momento.',true);
  return;
 }
 busy=true;
 const button=document.getElementById('classroomPublishExisting');
 if(button)button.disabled=true;
 try{
  if(!tokenValid()){
   setStatus('Conecta primero Classroom para publicar las actividades existentes.');
   await authorize(true);
   await listCourses();
   renderMappings();
  }
  const group=selectedClassroomGroup();
  const publishable=await selectedMonthActivities();
  if(!group)throw new Error('Selecciona un grupo.');
  if(!publishable.length)throw new Error('Selecciona al menos una actividad de '+group+' para publicar.');
  setStatus('Publicando '+publishable.length+' actividad(es) de '+group+' · '+currentMonthLabel()+'…');
  let created=0,already=0,failed=0,grades=0,gradeWarnings=0;
  const publishErrors=[];
  const gradeWarningActivities=new Set();
  for(const a of publishable){
   try{
    const originalGroups=a.groups;
    a.groups=[group];
    const r=await publishActivity(a.id);
    a.groups=originalGroups;
    created+=r.created;already+=r.already;
    setStatus('Publicando y calificando… '+(created+already)+' actividad(es) procesadas.');
    try{
      const g=await syncActivityGrades(a.id);
      grades+=Number(g.updated||0);
      if(Number(g.missingEmail||0)+Number(g.notFound||0)>0)gradeWarningActivities.add(String(a.id));
    }catch(gradeErr){
      console.warn('Actividad publicada, pero no se pudieron enviar calificaciones '+a.id,gradeErr);
      gradeWarnings++;
    }
   }catch(e){
    if(e?.code==='CLASSROOM_AUTH_EXPIRED'||String(e?.message||e)==='CLASSROOM_AUTH_EXPIRED'){
      setStatus('La sesión de Google venció durante la publicación. Pulsa Conectar Classroom y vuelve a intentarlo; las tareas ya creadas no se duplicarán.',true);
      return;
    }
    console.warn('No se pudo publicar '+a.id,e);
    failed++;
    if(publishErrors.length<3)publishErrors.push(String(e?.message||e||'Error desconocido'));
   }
  }
  gradeWarnings=gradeWarningActivities.size;
  await renderMonthActivities();
  setStatus('Listo: '+created+' publicación(es) nuevas'+
    (already?' · '+already+' ya existían':'')+
    ' · '+grades+' calificaciones enviadas'+
    (gradeWarnings?' · '+gradeWarnings+' aviso(s) de relación de alumnos':'')+
    (failed?' · '+failed+' con error':'')+
    (publishErrors.length?' · Google: '+publishErrors.join(' | '):'')+'.',
    failed>0||gradeWarnings>0);
 }catch(e){
  console.error(e);setStatus(e.message||String(e),true);
 }finally{
  busy=false;if(button)button.disabled=false;
 }
}

async function fetchAllClassroomStudents(courseId){
 let out=[],pageToken='';
 do{
  const qs=new URLSearchParams({pageSize:'100'});
  if(pageToken)qs.set('pageToken',pageToken);
  const d=await api('/courses/'+encodeURIComponent(courseId)+'/students?'+qs.toString());
  out.push(...(d.students||[]));pageToken=d.nextPageToken||'';
 }while(pageToken);
 return out;
}

const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function fetchSubmissionsWithRetry(courseId,courseWorkId){
 let last=[];
 for(let attempt=0;attempt<6;attempt++){
  last=await fetchSubmissions(courseId,courseWorkId);
  if(last.length)return last;
  if(attempt<5)await sleep(1200);
 }
 return last;
}

async function fetchSubmissions(courseId,courseWorkId){
 let out=[],pageToken='';
 do{
  const qs=new URLSearchParams({pageSize:'100'});
  if(pageToken)qs.set('pageToken',pageToken);
  const d=await api('/courses/'+encodeURIComponent(courseId)+'/courseWork/'+encodeURIComponent(courseWorkId)+'/studentSubmissions?'+qs.toString());
  out.push(...(d.studentSubmissions||[]));pageToken=d.nextPageToken||'';
 }while(pageToken);
 return out;
}

async function appStudents(group){
 if(!window.ProfeSupabase)throw new Error('La app no está conectada al servidor.');
 const rows=await ProfeSupabase.select('students',
  'select=id,name,group_name,institutional_email,active&shift=eq.Vespertino&group_name=eq.'+encodeURIComponent(group)+'&active=eq.true&order=list_number.asc');
 return rows||[];
}

async function activityRecords(id){
 if(!window.ProfeSupabase)throw new Error('La app no está conectada al servidor.');
 return await ProfeSupabase.select('activity_records',
  'select=student_id,delivered,score&activity_id=eq.'+encodeURIComponent(id))||[];
}

function gradeFor(a,r){
 if((a.evaluationMode||'delivery')==='numeric')return typeof r?.score==='number'?Math.max(0,Math.min(10,Number(r.score))):0;
 return r?.delivered===true?10:0;
}

async function patchGrade(courseId,courseWorkId,submissionId,grade){
 const base='/courses/'+encodeURIComponent(courseId)+'/courseWork/'+encodeURIComponent(courseWorkId)+'/studentSubmissions/'+encodeURIComponent(submissionId);
 try{
  return await api(base+'?updateMask=draftGrade%2CassignedGrade',{
   method:'PATCH',
   body:JSON.stringify({draftGrade:grade,assignedGrade:grade})
  });
 }catch(e){
  const msg=String(e?.message||e||'');
  if(!/precondition check failed/i.test(msg))throw e;
  // Fallback recommended by Classroom grading model:
  // establish draft grade first, then finalize assigned grade.
  await api(base+'?updateMask=draftGrade',{
   method:'PATCH',
   body:JSON.stringify({draftGrade:grade})
  });
  return api(base+'?updateMask=draftGrade%2CassignedGrade',{
   method:'PATCH',
   body:JSON.stringify({draftGrade:grade,assignedGrade:grade})
  });
 }
}

function normalizedPersonName(value){
 const clean=String(value||'')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase()
  .replace(/[^a-z0-9ñ ]+/g,' ')
  .replace(/\s+/g,' ')
  .trim();
 return clean.split(' ').filter(Boolean).sort().join(' ');
}

function uniqueNameMap(items,getName,getId){
 const groups=new Map();
 for(const item of items){
  const key=normalizedPersonName(getName(item));
  if(!key)continue;
  const arr=groups.get(key)||[];
  arr.push(getId(item));
  groups.set(key,arr);
 }
 const out=new Map();
 for(const [key,arr] of groups)if(arr.length===1)out.set(key,String(arr[0]));
 return out;
}

async function replaceBrokenPublication(a,group,oldLink){
 const courseId=oldLink?.courseId||config.groups?.[group];
 if(!courseId)throw new Error('No hay Classroom vinculado para '+group+'.');
 // Best effort: remove old coursework only if this OAuth project owns it.
 if(oldLink?.courseWorkId){
  try{
   await api('/courses/'+encodeURIComponent(courseId)+'/courseWork/'+encodeURIComponent(oldLink.courseWorkId),{
    method:'DELETE'
   });
  }catch(e){
   console.warn('No se pudo borrar la publicación dañada; se continuará con una nueva.',group,a.name,e);
  }
 }
 const work=await createCourseWork(courseId,a);
 config.published[a.id]=config.published[a.id]||{};
 config.published[a.id][group]={
  courseId,
  courseWorkId:String(work.id),
  title:work.title||a.name,
  createdAt:new Date().toISOString(),
  repairedAutomatically:true,
  replacedBrokenPublication:true
 };
 await saveConfig();
 return config.published[a.id][group];
}

async function ensureActivityPublications(a){
 if(low(a.shift)!=='vespertino')return {created:0};
 const groups=activityGroups(a);
 config.published[a.id]=config.published[a.id]||{};
 let created=0;
 for(const group of groups){
  if(!config.groups?.[group])continue;
  if(config.published[a.id][group]?.courseWorkId)continue;
  const courseId=config.groups[group];
  const work=await createCourseWork(courseId,a);
  config.published[a.id][group]={
   courseId,
   courseWorkId:String(work.id),
   title:work.title||a.name,
   createdAt:new Date().toISOString(),
   repairedAutomatically:true
  };
  created++;
  await saveConfig();
 }
 return {created};
}

async function syncActivityGrades(id,onlyGroup=''){
 const a=await getActivity(id);
 if(!a)throw new Error('No se encontró la actividad.');
 if(low(a.shift)!=='vespertino')throw new Error('La sincronización con Classroom es solo para Vespertino.');

 await ensureActivityPublications(a);

 const records=await activityRecords(id);
 const byStudent=new Map(records.map(r=>[String(r.student_id),r]));
 let totalUpdated=0,totalMissingEmail=0,totalNotFound=0,totalGradeErrors=0;
 const gradeErrors=[];

 const targetGroups=activityGroups(a).filter(g=>config.groups?.[g] && (!onlyGroup||g===onlyGroup));

 for(const group of targetGroups){
  let repairedGroup=false;

  for(let pass=0;pass<2;pass++){
   const link=config.published?.[id]?.[group];
   if(!link?.courseWorkId){
    await ensureActivityPublications(a);
   }
   const current=config.published?.[id]?.[group];
   if(!current?.courseWorkId){
    totalGradeErrors++;
    gradeErrors.push(group+' · No se pudo crear o localizar la publicación.');
    break;
   }

   try{
    const [local,roster,subs]=await Promise.all([
     appStudents(group),
     fetchAllClassroomStudents(current.courseId),
     fetchSubmissionsWithRetry(current.courseId,current.courseWorkId)
    ]);

    const classUserByEmail=new Map();
    for(const st of roster){
     const email=low(st.profile?.emailAddress);
     if(email)classUserByEmail.set(email,String(st.userId));
    }
    const classUserByUniqueName=uniqueNameMap(
     roster,
     st=>st.profile?.name?.fullName||'',
     st=>st.userId
    );
    const submissionByUser=new Map(subs.map(x=>[String(x.userId),x]));

    for(const st of local){
     const email=low(st.institutional_email);
     let userId=email?classUserByEmail.get(email):'';
     if(!userId)userId=classUserByUniqueName.get(normalizedPersonName(st.name))||'';

     if(!userId){
      if(!email)totalMissingEmail++;
      totalNotFound++;
      continue;
     }

     const sub=submissionByUser.get(userId);
     if(!sub){
      totalNotFound++;
      continue;
     }

     const grade=gradeFor(a,byStudent.get(String(st.id)));
     try{
      await patchGrade(current.courseId,current.courseWorkId,String(sub.id),grade);
      totalUpdated++;
     }catch(e){
      if(e?.code==='CLASSROOM_AUTH_EXPIRED'||String(e?.message||e)==='CLASSROOM_AUTH_EXPIRED')throw e;
      const msg=String(e?.message||e||'');
      if(/precondition check failed/i.test(msg) && !repairedGroup){
       throw Object.assign(new Error('BROKEN_COURSEWORK_PRECONDITION'),{code:'BROKEN_COURSEWORK_PRECONDITION'});
      }
      totalGradeErrors++;
      if(gradeErrors.length<10)gradeErrors.push(group+' · '+st.name+' · '+msg);
     }
    }
    break;
   }catch(e){
    if(e?.code==='CLASSROOM_AUTH_EXPIRED'||String(e?.message||e)==='CLASSROOM_AUTH_EXPIRED')throw e;
    const msg=String(e?.message||e||'');
    if((e?.code==='BROKEN_COURSEWORK_PRECONDITION'||/precondition check failed/i.test(msg)) && !repairedGroup){
     repairedGroup=true;
     const oldLink=config.published?.[id]?.[group];
     await replaceBrokenPublication(a,group,oldLink);
     await sleep(1200);
     continue;
    }
    totalGradeErrors++;
    if(gradeErrors.length<10)gradeErrors.push(group+' · '+msg);
    break;
   }
  }
 }

 return {
  updated:totalUpdated,
  missingEmail:totalMissingEmail,
  notFound:totalNotFound,
  gradeErrors:totalGradeErrors,
  gradeErrorDetails:gradeErrors
 };
}

async function fixSystelarDates(){
 if(busy){
  setStatus('Classroom está terminando otra operación. Intenta de nuevo cuando termine.',true);
  return;
 }
 busy=true;
 const button=document.getElementById('classroomFixSystelarDates');
 if(button)button.disabled=true;
 try{
  if(!tokenValid()){
   setStatus('Abriendo autorización de Google…');
   await authorize(true);
   await listCourses();
   renderMappings();
  }
  const group=selectedClassroomGroup();
  const activities=await selectedMonthActivities();
  if(!group)throw new Error('Selecciona un grupo.');
  if(!activities.length)throw new Error('Selecciona al menos una actividad de '+group+' para corregir fechas.');
  let fixed=0,failed=0;
  const details=[];
  for(const a of activities){
   const originalDate=String(a.dueDate||a.date||'').slice(0,10);
   if(!originalDate)continue;
   for(const group of activityGroups(a).filter(g=>g===selectedClassroomGroup())){
    const link=config.published?.[a.id]?.[group];
    if(!link?.courseId||!link?.courseWorkId)continue;
    setStatus('Corrigiendo fecha para Systelar: '+group+' · '+String(a.name||'Actividad')+' → '+originalDate);
    try{
     await patchCourseWorkDueDate(link.courseId,link.courseWorkId,originalDate);
     fixed++;
    }catch(e){
     if(e?.code==='CLASSROOM_AUTH_EXPIRED'||String(e?.message||e)==='CLASSROOM_AUTH_EXPIRED')throw e;
     failed++;
     if(details.length<8)details.push(group+' · '+a.name+' · '+String(e?.message||e));
    }
   }
  }
  setStatus('Fechas para Systelar corregidas: '+fixed+' publicaciones'+
    (failed?' · '+failed+' con error':'')+
    (details.length?' · '+details.join(' | '):'')+'.',
    failed>0);
 }catch(e){
  setStatus(e?.code==='CLASSROOM_AUTH_EXPIRED'
   ?'La sesión de Google venció. Conecta Classroom y vuelve a pulsar Corregir fechas para Systelar.'
   :'No se pudieron corregir las fechas: '+String(e?.message||e),true);
 }finally{
  busy=false;if(button)button.disabled=false;
 }
}

async function verifyDecember(){
 if(busy)return;
 busy=true;
 const b=document.getElementById('classroomVerifyDecember');
 b.disabled=true;
 const report=document.getElementById('classroomVerification');
 report.textContent='';
 const add=(msg)=>{const p=document.createElement('p');p.textContent=msg;report.appendChild(p);};
 try{
  if(!tokenValid())await authorize(true);
  const group=selectedClassroomGroup();
  const acts=await selectedMonthActivities();
  if(!group)throw new Error('Selecciona un grupo.');
  if(!acts.length)throw new Error('Selecciona al menos una actividad de '+group+' para verificar.');
  let checked=0,issues=0;
  for(const a of acts){
   const records=await activityRecords(a.id);
   const byStudent=new Map(records.map(r=>[String(r.student_id),r]));
   for(const group of activityGroups(a).filter(g=>config.groups?.[g] && g===selectedClassroomGroup())){
    const label=group+' · '+a.name;
    let link=config.published?.[a.id]?.[group];
    setStatus('Verificando sin modificar: '+label);
    if(!link?.courseWorkId){
      try{
        await ensureActivityPublications(a);
        const repaired=config.published?.[a.id]?.[group];
        if(repaired?.courseWorkId){
          link=repaired;
          add(label+' — Publicación faltante reparada automáticamente.');
        }else{
          issues++;add(label+' — No se pudo crear la publicación faltante.');
          continue;
        }
      }catch(e){
        issues++;add(label+' — Error al reparar publicación: '+String(e?.message||e));
        continue;
      }
    }
    try{
     const [local,roster,subs]=await Promise.all([appStudents(group),fetchAllClassroomStudents(link.courseId),fetchSubmissions(link.courseId,link.courseWorkId)]);
     const emails=new Map(roster.filter(x=>x.profile?.emailAddress).map(x=>[low(x.profile.emailAddress),String(x.userId)]));
     const names=uniqueNameMap(roster,x=>x.profile?.name?.fullName||'',x=>x.userId);
     const submissions=new Map(subs.map(x=>[String(x.userId),x]));
     let missing=0,different=0,unmatched=0;
     for(const st of local){
      const uid=emails.get(low(st.institutional_email))||names.get(normalizedPersonName(st.name));
      const sub=submissions.get(uid);
      if(!sub){unmatched++;continue;}
      if(sub.assignedGrade==null)missing++;
      else if(sub.assignedGrade!==gradeFor(a,byStudent.get(String(st.id))))different++;
     }
     checked++;
     if(missing||different||unmatched){issues++;add(label+' — Sin calificación: '+missing+'; distinta a la app: '+different+'; sin relación: '+unmatched+'.');}
    }catch(e){if(e.code==='CLASSROOM_AUTH_EXPIRED')throw e;issues++;add(label+' — Google: '+e.message);}
   }
  }
  await renderMonthActivities();
  setStatus('Verificación terminada: '+checked+' tareas consultadas; '+issues+' incidencias. La verificación no modifica calificaciones, pero puede reparar publicaciones faltantes o dañadas.',issues>0);
  if(!issues)add('No se encontraron diferencias en las tareas consultadas.');
 }catch(e){setStatus('Verificación incompleta: '+e.message,true);}
 finally{busy=false;b.disabled=false;}
}

async function gradeDecemberActivities(){
 if(busy){
  setStatus('Classroom está terminando otra operación. Vuelve a tocar Calificar diciembre cuando termine.',true);
  return;
 }
 busy=true;
 const button=document.getElementById('classroomGradeDecember');
 if(button)button.disabled=true;
 try{
  if(!tokenValid()){
   setStatus('Abriendo autorización de Google…');
   await authorize(true);
   await listCourses();
   renderMappings();
  }
  const group=selectedClassroomGroup();
  const december=await selectedMonthActivities();
  if(!group)throw new Error('Selecciona un grupo.');
  if(!december.length)throw new Error('Selecciona al menos una actividad de '+group+' para calificar.');
  let updated=0,warnings=0,failed=0;
  const errors=[];
  const warningKeys=new Set();
  for(let i=0;i<december.length;i++){
   const a=december[i];
   setStatus('Calificando '+currentMonthLabel()+'… '+(i+1)+' de '+december.length+' · '+String(a.name||'Actividad'));
   try{
    const r=await syncActivityGrades(a.id,group);
    updated+=Number(r.updated||0);
    if(Number(r.missingEmail||0)+Number(r.notFound||0)>0)warningKeys.add(String(a.id));
    if(Number(r.gradeErrors||0)>0){
      failed+=Number(r.gradeErrors||0);
      for(const d of (r.gradeErrorDetails||[])){
        if(errors.length<8)errors.push(String(a.name)+' · '+d);
      }
    }
   }catch(e){
    if(e?.code==='CLASSROOM_AUTH_EXPIRED'||String(e?.message||e)==='CLASSROOM_AUTH_EXPIRED'){
      warnings=warningKeys.size;
      setStatus('Se enviaron '+updated+' calificaciones antes de que venciera la sesión de Google. Pulsa Conectar Classroom y luego Calificar diciembre para continuar. No se duplican las calificaciones ya enviadas.',true);
      return;
    }
    failed++;
    if(errors.length<8)errors.push(String(a.name)+' ('+activityGroups(a).join(', ')+'): '+String(e?.message||e));
    console.warn('No se pudo calificar '+a.id,e);
   }
  }
  warnings=warningKeys.size;
  await renderMonthActivities();
  setStatus('Calificación terminada: '+updated+' calificaciones enviadas'+
    (warnings?' · '+warnings+' actividad(es) con alumnos sin relación automática':'')+
    (failed?' · '+failed+' actividad(es) con error':'')+
    (errors.length?' · Google: '+errors.join(' | '):'')+'.',
    failed>0||warnings>0);
 }catch(e){
  console.error(e);setStatus(e.message||String(e),true);
 }finally{
  busy=false;if(button)button.disabled=false;
 }
}

async function runPublish(id,button){
 if(busy)return;busy=true;button.disabled=true;
 try{
  setStatus('Publicando actividad en Classroom…');
  const r=await publishActivity(id);
  setStatus('Classroom: '+r.created+' publicación(es) creada(s)'+(r.already?' · '+r.already+' ya existían':'')+'.');
 }catch(e){console.error(e);setStatus(e.message||String(e),true);}
 finally{busy=false;button.disabled=false;}
}

async function runSync(id,button){
 if(busy)return;busy=true;button.disabled=true;
 try{
  setStatus('Enviando calificaciones 10/0 a Classroom…');
  const r=await syncActivityGrades(id);
  setStatus('Classroom actualizado: '+r.updated+' calificaciones.'+
   (r.missingEmail?' '+r.missingEmail+' alumno(s) se relacionaron sin correo cuando fue posible.':'')+
   (r.notFound?' '+r.notFound+' alumno(s) no se pudieron relacionar con Classroom.':''),
   !!(r.missingEmail||r.notFound));
 }catch(e){console.error(e);setStatus(e.message||String(e),true);}
 finally{busy=false;button.disabled=false;}
}

async function enhanceActivityRows(){
 insertPanel();
 const list=document.getElementById('activitiesList');if(!list)return;
 const rows=[...list.querySelectorAll('[data-activity-id]')];
 for(const row of rows){
  if(row.querySelector('[data-classroom-publish]'))continue;
  const id=row.dataset.activityId;
  let a;try{a=await getActivity(id);}catch(_){continue;}
  if(!a||low(a.shift)!=='vespertino')continue;
  const actions=row.querySelector('.rowactions')||row;
  const publishedGroups=Object.keys(config.published?.[id]||{});
  const pub=document.createElement('button');
  pub.type='button';pub.className='secondary';pub.dataset.classroomPublish=id;
  pub.textContent=publishedGroups.length?'Classroom ✓':'Publicar en Classroom';
  pub.onclick=()=>runPublish(id,pub);
  actions.prepend(pub);
  if(publishedGroups.length){
   const sync=document.createElement('button');
   sync.type='button';sync.className='primary';sync.dataset.classroomSync=id;
   sync.textContent='Sincronizar 10/0';
   sync.onclick=()=>runSync(id,sync);
   actions.prepend(sync);
  }
 }
}

function wrapRenderActivities(){
 const original=window.renderActivities;
 if(typeof original!=='function'||original.__classroomWrapped)return;
 const wrapped=async function(){
  const out=await original.apply(this,arguments);
  await enhanceActivityRows();
  return out;
 };
 wrapped.__classroomWrapped=true;
 window.renderActivities=wrapped;
}

async function boot(){
 await loadRemote();
 insertPanel();
 setStatus('Classroom listo. Esta versión publica solo diciembre y muestra el error exacto de Google si algo falla.');
 wrapRenderActivities();
 setTimeout(enhanceActivityRows,500);
}

window.addEventListener('load',()=>boot().catch(e=>console.warn('Classroom boot',e)));
if(document.readyState==='complete')boot().catch(e=>console.warn('Classroom boot',e));

})();
