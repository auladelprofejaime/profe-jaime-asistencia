function enforceCombinedRankingLayout(){
 const main=document.querySelector('#teacherRankingCard'),old=document.querySelector('#teacherCategoryLeadersCard');
 if(!main)return;
 main.classList.add('merit-ranking-combined');
 if(old){
  old.classList.remove('card');
  old.classList.add('merit-category-section');
  let divider=old.querySelector('.category-divider');if(!divider){divider=document.createElement('div');divider.className='category-divider';old.prepend(divider)}
  main.appendChild(old);
 }
 if(!document.querySelector('#meritRankingCombinedStyle')){
  const s=document.createElement('style');s.id='meritRankingCombinedStyle';s.textContent='.merit-ranking-combined{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);align-items:stretch;overflow:hidden;border:2px solid #d4aa32!important}.merit-ranking-combined>div.section:first-child,.merit-ranking-combined>p.badge,.merit-ranking-combined>#teacherRankingTable,.merit-ranking-combined>#teacherRankingStatus{margin-left:22px;margin-right:22px}.merit-ranking-combined{background:linear-gradient(180deg,#fff8d8 0,#fffdf7 54%,#fff 100%)}.merit-ranking-combined>div.section:first-child{margin-top:22px;padding:18px;border-radius:18px;background:linear-gradient(135deg,#0b2b54,#174d82);color:#fff}.merit-ranking-combined>div.section:first-child h2,.merit-ranking-combined>div.section:first-child .muted{color:#fff}.merit-ranking-combined>div.section:first-child .secondary{background:#f4d36d;color:#102a4d;border-color:#d9ae32}.merit-category-section{margin:0!important;padding:22px!important;border:0!important;border-left:3px solid #d4aa32!important;border-radius:0!important;box-shadow:none!important;background:#fffdf7}.merit-main-award #teacherRankingTable,.merit-main-award #teacherRankingTable *{color:#122a4a!important}.merit-category-section h2{font-size:1.25rem}.category-divider{height:3px;background:linear-gradient(90deg,#d4a923,#f3dc8b,#d4a923);border-radius:3px;margin-bottom:16px}.teacher-move-toggle{margin-top:6px;padding:7px 10px;border-radius:10px;background:#f4e8bd;color:#122a4a;font-size:.78rem}.teacher-move-detail td{background:#fffdf7!important}.teacher-move-box{padding:8px 0}.teacher-move-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:7px;margin-bottom:8px}.teacher-move-summary>div{padding:8px 10px;border-radius:10px;background:#f7f2e5;display:flex;flex-direction:column;gap:2px}.teacher-move-summary span{font-size:.7rem;color:#6d655d;font-weight:800}.teacher-move-list{display:flex;flex-direction:column;gap:6px}.teacher-move-item{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid #ead9a6;border-radius:10px;background:#fff}.teacher-move-item small{display:block;font-weight:500;color:#777;margin-top:2px}.teacher-move-item.positive strong{color:#177245}.teacher-move-item.negative strong{color:#a31119}.teacher-move-item.bonus strong{color:#8a6800}.teacher-grade-ranking{margin:14px 0 20px}.teacher-grade-ranking h3{margin:0 0 8px;padding:8px 10px;border-radius:10px;background:#f4d36d;color:#122a4a;text-align:center}';document.head.appendChild(s);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',enforceCombinedRankingLayout);else enforceCombinedRankingLayout();
setTimeout(enforceCombinedRankingLayout,300);

const MERIT_APP_VERSION='143';
const EXTRAORDINARY_LABELS=['Limpieza voluntaria de espacios comunes.','Acción ejemplar de solidaridad e inclusión.','Representación destacada de la institución.'];
const EXTRAORDINARY_MARKER='Justificación:';
function normalizeExtraordinaryText(text){
 return String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
function validExtraordinaryNote(text,label=''){
 const normalized=normalizeExtraordinaryText(text),words=normalized.split(/\s+/);
 return normalized.length>=15&&words.length>=3&&new Set(words).size>=3&&![label,...EXTRAORDINARY_LABELS].some(x=>normalizeExtraordinaryText(x)===normalized);
}
function validExtraordinaryReason(reason){
 const value=String(reason||''),idx=value.indexOf(EXTRAORDINARY_MARKER);
 return idx>=0&&validExtraordinaryNote(value.slice(idx+EXTRAORDINARY_MARKER.length),value.slice(0,idx));
}
function addExtraordinaryJustification(reason,note){
 const base=String(reason||'').split(EXTRAORDINARY_MARKER)[0].trim();
 return (base?base+' ':'')+EXTRAORDINARY_MARKER+' '+note.trim();
}

let meritUpdateChecking=false,meritUpdatePending='',meritUpdateReloading=false,meritWorkerRegistration=null;
function meritCaptureInProgress(){
 return document.querySelector('dialog[open]')!==null||$('#activateBtn')?.disabled===true||$('#saveNewPin')?.disabled===true||$('#reviewBtn')?.disabled===true||$('#sendConfirm')?.disabled===true||
  !!$('#reason')?.value.trim()||!!$('#activationCode')?.value||!!$('#staffCode')?.value||
  Array.from(document.querySelectorAll('#pointButtons button.active')).some(b=>b.dataset.points!=='')||!!$('#specialPointsAmount')?.value.trim()||!!$('#specialPointsReason')?.value.trim()||!!$('#criteria input:checked');
}
function applyMeritUpdate(fromReview=false){
 if(!meritUpdatePending||meritUpdateReloading||!navigator.onLine||document.visibilityState==='hidden'||(!fromReview&&meritCaptureInProgress()))return false;
 try{
  if(sessionStorage.getItem('meritAutoReloadTarget')===meritUpdatePending)return false;
  if(fromReview)sessionStorage.setItem('meritUpdateCaptureDraft',JSON.stringify({staffCode:staff?.staff_code,grade,group,points,reason:$('#reason').value,criteria:selectedCriteria(),savedAt:Date.now()}));
  sessionStorage.setItem('meritAutoReloadTarget',meritUpdatePending);
 }catch(_){return false;}
 meritUpdateReloading=true;location.reload();return true;
}
async function checkMeritUpdate({fromReview=false}={}){
 if(meritUpdateChecking||!navigator.onLine||document.visibilityState==='hidden')return;
 meritUpdateChecking=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const r=await fetch('version.json?ts='+Date.now(),{cache:'no-store',signal:controller.signal});if(!r.ok)return;
  const v=await r.json(),remote=String(v.version||'');
  if(remote&&remote!==MERIT_APP_VERSION){
   // Validate that the deployed page references the new bundle before reloading.
   const page=await fetch('index.html?update='+encodeURIComponent(remote),{cache:'no-store',signal:controller.signal});
   if(!page.ok||!(await page.text()).includes('app.js?v='+remote))return;
   meritUpdatePending=remote;
   return applyMeritUpdate(fromReview);
  }else{meritUpdatePending='';try{sessionStorage.removeItem('meritAutoReloadTarget')}catch(_){}}
  if(meritWorkerRegistration)meritWorkerRegistration.update().catch(()=>{});
 }catch(_){}finally{clearTimeout(timer);meritUpdateChecking=false;}
}
function restoreMeritUpdateDraft(){
 try{
  const raw=sessionStorage.getItem('meritUpdateCaptureDraft');if(!raw||!staff)return;
  const d=JSON.parse(raw);sessionStorage.removeItem('meritUpdateCaptureDraft');
  if(String(d.staffCode)!==String(staff.staff_code)||Date.now()-d.savedAt>1800000)return;
  if(d.grade)$('#gradeButtons button[data-grade="'+Number(d.grade)+'"]')?.click();
  const b=$$('#groupButtons button').find(x=>x.textContent===String(d.group));if(b)b.click();
  $('#pointButtons button[data-points="'+(d.points===null?'':Number(d.points))+'"]')?.click();
  $('#reason').value=String(d.reason||'');
  Array.from(document.querySelectorAll('#criteria input')).forEach(x=>x.checked=Array.isArray(d.criteria)&&d.criteria.includes(x.value));
  captureNotice('App actualizada. Conservamos tu selección; pulsa REVISAR Y REGISTRAR para confirmarla.');
 }catch(_){try{sessionStorage.removeItem('meritUpdateCaptureDraft')}catch(__){}}
}

const SUPABASE_URL="https://xqeyyjakmeiaahecfdmc.supabase.co";
const SUPABASE_KEY="sb_publishable_GY2NGAigumnZw3rIJKU7LA_a2qigAEA";
const TOKEN_KEY='meritInstallationTokenV1';
const STAFF_CACHE_KEY='meritStaffCacheV16';
const SETUP_CACHE_KEY='meritMustChangePinV16';
const QUEUE_KEY='meritOfflineQueueV16';
const NOTIFICATION_SKIP_KEY='meritNotificationsSkippedV1';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const rememberedToken=localStorage.getItem(TOKEN_KEY)||'';
const sessionToken=sessionStorage.getItem(TOKEN_KEY)||'';
let token=rememberedToken||sessionToken||'';
let rememberSession=!!rememberedToken;
let staff=null,accessState=null,grade=null,group=null,points=null,syncing=false;
let specialPointsAccess={enabled:false,mode:'normal',min_points:-50,max_points:50};
function needsProfileSetup(){return !!(staff?.is_placeholder && staff?.confirmed===true && accessState?.formal_activation_pending!==true)}

function sessionStore(){return rememberSession?localStorage:sessionStorage}
function saveSessionToken(v){
  localStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(TOKEN_KEY);
  sessionStore().setItem(TOKEN_KEY,v);
}
function clearSessionToken(){
  localStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(TOKEN_KEY);
}

async function rpc(name,args={}){
 const controller=new AbortController();
 let timer;
 try{
  return await Promise.race([(async()=>{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`,{
   method:'POST',
   cache:'no-store',
   signal:controller.signal,
   headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`,'Content-Type':'application/json'},
   body:JSON.stringify(args)
  });
  const text=await r.text();let d=null;try{d=text?JSON.parse(text):null}catch{d=text}
  if(!r.ok)throw new Error(d?.message||d?.error||text||`HTTP ${r.status}`);
  return d;
  })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('La conexión tardó demasiado.'))},8000)})]);
 }catch(e){
  if(e?.name==='AbortError')throw new Error('La conexión tardó demasiado.');

  throw e;
 }finally{clearTimeout(timer)}
}

function roleLabel(r){return ({docente:'Docente',direccion:'Dirección',subdireccion:'Subdirección',prefectura:'Prefectura',otro:'Personal autorizado'})[r]||r||''}
function cacheSession(mustChange=false){
 const store=sessionStore();
 localStorage.removeItem(STAFF_CACHE_KEY);sessionStorage.removeItem(STAFF_CACHE_KEY);
 localStorage.removeItem(SETUP_CACHE_KEY);sessionStorage.removeItem(SETUP_CACHE_KEY);
 if(staff)store.setItem(STAFF_CACHE_KEY,JSON.stringify(staff));
 store.setItem(SETUP_CACHE_KEY,mustChange?'1':'0');
}
function readCachedStaff(){try{return JSON.parse(localStorage.getItem(STAFF_CACHE_KEY)||sessionStorage.getItem(STAFF_CACHE_KEY)||'null')}catch{return null}}
function cachedMustChange(){return (localStorage.getItem(SETUP_CACHE_KEY)||sessionStorage.getItem(SETUP_CACHE_KEY))==='1'}
function getQueue(){try{const q=JSON.parse(localStorage.getItem(QUEUE_KEY)||'[]');return Array.isArray(q)?q:[]}catch{return []}}
function saveQueue(q){localStorage.setItem(QUEUE_KEY,JSON.stringify(q));updateOfflineUI()}
function eventId(){return crypto?.randomUUID?.()||('evt-'+Date.now()+'-'+Math.random().toString(16).slice(2))}
function friendlyReason(d){
 const map={
  daily_positive_limit:`Ya alcanzaste el límite positivo para este grupo. Te quedan ${d?.remaining??0} puntos.`,
  daily_negative_limit:`Ya alcanzaste el límite negativo para este grupo. Te quedan ${d?.remaining??0} puntos.`,
  no_open_period:'No existe un periodo abierto para la fecha en que se capturó.',
  unauthorized:'Este dispositivo ya no está autorizado.',
  staff_inactive:'Este acceso está inactivo.',
  trial_expired:'Este ID de prueba ya venció.',
  trial_not_open:'Este acceso de prueba solo está habilitado durante el Consejo Técnico del 25 de septiembre.',
  pin_change_required:'Antes de continuar, cambia tu NIP.',
  period_not_authorized:'No estás marcado como participante en este periodo.',
  period_capture_closed:'El periodo ya cerró para nuevas capturas. Los registros nuevos corresponden al siguiente periodo.',
  school_recess:'Mérito está en pausa por receso escolar. La captura se reanuda al regresar a clases.',
  not_confirmed:'Tu participación todavía no ha sido confirmada para un periodo oficial.',
  trial_not_started:'El acceso del Comité inicia el lunes 21 de septiembre a las 6:00 a. m.',
  trial_day_only:'Los folios de prueba no confirmados solo pueden registrar durante el Consejo Técnico del 25 de septiembre.',
  invalid_capture_time:'El registro pendiente es demasiado antiguo para sincronizarse automáticamente.',
  duplicate_event_conflict:'No fue posible validar el identificador del registro.',
  invalid_special_points:'Los puntos libres deben ser un número entero entre −50 y +50, distinto de cero.',
  special_points_not_allowed:'Esta cuenta no tiene habilitado el modo especial de puntos.',
  extraordinary_note_required:'Los reconocimientos de +15 puntos requieren una justificación concreta. Describe qué hizo el grupo, no solo el nombre del criterio.',
  benefit_required:'Antes de registrar puntos o reconocimientos, debes registrar tu beneficio del mes.'
 };
 return map[d?.reason]||d?.reason||'No se pudo guardar.';
}
function transientConnectionError(e){return /conexión|internet|tardó|Failed to fetch|Network/i.test(e?.message||String(e||''))}
function updateOfflineUI(){
 const title=$('#offlineTitle'),detail=$('#offlineDetail'),retry=$('#offlineRetry');
 if(!title||!detail)return;
 const q=getQueue(),withError=q.filter(x=>x.error).length;
 if(!navigator.onLine){
  title.textContent='Sin internet · modo offline';
  detail.textContent=q.length?`${q.length} pendiente${q.length===1?'':'s'} de sincronizar`:'Los registros se guardarán en este dispositivo';
 }else if(syncing){
  title.textContent='Sincronizando…';
  detail.textContent=`${q.length} pendiente${q.length===1?'':'s'}`;
 }else if(q.length){
  title.textContent=withError?'Hay registros que requieren revisión':'Con internet · pendientes por enviar';
  detail.textContent=`${q.length} pendiente${q.length===1?'':'s'}${withError?` · ${withError} con aviso`:''}`;
 }else{
  title.textContent='Con internet · todo sincronizado';
  detail.textContent='0 pendientes';
 }
 if(retry)retry.disabled=!navigator.onLine||syncing||!q.length;
}

async function syncPending(){
 if(syncing||!navigator.onLine||!token)return;
 let q=getQueue();
 if(!q.length){updateOfflineUI();return}
 syncing=true;updateOfflineUI();
 const remaining=[];
 for(const item of q){
  try{
   const d=await rpc('merit_register_movement',{
    p_token:token,
    p_group_code:item.group,
    p_points:item.points,
    p_reason:item.reason,
    p_criteria:item.criteria,
    p_client_event_id:item.eventId,
    p_captured_at:item.capturedAt
   });
   if(!d?.ok){
    item.error=friendlyReason(d);
    remaining.push(item);
    if(['unauthorized','staff_inactive','trial_expired','pin_change_required'].includes(d?.reason)){
     // Preserve all later pending movements; never discard records after an access error.
     remaining.push(...q.slice(q.indexOf(item)+1));
     break;
    }
   }
  }catch(e){
   item.error=e.message||String(e);
   remaining.push(item);
   const rest=q.slice(q.indexOf(item)+1);
   remaining.push(...rest);
   break;
  }
 }
 q=remaining;
 saveQueue(q);
 syncing=false;updateOfflineUI();
}

function queueMovement(item){
 const q=getQueue();
 q.push(item);
 saveQueue(q);
}

async function checkDevice(){
 if(!token)return showActivation();
 const cached=readCachedStaff();
 // Datos móviles pueden indicar "en línea" mientras el servidor todavía responde lento.
 // Abre la sesión ya verificada y vuelve a validarla sin bloquear la pantalla inicial.
 if(cached){staff=cached;showCapture();updateOfflineUI()}
 try{
  const d=await rpc('merit_device_info',{p_token:token});
  if(!d?.ok){
   const invite=['trial_expired','not_confirmed','unauthorized'].includes(d?.reason);
   if(d?.reason!=='unauthorized'&&d?.reason!=='staff_inactive'){if(cached){staff=cached;showCapture()}return;}
   clearSessionToken();token='';
   localStorage.removeItem(STAFF_CACHE_KEY);sessionStorage.removeItem(STAFF_CACHE_KEY);
   localStorage.removeItem(SETUP_CACHE_KEY);sessionStorage.removeItem(SETUP_CACHE_KEY);
   return showActivation(invite);
  }
  staff=d.staff;accessState=d.access||null;cacheSession(!!d.must_change_pin);
  await loadSpecialPointsAccess();
  logMeritAccess('app_open',staff?.staff_code||'');
  if(needsProfileSetup()){
    $('#activation').classList.add('hidden');
    $('#capture').classList.add('hidden');
    openPinDialog(true);
    window.__meritStartupComplete=true;
    return;
  }
  if(!cached)showCapture();
  else{
   configureMeritPoints();
   $('#staffName').textContent=staff?.display_name||('ID '+(staff?.staff_code||''));
   $('#staffRole').textContent=staff?.subject_area||roleLabel(staff?.role_type);$('#staffIdVisible').textContent='ID: '+(staff?.staff_code||'—');
   updateOfflineUI();checkSystemReady();syncPending();
  }
  if(d.must_change_pin && !(staff?.is_placeholder&&!staff?.confirmed))setTimeout(()=>openPinDialog(false),80);
  syncPending();
 }catch(e){
  if(cached){staff=cached;showCapture();updateOfflineUI()}
  else {showActivation(); const status=$('#activationStatus');if(status)status.textContent='No se pudo contactar el servidor. Intenta nuevamente; tus credenciales no han sido modificadas.';}
 }
}

async function loadTeacherNotice(){
 const card=$('#monthCloseNotice');if(!card)return;
 try{
  const d=await rpc('merit_teacher_notice',{});
  if(!d?.ok){card.classList.add('hidden');return;}
  card.classList.toggle('hidden',!d.active);
  const h=card.querySelector('h2'),ps=card.querySelectorAll('p');
  if(h)h.textContent=d.title||'Aviso';
  if(ps[0])ps[0].textContent=d.message||'';
 }catch(_){}
}

function mustCompleteFormalSetup(){return !!(needsProfileSetup() || (cachedMustChange() && !(staff?.is_placeholder && !staff?.confirmed)))}
function isInstalledMeritApp(){
 return window.matchMedia?.('(display-mode: standalone)')?.matches===true || window.navigator.standalone===true;
}
function meritInstallPlatform(){
 const ua=navigator.userAgent||'';
 if(/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))return 'ios';
 if(/Android/i.test(ua))return 'android';
 return 'other';
}
function meritVisitorId(){
 let id=localStorage.getItem('meritVisitorIdV1')||'';
 if(!id){id=(crypto?.randomUUID?.()||('visitor-'+Date.now()+'-'+Math.random().toString(16).slice(2)));localStorage.setItem('meritVisitorIdV1',id)}
 return id;
}
async function logMeritAccess(eventType,staffCode=''){
 try{
  if(!navigator.onLine)return;
  const key='meritAccessLogged:'+eventType+':'+(staffCode||'anon');
  if(sessionStorage.getItem(key)==='1')return;
  const d=await rpc('merit_log_access_event',{
   p_visitor_id:meritVisitorId(),
   p_event_type:eventType,
   p_platform:meritInstallPlatform(),
   p_installed:isInstalledMeritApp(),
   p_staff_code:/^\d{6}$/.test(String(staffCode||''))?String(staffCode):null
  });
  if(d?.ok)sessionStorage.setItem(key,'1');
 }catch(_){}
}
function configureAccessLanding(){
 const installed=isInstalledMeritApp();
 $('#browserInstallGate')?.classList.toggle('hidden',installed);
 $('#installedAccessGate')?.classList.toggle('hidden',!installed);
 if(!installed){
  const p=meritInstallPlatform();
  $('#iosInstallGuide')?.classList.toggle('hidden',p!=='ios');
  $('#androidInstallGuide')?.classList.toggle('hidden',p!=='android');
  $('#genericInstallGuide')?.classList.toggle('hidden',p!=='other');
  return;
 }
 const reg=$('#selfRegisterPanel'),login=$('#existingLoginPanel'),success=$('#registrationSuccess');
 if(reg&&login&&success&&reg.classList.contains('hidden')&&login.classList.contains('hidden')&&success.classList.contains('hidden'))reg.classList.remove('hidden');
}
function showActivation(invite=false){
 window.__meritStartupComplete=true;document.getElementById('meritBootRecovery')?.remove();
 $('#activation').classList.remove('hidden');$('#capture').classList.add('hidden');updateOfflineUI();
 configureAccessLanding();
 logMeritAccess(isInstalledMeritApp()?'app_open':'link_open');
 const st=$('#activationStatus');
 if(invite&&st)st.innerHTML='<span class="error">Este acceso ya no está disponible. Si ya tienes otro ID y PIN, inicia sesión con ellos.</span>';
}
const MERIT_NEW_MODE_VISIBLE='2026-11-30';
const MERIT_NEW_MODE_LAUNCH='2026-12-01';
const JAIME_PREVIEW_ID='66f7e427-8034-4177-987a-f96575820d4b';
const MERIT_ACTIONS={
 cleanliness:{label:'Limpieza',icon:'🧹',positive:[
  ['Salón limpio.',5],
  ['Mobiliario limpio.',5],
  ['Dejan limpio el salón al finalizar la clase.',5],
  ['Cumplen con la limpieza asignada.',5],
  ['Iniciativa propia para limpiar.',10],
  ['Limpieza voluntaria de espacios comunes.',15]
 ],negative:[
  ['Salón sucio.',-5],
  ['Mobiliario sucio.',-5],
  ['Dejan basura al finalizar la clase.',-5],
  ['Incumplen con la limpieza asignada.',-10],
  ['No limpian pese a las indicaciones.',-10],
  ['Ensucian intencionalmente espacios escolares.',-15]
 ]},
 uniform:{label:'Uniforme',icon:'👕',positive:[
  ['Uniforme completo.',5],
  ['Uniforme correspondiente al día.',5],
  ['Uniforme completo y sudadera institucional visible.',5],
  ['Uso adecuado del uniforme.',5],
  ['Cumplimiento del uniforme en eventos.',5],
  ['Cumplimiento grupal durante toda la semana.',10]
 ],negative:[
  ['Uniforme incompleto.',-5],
  ['Uniforme incorrecto.',-5],
  ['Sudadera ajena visible o institucional debajo.',-5],
  ['Uso inadecuado del uniforme.',-5],
  ['Incumplimiento del uniforme en eventos.',-5],
  ['Incumplimiento grupal reiterado del uniforme.',-10]
 ]},
 punctuality:{label:'Puntualidad',icon:'⏱️',positive:[
  ['Inicio puntual de clase.',5],
  ['Puntualidad en cambios de clase.',5],
  ['Regreso puntual al salón.',5],
  ['Puntualidad en eventos escolares.',5],
  ['Cumplimiento puntual de horarios durante la jornada.',10],
  ['Puntualidad grupal durante toda la semana.',10]
 ],negative:[
  ['Retraso grupal a clase.',-5],
  ['Retraso en cambios de clase.',-5],
  ['Regreso tardío al salón.',-5],
  ['Retraso grupal en eventos.',-5],
  ['Retrasos reiterados durante la jornada.',-10],
  ['Retrasos grupales reiterados durante la semana.',-10]
 ]},
 coexistence:{label:'Convivencia',icon:'🤝',positive:[
  ['Trato respetuoso entre compañeros.',5],
  ['Respeto hacia el personal escolar.',5],
  ['Integración de todos los compañeros.',5],
  ['Colaboración y apoyo entre compañeros.',5],
  ['Resolución pacífica de conflictos.',10],
  ['Acción ejemplar de solidaridad e inclusión.',15]
 ],negative:[
  ['Burlas o expresiones ofensivas colectivas.',-10],
  ['Faltas de respeto hacia el personal escolar.',-10],
  ['Exclusión intencional de compañeros.',-10],
  ['Juegos bruscos de carácter colectivo.',-5],
  ['Conflictos colectivos que afectan la convivencia.',-10],
  ['Agresiones colectivas comprobadas.',-15]
 ]},
 responsibility:{label:'Responsabilidad',icon:'📋',positive:[
  ['Materiales de trabajo completos.',5],
  ['Cumplimiento de actividades asignadas.',5],
  ['Buen trabajo durante la clase.',5],
  ['Cuidado del mobiliario escolar.',5],
  ['Cumplimiento de actividades durante suplencias.',10],
  ['Cumplimiento destacado de responsabilidades grupales.',10],
  ['Nadie usa celular durante la clase.',10]
 ],negative:[
  ['Falta generalizada de materiales.',-5],
  ['Incumplimiento generalizado de actividades.',-5],
  ['Falta generalizada de trabajo.',-5],
  ['Daño intencional colectivo al mobiliario.',-15],
  ['Incumplimiento durante suplencias.',-10],
  ['Incumplimiento de compromisos grupales.',-10],
  ['Algún integrante usa celular sin autorización.',-15]
 ]},
 attitude:{label:'Actitud',icon:'⭐',positive:[
  ['Buen comportamiento en clase.',5],
  ['Atienden las indicaciones.',5],
  ['Mantienen el orden durante la clase.',5],
  ['Actitud respetuosa ante correcciones.',5],
  ['Buena disposición para trabajar.',5],
  ['Comportamiento ejemplar sin supervisión constante.',10]
 ],negative:[
  ['Interrupciones constantes en clase.',-5],
  ['Ignoran reiteradamente las indicaciones.',-10],
  ['Conductas que distraen al grupo.',-5],
  ['Actitud desafiante ante correcciones.',-10],
  ['Negativa grupal a trabajar.',-10]
 ]},
 institutional_participation:{label:'Participación institucional',icon:'📣',positive:[
  ['Participación en ceremonias cívicas.',5],
  ['Participación en actividades institucionales.',5],
  ['Participación en actividades deportivas o culturales.',5],
  ['Apoyo en la organización de eventos.',10],
  ['Participación destacada en concursos.',10],
  ['Representación destacada de la institución.',15]
 ],negative:[
  ['Indisciplina durante ceremonias cívicas.',-5],
  ['Incumplimiento injustificado de actividades institucionales.',-5],
  ['Abandono colectivo de actividades sin autorización.',-10],
  ['Incumplimiento de compromisos en eventos.',-10],
  ['Interrupción intencional de eventos.',-10],
  ['Conducta colectiva que impide el desarrollo de un evento.',-15]
 ]}
};function meritMexicoDate(){
 try{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const g=t=>parts.find(x=>x.type===t)?.value||'';return g('year')+'-'+g('month')+'-'+g('day');
 }catch(_){return new Date().toISOString().slice(0,10)}
}
function meritIsJaimePreview(){
 const id=String(staff?.id||''),code=String(staff?.staff_code||''),name=String(staff?.display_name||'').toLowerCase();
 return id===JAIME_PREVIEW_ID||code==='700001'||name.includes('jaime armando perez')||name.includes('jaime armando pérez');
}
function meritNewModeEnabled(){return meritIsJaimePreview()||meritMexicoDate()>=MERIT_NEW_MODE_VISIBLE}
function meritNewModePreview(){return meritMexicoDate()<MERIT_NEW_MODE_LAUNCH}
const MERIT_FORMATION_QUICK={
 start:[
  {label:'Formación puntual al inicio de clases.',value:5,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Formación inicial por iniciativa propia.',value:10,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Formación ordenada al inicio de clases.',value:5,category:'attitude',categoryLabel:'Actitud'},
  {label:'Retraso en la formación inicial.',value:-5,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'No se forman al inicio pese a las indicaciones.',value:-10,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Desorden durante la formación inicial.',value:-5,category:'attitude',categoryLabel:'Actitud'}
 ],
 recess:[
  {label:'Formación puntual después del receso.',value:5,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Formación después del receso por iniciativa propia.',value:10,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Formación ordenada después del receso.',value:5,category:'attitude',categoryLabel:'Actitud'},
  {label:'Retraso en la formación después del receso.',value:-5,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'No se forman después del receso pese a las indicaciones.',value:-10,category:'punctuality',categoryLabel:'Puntualidad'},
  {label:'Desorden durante la formación después del receso.',value:-5,category:'attitude',categoryLabel:'Actitud'}
 ]
};
let meritQuickType='positive',meritQuickCategory='',meritQuickPending=null,meritQuickBusy=false;
function meritMexicoMinutes(){
 try{
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const get=t=>Number(parts.find(x=>x.type===t)?.value||0);
  return get('hour')*60+get('minute');
 }catch(_){const d=new Date();return d.getHours()*60+d.getMinutes()}
}
function meritFormationWindow(period){
 const m=meritMexicoMinutes();
 if(period==='start')return {open:m>=450&&m<=500};
 if(period==='recess')return {open:m>=660&&m<=720};
 return {open:false};
}
function formationLockedMessage(period){
 const m=meritMexicoMinutes();
 if(period==='start'){
  if(m>=660&&m<=720)return 'Esta opción corresponde al inicio de la jornada. Ahorita nos encontramos en la formación después del receso; selecciona esa opción.';
  if(m<450)return 'La formación de inicio de jornada se habilita de 7:30 a 8:20.';
  return 'La formación de inicio de jornada solo puede registrarse de 7:30 a 8:20.';
 }
 if(period==='recess'){
  if(m>=450&&m<=500)return 'Esta opción corresponde a la formación después del receso. Ahorita nos encontramos en la formación de inicio de jornada.';
  if(m<660)return 'La formación después del receso se habilita de 11:00 a 12:00.';
  return 'La formación después del receso solo puede registrarse de 11:00 a 12:00.';
 }
 return 'Esta opción no está disponible en este momento.';
}
function renderFormationQuick(){
 const box=$('#formationQuickGrid');if(!box)return;
 const labels={start:'Inicio de la jornada escolar',recess:'Después del receso'};
 const times={start:'7:30–8:20',recess:'11:00–12:00'};
 box.innerHTML=Object.entries(MERIT_FORMATION_QUICK).map(([key,rows])=>{
  const state=meritFormationWindow(key),locked=!state.open;
  return '<section class="formation-quick-block '+(locked?'locked':'')+'" data-formation-block="'+key+'">'+
   '<div class="formation-quick-title"><h3>'+labels[key]+'</h3><span class="formation-time '+(locked?'closed':'open')+'">'+
   (locked?'Fuera de horario · ':'Disponible · ')+times[key]+'</span></div>'+
   '<div class="formation-quick-actions">'+
   rows.map((r,i)=>'<button type="button" aria-disabled="'+(locked?'true':'false')+'" class="formation-quick-btn '+(r.value>0?'positive':'negative')+(locked?' locked':'')+'" data-formation-period="'+key+'" data-formation-index="'+i+'"><span>'+escapeHtml(r.label)+'</span><strong>'+(r.value>0?'+':'')+r.value+'</strong></button>').join('')+
   '</div></section>';
 }).join('');
 box.querySelectorAll('[data-formation-period]').forEach(b=>b.onclick=()=>{
   const period=b.dataset.formationPeriod,state=meritFormationWindow(period);
   if(!state.open){setQuickStatus(formationLockedMessage(period),'error');return}
   if(!group){setQuickStatus('Primero selecciona el grupo.','error');$('#groupButtons')?.scrollIntoView({behavior:'smooth',block:'center'});return}
   const row=MERIT_FORMATION_QUICK[period]?.[Number(b.dataset.formationIndex)];
   if(!row)return;
   meritQuickPending={group:String(group),category:row.category,categoryLabel:row.categoryLabel,label:row.label,value:row.value};
   Array.from(document.querySelectorAll('.formation-quick-btn')).forEach(x=>x.classList.toggle('selected',x===b));
   setQuickStatus('Revisa los datos antes de confirmar.');
   const err=$('#quickConfirmError');if(err)err.textContent='';
   openQuickConfirm();
 });
}
function setQuickStatus(msg,kind=''){
 const el=$('#quickModeStatus');if(!el)return;el.className=kind?kind:'';el.textContent=msg||'';
}
function renderQuickCategories(){
 const box=$('#quickCategoryGrid');if(!box)return;
 box.innerHTML=Object.entries(MERIT_ACTIONS).map(([key,c])=>'<button type="button" class="quick-category'+(key===meritQuickCategory?' active':'')+'" data-category="'+key+'"><span>'+c.icon+'</span><b>'+c.label+'</b></button>').join('');
 box.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{meritQuickCategory=b.dataset.category;renderQuickCategories();renderQuickActions()});
}
function renderQuickActions(){
 const box=$('#quickActionList'),title=$('#quickActionTitle');if(!box)return;
 if(!meritQuickCategory){box.innerHTML='<div class="quick-empty">Selecciona una categoría para ver las acciones.</div>';if(title)title.textContent='4. Toca la acción observada';return}
 const c=MERIT_ACTIONS[meritQuickCategory],rows=c[meritQuickType]||[];
 if(title)title.textContent='4. '+c.label+' · '+(meritQuickType==='positive'?'Otorgar puntos':'Descontar puntos');
 box.innerHTML=rows.map((a,i)=>'<button type="button" class="quick-action '+(meritQuickType==='positive'?'positive':'negative')+'" data-action-index="'+i+'"><span class="quick-action-text">'+escapeHtml(a[0])+'</span><strong>'+(a[1]>0?'+':'')+a[1]+'</strong></button>').join('');
 box.querySelectorAll('[data-action-index]').forEach(b=>b.onclick=()=>applyQuickAction(Number(b.dataset.actionIndex)));
}
function setQuickType(type){
 meritQuickType=type==='negative'?'negative':'positive';
 Array.from(document.querySelectorAll('#quickMovementType button')).forEach(b=>b.classList.toggle('active',b.dataset.type===meritQuickType));
 renderQuickActions();
}
function resetQuickMode(){
 meritQuickPending=null;meritQuickCategory='';meritQuickType='positive';grade=null;group=null;points=null;
 Array.from(document.querySelectorAll('#gradeButtons button')).forEach(b=>b.classList.remove('active'));
 const groups=$('#groupButtons');if(groups)groups.innerHTML='';
 const gc=$('#selectedGroupConfirm');if(gc)gc.textContent='';
 const preview=$('#quickPreviewResult');if(preview){preview.classList.add('hidden');preview.innerHTML=''}
 Array.from(document.querySelectorAll('.formation-quick-btn')).forEach(b=>b.classList.remove('selected'));
 renderQuickCategories();renderQuickActions();setQuickStatus('');
 Array.from(document.querySelectorAll('#quickMovementType button')).forEach(b=>b.classList.toggle('active',b.dataset.type==='positive'));
 if($('#reason'))$('#reason').value='';
 Array.from(document.querySelectorAll('#criteria input')).forEach(x=>x.checked=false);
}
function openQuickConfirm(){
 const dlg=$('#quickConfirmDialog');if(!dlg||!meritQuickPending)return;
 const p=meritQuickPending;
 $('#quickConfirmSummary').innerHTML='<div class="quick-confirm-score '+(p.value>0?'positive':'negative')+'">'+(p.value>0?'+':'')+p.value+'</div>'+
  '<p><b>Grupo:</b> '+escapeHtml(p.group)+'</p>'+
  '<p><b>Movimiento:</b> '+escapeHtml(p.value>0?'Otorgar puntos':'Descontar puntos')+'</p>'+
  '<p><b>Categoría:</b> '+escapeHtml(p.categoryLabel)+'</p>'+
  '<p><b>Acción:</b> '+escapeHtml(p.label)+'</p>'+
  '<p class="muted">Todavía no se ha registrado ningún movimiento.</p>';
 const noteWrap=$('#quickSevereNoteWrap'),note=$('#quickSevereNote');
 const severe=p.value===-15&&!p.noSevereNote,extraordinary=p.value===15;
 if(noteWrap)noteWrap.classList.toggle('hidden',!(severe||extraordinary));
 const heading=$('#quickNoteHeading'),hint=$('#quickNoteHint'),save=$('#quickConfirmSave');
 if(heading)heading.textContent=extraordinary?'Justificación obligatoria del reconocimiento':'Explica brevemente qué ocurrió';
 if(hint)hint.textContent=extraordinary?'Describe qué hizo el grupo y en qué circunstancias. No repitas el criterio ni incluyas nombres de alumnos.':'Esta explicación es obligatoria para este descuento de −15 puntos.';
 if(note){
  note.value='';note.required=severe||extraordinary;
  note.placeholder=extraordinary?'¿Qué ocurrió y qué hizo el grupo para merecer los +15 puntos?':'Ejemplo: describe la situación que justifica el descuento de −15.';
  note.oninput=()=>{if(extraordinary&&!meritQuickBusy){save.disabled=!validExtraordinaryNote(note.value,p.label);if(!save.disabled)$('#quickConfirmError').textContent='';}};
 }
 save.disabled=extraordinary;
 if(!dlg.open)dlg.showModal();
}
function closeQuickConfirm(){const dlg=$('#quickConfirmDialog');if(dlg?.open)dlg.close();const note=$('#quickSevereNote');if(note)note.value='';}
function openQuickSuccess(item,offline=false,preview=false){
 const dlg=$('#quickSuccessDialog');if(!dlg)return;
 const title=$('#quickSuccessTitle'),text=$('#quickSuccessText');
 if(preview){
  title.textContent='Simulación completada';
  text.innerHTML='Así se registraría: <b>Grupo '+escapeHtml(item.group)+' · '+(item.points>0?'+':'')+item.points+' puntos</b>.<br>No se modificaron los resultados oficiales.';
 }else{
  title.textContent=offline?'Registro guardado':'Puntos registrados';
  text.innerHTML=offline
   ?'<b>El movimiento quedó guardado en este dispositivo.</b><br>Se sincronizará automáticamente cuando vuelva la conexión.'
   :'<b>Se registraron tus puntos correctamente.</b><br>Grupo '+escapeHtml(item.group)+' · '+(item.points>0?'+':'')+item.points+' puntos.';
 }
 if(!dlg.open)dlg.showModal();
}
async function submitQuickConfirmed(){
 if(meritQuickBusy||!meritQuickPending)return;
 const p=meritQuickPending,btn=$('#quickConfirmSave');
 const severeNote=String($('#quickSevereNote')?.value||'').trim();
 if(p.value===-15&&!p.noSevereNote&&severeNote.length<5){
  const st=$('#quickConfirmError');if(st)st.textContent='Describe brevemente qué ocurrió antes de registrar este descuento de −15.';
  $('#quickSevereNote')?.focus();return;
 }
 if(p.value===15&&!validExtraordinaryNote(severeNote,p.label)){
  const st=$('#quickConfirmError');if(st)st.textContent='Describe la situación concreta que justifica los +15 puntos; no basta repetir el criterio.';
  $('#quickSevereNote')?.focus();return;
 }
 meritQuickBusy=true;if(btn)btn.disabled=true;
 const reason=p.value===15?addExtraordinaryJustification(p.label,severeNote):p.value===-15&&!p.noSevereNote?p.label+' Observación: '+severeNote:p.label;
 const item={eventId:eventId(),capturedAt:new Date().toISOString(),group:p.group,points:p.value,reason,criteria:[p.category]};
 try{
  if(meritNewModePreview()){
   closeQuickConfirm();openQuickSuccess(item,false,true);meritQuickPending=null;return;
  }
  if(benefitGateActive){
   closeQuickConfirm();setQuickStatus(benefitCaptureNotice(),'error');
   if(meritBenefitData?.review_status!=='pending'&&navigator.onLine&&!$('#benefitDialog')?.open)openBenefitDialog();
   return;
  }
  if(mustCompleteFormalSetup()){
   closeQuickConfirm();setQuickStatus('Antes de continuar, completa el cambio de NIP.','error');
   if(navigator.onLine)openPinDialog(!!staff?.is_placeholder);return;
  }
  if(accessState?.can_capture===false){
   closeQuickConfirm();setQuickStatus(accessState.message||'Tu cuenta no tiene autorización para registrar en este periodo.','error');return;
  }
  if(!navigator.onLine){
   queueMovement(item);closeQuickConfirm();openQuickSuccess(item,true,false);
  }else{
   const d=await rpc('merit_register_movement',{
    p_token:token,p_group_code:item.group,p_points:item.points,p_reason:item.reason,p_criteria:item.criteria,
    p_client_event_id:item.eventId,p_captured_at:item.capturedAt
   });
   if(!d?.ok){
    if(d.reason==='pin_change_required')openPinDialog(!!staff?.is_placeholder);
    throw new Error(friendlyReason(d));
   }
   closeQuickConfirm();openQuickSuccess(item,false,false);
  }
  const txt='Grupo '+item.group+' · '+(item.points>0?'+':'')+item.points+' · '+(criteriaNames[item.criteria[0]]||item.criteria[0]);
  $('#lastRecordText').textContent=txt;$('#lastRecord').classList.remove('hidden');
  meritQuickPending=null;resetQuickMode();updateOfflineUI();
 }catch(e){
  setQuickStatus(e.message||String(e),'error');
  const st=$('#quickConfirmError');if(st)st.textContent=e.message||String(e);
 }finally{meritQuickBusy=false;if(btn)btn.disabled=false}
}
function applyQuickAction(index){
 if(!group){setQuickStatus('Primero selecciona el grupo.','error');$('#groupButtons')?.scrollIntoView({behavior:'smooth',block:'center'});return}
 const c=MERIT_ACTIONS[meritQuickCategory],a=c?.[meritQuickType]?.[index];if(!c||!a)return;
 const [label,value]=a;
 meritQuickPending={group:String(group),category:meritQuickCategory,categoryLabel:c.label,label,value};
 Array.from(document.querySelectorAll('#quickActionList .quick-action')).forEach((b,i)=>b.classList.toggle('selected',i===index));
 setQuickStatus('Revisa los datos antes de confirmar.');
 const err=$('#quickConfirmError');if(err)err.textContent='';
 openQuickConfirm();
}
function bindFloorViolation(){
 const btn=$('#floorViolationBtn');if(!btn||btn.dataset.bound==='1')return;
 btn.dataset.bound='1';
 btn.addEventListener('click',event=>{
  event.preventDefault();
  if(!group){setQuickStatus('Primero selecciona el grupo.','error');$('#groupButtons')?.scrollIntoView({behavior:'smooth',block:'center'});return}
  meritQuickPending={group:String(group),category:'responsibility',categoryLabel:'Responsabilidad',label:'Alumnos en pisos que no les corresponden.',value:-15,noSevereNote:true};
  const err=$('#quickConfirmError');if(err)err.textContent='';
  setQuickStatus('Revisa los datos antes de confirmar.');
  openQuickConfirm();
 });
}
function bindQuickMovementType(){
 const box=$('#quickMovementType');if(box&&box.dataset.bound!=='1'){
  box.dataset.bound='1';
  box.addEventListener('click',event=>{
   const b=event.target.closest('button[data-type]');
   if(!b||!box.contains(b))return;
   event.preventDefault();setQuickType(b.dataset.type);
  });
 }
 const reset=$('#quickResetBtn');if(reset&&reset.dataset.bound!=='1'){
  reset.dataset.bound='1';reset.addEventListener('click',event=>{event.preventDefault();resetQuickMode()});
 }
 const cancel=$('#quickConfirmCancel');if(cancel&&cancel.dataset.bound!=='1'){
  cancel.dataset.bound='1';cancel.addEventListener('click',closeQuickConfirm);
 }
 const save=$('#quickConfirmSave');if(save&&save.dataset.bound!=='1'){
  save.dataset.bound='1';save.addEventListener('click',submitQuickConfirmed);
 }
 const done=$('#quickSuccessClose');if(done&&done.dataset.bound!=='1'){
  done.dataset.bound='1';done.addEventListener('click',()=>{$('#quickSuccessDialog')?.close();if(meritBenefitData?.review_status==='pending')schedulePendingBenefitReminder(500)});
 }
}
function setupNewMeritMode(){
 const panel=$('#newMeritModeCard');if(!panel)return;
 const enabled=meritNewModeEnabled();
 panel.classList.toggle('hidden',!enabled);
 $('#formationQuickCard')?.classList.toggle('hidden',!enabled);
 const legacy=[$('#pointButtons')?.closest('.card'),$('#criteria')?.closest('.card'),$('#reviewBtn')?.closest('.card')].filter(Boolean);
 legacy.forEach(x=>x.classList.toggle('new-mode-hidden',enabled));
 if(!enabled)return;
 const banner=$('#quickModeBanner');
 if(banner){
  banner.classList.toggle('preview',meritNewModePreview());
  banner.innerHTML=meritNewModePreview()
   ?'<b>MODO CAPACITACIÓN</b><span>El flujo es idéntico al real; los movimientos de esta sesión no modifican el ranking.</span>'
   :'<b>NUEVA MODALIDAD ACTIVA</b><span>Selecciona grupo, tipo de movimiento, categoría y acción. La aplicación asigna automáticamente los puntos.</span>';
 }
 bindQuickMovementType();bindFloorViolation();renderFormationQuick();renderQuickCategories();renderQuickActions();
 const floor=$('#floorViolationCard');if(floor)floor.classList.toggle('hidden',!enabled);
}

function configureMeritPoints(){
 const box=$('#pointButtons');if(!box)return;
 box.querySelectorAll('button[data-points]').forEach(b=>{b.classList.remove('hidden');b.style.removeProperty('display');b.disabled=false});
 const legacy=$('#unlimitedMeritPoints');if(legacy)legacy.remove();
}
function applySpecialPointsMode(){
 bindSpecialPointsSignButtons();
 const enabled=!!specialPointsAccess?.enabled;
 const exclusive=enabled&&specialPointsAccess?.mode==='exclusive';
 document.body.classList.toggle('merit-special-exclusive',exclusive);
 $('#specialPointsCard')?.classList.toggle('hidden',!enabled);
 for(const id of ['normalPointsCard','normalCriteriaCard','normalReviewCard']){const el=$('#'+id);if(el)el.classList.toggle('hidden',exclusive)}
 let style=$('#specialPointsIsolationStyle');
 if(!style){
  style=document.createElement('style');style.id='specialPointsIsolationStyle';
  style.textContent='body.merit-special-exclusive #formationQuickCard,body.merit-special-exclusive #newMeritModeCard,body.merit-special-exclusive #normalPointsCard,body.merit-special-exclusive #normalCriteriaCard,body.merit-special-exclusive #normalReviewCard,body.merit-special-exclusive #benefitCard{display:none!important}';
  document.head.appendChild(style);
 }
}
function maybeShowSpecialPointsNotice(){
 if(!specialPointsAccess?.enabled||!staff)return;
 const key='meritSpecialModeNoticeV1:'+(staff.staff_code||staff.id);
 if(localStorage.getItem(key)==='1')return;
 const dlg=$('#specialModeDialog'),txt=$('#specialModeDialogText');if(!dlg||!txt)return;
 txt.innerHTML=specialPointsAccess.mode==='exclusive'
  ?'Su cuenta tiene habilitado el <b>Modo especial de puntos</b>. Podrá sumar o descontar entre <b>−50 y +50 puntos por movimiento</b>, de acuerdo con lo que observe y considere pertinente. Cada registro deberá incluir un motivo claro.'
  :'Su cuenta tiene habilitado el <b>Modo especial de puntos</b> para supervisión y pruebas. Podrá sumar o descontar entre <b>−50 y +50 puntos por movimiento</b>. En su cuenta también se conserva la modalidad normal de docente.';
 try{dlg.showModal()}catch(_){dlg.setAttribute('open','')}
 $('#specialModeAccept').onclick=()=>{localStorage.setItem(key,'1');try{dlg.close()}catch(_){dlg.removeAttribute('open')}};
}
async function loadSpecialPointsAccess(){
 if(!token||!navigator.onLine){applySpecialPointsMode();return specialPointsAccess}
 try{
  const d=await rpc('merit_special_points_state',{p_token:token});
  if(d?.ok)specialPointsAccess={enabled:!!d.enabled,mode:d.mode||'normal',min_points:Number(d.min_points??-50),max_points:Number(d.max_points??50)};
 }catch(_){}
 applySpecialPointsMode();maybeShowSpecialPointsNotice();return specialPointsAccess;
}
let pendingSpecialMovement=null,specialPointsSign=1;
function setSpecialPointsSign(sign){
 specialPointsSign=Number(sign)===-1?-1:1;
 document.querySelectorAll('#specialPointsSign button[data-sign]').forEach(b=>{
   const active=Number(b.dataset.sign)===specialPointsSign;
   b.classList.toggle('active',active);
   b.setAttribute('aria-pressed',active?'true':'false');
 });
 const amount=$('#specialPointsAmount');
 if(amount)amount.setAttribute('aria-label',(specialPointsSign===1?'Sumar ':'Descontar ')+'puntos');
}
function bindSpecialPointsSignButtons(){
 document.querySelectorAll('#specialPointsSign button[data-sign]').forEach(b=>{
   if(b.dataset.boundSign==='1')return;
   b.dataset.boundSign='1';
   b.addEventListener('click',e=>{
     e.preventDefault();
     setSpecialPointsSign(b.dataset.sign);
     specialStatus(specialPointsSign===1?'Modo seleccionado: SUMAR puntos.':'Modo seleccionado: DESCONTAR puntos.');
   });
 });
 setSpecialPointsSign(specialPointsSign);
}
function specialStatus(message,isError=false){
 const el=$('#specialPointsStatus');if(!el)return;
 el.textContent=message||'';el.classList.toggle('error',!!isError);el.classList.toggle('success',!!message&&!isError);
}
$('#specialPointsReviewBtn')?.addEventListener('click',()=>{
 if(!specialPointsAccess?.enabled){specialStatus('Este acceso no tiene habilitado el modo especial.',true);return}
 if(!group){specialStatus('Seleccione primero el grado y el grupo.',true);return}
 const raw=$('#specialPointsAmount')?.value.trim()||'',amount=Number(raw),reason=$('#specialPointsReason')?.value.trim()||'';
 if(!/^\d+$/.test(raw)||!Number.isSafeInteger(amount)||amount<1||amount>50){specialStatus('Escriba una cantidad entera entre 1 y 50.',true);return}
 const n=specialPointsSign*amount;
 if(!reason){specialStatus('Escriba el motivo del ajuste.',true);return}
 if(n===15&&!validExtraordinaryNote(reason)){specialStatus('Describe la situación concreta que justifica los +15 puntos.',true);return}
 pendingSpecialMovement={points:n,reason};
 $('#specialConfirmSummary').innerHTML='<p><b>Grupo:</b> '+escapeHtml(group)+'</p><p><b>Puntos:</b> '+(n>0?'+'+n:n)+'</p><p><b>Motivo:</b> '+escapeHtml(reason)+'</p><p class="muted">El movimiento quedará registrado a nombre de '+escapeHtml(staff?.display_name||('ID '+staff?.staff_code))+'.</p>';
 const dlg=$('#specialConfirmDialog');try{dlg.showModal()}catch(_){dlg.setAttribute('open','')}
 specialStatus('');
});
$('#specialConfirmCancel')?.addEventListener('click',()=>{pendingSpecialMovement=null;const dlg=$('#specialConfirmDialog');try{dlg.close()}catch(_){dlg.removeAttribute('open')}});
$('#specialConfirmSave')?.addEventListener('click',async()=>{
 if(!pendingSpecialMovement)return;
 const btn=$('#specialConfirmSave'),dlg=$('#specialConfirmDialog');
 if(!navigator.onLine){specialStatus('Se necesita conexión a internet para registrar puntos libres.',true);try{dlg.close()}catch(_){dlg.removeAttribute('open')}return}
 const payload=pendingSpecialMovement;btn.disabled=true;btn.textContent='REGISTRANDO…';
 try{
  const state=await rpc('merit_special_points_state',{p_token:token});
  if(!state?.ok||!state.enabled)throw new Error('El modo especial ya no está habilitado para esta cuenta.');
  const d=await rpc('merit_register_special_movement',{p_token:token,p_group_code:group,p_points:payload.points,p_reason:payload.reason});
  if(!d?.ok)throw new Error(friendlyReason(d));
  const wasTraining=!!d.training;
  try{dlg.close()}catch(_){dlg.removeAttribute('open')}
  $('#specialConfirmError').textContent='';
  $('#specialPointsAmount').value='';$('#specialPointsReason').value='';pendingSpecialMovement=null;setSpecialPointsSign(1);
  specialStatus(wasTraining?'Prueba registrada correctamente. No afectó el ranking.':'Movimiento registrado: '+(payload.points>0?'+'+payload.points:payload.points)+' puntos al grupo '+group+'.');
  if(!wasTraining)loadTeacherRanking().catch(()=>{});
 }catch(e){
  const msg=e.message||String(e);const err=$('#specialConfirmError');if(err)err.textContent=msg;specialStatus(msg,true)
 }
 finally{btn.disabled=false;btn.textContent='CONFIRMAR Y REGISTRAR'}
});

function showCapture(){
 configureMeritPoints();
 applySpecialPointsMode();
 window.__meritStartupComplete=true;document.getElementById('meritBootRecovery')?.remove();
 $('#activation').classList.add('hidden');$('#capture').classList.remove('hidden');
 const pending=$('#accessPendingCard'),workspace=$('#captureWorkspace');
 const mode=accessState?.mode||((staff?.is_placeholder&&!staff?.confirmed)?'pending_confirmation':'official');
 const canCapture=accessState?.can_capture!==false;
 if(!canCapture && mode==='annual_close'){
   pending?.classList.add('hidden');workspace?.classList.remove('hidden');
   $('#staffName').textContent=staff?.display_name||('ID '+(staff?.staff_code||''));
   $('#staffRole').textContent='Cierre anual · solo votación';$('#staffIdVisible').textContent='ID: '+(staff?.staff_code||'—');
   [...workspace.children].forEach((el,idx)=>{
     const keep=idx<3 || el.id==='tieVoteCard';
     if(!keep)el.classList.add('hidden');
   });
   refreshTieVotes();updateOfflineUI();
 }else if(!canCapture && mode==='no_open_period' && staff?.confirmed){
   pending?.classList.add('hidden');workspace?.classList.remove('hidden');
   $('#monthCloseNotice')?.classList.remove('hidden');
   $('#staffName').textContent=staff?.display_name||('ID '+(staff?.staff_code||''));
   $('#staffRole').textContent=staff?.subject_area||roleLabel(staff?.role_type);$('#staffIdVisible').textContent='ID: '+(staff?.staff_code||'—');
   setupNewMeritMode();checkSystemReady();updateOfflineUI();refreshTieVotes();loadTeacherRanking();loadTeacherNotice();
 }else if(!canCapture){
   $('#monthCloseNotice')?.classList.add('hidden');
   pending?.classList.remove('hidden');workspace?.classList.add('hidden');
   if(mode==='school_recess'){
     $('#accessPendingTitle').textContent='Receso escolar';
     $('#accessPendingText').textContent=accessState?.message||'Mérito está en pausa por receso escolar.';
   }else{
     $('#accessPendingTitle').textContent=mode==='not_participating'?'No tienes acceso a este periodo':'Tu participación está pendiente';
     const period=accessState?.period_label?(' para '+accessState.period_label):'';
     $('#accessPendingText').innerHTML=
       'Tu ID <b>'+escapeHtml(staff?.staff_code||'')+'</b> sigue vigente, pero todavía no tienes autorización'+escapeHtml(period)+
       '. Acércate con el <b>Profr. Jaime</b> para confirmar tu participación.';
   }
 }else{
   $('#monthCloseNotice')?.classList.add('hidden');
   pending?.classList.add('hidden');workspace?.classList.remove('hidden');
   $('#staffName').textContent=staff?.display_name||('ID '+(staff?.staff_code||''));
   $('#staffRole').textContent=mode==='trial'?'Acceso de prueba · Consejo Técnico':(staff?.subject_area||roleLabel(staff?.role_type));$('#staffIdVisible').textContent='ID: '+(staff?.staff_code||'—');
   setupNewMeritMode();restoreMeritUpdateDraft();checkSystemReady();updateOfflineUI();refreshTieVotes();loadMonthlyBenefit().finally(()=>{openBenefitParticipationDialog();maybeShowWelcome()});loadTeacherRanking();loadTeacherNotice();setTimeout(ensureNotificationGate,121);
 }
}



async function loadTeacherCategoryLeaders(){
 const box=$('#teacherCategoryLeaders');if(!box||!token)return;
 if(!navigator.onLine){box.innerHTML='<p class="muted">Conéctate a internet para consultar los líderes actuales.</p>';return}
 try{
  const d=await rpc('merit_teacher_category_leaders',{p_token:token});
  if(!d?.ok)throw new Error(friendlyReason(d));
  const rows=Array.isArray(d.leaders)?d.leaders:[];
  box.innerHTML=rows.length?'<table><thead><tr><th>Categoría</th><th>1.er lugar</th><th>Puntos</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+escapeHtml(r.label)+'</b></td><td><b>'+escapeHtml((r.groups||[]).map(g=>'Grupo '+g).join(' · '))+'</b>'+(r.groups?.length>1?'<div class="category-tie-badge">EMPATE EN 1.er LUGAR</div>':'')+'</td><td>'+escapeHtml(r.score)+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">Todavía no hay datos por categoría.</p>';
 }catch(e){box.innerHTML='<p class="error">No se pudieron cargar los líderes por categoría: '+escapeHtml(e.message||e)+'</p>'}
}

const teacherMovementOpen=new Set(),teacherMovementCache=new Map();
function teacherMovementHtml(d){
 if(!d?.ok)return '<p class="error">No se pudo consultar el detalle.</p>';
 const stat='<div class="teacher-move-summary">'+
  (Number(d.bonus)?'<div><span>Bono de arranque</span><b>+'+escapeHtml(String(d.bonus))+'</b></div>':'')+
  '<div><span>Puntos ganados</span><b>+'+escapeHtml(String(d.earned||0))+'</b></div>'+
  '<div><span>Puntos perdidos</span><b>−'+escapeHtml(String(d.lost||0))+'</b></div>'+
  (Number(d.adjustment)?'<div><span>Ajuste de bitácora</span><b>'+(Number(d.adjustment)>0?'+':'')+escapeHtml(String(d.adjustment))+'</b></div>':'')+
  '<div><span>Total actual</span><b>'+escapeHtml(String(d.total||0))+' pts</b></div></div>';
 const rows=Array.isArray(d.details)?d.details:[];
 const detail=rows.length?'<div class="teacher-move-list">'+rows.map(x=>{
  const pts=Number(x.points||0),sign=pts>0?'+':'−';
  return '<div class="teacher-move-item '+(x.kind||'')+'"><span><b>'+escapeHtml(String(x.reason||''))+'</b>'+(Number(x.count)>1?'<small>'+escapeHtml(String(x.count))+' registros</small>':'')+'</span><strong>'+sign+escapeHtml(String(Math.abs(pts)))+'</strong></div>';
 }).join('')+'</div>':'<p class="muted">Todavía no hay movimientos registrados.</p>';
 return stat+detail;
}
async function toggleTeacherMovement(groupCode,btn){
 const g=String(groupCode),row=document.querySelector('[data-teacher-movement="'+CSS.escape(g)+'"]');
 if(!row)return;
 if(teacherMovementOpen.has(g)){teacherMovementOpen.delete(g);row.classList.add('hidden');if(btn)btn.textContent='Ver movimientos';return}
 teacherMovementOpen.add(g);row.classList.remove('hidden');if(btn)btn.textContent='Ocultar movimientos';
 const box=row.querySelector('.teacher-move-box');if(!box)return;
 if(teacherMovementCache.has(g)){box.innerHTML=teacherMovementHtml(teacherMovementCache.get(g));return}
 box.innerHTML='<p class="muted">Consultando movimientos…</p>';
 try{const d=await rpc('merit_public_group_movements',{p_group_code:g});teacherMovementCache.set(g,d);box.innerHTML=teacherMovementHtml(d)}
 catch(e){box.innerHTML='<p class="error">No se pudo consultar el detalle.</p>'}
}
function bindTeacherMovementButtons(){
 document.querySelectorAll('[data-teacher-movement-toggle]').forEach(b=>b.onclick=()=>toggleTeacherMovement(b.dataset.teacherMovementToggle,b));
}
async function loadTeacherRanking(){
 const box=$('#teacherRankingTable'),label=$('#teacherRankingPeriod'),st=$('#teacherRankingStatus');
 if(!box||!token)return;
 if(!navigator.onLine){box.innerHTML='<p class="muted">Conéctate a internet para consultar el ranking actual.</p>';return}
 try{
  if(st)st.textContent='Actualizando…';
  const d=await rpc('merit_live_ranking');
  if(!d?.ok)throw new Error(friendlyReason(d));
  if(label)label.textContent=d.period?.label||'Sin periodo abierto';
  if(d.state==='results_in_process'){box.innerHTML='<div class="card" style="text-align:center"><h3>🔒 Se están contando los puntos</h3><p class="muted">El ranking está temporalmente bloqueado mientras se revisan los movimientos y se determina el resultado.</p></div>';const catBox=$('#teacherCategoryLeaders');if(catBox)catBox.innerHTML='';if(st)st.textContent='El ranking volverá a mostrarse cuando finalice el cierre.';return}
  if(d.state==='official'&&d.official_result){box.innerHTML='<div class="card" style="text-align:center"><h3>🏆 Ganador oficial</h3><h2>Grupo '+escapeHtml(String(d.official_result.overall_winner||'—'))+'</h2><p><b>'+escapeHtml(String(d.official_result.overall_score||0))+' puntos</b></p></div>';if(st)st.textContent='Resultado oficial del periodo.';return}
  const rows=Array.isArray(d.ranking)?d.ranking:[];
  const grades=[1,2,3];
  const gradeTable=g=>{
    const rr=rows.filter(r=>Number(r.grade)===g);
    if(!rr.length)return '';
    return '<section class="teacher-grade-ranking"><h3>'+g+'º grado</h3><table><thead><tr><th>Lugar</th><th>Grupo</th><th>Puntos</th></tr></thead><tbody>'+rr.map(r=>'<tr><td><b>'+escapeHtml(String(r.rank))+(Number(r.rank)===1?' 🏆':'')+'</b></td><td><b>Grupo '+escapeHtml(String(r.group_code))+'</b><br><button type="button" class="teacher-move-toggle" data-teacher-movement-toggle="'+escapeHtml(String(r.group_code))+'">Ver movimientos</button></td><td>'+escapeHtml(String(r.score))+'</td></tr><tr class="teacher-move-detail hidden" data-teacher-movement="'+escapeHtml(String(r.group_code))+'"><td colspan="3"><div class="teacher-move-box"></div></td></tr>').join('')+'</tbody></table></section>';
  };
  box.innerHTML='<p class="muted"><b>Mérito Gabino A. Palma</b> · Cada grado compite de manera independiente. El 1.er lugar de cada grado encabeza su propia clasificación.</p>'+(rows.length?grades.map(gradeTable).join(''):'<p class="muted">Todavía no hay clasificación disponible.</p>');
  bindTeacherMovementButtons();
  const catBox=$('#teacherCategoryLeaders'),cats=Array.isArray(d.category_leaders)?d.category_leaders:[];
  if(catBox){
   const grouped=[];
   cats.forEach(r=>{
    const key=String(r.criterion_code||r.category||'');
    let row=grouped.find(x=>x.key===key);
    if(!row){row={key,label:String(r.category||''),score:r.score,groups:[]};grouped.push(row)}
    const g=String(r.group_code||'');
    if(g&&!row.groups.includes(g))row.groups.push(g);
   });
   catBox.innerHTML=grouped.length?'<div class="category-list">'+grouped.map(r=>'<div class="category-row"><div class="category-name">'+escapeHtml(r.label)+'</div><div class="category-row-bottom"><div class="category-winner"><b>'+escapeHtml(r.groups.map(g=>'Grupo '+g).join(r.groups.length>1?' + ':' · '))+'</b>'+(r.groups.length>1?'<span class="category-tie-badge">EMPATE EN 1.er LUGAR</span>':'')+'</div><div class="category-score">'+escapeHtml(String(r.score??''))+'<small>reconocimientos</small></div></div></div>').join('')+'</div>':'<p class="muted">Todavía no hay líderes por categoría.</p>'
  }
  if(st)st.textContent='Solo consulta · clasificación independiente por grado.';
 }catch(e){if(st)st.innerHTML='<span class="error">No se pudo cargar el ranking: '+escapeHtml(e.message||e)+'</span>'}
}


let meritBenefitData=null,benefitGateActive=false,pendingBenefitReminderTimer=null;
function schedulePendingBenefitReminder(delay=45000){
 clearTimeout(pendingBenefitReminderTimer);
 if(meritBenefitData?.review_status!=='pending'||benefitGateActive)return;
 pendingBenefitReminderTimer=setTimeout(()=>{
   if(meritBenefitData?.review_status!=='pending'||benefitGateActive)return;
   if(!document.querySelector('dialog[open]'))openBenefitDialog();
   else schedulePendingBenefitReminder(5000);
 },delay);
}
function benefitExemptClient(){
 const role=String(staff?.role_type||'').toLowerCase();
 const area=String(staff?.subject_area||'').toLowerCase();
 return ['direccion','subdireccion','prefectura'].includes(role)||/(prefect|direc|subdirec|udeei|udei|udi|orient|trabajo social|servicio social)/.test(area);
}
function setBenefitGate(active){
 benefitGateActive=!!active;
 const btn=$('#reviewBtn');
 if(btn){
   btn.disabled=benefitGateActive||reviewBusy;
   btn.title=benefitGateActive?'Registra un beneficio válido para habilitar los puntos.':'';
 }
 document.querySelectorAll('#pointButtons button,#criteria input,#unlimitedMeritAmount').forEach(el=>{
   el.disabled=benefitGateActive;
 });
 const reason=$('#reason');if(reason)reason.disabled=benefitGateActive;
 const cancel=$('#benefitCancelBtn');if(cancel)cancel.classList.toggle('hidden',benefitGateActive);
}

function benefitNoticeKey(){
 const pid=meritBenefitData?.period?.id||'none';
 return 'meritBenefitParticipationNoticeV1:'+(staff?.staff_code||staff?.id||'unknown')+':'+pid;
}
function closeBenefitParticipationDialog(){
 const dlg=$('#benefitParticipationDialog');if(!dlg)return;
 try{if(dlg.open)dlg.close()}catch(_){dlg.removeAttribute('open')}
}
function openBenefitParticipationDialog(){
 const dlg=$('#benefitParticipationDialog');
 if(!dlg||benefitExemptClient()||meritBenefitData?.benefit_required===false||!meritBenefitData?.period)return;
 const key=benefitNoticeKey();
 if(localStorage.getItem(key)==='1')return;
 if(document.querySelector('dialog[open]')){setTimeout(openBenefitParticipationDialog,350);return}
 const st=$('#benefitNoticeStatus');if(st)st.textContent='';
 try{dlg.showModal()}catch(_){dlg.setAttribute('open','')}
}
function markBenefitParticipationNoticeSeen(){
 try{localStorage.setItem(benefitNoticeKey(),'1')}catch(_){}
}
async function savePendingBenefitFromNotice(){
 const st=$('#benefitNoticeStatus'),btn=$('#benefitNoticeLaterBtn');
 if(btn)btn.disabled=true;if(st)st.textContent='Guardando…';
 try{
  const d=await rpc('merit_save_my_benefit',{p_token:token,p_benefit:'Aún no lo he definido'});
  if(!d?.ok)throw new Error(d?.reason||'No se pudo guardar.');
  meritBenefitData.benefit=d.benefit;
  meritBenefitData.review_status=d.review_status||'pending';
  meritBenefitData.review_reason=d.review_reason||null;
  meritBenefitData.benefit_complete=d.benefit_complete===true;
  setBenefitGate(meritBenefitData.review_status==='rejected');
  markBenefitParticipationNoticeSeen();
  closeBenefitParticipationDialog();
  const saved=$('#benefitSavedText'),open=$('#benefitOpenBtn');
  if(saved)saved.textContent='⏳ Beneficio aún por definir. Puedes registrar puntos, pero recuerda concretarlo antes del cierre del periodo.';
  if(open)open.textContent='DEFINIR MI BENEFICIO';
  schedulePendingBenefitReminder(45000);
 }catch(e){if(st)st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
 finally{if(btn)btn.disabled=false}
}
function bindBenefitParticipationNotice(){
 const dlg=$('#benefitParticipationDialog');if(!dlg||dlg.dataset.bound==='1')return;
 dlg.dataset.bound='1';
 dlg.addEventListener('cancel',e=>e.preventDefault());
 const registered=$('#benefitNoticeRegisteredBtn');
 const later=$('#benefitNoticeLaterBtn');
 const assign=$('#benefitNoticeAssignBtn');
 if(registered)registered.addEventListener('click',async()=>{
   const st=$('#benefitNoticeStatus');if(st)st.textContent='Verificando…';
   try{
     await loadMonthlyBenefit({strict:true});
     const ok=!!meritBenefitData?.benefit && !['missing','rejected'].includes(meritBenefitData?.review_status);
     if(ok){
       markBenefitParticipationNoticeSeen();closeBenefitParticipationDialog();
       if(meritBenefitData.review_status==='pending')schedulePendingBenefitReminder(45000);
     }else{
       if(st)st.innerHTML='<span class="error">Aún no aparece un beneficio registrado. Puedes asignarlo ahora o indicar que todavía no lo has definido.</span>';
     }
   }catch(e){if(st)st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
 });
 if(later)later.addEventListener('click',savePendingBenefitFromNotice);
 if(assign)assign.addEventListener('click',()=>{
   markBenefitParticipationNoticeSeen();closeBenefitParticipationDialog();setTimeout(openBenefitDialog,120);
 });
}
bindBenefitParticipationNotice();
async function loadMonthlyBenefit({strict=false}={}){
 if(!token||!navigator.onLine||!staff?.confirmed||staff?.is_placeholder)return;
 try{
  const d=await rpc('merit_my_benefit',{p_token:token});
  if(!d?.ok){if(strict)throw new Error(friendlyReason(d));return;}
  if(!d.period){setBenefitGate(false);return;}
  meritBenefitData=d;
  const card=$('#benefitCard'),saved=$('#benefitSavedText'),btn=$('#benefitOpenBtn');
  if(d.benefit_required===false){setBenefitGate(false);card?.classList.add('hidden');return;}
  card?.classList.remove('hidden');
  $('#benefitCardText').textContent='Escribe QUÉ BENEFICIO LE VAS A DAR AL GRUPO QUE GANE durante '+d.period.label+'. Debe ser el premio o apoyo que tú otorgarás en tu asignatura.';
  if(d.benefit&&d.review_status==='accepted'){setBenefitGate(false);saved.textContent='✓ Beneficio aceptado: '+d.benefit;btn.textContent='EDITAR MI BENEFICIO';}
  else if(d.benefit&&d.review_status==='pending'){setBenefitGate(false);saved.textContent='⏳ Beneficio aún por definir: '+d.benefit+'. Puedes registrar puntos, pero la aplicación seguirá recordándote que debes concretarlo.';btn.textContent='DEFINIR MI BENEFICIO';schedulePendingBenefitReminder(1200);}
  else if(d.benefit&&d.review_status==='rejected'){setBenefitGate(true);saved.textContent='⚠ Tu respuesta indica que no habrá beneficio. Para registrar puntos, asigna uno o selecciona que aún no lo has definido.';btn.textContent='REGISTRAR MI BENEFICIO';}
  else{setBenefitGate(true);saved.textContent='⚠ Aún no has registrado tu beneficio para el grupo ganador.';btn.textContent='REGISTRAR MI BENEFICIO';}
 }catch(e){if(strict)throw e;}
}
async function maybeShowWelcome(){
 if(!token||!navigator.onLine||!staff?.confirmed||staff?.is_placeholder)return;
 try{
  const b=meritBenefitData;if(b?.benefit_required!==false&&b?.benefit_complete!==true)return;
  const d=await rpc('merit_my_welcome',{p_token:token});
  if(d?.ok&&d.eligible&&!d.acknowledged&&!document.querySelector('dialog[open]'))$('#welcomeDialog')?.showModal();
 }catch(_){}
}
$('#welcomeDialog')?.addEventListener('cancel',e=>e.preventDefault());
$('#welcomeStartBtn')?.addEventListener('click',async()=>{
 const btn=$('#welcomeStartBtn'),st=$('#welcomeStatus');btn.disabled=true;st.textContent='Guardando…';
 try{const d=await rpc('merit_ack_welcome',{p_token:token});if(!d?.ok)throw new Error(friendlyReason(d));$('#welcomeDialog').close();st.textContent='';}
 catch(e){st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>';btn.disabled=false}
});
function openBenefitDialog(){
 if(!meritBenefitData?.period)return;
 $('#benefitDialogTitle').textContent='🎁 ¿QUÉ LE VAS A DAR AL GRUPO QUE GANE? · '+meritBenefitData.period.label;
 $('#benefitInput').value=meritBenefitData.benefit||'';
 $('#benefitStatus').textContent='';
 $('#benefitDialog').showModal();
}
$('#benefitOpenBtn')?.addEventListener('click',openBenefitDialog);
$('#benefitCancelBtn')?.addEventListener('click',()=>{if(!benefitGateActive){$('#benefitDialog').close();if(meritBenefitData?.review_status==='pending')schedulePendingBenefitReminder(45000)}});
$('#benefitDialog')?.addEventListener('cancel',e=>{if(benefitGateActive)e.preventDefault()});
$('#benefitSaveBtn')?.addEventListener('click',async()=>{
 const st=$('#benefitStatus'),btn=$('#benefitSaveBtn'),benefit=$('#benefitInput').value.trim();
 if(benefit.length<3){st.innerHTML='<span class="error">Escribe qué beneficio le vas a dar al grupo que gane.</span>';return}
 const normalizedBenefit=benefit.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
 const noBenefitPatterns=[
   /^(ninguno|ninguna|nada|no aplica|sin beneficio|sin premio|no doy|no dare|no doy nada|no dare nada)$/,
   /(^| )(ningun|ninguna) (beneficio|premio)( |$)/,
   /(^| )no (doy|dare|dara|daremos|pienso dar|voy a dar) (nada|beneficio|premio)( |$)/,
   /(^| )no (hay|habra|va a haber) (beneficio|premio)( |$)/,
   /(^| )sin (ningun )?(beneficio|premio)( |$)/
 ];
 if(noBenefitPatterns.some(rx=>rx.test(normalizedBenefit))){
   st.innerHTML='<span class="error">Debes contemplar algún beneficio para el grupo ganador. Si indicas que no habrá beneficio, no podrás registrar puntos.</span>';
   return;
 }
 btn.disabled=true;st.textContent='Guardando…';
 try{
  const d=await rpc('merit_save_my_benefit',{p_token:token,p_benefit:benefit});
  if(!d?.ok)throw new Error(d?.reason||'No se pudo guardar.');
  meritBenefitData.benefit=d.benefit;
  meritBenefitData.review_status=d.review_status||'pending';
  meritBenefitData.review_reason=d.review_reason||null;
  meritBenefitData.benefit_complete=d.benefit_complete===true;
  markBenefitParticipationNoticeSeen();
  const approved=meritBenefitData.review_status==='accepted';
  const blocked=meritBenefitData.review_status==='rejected';
  setBenefitGate(blocked);
  if(approved){
    $('#benefitSavedText').textContent='✓ Beneficio preaprobado automáticamente: '+d.benefit;
    $('#benefitOpenBtn').textContent='EDITAR MI BENEFICIO';
    st.innerHTML='<span class="success">✓ Beneficio válido. Ya puedes registrar puntos.</span>';
    setTimeout(()=>$('#benefitDialog').close(),900);
  }else if(meritBenefitData.review_status==='rejected'){
    $('#benefitSavedText').textContent='⚠ Este texto no puede habilitar puntos: '+(meritBenefitData.review_reason||'Registra un beneficio concreto.');
    $('#benefitOpenBtn').textContent='REGISTRAR OTRO BENEFICIO';
    st.innerHTML='<span class="error">'+escapeHtml(meritBenefitData.review_reason||'Registra un beneficio concreto para continuar.')+'</span>';
  }else{
    $('#benefitSavedText').textContent='⏳ Beneficio aún por definir: '+d.benefit+'. Puedes registrar puntos, pero la aplicación seguirá recordándote que debes concretarlo.';
    $('#benefitOpenBtn').textContent='DEFINIR MI BENEFICIO';
    st.innerHTML='<span class="muted">Puedes seguir registrando puntos. No olvides definir tu beneficio para el grupo ganador.</span>';
    setTimeout(()=>{if($('#benefitDialog')?.open)$('#benefitDialog').close();schedulePendingBenefitReminder(45000)},900);
  }
 }catch(e){st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
 finally{btn.disabled=false}
});

function tieVoteLabel(issue){
 const labels={cleanliness:'Limpieza',uniform:'Uniforme',punctuality:'Puntualidad',coexistence:'Convivencia',responsibility:'Responsabilidad',attitude:'Actitud',institutional_participation:'Participación institucional'};
 if(issue.issue_key==='annual')return 'Campeón anual';
 return issue.issue_type==='overall'?'Mérito del Mes':(labels[issue.criterion_code]||'Reconocimiento');
}
async function castTieVote(issueId,groupCode){
 const st=$('#tieVoteStatus');
 if(!navigator.onLine){if(st)st.innerHTML='<span class="error">Necesitas internet para votar.</span>';return}
 if(!confirm('¿Confirmas tu voto por el grupo '+groupCode+'?\n\nTu voto quedará registrado y no podrá cambiarse.'))return;
 try{
  if(st)st.textContent='Registrando voto…';
  const d=await rpc('merit_cast_tie_vote',{p_token:token,p_issue_id:issueId,p_group_code:groupCode});
  if(!d?.ok){
   const msgs={already_voted:'Tu voto para este desempate ya fue registrado.',vote_not_open:'Esta votación ya fue cerrada.',not_eligible:'Tu acceso no está incluido en esta votación.',invalid_candidate:'Ese grupo no pertenece a este desempate.'};
   throw new Error(msgs[d?.reason]||d?.reason||'No se pudo registrar el voto.');
  }
  if(st)st.innerHTML='<span class="success">✓ Voto registrado correctamente.</span>';
  await refreshTieVotes();
 }catch(e){if(st)st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
}
async function refreshTieVotes(){
 const card=$('#tieVoteCard'),box=$('#tieVoteContent'),st=$('#tieVoteStatus');
 if(!card||!box||!token)return;
 if(!navigator.onLine){
  if(!card.classList.contains('hidden')&&st)st.innerHTML='<span class="muted">Conéctate a internet para emitir tu voto.</span>';
  return;
 }
 try{
  const d=await rpc('merit_pending_tie_votes',{p_token:token});
  if(!d?.ok){card.classList.add('hidden');return}
  const sessions=Array.isArray(d.sessions)?d.sessions:[];
  const useful=sessions.filter(s=>Array.isArray(s.issues)&&s.issues.length);
  if(!useful.length){card.classList.add('hidden');box.innerHTML='';if(st)st.textContent='';return}
  card.classList.remove('hidden');
  box.innerHTML=useful.map(s=>'<div class="tie-vote-session"><b>'+escapeHtml(s.period_label||'Cierre mensual')+'</b>'+
    s.issues.map(issue=>'<div class="tie-vote-issue"><b>'+escapeHtml(tieVoteLabel(issue))+'</b>'+
      (issue.has_voted
       ?'<div class="tie-voted success">✓ Voto registrado: Grupo '+escapeHtml(issue.my_vote||'')+'</div>'
       :'<div class="tie-vote-options">'+(issue.candidates||[]).map(c=>'<button type="button" class="secondary tieVoteChoice" data-issue="'+escapeHtml(issue.issue_id)+'" data-group="'+escapeHtml(c.group_code)+'">Grupo '+escapeHtml(c.group_code)+'</button>').join('')+'</div>')+
    '</div>').join('')+'</div>').join('');
  $$('.tieVoteChoice').forEach(b=>b.onclick=()=>castTieVote(b.dataset.issue,b.dataset.group));
  if(st)st.textContent='';
 }catch(e){
  if(st)st.innerHTML='<span class="error">No se pudo consultar la votación: '+escapeHtml(e.message||e)+'</span>';
 }
}



function urlBase64ToUint8Array(base64String){
 const padding='='.repeat((4-base64String.length%4)%4);
 const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
 const raw=atob(base64);return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));
}
async function meritVapidPublicKey(){
 const r=await fetch(SUPABASE_URL+'/functions/v1/merit-push',{method:'GET',headers:{apikey:SUPABASE_KEY},cache:'no-store'});
 if(!r.ok)throw new Error('No se pudo preparar el servicio de notificaciones.');
 const d=await r.json();if(!d?.public_key)throw new Error('No se encontró la llave pública de notificaciones.');
 return d.public_key;
}
async function registerMeritPushSubscription(){
 const reg=await navigator.serviceWorker.ready;
 let sub=await reg.pushManager.getSubscription();
 if(!sub){
   const key=await meritVapidPublicKey();
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(key)});
 }
 const j=sub.toJSON(),keys=j.keys||{};
 const d=await rpc('merit_register_push',{
   p_token:token,p_endpoint:sub.endpoint,p_p256dh:keys.p256dh||'',p_auth:keys.auth||'',p_user_agent:navigator.userAgent
 });
 if(!d?.ok)throw new Error(d?.reason||'No se pudo registrar este dispositivo para notificaciones.');
 return true;
}
async function ensureNotificationGate(){
 if(!token||!staff||staff.is_placeholder||cachedMustChange())return;
 if(document.querySelector('dialog[open]'))return;
 try{if(localStorage.getItem(NOTIFICATION_SKIP_KEY)==='1'||sessionStorage.getItem(NOTIFICATION_SKIP_KEY)==='1')return}catch(_){}
 const dlg=$('#notificationDialog'),st=$('#notificationStatus'),help=$('#notificationHelp');
 if(!dlg)return;
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
   help.innerHTML='<b>Este navegador no permite notificaciones para esta app.</b><br>En iPhone/iPad, agrega Mérito Docentes a la pantalla de inicio y ábrela desde ahí.';
   if(!dlg.open)dlg.showModal();return;
 }
 try{
   const reg=await navigator.serviceWorker.ready;
   const sub=await reg.pushManager.getSubscription();
   if(Notification.permission==='granted'&&sub){
     await registerMeritPushSubscription();
     if(dlg.open)dlg.close();return;
   }
 }catch(_){}
 if(Notification.permission==='denied'){
   help.innerHTML='<b>Las notificaciones están bloqueadas.</b><br>Debes habilitarlas en la configuración del navegador/dispositivo para continuar.';
 }else{
   help.textContent='Al tocar “Activar notificaciones” el dispositivo te pedirá permiso.';
 }
 if(st)st.textContent='';
 if(!dlg.open)dlg.showModal();
}
async function enableMeritNotifications(){
 const st=$('#notificationStatus'),btn=$('#enableNotificationsBtn');
 if(btn)btn.disabled=true;if(st)st.textContent='Activando notificaciones…';
 try{
   if(!navigator.onLine)throw new Error('Necesitas internet para activar las notificaciones.');
   if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))throw new Error('Este navegador no admite notificaciones. En iPhone/iPad instala la app en la pantalla de inicio.');
   const permission=await Notification.requestPermission();
   if(permission!=='granted')throw new Error('Debes permitir las notificaciones para continuar.');
   await registerMeritPushSubscription();
   if(st)st.innerHTML='<span class="success">✓ Notificaciones activadas correctamente.</span>';
   setTimeout(()=>{$('#notificationDialog')?.close()},500);
 }catch(e){if(st)st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
 finally{if(btn)btn.disabled=false}
}
function openPinDialog(needsProfile,currentPin=''){
 const dlg=$('#pinDialog'),fields=$('#profileFields');
 dlg.dataset.needsProfile=needsProfile?'1':'0';
 fields.classList.toggle('hidden',!needsProfile);
 $('#pinDialogTitle').textContent=needsProfile?'Completa tu registro':'Cambia tu NIP temporal';
 $('#pinDialogText').textContent=needsProfile
  ?'Captura tus datos y cambia el NIP impreso por uno personal.'
  :'Tu NIP fue restablecido. Conservamos tu nombre y asignatura; solo elige un NIP nuevo.';
 $('#saveNewPin').textContent=needsProfile?'GUARDAR DATOS Y NUEVO NIP':'GUARDAR NUEVO NIP';
 $('#currentPin').value=currentPin||'';
 $('#newPin').value='';$('#newPinConfirm').value='';$('#pinChangeStatus').textContent='';
 if(!dlg.open)dlg.showModal();
}


$('#showRegisterBtn')?.addEventListener('click',()=>{
 $('#selfRegisterPanel')?.classList.remove('hidden');
 $('#existingLoginPanel')?.classList.add('hidden');
 $('#registrationSuccess')?.classList.add('hidden');
});
$('#showLoginBtn')?.addEventListener('click',()=>{
 $('#existingLoginPanel')?.classList.remove('hidden');
 $('#selfRegisterPanel')?.classList.add('hidden');
 $('#registrationSuccess')?.classList.add('hidden');
});
const registerFunctionEl=$('#registerFunction'),registerSubjectEl=$('#registerSubject');
function refreshRegistrationRoleUI(){
 const fn=registerFunctionEl?.value||'';
 const isTeacher=fn==='docente',isSpecial=['orientacion','prefectura','subdireccion','udei','trabajo_social'].includes(fn);
 $('#registerSubjectWrap')?.classList.toggle('hidden',!isTeacher);
 $('#registerSpecialInfo')?.classList.toggle('hidden',!isSpecial);
 if(!isTeacher&&registerSubjectEl)registerSubjectEl.value='';
}
registerFunctionEl?.addEventListener('change',refreshRegistrationRoleUI);

let selfRegistrationBusy=false;
$('#registerTeacherBtn')?.addEventListener('click',async()=>{
 if(selfRegistrationBusy)return;
 const name=$('#registerName')?.value.trim()||'';
 const staffFunction=$('#registerFunction')?.value||'';
 const subject=staffFunction==='docente'?($('#registerSubject')?.value.trim()||''):'';
 const pin=$('#registerPin')?.value.trim()||'';
 const confirmPin=$('#registerPinConfirm')?.value.trim()||'';
 const st=$('#registerStatus'),btn=$('#registerTeacherBtn');
 if(st)st.textContent='';
 if(!isInstalledMeritApp())return configureAccessLanding();
 if(!navigator.onLine)return st.innerHTML='<span class="error">Necesitas internet para crear tu acceso.</span>';
 if(name.length<3)return st.innerHTML='<span class="error">Escribe tu nombre completo.</span>';
 if(!['docente','orientacion','prefectura','subdireccion','udei','trabajo_social'].includes(staffFunction))return st.innerHTML='<span class="error">Selecciona tu función en la escuela.</span>';
 if(staffFunction==='docente'&&!subject)return st.innerHTML='<span class="error">Selecciona o escribe tu asignatura.</span>';
 if(!/^\d{4}$/.test(pin))return st.innerHTML='<span class="error">Tu PIN debe tener 4 dígitos.</span>';
 if(pin!==confirmPin)return st.innerHTML='<span class="error">Los PIN no coinciden.</span>';
 selfRegistrationBusy=true;btn.disabled=true;btn.textContent='CREANDO ACCESO…';
 const registrationKeyName='meritSelfRegistrationKeyV1';
 let registrationKey=sessionStorage.getItem(registrationKeyName)||'';
 if(!registrationKey){registrationKey=crypto?.randomUUID?.()||('00000000-0000-4000-8000-'+Date.now().toString().padStart(12,'0').slice(-12));sessionStorage.setItem(registrationKeyName,registrationKey)}
 try{
  const d=await rpc('merit_self_register_teacher',{p_display_name:name,p_pin:pin,p_staff_function:staffFunction,p_subject_area:subject||null,p_registration_key:registrationKey});
  if(!d?.ok){
   const msgs={invalid_name:'Revisa tu nombre.',invalid_pin:'El PIN debe tener 4 dígitos.',invalid_staff_function:'Selecciona una función válida.',subject_required:'Selecciona o escribe tu asignatura.'};
   throw new Error(msgs[d?.reason]||'No se pudo crear el acceso.');
  }
  token=d.installation_token;staff=d.staff;accessState=null;rememberSession=true;
  specialPointsAccess=d.special_points?{enabled:true,mode:d.special_mode||'exclusive',min_points:-50,max_points:50}:{enabled:false,mode:'normal',min_points:-50,max_points:50};
  saveSessionToken(token);cacheSession(false);
  logMeritAccess('registered',staff?.staff_code||d.staff_code||'');
  $('#generatedStaffCode').textContent=d.staff_code||staff?.staff_code||'—';
  sessionStorage.removeItem(registrationKeyName);
  $('#selfRegisterPanel').classList.add('hidden');
  $('#existingLoginPanel').classList.add('hidden');
  $('#registrationSuccess').classList.remove('hidden');
  $('#registerPin').value='';$('#registerPinConfirm').value='';
  if($('#registerFunction'))$('#registerFunction').value='';
  if($('#registerSubject'))$('#registerSubject').value='';
  refreshRegistrationRoleUI();
 }catch(e){st.innerHTML='<span class="error">'+escapeHtml(e.message||String(e))+'</span>'}
 finally{selfRegistrationBusy=false;btn.disabled=false;btn.textContent='GENERAR MI ACCESO'}
});
$('#finishRegistrationBtn')?.addEventListener('click',async()=>{
 $('#activation').classList.add('hidden');
 await loadSpecialPointsAccess();
 showCapture();
 setTimeout(ensureNotificationGate,180);
 syncPending();
});

$('#activateBtn').onclick=async()=>{
 const staffCode=$('#staffCode').value.trim(),pin=$('#activationCode').value.trim(),st=$('#activationStatus');
 st.textContent='';
 if(!navigator.onLine)return st.innerHTML='<span class="error">Necesitas internet para iniciar sesión o recuperar el acceso.</span>';
 if(!/^\d{6}$/.test(staffCode))return st.innerHTML='<span class="error">Escribe tu ID de 6 dígitos.</span>';
 if(!/^\d{4}$/.test(pin))return st.innerHTML='<span class="error">Escribe tu NIP de 4 dígitos.</span>';
 try{
  const d=await rpc('merit_login_device',{p_staff_code:staffCode,p_pin:pin});
  if(!d?.ok){
   if(d?.reason==='trial_expired'||d?.reason==='not_confirmed'){showActivation(true);return;}
   const msgs={invalid_credentials:'ID o NIP incorrectos.',trial_not_open:'Este acceso de prueba solo está habilitado durante el Consejo Técnico del 25 de septiembre.'};
   throw new Error(msgs[d?.reason]||'No se pudo ingresar.');
  }
  token=d.installation_token;staff=d.staff;accessState=d.access||null;
  logMeritAccess('login',staff?.staff_code||staffCode);
  // Cada inicio con ID/NIP sustituye por completo cualquier docente anterior.
  localStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(STAFF_CACHE_KEY);sessionStorage.removeItem(STAFF_CACHE_KEY);
  localStorage.removeItem(SETUP_CACHE_KEY);sessionStorage.removeItem(SETUP_CACHE_KEY);
  // Un folio provisional NO se recuerda entre aperturas. Solo después de la
  // autorización formal del Profr. Jaime puede mantenerse la sesión.
  rememberSession=!!($('#rememberSession')?.checked!==false && staff?.confirmed===true && staff?.is_placeholder===false);
  saveSessionToken(token);cacheSession(!!d.must_change_pin);
  $('#staffCode').value='';$('#activationCode').value='';
  if(needsProfileSetup()){
    $('#activation').classList.add('hidden');
    $('#capture').classList.add('hidden');
    openPinDialog(true,pin);
    return;
  }
  showCapture();
  if(d.must_change_pin && !(staff?.is_placeholder&&!staff?.confirmed))setTimeout(()=>openPinDialog(false,pin),80);
  syncPending();
 }catch(e){st.innerHTML=`<span class="error">${e.message||e}</span>`}
};

$('#forgetDevice').onclick=()=>{
 if(confirm('¿Desvincular este dispositivo? Para volver a usarlo necesitarás tu ID y NIP vigentes.')){
  clearSessionToken();
  localStorage.removeItem(STAFF_CACHE_KEY);sessionStorage.removeItem(STAFF_CACHE_KEY);
  localStorage.removeItem(SETUP_CACHE_KEY);sessionStorage.removeItem(SETUP_CACHE_KEY);
  location.reload();
 }
};

$$('#gradeButtons button').forEach(b=>b.onclick=()=>{
 grade=Number(b.dataset.grade);group=null;
 const gc=$('#selectedGroupConfirm');if(gc)gc.textContent='';
 $$('#gradeButtons button').forEach(x=>x.classList.toggle('active',x===b));renderGroups();
});
function renderGroups(){
 const box=$('#groupButtons');box.innerHTML='';if(!grade)return;
 const start=grade*10+1;
 for(let n=start;n<=start+5;n++){
  const b=document.createElement('button');b.className='yellow';b.textContent=n;
  b.onclick=()=>{group=String(n);[...box.children].forEach(x=>x.classList.toggle('active',x===b));$('#selectedGroupConfirm').textContent=`✓ Grupo ${group} seleccionado`};
  box.appendChild(b);
 }
}

function selectMeritPointButton(b){
 if(!b||b.disabled)return;
 points=b.dataset.points===''?null:Number(b.dataset.points);
 Array.from(document.querySelectorAll('#pointButtons button')).forEach(x=>x.classList.toggle('active',x===b));
 $('#reasonWrap')?.classList.toggle('hidden',points===null);
}
// Keep delegation, but also bind each button directly. Some installed iOS PWAs can
// preserve an older event tree after an app update; the direct handler self-heals
// point selection without changing or revoking the saved teacher session.
const pointButtonContainer=$('#pointButtons');
if(pointButtonContainer){
 pointButtonContainer.addEventListener('click',event=>{
  const b=event.target.closest('button[data-points]');
  if(!b||!pointButtonContainer.contains(b))return;
  event.preventDefault();selectMeritPointButton(b);
 });
 pointButtonContainer.querySelectorAll('button[data-points]').forEach(b=>{
  b.addEventListener('pointerup',event=>{
   if(event.pointerType==='touch'||event.pointerType==='pen'){event.preventDefault();selectMeritPointButton(b)}
  });
 });
}

const criteriaNames={cleanliness:'Limpieza',uniform:'Uniforme',punctuality:'Puntualidad',coexistence:'Convivencia',responsibility:'Responsabilidad',attitude:'Actitud',institutional_participation:'Participación institucional'};
function selectedCriteria(){return $$('#criteria input:checked').map(x=>x.value)}

let reviewBusy=false;
function captureNotice(message){
 const el=$('#captureStatus');el.textContent=message;el.setAttribute('role','status');el.setAttribute('aria-live','polite');
 el.scrollIntoView?.({block:'nearest'});
}
function benefitCaptureNotice(){
 const d=meritBenefitData;
 if(d?.review_status==='pending')return 'Tu beneficio está pendiente de revisión. Los puntos se habilitarán cuando sea aprobado.';
 if(d?.review_status==='rejected')return 'Tu beneficio necesita corregirse: '+(d.review_reason||'Debes indicar qué le darás al grupo ganador')+'. Registra una propuesta concreta para continuar.';
 return 'Primero registra QUÉ BENEFICIO LE VAS A DAR AL GRUPO QUE GANE para habilitar la asignación de puntos.';
}
function openCaptureConfirmation(){
 const dlg=$('#confirmDialog');
 // Optional prompts must not cover the confirmation on small screens.
 for(const id of ['notificationDialog','welcomeDialog'])if($('#'+id)?.open)$('#'+id).close();
 try{if(typeof dlg.showModal==='function'){if(!dlg.open)dlg.showModal();return;}}catch(e){console.warn('Confirmación compatible:',e.message)}
 dlg.classList.add('merit-confirm-fallback');dlg.setAttribute('open','');
}
function closeCaptureConfirmation(){
 const dlg=$('#confirmDialog');if(typeof dlg.close==='function')dlg.close();else dlg.removeAttribute('open');dlg.classList.remove('merit-confirm-fallback');
}
$('#reviewBtn').onclick=async()=>{
 if(reviewBusy)return;
 const btn=$('#reviewBtn'),label=btn.textContent;
 reviewBusy=true;btn.disabled=true;btn.textContent='REVISANDO…';captureNotice('Revisando el registro…');
 try{
 if(!group){captureNotice('Selecciona un grupo.');return;}
 const cs=selectedCriteria(),reason=$('#reason').value.trim();
 if(points!==null&&!reason){captureNotice('Escribe el motivo de los puntos.');return;}
 if(points===15&&!validExtraordinaryNote(reason)){captureNotice('Explica qué hizo el grupo para merecer los +15 puntos; no repitas el criterio.');return;}
 if(points===null&&!cs.length){captureNotice('Selecciona puntos o al menos un reconocimiento.');return;}
 $('#confirmSummary').innerHTML=`<p><b>Grupo:</b> ${group}</p><p><b>Puntos:</b> ${points===null?'Sin puntos':points>0?'+'+points:points}</p><p role="status">Comprobando tu acceso… Todavía no se han registrado puntos.</p>`;
 $('#sendConfirm').disabled=true;
 openCaptureConfirmation();
 // Update checks run independently; an update cannot reload an open confirmation.
 checkMeritUpdate().catch(()=>{});
 let reviewedDevice=null,connectionFallback=false;
 if(navigator.onLine){
  try{
   const checked=await Promise.all([loadMonthlyBenefit({strict:true}),rpc('merit_device_info',{p_token:token})]);
   reviewedDevice=checked[1];
  }catch(e){
   if(staff&&transientConnectionError(e))connectionFallback=true;
   else throw e;
  }
 }
 if(!$('#confirmDialog').open)return;
 if(benefitGateActive){
  closeCaptureConfirmation();
  captureNotice(benefitCaptureNotice());
  if(meritBenefitData?.review_status!=='pending'&&navigator.onLine&&!$('#benefitDialog')?.open)openBenefitDialog();
  return;
 }
 if(mustCompleteFormalSetup()){
  closeCaptureConfirmation();
  $('#captureStatus').innerHTML='<span class="error">Antes de continuar, completa el cambio de NIP.</span>';
  if(navigator.onLine)openPinDialog(!!staff?.is_placeholder);
  return;
 }
 if(navigator.onLine&&!connectionFallback){
  try{
   const d=reviewedDevice;
   if(!d?.ok){
    closeCaptureConfirmation();if(d?.reason==='unauthorized'||d?.reason==='staff_inactive'){clearSessionToken();token='';showActivation();$('#activationStatus').textContent=friendlyReason(d)}else captureNotice(friendlyReason(d));return;
   }
   staff=d.staff;accessState=d.access||null;cacheSession(!!d.must_change_pin);
   if(accessState?.can_capture===false){closeCaptureConfirmation();captureNotice(accessState.message||'Tu cuenta no tiene autorización para registrar en este periodo. Consulta al Profr. Jaime.');return;}
   if(needsProfileSetup() || (d.must_change_pin && !(staff?.is_placeholder&&!staff?.confirmed))){
    closeCaptureConfirmation();$('#captureStatus').innerHTML='<span class="error">Antes de continuar, completa tu registro y cambia tu NIP.</span>';
    openPinDialog(needsProfileSetup());return;
   }
  }catch(e){closeCaptureConfirmation();captureNotice('No se pudo revisar tu acceso: '+e.message+'. Vuelve a tocar REVISAR Y REGISTRAR.');return;}
 }
 $('#confirmSummary').innerHTML=`<p><b>Docente:</b> ${escapeHtml(staff?.display_name||('ID '+staff?.staff_code))}</p><p><b>Grupo:</b> ${group}</p><p><b>Puntos:</b> ${points===null?'Sin puntos':points>0?'+'+points:points}</p>${points!==null?`<p><b>Motivo:</b> ${escapeHtml(reason)}</p>`:''}<p><b>Reconocimientos:</b> ${cs.length?cs.map(x=>criteriaNames[x]).join(', '):'Ninguno'}</p><p class="muted">${navigator.onLine&&!connectionFallback?'Se guardará en línea.':'Conexión inestable: quedará pendiente y se sincronizará automáticamente.'}</p>`;
 captureNotice('Revisa el resumen y pulsa CONFIRMAR Y GUARDAR.');
 $('#sendConfirm').disabled=false;
 openCaptureConfirmation();
 }catch(e){closeCaptureConfirmation();captureNotice('No se pudo comprobar el registro: '+(e.message||e)+'. No se enviaron puntos. Vuelve a tocar REVISAR Y REGISTRAR.');}
 finally{reviewBusy=false;btn.disabled=false;btn.textContent=label;}
};
$('#cancelConfirm').onclick=closeCaptureConfirmation;

function resetCapture(){
 points=null;
 if($('#unlimitedMeritAmount'))$('#unlimitedMeritAmount').value='';
 Array.from(document.querySelectorAll('#pointButtons button')).forEach(x=>x.classList.toggle('active',x.dataset.points===''));
 $('#reason').value='';$('#reasonWrap').classList.add('hidden');
 Array.from(document.querySelectorAll('#criteria input')).forEach(x=>x.checked=false);
}
function showSaved(item,offline){
 closeCaptureConfirmation();
 $('#captureStatus').innerHTML=offline
  ?'<span class="success">✓ Guardado en este dispositivo. Se enviará automáticamente al recuperar internet.</span>'
  :'<span class="success">✓ Registro guardado correctamente.</span>';
 const txt=`Grupo ${item.group} · ${item.points===null?'sin puntos':item.points>0?'+'+item.points:item.points}${item.criteria.length?' · '+item.criteria.map(x=>criteriaNames[x]).join(', '):''}${offline?' · Pendiente de sincronizar':''}`;
 $('#lastRecordText').textContent=txt;$('#lastRecord').classList.remove('hidden');resetCapture();updateOfflineUI();
}

$('#sendConfirm').onclick=async()=>{
 if(reviewBusy||$('#sendConfirm').disabled)return;
 const btn=$('#sendConfirm');btn.disabled=true;
 const item={
  eventId:eventId(),
  capturedAt:new Date().toISOString(),
  group,
  points,
  reason:points===null?null:points===15?addExtraordinaryJustification('',$('#reason').value.trim()):$('#reason').value.trim(),
  criteria:selectedCriteria()
 };
 try{
  if(!navigator.onLine){
   queueMovement(item);showSaved(item,true);return;
  }
  try{
   const d=await rpc('merit_register_movement',{
    p_token:token,p_group_code:item.group,p_points:item.points,p_reason:item.reason,p_criteria:item.criteria,
    p_client_event_id:item.eventId,p_captured_at:item.capturedAt
   });
   if(!d?.ok){
    if(d.reason==='pin_change_required')openPinDialog(!!staff?.is_placeholder);
    throw new Error(friendlyReason(d));
   }
   showSaved(item,false);
  }catch(e){
   if(!navigator.onLine||/conexión|internet|tardó|Failed to fetch|Network/i.test(e.message||'')){
    queueMovement(item);showSaved(item,true);
   }else throw e;
  }
 }catch(e){
  closeCaptureConfirmation();
  $('#captureStatus').innerHTML=`<span class="error">${e.message||e}</span>`;
 }finally{btn.disabled=false}
};

$('#saveNewPin').onclick=async()=>{
 const needsProfile=$('#pinDialog').dataset.needsProfile==='1';
 const firstName=$('#profileFirstName').value.trim(),firstSurname=$('#profileFirstSurname').value.trim(),subject=$('#profileSubject').value.trim();
 const current=$('#currentPin').value.trim(),next=$('#newPin').value.trim(),confirmPin=$('#newPinConfirm').value.trim(),st=$('#pinChangeStatus');
 st.textContent='';
 if(!navigator.onLine)return st.innerHTML='<span class="error">Necesitas internet para cambiar el NIP de forma segura.</span>';
 if(needsProfile&&!firstName)return st.innerHTML='<span class="error">Escribe tu nombre.</span>';
 if(needsProfile&&!firstSurname)return st.innerHTML='<span class="error">Escribe tu primer apellido.</span>';
 if(needsProfile&&!subject)return st.innerHTML='<span class="error">Escribe tu asignatura.</span>';
 if(!/^\d{4}$/.test(current))return st.innerHTML='<span class="error">Escribe tu NIP temporal de 4 dígitos.</span>';
 if(!/^\d{4}$/.test(next))return st.innerHTML='<span class="error">El nuevo NIP debe tener 4 dígitos.</span>';
 if(next!==confirmPin)return st.innerHTML='<span class="error">Los nuevos NIP no coinciden.</span>';
 try{
  const d=needsProfile
   ?await rpc('merit_complete_profile_and_change_pin',{p_token:token,p_current_pin:current,p_new_pin:next,p_first_name:firstName,p_first_surname:firstSurname,p_subject_area:subject})
   :await rpc('merit_change_pin',{p_token:token,p_current_pin:current,p_new_pin:next});
  if(!d?.ok){
   const msgs={invalid_current_pin:'El NIP temporal no es correcto.',same_pin:'El nuevo NIP debe ser diferente al temporal.',invalid_new_pin:'El nuevo NIP debe tener 4 dígitos.'};
   throw new Error(msgs[d?.reason]||'No se pudo cambiar el NIP.');
  }
  if(needsProfile){
   staff.display_name=d.display_name||staff.display_name;staff.subject_area=d.subject_area||staff.subject_area;staff.is_placeholder=false;
  }
  cacheSession(false);
  st.innerHTML='<span class="success">✓ Datos guardados correctamente.</span>';
  setTimeout(()=>{
    $('#pinDialog').close();
    showCapture();
    setTimeout(ensureNotificationGate,121);
    syncPending();
  },450);
 }catch(e){st.innerHTML=`<span class="error">${e.message||e}</span>`}
};

async function checkSystemReady(){
 const title=$('#systemReadyTitle'),detail=$('#systemReadyDetail'),btn=$('#systemReadyRefresh');
 if(!title||!detail)return;
 if(!navigator.onLine){
  title.textContent='Modo sin internet';
  detail.textContent='Puedes capturar; se sincronizará al volver la señal';
  if(btn)btn.disabled=true;return;
 }
 if(btn)btn.disabled=true;title.textContent='Comprobando…';detail.textContent='Conectando';
 try{
  const d=await rpc('merit_current_period_status',{});
  if(d?.active){title.textContent='✓ Sistema listo para registrar';detail.textContent=d.label||'Periodo activo'}
  else{title.textContent='Periodo sin iniciar';detail.textContent='Hoy no se aceptan registros en línea'}
 }catch(e){title.textContent='No se pudo comprobar';detail.textContent=e.message||String(e)}
 finally{if(btn)btn.disabled=false}
}
$('#notificationLaterBtn')?.addEventListener('click',()=>{
 try{localStorage.setItem(NOTIFICATION_SKIP_KEY,'1')}catch(_){try{sessionStorage.setItem(NOTIFICATION_SKIP_KEY,'1')}catch(__){}}
 $('#notificationDialog')?.close();
});
$('#systemReadyRefresh')?.addEventListener('click',checkSystemReady);
$('#offlineRetry')?.addEventListener('click',()=>{
 if(syncing||!token||!navigator.onLine)return;
 const q=getQueue();
 for(const item of q){
  if(Number(item.points)!==15||validExtraordinaryReason(item.reason))continue;
  const note=window.prompt('Grupo '+item.group+' · +15 puntos pendientes. Describe qué ocurrió para completar este registro (no incluyas nombres de alumnos).', '');
  if(note===null)continue;
  const label=String(item.reason||'').split(EXTRAORDINARY_MARKER)[0].trim();
  if(!validExtraordinaryNote(note,label)||note.trim().length>220){
   window.alert('Escribe una explicación concreta de hasta 220 caracteres. El movimiento se conservará como pendiente.');continue;
  }
  item.reason=addExtraordinaryJustification(label,note);delete item.error;
 }
 saveQueue(q);syncPending();
});

window.addEventListener('online',()=>{updateOfflineUI();checkDevice();syncPending();refreshTieVotes()});
window.addEventListener('offline',()=>{updateOfflineUI();checkSystemReady()});
setInterval(()=>{if(document.visibilityState!=='visible'||!navigator.onLine)return;if(getQueue().length)syncPending();if(token){checkDevice();refreshTieVotes()}},180000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigator.onLine&&token){checkDevice();refreshTieVotes()}});

function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])}

let movementReviewSelected='';
function formatMeritMovementTime(v){
 try{return new Date(v).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})}catch(_){return ''}
}
async function loadTodayMovementsForReview(){
 const box=$('#movementReviewList'),st=$('#movementReviewStatus');
 movementReviewSelected='';
 if(box)box.innerHTML='<p class="muted">Cargando movimientos de hoy…</p>';
 if(st)st.textContent='';
 if(!navigator.onLine){if(st)st.innerHTML='<span class="error">Necesitas internet para enviar una aclaración.</span>';return}
 try{
  const d=await rpc('merit_my_today_movements',{p_token:token});
  if(!d?.ok)throw new Error(d?.reason||'No se pudieron consultar tus movimientos.');
  const rows=Array.isArray(d.movements)?d.movements:[];
  if(!rows.length){box.innerHTML='<p class="muted">No tienes movimientos válidos registrados hoy.</p>';return}
  box.innerHTML=rows.map(m=>{
   const pts=m.points===null||m.points===undefined?'Sin puntos':(Number(m.points)>0?'+'+m.points:String(m.points));
   const crit=(Array.isArray(m.criteria)?m.criteria:[]).map(x=>criteriaNames[x]||x).join(', ');
   const disabled=m.review_pending?'disabled':'';
   return '<label class="criterion" style="display:block;margin:8px 0;padding:10px"><input class="movementReviewChoice" type="radio" name="movementReview" value="'+escapeHtml(m.id)+'" '+disabled+'> <b>Grupo '+escapeHtml(m.group_code)+'</b> · '+escapeHtml(pts)+' · '+escapeHtml(formatMeritMovementTime(m.captured_at||m.created_at))+
    (m.reason?'<br><span class="muted">'+escapeHtml(m.reason)+'</span>':'')+
    (crit?'<br><span class="muted">Reconocimientos: '+escapeHtml(crit)+'</span>':'')+
    (m.review_pending?'<br><span class="success">✓ Ya enviaste una solicitud para este movimiento.</span>':'')+'</label>';
  }).join('');
  $$('.movementReviewChoice').forEach(x=>x.onchange=()=>{movementReviewSelected=x.value});
 }catch(e){if(box)box.innerHTML='';if(st)st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
}
async function notifyAdminReviewRequest(requestId){
 const r=await fetch(SUPABASE_URL+'/functions/v1/merit-push',{
  method:'POST',
  headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({event:'merit_correction_request',token,request_id:requestId})
 });
 if(!r.ok)throw new Error('No se pudo confirmar la notificación al administrador.');
 return await r.json();
}
$('#reportMovementErrorBtn')?.addEventListener('click',async()=>{
 if(!navigator.onLine){$('#movementReviewQuickStatus').innerHTML='<span class="error">Necesitas internet para reportar un error.</span>';return}
 $('#movementReviewNote').value='';$('#movementReviewStatus').textContent='';
 $('#movementReviewDialog').showModal();await loadTodayMovementsForReview();
});
$('#movementReviewCancel')?.addEventListener('click',()=>$('#movementReviewDialog').close());
$('#movementReviewSend')?.addEventListener('click',async()=>{
 const st=$('#movementReviewStatus'),btn=$('#movementReviewSend'),note=$('#movementReviewNote').value.trim();
 if(!movementReviewSelected){st.innerHTML='<span class="error">Selecciona el movimiento que quieres reportar.</span>';return}
 if(note.length<3){st.innerHTML='<span class="error">Explica brevemente qué ocurrió.</span>';return}
 if(!confirm('¿Enviar esta solicitud al Comité?\n\nRecuerda: solo estás solicitando revisión. Los puntos no cambiarán hasta que el administrador la revise.'))return;
 btn.disabled=true;st.textContent='Enviando solicitud…';
 try{
  const d=await rpc('merit_request_movement_review',{p_token:token,p_movement_id:movementReviewSelected,p_note:note});
  if(!d?.ok){
   const msgs={same_day_only:'Solo puedes solicitar revisión el mismo día del movimiento.',already_requested:'Ya existe una solicitud pendiente para ese movimiento.',note_required:'Explica brevemente qué ocurrió.',movement_not_valid:'Ese movimiento ya no está vigente.'};
   throw new Error(msgs[d?.reason]||d?.reason||'No se pudo enviar la solicitud.');
  }
  let notified=true;try{await notifyAdminReviewRequest(d.request_id)}catch(_){notified=false}
  st.innerHTML='<span class="success">✓ Solicitud enviada al Comité.'+(notified?' Se notificó al administrador.':' Quedó registrada aunque no se pudo confirmar la notificación push.')+'</span>';
  $('#movementReviewQuickStatus').innerHTML='<span class="success">✓ Aclaración enviada para revisión.</span>';
  await loadTodayMovementsForReview();
  setTimeout(()=>$('#movementReviewDialog')?.close(),900);
 }catch(e){st.innerHTML='<span class="error">'+escapeHtml(e.message||e)+'</span>'}
 finally{btn.disabled=false}
});

$('#enableNotificationsBtn')?.addEventListener('click',enableMeritNotifications);
if($('#rememberSession'))$('#rememberSession').checked=rememberSession||(!rememberedToken&&!sessionToken);
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('service-worker.js?v=87',{updateViaCache:'none'}).then(reg=>{meritWorkerRegistration=reg}).catch(()=>{});
 navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='MERIT_APP_UPDATED')checkMeritUpdate()});
 navigator.serviceWorker.addEventListener('controllerchange',()=>checkMeritUpdate());
}
updateOfflineUI();
checkDevice();

$('#teacherRankingRefresh')?.addEventListener('click',loadTeacherRanking);
setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)loadTeacherRanking()},15000);
setTimeout(checkMeritUpdate,1000);
setInterval(checkMeritUpdate,30000);
window.addEventListener('online',checkMeritUpdate);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkMeritUpdate()});
document.addEventListener('input',()=>{if(meritUpdatePending&&!meritCaptureInProgress())setTimeout(applyMeritUpdate,1000)});
document.addEventListener('click',()=>{if(meritUpdatePending&&!meritCaptureInProgress())setTimeout(applyMeritUpdate,1000)});


setInterval(()=>{if(meritNewModeEnabled())renderFormationQuick()},60000);


function showMeritUpdateWelcome(){
 try{
  if(meritMexicoDate()!=='2026-11-30')return;
  const key='meritUpdateWelcome20261130';
  if(localStorage.getItem(key)==='1')return;
  const wrap=document.createElement('div');
  wrap.className='merit-welcome-overlay';
  wrap.innerHTML='<div class="merit-welcome-modal" role="dialog" aria-modal="true" aria-labelledby="meritWelcomeTitle"><div class="merit-welcome-kicker">MÉRITO GABINO A. PALMA</div><h2 id="meritWelcomeTitle">¡Bienvenidos a la nueva actualización!</h2><p>Hoy estamos en <b>modo capacitación</b>. Puedes explorar la nueva modalidad, sumar y restar puntos libremente; <b>ningún movimiento de hoy afectará el ranking</b>.</p><p class="merit-welcome-start">Mañana, 1 de diciembre, a partir de las <b>6:30 a. m.</b> inicia oficialmente el nuevo periodo.</p><button type="button" class="merit-welcome-ok">Entendido</button></div>';
  const close=()=>{localStorage.setItem(key,'1');wrap.remove()};
  wrap.querySelector('.merit-welcome-ok').addEventListener('click',close);
  document.body.appendChild(wrap);
 }catch(_){}
}


if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(showMeritUpdateWelcome,700));else setTimeout(showMeritUpdateWelcome,700);
