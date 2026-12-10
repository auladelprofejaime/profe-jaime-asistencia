
const $$=s=>[...document.querySelectorAll(s)];
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const same=(a,b)=>String(a||'').replace(/\s+/g,'').toUpperCase()===String(b||'').replace(/\s+/g,'').toUpperCase();
function setView(id){$$('.view').forEach(v=>v.classList.toggle('active',v.id===id));$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===id));window.scrollTo({top:0,behavior:'smooth'})}
$$('[data-view]').forEach(b=>b.onclick=()=>openStudentView(b.dataset.view));


async function rawStudentPortalBundle(){
 if(!currentToken)return null;
 try{
   const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/portal_get_bundle`,{
     method:'POST',
     headers:{
       apikey:SUPABASE_PUBLISHABLE_KEY,
       Authorization:`Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
       'Content-Type':'application/json'
     },
     body:JSON.stringify({p_token:currentToken})
   });
   if(!r.ok)return null;
   return await r.json();
 }catch(e){console.warn('raw student bundle',e);return null}
}
async function refreshStudentNotices(){
 const raw=await rawStudentPortalBundle();
 if(raw?.ok&&Array.isArray(raw.notices)&&bundle){
   bundle.notices=raw.notices.map(n=>({...n,text:n.text??n.body??'',body:n.body??n.text??''}));
   renderSummary();renderNotices();
 }
}
async function openStudentView(id){
 if(id==='chat')id='home';
 if(id==='activities'&&currentToken){
   try{await refreshStudentPortal()}catch(e){console.warn('Actualización de actividades',e)}
 }else if((id==='home'||id==='notices')&&currentToken){
   await refreshStudentNotices();
 }
 if(await enforceStudentSchedule())return;
 setView(id);
 if(id==='points')await refreshStudentPoints().catch(e=>{$('#studentPointsMessage').textContent=e.message;});
}



let studentScheduleTimer=null;
async function getStudentScheduleAccess(){
 if(!currentToken)return {ok:false,blocked:false};
 try{
   const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/portal_get_student_app_access`,{
     method:'POST',
     headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${SUPABASE_PUBLISHABLE_KEY}`,'Content-Type':'application/json'},
     body:JSON.stringify({p_token:currentToken}),
     cache:'no-store'
   });
   if(!r.ok)return {ok:false,blocked:false};
   return await r.json();
 }catch(e){console.warn('student schedule',e);return {ok:false,blocked:false}}
}
function formatStudentOpenTime(v){
 const x=String(v||'').slice(0,5); if(!/^\d{2}:\d{2}$/.test(x))return '--:--';
 const [hh,mm]=x.split(':').map(Number); const d=new Date(2000,0,1,hh,mm);
 return d.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});
}
function showStudentScheduleBlock(data){
 const box=$('#studentScheduleBlock'); if(!box)return;
 $('#studentScheduleTitle').textContent=data.message_title||'¡Ahora no, joven!';
 $('#studentScheduleMessage').textContent=data.message_body||'Esta aplicación está diseñada para consultarse fuera del horario de clases. Durante la jornada escolar, tu atención debe estar en tus clases, actividades y profesores, no en el celular.';
 $('#studentScheduleOpenTime').textContent=formatStudentOpenTime(data.next_open||data.blocked_end);
 box.classList.remove('hidden');
 document.documentElement.style.overflow='hidden'; document.body.style.overflow='hidden';
}
function hideStudentScheduleBlock(){
 $('#studentScheduleBlock')?.classList.add('hidden');
 document.documentElement.style.overflow=''; document.body.style.overflow='';
}
async function enforceStudentSchedule(){
 if(!currentToken){hideStudentScheduleBlock();return false}
 const data=await getStudentScheduleAccess();
 if(data?.ok && data.blocked){showStudentScheduleBlock(data);return true}
 hideStudentScheduleBlock();return false;
}
function startStudentScheduleWatch(){
 if(studentScheduleTimer)clearInterval(studentScheduleTimer);
 studentScheduleTimer=setInterval(()=>enforceStudentSchedule().catch(()=>{}),60000);
}
window.addEventListener('focus',()=>{
 enforceStudentSchedule().catch(()=>{});
 if(currentToken)refreshStudentPortal().catch(()=>{}); // focus-sync
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){enforceStudentSchedule().catch(()=>{});if(currentToken&&bundle)refreshStudentPortal().catch(()=>{})}});

import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,portalLogin,changePortalPin,portalLogout,portalGetBundle,portalSendMessage,registerPortalPush,sendPortalPushEvent,WEB_PUSH_VAPID_PUBLIC_KEY} from '../shared/supabase-adapter.js?v=901';
let currentId='',bundle=null,currentToken='';
let studentSWRegistration=null;

async function ensureStudentServiceWorker(){
  if(!('serviceWorker' in navigator)) throw new Error('Este navegador no admite service workers.');
  studentSWRegistration = await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});
  await studentBootDeadline(navigator.serviceWorker.ready,10000);
  return studentSWRegistration;
}

function recordMap(){return new Map((bundle?.activityRecords||[]).map(r=>[r.key,r]))}
let selectedChatTopic='';
let newChatDraftOpen=false;
let chatCloseTimer=null;
const CHAT_REPLY_WINDOW_MS=5*60*1000;
function studentBootDeadline(promise,ms){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('La conexión tardó demasiado. Puedes reintentar sin borrar tus datos.')),ms)})]).finally(()=>clearTimeout(timer));
}
function showStudentBootRecovery(error){
 $('#sessionLoading')?.classList.add('hidden');
 $('#loginGate')?.classList.remove('hidden');
 if($('#loginId')&&currentId)$('#loginId').value=currentId;
 const box=$('#loginError');if(!box)return;
 box.textContent='No se pudo recuperar tu sesión. Revisa tu conexión y pulsa Reintentar.';
 let b=$('#studentBootRetry');
 if(!b){b=document.createElement('button');b.id='studentBootRetry';b.type='button';b.className='action';b.textContent='Reintentar acceso';box.after(b)}
 b.onclick=async()=>{b.disabled=true;try{await init()}finally{b.disabled=false}};
}

async function init(){
 // Updates and push registration must never block login.
 ensureStudentServiceWorker().catch(e=>console.warn('SW',e));
 $('#loginBtn').onclick=doLogin;$('#logoutBtn').onclick=logout;
 $('#studentNotifBtn').onclick=openStudentNotifications;

 const saved=localStorage.getItem('miEspanolSession')||sessionStorage.getItem('miEspanolSession');
 if(saved){
   try{
     const s=JSON.parse(saved);
     currentId=s.studentId;
     currentToken=s.token||'';
     if(currentToken && await enterPortal())return;
   }catch(e){console.warn('No se pudo recuperar la sesión',e);showStudentBootRecovery(e);return}
 }
 $('#sessionLoading')?.classList.add('hidden');
 $('#loginGate')?.classList.remove('hidden');
}
function saveSession(remember){const data=JSON.stringify({studentId:currentId,role:'student',token:currentToken});(remember?localStorage:sessionStorage).setItem('miEspanolSession',data)}
function clearSession(){localStorage.removeItem('miEspanolSession');sessionStorage.removeItem('miEspanolSession')}
async function doLogin(){
 const id=$('#loginId').value.trim(),pin=$('#loginPin').value.trim(),error=$('#loginError');error.textContent='';
 if(!id||!pin){error.textContent='Escribe tu ID y PIN.';return}
 try{
   const result=await portalLogin(id,'student',pin,$('#rememberSession').checked);
   if(!result.ok){if(result.reason==='locked'){error.textContent='Has excedido el número de intentos permitidos. Intenta nuevamente en 10 minutos.'}else if(result.reason==='shift')error.textContent='Mi Español solo está disponible para el turno matutino.';else if(result.reason==='not_provisioned')error.textContent='Tu acceso todavía no ha sido preparado por el profesor.';else error.textContent='ID o PIN incorrecto.';return}
   currentId=id;currentToken=result.token;
   if(result.must_change){await forceChangePin();return}
   saveSession($('#rememberSession').checked);await enterPortal();
 }catch(e){error.textContent='No se pudo conectar con el sistema. Revisa tu internet e intenta nuevamente.'}
}
async function forceChangePin(){
 const remember=$('#rememberSession')?.checked||false;
 const html=`<div class="change-pin"><h2>Bienvenido</h2><p>Por seguridad debes crear un PIN personal.</p><label>Nuevo PIN<input id="newPersonalPin" type="password" inputmode="numeric" maxlength="8"></label><label>Confirmar PIN<input id="confirmPersonalPin" type="password" inputmode="numeric" maxlength="8"></label><button id="savePersonalPin" class="action primary">Guardar nuevo PIN</button><div id="changePinError" class="login-error"></div></div>`;
 $('#loginGate').innerHTML=`<div class="login-card">${html}</div>`;
 $('#savePersonalPin').onclick=async()=>{let a=$('#newPersonalPin').value.trim(),b=$('#confirmPersonalPin').value.trim();if(!/^\d{4,8}$/.test(a))return $('#changePinError').textContent='El PIN debe tener de 4 a 8 números.';if(a!==b)return $('#changePinError').textContent='Los PIN no coinciden.';let r=await changePortalPin(currentToken,a);if(!r?.ok)return $('#changePinError').textContent='No se pudo guardar el PIN.';saveSession(remember);await enterPortal()};
}
async function enterPortal(){
 let raw;
 try{raw=await studentBootDeadline(portalGetBundle(currentToken),15000)}catch(e){showStudentBootRecovery(e);return true}
 if(!raw?.ok){
   currentToken='';
   $('#sessionLoading')?.classList.add('hidden');
   $('#loginGate')?.classList.remove('hidden');
   $('#portalApp')?.classList.add('hidden');
   return false;
 }
 bundle=raw;currentId=bundle.student.id;
 $('#sessionLoading')?.classList.add('hidden');
 $('#loginGate')?.classList.add('hidden');
 $('#portalApp')?.classList.remove('hidden');
 await enforceStudentSchedule();
 startStudentScheduleWatch();
 await load();
 // Si el permiso ya está concedido, renueva automáticamente la suscripción push
 // para evitar endpoints antiguos después de actualizaciones/reinstalaciones.
 if('Notification' in window && Notification.permission==='granted'){
   syncStudentPushSubscription().catch(e=>console.warn('No se pudo resincronizar Web Push de alumno',e));
 }
 return true;
}
async function logout(){try{if(currentToken)await portalLogout(currentToken)}catch(e){}clearSession();location.reload()}
function showFaq(q){
 const answers={'¿Cuándo se entrega?':'Revisa la tarjeta de la actividad: ahí aparece la fecha registrada por el profesor.','¿Qué debo hacer?':'Abre la actividad y revisa la descripción o el material asociado. Si no es suficiente, puedes escribir al profesor.','¿Cómo se califica?':'Consulta Calificaciones. La metodología y los criterios dependen del periodo configurado por el profesor.','¿Dónde encuentro el material?':'En la sección Materiales encontrarás los enlaces publicados para tu grupo.'};
 $('#faqAnswer').textContent=answers[q]||''}

let studentPollTimer=null;
function vapidBytes(base64String){
 const padding='='.repeat((4-base64String.length%4)%4),base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
 const raw=atob(base64);return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));
}
async function syncStudentPushSubscription(){
  if(!currentToken) throw new Error('Primero inicia sesión en Mi Español.');
  if(!('Notification' in window)) throw new Error('Este dispositivo no admite notificaciones web.');
  if(Notification.permission!=='granted') throw new Error('El permiso de notificaciones no está concedido.');
  if(!('PushManager' in window)) throw new Error('Web Push no está disponible. En iPhone abre Mi Español desde el icono agregado a la pantalla de inicio.');

  const reg=studentSWRegistration || await ensureStudentServiceWorker();
  let sub=await reg.pushManager.getSubscription();
  if(!sub){
    sub=await reg.pushManager.subscribe({
      userVisibleOnly:true,
      applicationServerKey:vapidBytes(WEB_PUSH_VAPID_PUBLIC_KEY)
    });
  }

  const ok=await registerPortalPush(currentToken,sub);
  localStorage.setItem(`miEspanolPushRegistered:${currentId}`,'1');
  return ok;
}
function studentNotifKey(){return `miEspanolNotificationsV78:${currentId||'none'}`}
function studentSnapshotKey(){return `miEspanolSnapshotV78:${currentId||'none'}`}
function readStudentNotifs(){try{const c=Date.now()-7*24*60*60*1000;return JSON.parse(localStorage.getItem(studentNotifKey())||'[]').filter(n=>new Date(n.created||0).getTime()>=c)}catch{return []}}
function saveStudentNotifs(list){localStorage.setItem(studentNotifKey(),JSON.stringify(list.slice(0,120)));renderStudentNotifBadge()}
function renderStudentNotifBadge(){let c=readStudentNotifs().filter(x=>!x.read).length,el=$('#studentNotifCount');if(!el)return;el.textContent=c;el.classList.toggle('hidden',!c)}
async function studentSystemNotification(title,body,target='home'){
 if(!('Notification' in window)||Notification.permission!=='granted')return;
 try{let reg=await navigator.serviceWorker.ready;await reg.showNotification(title,{body,icon:'icon.png',badge:'icon.png',tag:'student-'+Date.now(),data:{target}})}catch(e){console.warn(e)}
}
function addStudentNotification(n){
 let list=readStudentNotifs();if(list.some(x=>x.id===n.id))return;
 // Se conserva en el centro interno de notificaciones.
 // La notificación del sistema ya la entrega Web Push; no la repetimos aquí.
 list.unshift({...n,read:false,created:n.created||new Date().toISOString()});
 saveStudentNotifs(list);
}
async function enableStudentNotifications(){
  const status=$('#studentPushStatus');
  try{
    if(status) status.textContent='Preparando notificaciones…';
    await ensureStudentServiceWorker();

    if(!('Notification' in window)) throw new Error('Este dispositivo no admite notificaciones web.');

    let permission=Notification.permission;
    if(permission!=='granted') permission=await Notification.requestPermission();
    if(permission!=='granted') throw new Error('No se concedió permiso para notificaciones.');

    await syncStudentPushSubscription();
    if(status) status.innerHTML='<b>✓ Este dispositivo está registrado para recibir notificaciones push.</b>';
    alert('Notificaciones push activadas correctamente.');
  }catch(e){
    console.error(e);
    if(status) status.textContent='No se pudo activar: '+(e.message||e);
    alert('No se pudo activar las notificaciones: '+(e.message||e));
  }
}
function openStudentNotifications(){
 let list=readStudentNotifs();
 let panel=$('#studentNotifPanel');
 if(!panel){document.body.insertAdjacentHTML('beforeend',`<div id="studentNotifPanel" class="student-notif-panel hidden"><div class="student-notif-card"><button id="studentNotifClose" class="student-notif-close">×</button><h2>Notificaciones</h2><div class="student-notif-tools"><button id="enableStudentNotif" class="action primary">Activar notificaciones</button><button id="readStudentNotif" class="action">Marcar todo leído</button></div><div id="studentPushStatus" class="push-status muted"></div><div id="studentNotifList"></div></div></div>`);panel=$('#studentNotifPanel');$('#studentNotifClose').onclick=()=>panel.classList.add('hidden')}
 panel.classList.remove('hidden');
 $('#studentNotifList').innerHTML=list.length?list.map(n=>`<div class="student-notif-item ${n.read?'':'unread'}"><b>${esc(n.title)}</b><p>${esc(n.body||'')}</p><small>${new Date(n.created).toLocaleString('es-MX')}</small></div>`).join(''):'<div class="muted">No hay notificaciones.</div>';
 $('#enableStudentNotif').onclick=enableStudentNotifications;
 const pushStatus=$('#studentPushStatus');
 if(pushStatus){
   pushStatus.textContent=localStorage.getItem(`miEspanolPushRegistered:${currentId}`)==='1'
     ? '✓ Este dispositivo ya está registrado para Web Push.'
     : 'Este dispositivo todavía no está registrado para Web Push.';
 }
 $('#readStudentNotif').onclick=()=>{saveStudentNotifs(readStudentNotifs().map(n=>({...n,read:true})));openStudentNotifications()};
}
function snapshotFromBundle(b){
 return {
   notices:Object.fromEntries((b.notices||[]).map(x=>[String(x.id),x.created||x.published_at||''])),
   materials:Object.fromEntries((b.materials||[]).map(x=>[String(x.id),x.title||''])),
   activities:Object.fromEntries((b.activities||[]).map(x=>[String(x.id),x.date||x.name||''])),
   topics:Object.fromEntries((b.studyTopics||[]).map(x=>[String(x.id),x.title||''])),
   replies:Object.fromEntries((b.messages||[]).filter(x=>x.teacher_reply).map(x=>[String(x.id),x.replied_at||x.teacher_reply]))
 };
}
function processStudentChanges(b){
 const key=studentSnapshotKey(),now=snapshotFromBundle(b),raw=localStorage.getItem(key);
 if(!raw){localStorage.setItem(key,JSON.stringify(now));renderStudentNotifBadge();return}
 let old={};try{old=JSON.parse(raw)||{}}catch{}
 for(const n of b.notices||[])if(!(String(n.id) in (old.notices||{})))addStudentNotification({id:'notice-'+n.id,title:'Nuevo aviso',body:n.title||n.text||'Hay un aviso nuevo.',target:'home'});
 for(const m of b.materials||[])if(!(String(m.id) in (old.materials||{})))addStudentNotification({id:'material-'+m.id,title:'Nuevo material',body:m.title||'Se publicó un material nuevo.',target:'materials'});
 for(const a of b.activities||[])if(!(String(a.id) in (old.activities||{})))addStudentNotification({id:'activity-'+a.id,title:'Nueva actividad',body:a.name||'Se publicó una actividad nueva.',target:'activities'});
 for(const t of b.studyTopics||[])if(!(String(t.id) in (old.topics||{})))addStudentNotification({id:'topic-'+t.id,title:'Nuevo tema para estudiar',body:t.title||'Hay un tema nuevo en Estudiar.',target:'study'});
 for(const m of b.messages||[])if(m.teacher_reply && (old.replies||{})[String(m.id)]!==(m.replied_at||m.teacher_reply))addStudentNotification({id:'reply-'+m.id+'-'+(m.replied_at||m.teacher_reply),title:'El profesor respondió',body:String(m.teacher_reply).slice(0,120),target:'chat'});
 localStorage.setItem(key,JSON.stringify(now));
}

const CHAT_SCHOOL_WEEK_ANCHOR='2026-08-31';
function currentChatWeekStartISO(now=new Date()){
  const anchor=new Date(CHAT_SCHOOL_WEEK_ANCHOR+'T00:00:00');
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  // Antes del inicio del ciclo permitimos ver los mensajes de prueba.
  if(today<anchor)return null;
  const days=Math.floor((today-anchor)/(24*60*60*1000));
  const start=new Date(anchor);
  start.setDate(anchor.getDate()+Math.floor(days/7)*7);
  return `${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,'0')}-${String(start.getDate()).padStart(2,'0')}`;
}
function chatMessageIsCurrentWeek(m){
  const weekStart=currentChatWeekStartISO();
  if(!weekStart)return true;
  const cutoff=new Date(weekStart+'T00:00:00').getTime();
  const value=m?.replied_at||m?.sent_at||m?.created_at||m?.repliedAt||m?.created||0;
  const ts=new Date(value).getTime();
  return Number.isFinite(ts)&&ts>=cutoff;
}

function sortedChatMessages(){
 return (bundle?.messages||[])
   .filter(chatMessageIsCurrentWeek)
   .slice()
   .sort((a,b)=>String(a.sent_at||a.created_at||'').localeCompare(String(b.sent_at||b.created_at||'')));
}
function latestChatMessage(){
 const msgs=sortedChatMessages();
 return msgs[msgs.length-1]||null;
}
function chatConversationState(){
 const latest=latestChatMessage();
 if(!latest)return {active:false,closed:false,latest:null,remaining:0};

 if(!latest.teacher_reply){
   return {active:true,closed:false,latest,remaining:null};
 }

 const repliedAt=new Date(latest.replied_at||latest.updated_at||latest.sent_at||latest.created_at||0).getTime();
 if(!Number.isFinite(repliedAt)||repliedAt<=0){
   return {active:false,closed:true,latest,remaining:0};
 }

 const remaining=(repliedAt+CHAT_REPLY_WINDOW_MS)-Date.now();
 return {
   active:remaining>0,
   closed:remaining<=0,
   latest,
   remaining:Math.max(0,remaining)
 };
}
function selectChatTopic(topic){
 selectedChatTopic=String(topic||'').trim();
 if(!selectedChatTopic){
   newChatDraftOpen=false;
   $('#chatWindowState').textContent='Nuevo chat';
   $('#chatWaitingNotice').textContent='Elige un tema para iniciar una conversación.';
   return;
 }
 const state=chatConversationState();
 if(!state.active){
   newChatDraftOpen=true;
   $('#chatWindowState').textContent='Nuevo chat';
   $('#chatWaitingNotice').textContent='Escribe tu mensaje. Al enviarlo, el chat quedará abierto mientras esperas respuesta del profesor.';
 }
}
function scheduleChatClose(remaining){
 if(chatCloseTimer){clearTimeout(chatCloseTimer);chatCloseTimer=null}
 if(remaining==null||remaining<=0)return;
 chatCloseTimer=setTimeout(()=>renderChatState(),Math.min(remaining+250,2147483647));
}
function renderChatState(){
 const state=chatConversationState();
 const topicSelect=$('#chatTopicSelect');

 if(state.active){
   const topic=state.latest?.category||selectedChatTopic||'';
   selectedChatTopic=topic;
   newChatDraftOpen=false;
   if(topicSelect)topicSelect.value=topic;

   if(state.latest?.teacher_reply){
     $('#chatWindowState').textContent='5 min para responder';
     const mins=Math.max(1,Math.ceil(state.remaining/60000));
     $('#chatWaitingNotice').textContent=`El profesor ya respondió. Puedes continuar esta conversación durante aproximadamente ${mins} min.`;
     scheduleChatClose(state.remaining);
   }else{
     $('#chatWindowState').textContent='Esperando respuesta';
     $('#chatWaitingNotice').textContent='Tu conversación sigue abierta hasta que el profesor responda.';
     if(chatCloseTimer){clearTimeout(chatCloseTimer);chatCloseTimer=null}
   }
   return;
 }

 if(state.closed){
   newChatDraftOpen=false;
   selectedChatTopic='';
   if(topicSelect)topicSelect.value='';
   $('#chatWindowState').textContent='Chat cerrado';
   $('#chatWaitingNotice').textContent='La conversación anterior terminó. Selecciona un tema para iniciar una nueva.';
   if(chatCloseTimer){clearTimeout(chatCloseTimer);chatCloseTimer=null}
   return;
 }

 $('#chatWindowState').textContent='Nuevo chat';
 $('#chatWaitingNotice').textContent=selectedChatTopic
   ?'Escribe tu mensaje y envíalo.'
   :'Elige un tema para iniciar una conversación.';
}
function renderChatHistory(){
 const box=$('#studentChatHistory');if(!box)return;
 let msgs=sortedChatMessages();
 box.innerHTML=msgs.length?msgs.map(m=>`<div class="chat-entry"><div class="bubble student"><b>${esc(m.category||'Consulta')}</b><div>${esc(m.message||'')}</div><small>${m.sent_at?new Date(m.sent_at).toLocaleString('es-MX'):''}</small></div>${m.teacher_reply?`<div class="bubble teacher"><b>Profe Jaime</b><div>${esc(m.teacher_reply)}</div><small>${m.replied_at?new Date(m.replied_at).toLocaleString('es-MX'):''}</small></div>`:'<div class="reply-pending">Pendiente de respuesta</div>'}</div>`).join(''):'<div class="muted">Todavía no hay mensajes.</div>';
 renderChatState();
}
async function refreshStudentPortal(){
 let fresh=await portalGetBundle(currentToken);if(!fresh?.ok)return;
 processStudentChanges(fresh);bundle=fresh;
 refreshStudentPoints(false).catch(()=>{});
 renderSummary();renderNotices();renderActivities();renderAttendance();renderGrades();renderMaterials();renderStudy();enforceStudentSchedule().catch(()=>{});showBirthdayGreetingIfNeeded().catch(()=>{});
}
function startStudentPolling(){
 if(studentPollTimer)clearInterval(studentPollTimer);
 studentPollTimer=setInterval(()=>refreshStudentPortal().catch(()=>{}),20000);
}


async function portalBirthdayRpc(name,args={}){
 if(!currentToken)return null;
 try{
   const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`,{
     method:'POST',
     headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${SUPABASE_PUBLISHABLE_KEY}`,'Content-Type':'application/json'},
     body:JSON.stringify({p_token:currentToken,...args}),
     cache:'no-store'
   });
   if(!r.ok)return null;
   return await r.json();
 }catch(e){console.warn(name,e);return null}
}
async function refreshStudentBirthday(){
 const data=await portalBirthdayRpc('portal_get_birth_date');
 if(bundle?.student&&data?.ok){
   if(data?.birth_day!=null)bundle.student.birth_day=Number(data.birth_day)||null;
   if(data?.birth_month!=null)bundle.student.birth_month=Number(data.birth_month)||null;
 }
 return data;
}
function studentBirthdayParts(){
 const d=Number(bundle?.student?.birth_day||0);
 const m=Number(bundle?.student?.birth_month||0);
 if(d>=1&&d<=31&&m>=1&&m<=12)return {day:d,month:m};
 const raw=bundle?.student?.birthdate ?? bundle?.student?.birth_date ?? '';
 if(!raw)return null;
 const x=String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
 return x?{month:Number(x[2]),day:Number(x[3])}:null;
}
function isStudentBirthdayToday(){
 const bd=studentBirthdayParts();if(!bd)return false;
 const now=new Date();return bd.month===now.getMonth()+1&&bd.day===now.getDate();
}
function birthdayShownKey(kind='regular'){
 const now=new Date(),date=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 return `birthdayGreetingV8126:${kind}:${currentId}:${date}`;
}
let birthdayBenefitState=null;
function benefitStateText(b){
 if(!b)return '';
 if(!b.accepted_at)return 'Pendiente de aceptar';
 if(b.code==='extra_personal_point')return b.point_credited?'+1 punto acreditado':'Pendiente de acreditar';
 if(Number(b.uses_remaining||0)<=0)return 'Utilizado';
 if(Number(b.uses_total||1)>1)return `${Number(b.uses_remaining||0)} de ${Number(b.uses_total||0)} usos disponibles`;
 return 'Disponible';
}
async function refreshBirthdayBenefitHome(){
 const card=$('#birthdayBenefitHome');if(!card)return null;
 const state=await portalBirthdayRpc('portal_birthday_benefit_status');
 birthdayBenefitState=state;

 // Nunca usar Inicio como la experiencia principal.
 // Si aún no existe beneficio, se mantiene completamente oculto.
 if(!state?.ok||!state.eligible||!state.benefit){
   card.classList.add('hidden');
   return state;
 }

 const b=state.benefit;
 const title=$('#birthdayBenefitHomeTitle'),status=$('#birthdayBenefitHomeStatus'),btn=$('#birthdayBenefitHomeBtn');

 card.classList.remove('hidden');

 if(!b.accepted_at){
   title.textContent='Tienes una sorpresa pendiente de aceptar';
   status.textContent='Toca para ver tu beneficio';
   btn.textContent='Ver y aceptar';
   btn.onclick=()=>showBirthdayBenefitReveal(b);
 }else{
   title.textContent=b.label||'Beneficio de cumpleaños guardado';
   status.textContent=benefitStateText(b);
   btn.textContent='Ver beneficio';
   btn.onclick=()=>showBirthdayBenefitReveal(b);
 }
 return state;
}
function launchBirthdayConfetti(targetId){
 const host=$(targetId);if(!host)return;
 host.querySelector('.birthday-confetti-burst')?.remove();
 const burst=document.createElement('div');burst.className='birthday-confetti-burst';
 const colors=['#ffd43b','#e52d3d','#2fbf71','#3488eb','#ff8c2b','#9b5de5'];
 for(let i=0;i<56;i++){
   const p=document.createElement('i');
   p.className='birthday-confetti-piece';
   p.style.left=(Math.random()*100)+'%';
   p.style.background=colors[i%colors.length];
   p.style.setProperty('--dur',(2.8+Math.random()*2.4)+'s');
   p.style.setProperty('--delay',(Math.random()*.8)+'s');
   p.style.setProperty('--drift',((Math.random()-.5)*180)+'px');
   p.style.transform=`rotate(${Math.random()*180}deg)`;
   burst.appendChild(p);
 }
 host.appendChild(burst);
 setTimeout(()=>burst.remove(),6200);
}
function showBirthdayBenefitReveal(b){
 if(!b)return;
 $('#birthdayBenefitName').textContent=b.label||'Beneficio sorpresa';
 $('#birthdayBenefitReveal').classList.remove('hidden');
 launchBirthdayConfetti('#birthdayBenefitReveal');

 const btn=$('#birthdayAcceptBtn');
 if(b.accepted_at){
   btn.disabled=false;
   btn.textContent='Cerrar';
   btn.onclick=()=>$('#birthdayBenefitReveal').classList.add('hidden');
   return;
 }

 btn.disabled=false;
 btn.textContent='Aceptar beneficio';
 btn.onclick=async()=>{
   btn.disabled=true;btn.textContent='Guardando…';
   try{
     const out=await portalBirthdayRpc('portal_birthday_benefit_accept');
     if(!out?.ok)throw new Error('No se pudo aceptar el beneficio.');
     birthdayBenefitState=out;
     $('#birthdayBenefitReveal').classList.add('hidden');
     await refreshBirthdayBenefitHome();
     try{
       const fresh=await portalGetBundle(currentToken);
       if(fresh?.ok){bundle=fresh;renderSummary()}
     }catch(_){}
     alert(out?.benefit?.code==='extra_personal_point'
       ?'¡Listo! Tu punto extra personal ya fue acreditado y queda disponible para tu dinámica de puntos.'
       :'¡Listo! Tu beneficio quedó guardado. Puedes utilizarlo cuando tú quieras.');
   }catch(e){alert(e.message||e)}
   finally{btn.disabled=false;btn.textContent='Aceptar beneficio'}
 };
}
async function revealBirthdayBenefit(){
 const out=await portalBirthdayRpc('portal_birthday_benefit_reveal');
 if(!out?.ok){
   if(out?.reason==='not_eligible_yet')alert('Tu beneficio estará disponible el día de tu cumpleaños.');
   else alert('No fue posible revelar tu beneficio. Intenta nuevamente.');
   return;
 }
 birthdayBenefitState=out;
 $('#birthdayGreeting').classList.add('hidden');
 showBirthdayBenefitReveal(out.benefit);
 await refreshBirthdayBenefitHome();
}
async function showBirthdayGreetingIfNeeded(){
 await refreshStudentBirthday();

 // Primero revisamos elegibilidad, pero NO mostramos ninguna tarjeta grande.
 const state=await portalBirthdayRpc('portal_birthday_benefit_status');
 birthdayBenefitState=state;
 if(!state?.ok||!state.eligible){
   $('#birthdayBenefitHome')?.classList.add('hidden');
   return;
 }

 // Backend garantiza una sola aparición por cumpleaños/ciclo.
 const claim=await portalBirthdayRpc('portal_birthday_greeting_claim');

 // Si ya se mostró antes, solo actualizamos el recordatorio pequeño del beneficio.
 if(!claim?.ok||!claim.show){
   await refreshBirthdayBenefitHome();
   return;
 }

 const first=(bundle?.student?.name||'').trim().split(/\s+/)[0]||'';
 const retro=Boolean(claim.retroactive);

 if(retro){
   $('#birthdayGreetingEyebrow').textContent='TENEMOS UNA FELICITACIÓN PENDIENTE PARA TI';
   $('#birthdayGreetingTitle').textContent=first?`¡Quiero felicitarte, ${first}!`:'¡Quiero felicitarte!';
   $('#birthdayGreetingMessage').textContent='Soy tu Profe Jaime y sé que cumpliste años antes de que la App Estudiantes estuviera habilitada oficialmente. No quería dejar pasar la oportunidad de felicitarte. También tienes una sorpresa de cumpleaños esperándote.';
 }else{
   $('#birthdayGreetingEyebrow').textContent='HOY ES TU DÍA';
   $('#birthdayGreetingTitle').textContent=first?`¡Feliz cumpleaños, ${first}!`:'¡Feliz cumpleaños!';
   $('#birthdayGreetingMessage').textContent='Soy tu Profe Jaime y hoy quiero felicitarte. Espero que tengas un excelente día y un gran año. ¡Disfrútalo mucho! Además, preparé una sorpresa de cumpleaños para ti.';
 }

 $('#birthdayRevealBtn').textContent='🎁 Descubrir mi beneficio';
 $('#birthdayGreeting').classList.remove('hidden');
 launchBirthdayConfetti('#birthdayGreeting');

 $('#birthdayRevealBtn').onclick=async()=>{
   const btn=$('#birthdayRevealBtn');
   btn.disabled=true;btn.textContent='Preparando tu sorpresa…';
   try{
     // claim ya asignó el beneficio aleatorio; status lo recupera.
     const st=await portalBirthdayRpc('portal_birthday_benefit_status');
     const b=st?.benefit;
     if(!b)throw new Error('No fue posible cargar tu beneficio.');
     $('#birthdayGreeting').classList.add('hidden');
     showBirthdayBenefitReveal(b);
     await refreshBirthdayBenefitHome();
   }catch(e){
     alert(e.message||e);
   }finally{
     btn.disabled=false;btn.textContent='🎁 Descubrir mi beneficio';
   }
 };
}

async function load(){
 bundle=await portalGetBundle(currentToken);if(!bundle?.ok)return;await refreshStudentNotices();
 processStudentChanges(bundle);
 $('#hello').textContent=`Hola, ${(bundle.student.name||'').split(' ')[0]||'alumno'}.`;
 renderSummary();renderNotices();renderActivities();renderAttendance();renderGrades();renderMaterials();renderStudy();renderStudentNotifBadge();await enforceStudentSchedule();await showBirthdayGreetingIfNeeded();refreshStudentPoints(false).catch(()=>{});startStudentPolling();startStudentActivityRealtime().catch(e=>console.warn('Realtime App Estudiante',e));if(Notification.permission==='granted')syncStudentPushSubscription().catch(()=>{});
}
function currentGradeMethodology(){
 const order=['Agosto','Septiembre','Octubre','Noviembre','Diciembre','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio'];
 return (bundle.methodologies||[]).filter(m=>(m.closed||m.provisionalPublished===true)&&m.gradeRecords?.[currentId]?.finalDecimal!=null&&!String(m.month||'').toLowerCase().includes('trimes'))
 .sort((a,b)=>String(b.cycle||'').localeCompare(String(a.cycle||''))||Number(b.quarter||0)-Number(a.quarter||0)||order.indexOf(b.month)-order.indexOf(a.month)||String(b.updated||'').localeCompare(String(a.updated||'')))[0]||null;
}
function currentGrade(){return currentGradeMethodology()?.gradeRecords?.[currentId]||null}
function pointsAvailable(){
 if(studentPointSnapshot?.id===currentId)return studentPointSnapshot.balance;
 let earned=0,used=0;(bundle.methodologies||[]).forEach(m=>{let r=m.gradeRecords?.[currentId];if(r){earned+=Number(r.pointsGenerated||0);used+=Number(r.pointsUsed||0)}});return Math.max(0,earned-used)
}
function renderSummary(){let g=currentGrade(),present=bundle.attendance.filter(a=>(a.status||'Presente')!=='Falta').length;
 $('#summaryCards').innerHTML=[['Asistencia',present],['Actividades',bundle.activities.length],['Calificación actual',g?.finalDecimal?.toFixed(2)||'—'],['Puntos disponibles',pointsAvailable().toFixed(2)],['Materiales',bundle.materials.length],['Avisos',bundle.notices.length]].map(x=>`<div class="tile"><b>${x[1]}</b><span>${x[0]}</span></div>`).join('')}
function renderNotices(){$('#homeNotices').innerHTML=bundle.notices.length?bundle.notices.map(n=>`<div class="card"><b>${esc(n.title)}</b><p>${esc(n.text??n.body??'')}</p></div>`).join(''):'<div class="card muted">Sin avisos nuevos.</div>'}
function portalDate(v){
 if(!v)return 'Sin fecha';
 const d=new Date(v+'T12:00:00');
 if(Number.isNaN(d.getTime()))return String(v);
 return d.toLocaleDateString('es-MX',{day:'numeric',month:'long'});
}
function activityState(a,r){
 const mode=a.evaluationMode||'delivery';
 const isSeptemberExam=String(a?.name||'').trim().toLowerCase()==='examen mensual (septiembre)';
 const isGrinchWhiteSheets=String(a?.id||'')==='e73e27e2-bb93-4df1-aacb-6a2919dc03e7';
 if(isSeptemberExam&&mode==='numeric'){
   if(typeof r?.score==='number')return {label:'Calificada',cls:'green'};
   return {label:'Pendiente de calificación',cls:'yellow'};
 }
 if(mode==='numeric'&&typeof r?.score==='number')return {label:'Entregada',cls:'green'};
 if(r?.status==='yes')return {label:'Entregada',cls:'green'};
 if(r?.status==='no')return {label:'No entregada',cls:'red'};
 if(isGrinchWhiteSheets)return {label:'Pendiente de entrega/revisión',cls:'yellow'};
 return {label:'Pendiente',cls:'yellow'};
}
function renderActivities(){
 let map=recordMap();
 let acts=[...(bundle.activities||[])].sort((a,b)=>{
   const ad=a.dueDate||'9999-12-31',bd=b.dueDate||'9999-12-31';
   return ad.localeCompare(bd)||String(b.date||'').localeCompare(String(a.date||''));
 });
 $('#activityCards').innerHTML=acts.length?acts.map(a=>{
   let r=map.get(`${a.id}|${currentId}`),st=activityState(a,r);
   return `<div class="card delivery-card">
     <div class="delivery-title">${esc(a.name)}</div>
     <div class="delivery-line"><b>Actividad:</b> ${esc(a.name)}</div>
     <div class="delivery-line"><b>Asignada:</b> ${esc(portalDate(a.date))}</div>
     <div class="delivery-line"><b>Entrega:</b> ${esc(portalDate(a.dueDate))}</div>
     <div class="delivery-line"><b>Estado:</b> <span class="pill ${st.cls}">${st.label}</span></div>
     ${typeof r?.score==='number'?`<div class="delivery-line"><b>Calificación:</b> ${r.score}/10</div>`:''}
   </div>`;
 }).join(''):'<div class="card muted">No hay próximas entregas publicadas.</div>';
}
function renderAttendance(){
 const box=$('#attendanceList');if(!box)return;
 const records=(bundle?.attendance||[])
   .slice()
   .sort((a,b)=>String(b.attendance_date||b.date||'').localeCompare(String(a.attendance_date||a.date||'')));

 if(!records.length){
   box.innerHTML='<div class="attendance-empty">Todavía no hay registros de asistencia.</div>';
   return;
 }

 const fmtDate=value=>{
   const s=String(value||'').slice(0,10);
   const m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
   if(!m)return s||'Sin fecha';
   const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
   return d.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
     .replace(/^./,c=>c.toUpperCase());
 };

 box.innerHTML=records.map(a=>{
   const status=String(a.status||a.attendance_status||'').trim();
   const lowStatus=status.toLowerCase();
   let cls='present',label=status||'Presente';
   if(lowStatus.includes('falta')||lowStatus.includes('aus')){cls='absent';label='Falta'}
   else if(lowStatus.includes('retardo')||lowStatus.includes('tarde')){cls='late';label='Retardo'}
   else if(lowStatus.includes('pres')){cls='present';label='Presente'}

   return `<div class="attendance-row">
     <div class="attendance-date">${esc(fmtDate(a.attendance_date||a.date))}</div>
     <div class="attendance-status ${cls}">${esc(label)}</div>
   </div>`;
 }).join('');
}

function quarterSummaryHtml(q){
 if(!q)return '<div class="card muted">Todavía no hay una calificación trimestral publicada.</div>';
 const months=Array.isArray(q.monthly)?q.monthly:[];
 const monthlyText=months.length?months.map(x=>`${esc(x.month)}: <b>${Number(x.grade).toFixed(1)}</b>${x.closed?'':' (provisional)'}`).join(' · '):'Sin meses disponibles';
 const project=Number(q.project?.score_out_of_35||0),exam=Number(q.exam?.grade),resp=Number(q.responsibility?.grade),avg=Number(q.monthly_average);
 const delivered=(q.project?.items||[]).filter(x=>x.status&&x.status!=='missing').length,total=(q.project?.items||[]).length;
 const provisional=months.some(x=>!x.closed);
 return `<div class="card" style="border:2px solid #f5c400">
   <div style="font-size:.78rem;font-weight:900;letter-spacing:.12em;color:#f5c400">CALIFICACIÓN TRIMESTRAL</div>
   <h1 style="font-size:3rem;margin:.35rem 0">${q.final_decimal==null?'—':Number(q.final_decimal).toFixed(2)}</h1>
   <p>Calificación final: <b>${q.final_rounded??'—'}</b></p>
   <div class="card" style="margin-top:12px">
     <b>¿Cómo se obtuvo?</b>
     <p>Promedio mensual · 30%: ${Number.isFinite(avg)?avg.toFixed(2):'—'} <small>(${monthlyText})</small></p>
     <p>Proyecto integrador · 35%: <b>${project.toFixed(2)} / 35</b> · ${delivered} de ${total} trabajos registrados</p>
     <p>Examen trimestral · 22%: <b>${Number.isFinite(exam)?exam.toFixed(1):'—'}</b></p>
     <p>Responsabilidad escolar · 13%: <b>${Number.isFinite(resp)?resp.toFixed(1):'—'}</b></p>
     ${Number(q.quarter_points?.used||0)>0?`<p>Beneficio Mérito Gabino A. Palma: <b>+${Number(q.quarter_points.used).toFixed(2)} puntos</b> aplicados directamente al trimestre.</p>`:''}
   </div>
   ${provisional?'<p class="muted">La calificación trimestral puede actualizarse automáticamente si cambia una calificación mensual antes del cierre del periodo.</p>':''}
   ${q.preview?'<p class="muted"><b>Vista MONITOR:</b> esta tarjeta es una muestra del formato que reciben alumnos y familias.</p>':''}
 </div>`;
}
function renderGrades(){
 const order=['Agosto','Septiembre','Octubre','Noviembre','Diciembre','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio'];
 const monthly=(bundle.methodologies||[])
   .filter(m=>(m.closed||m.provisionalPublished===true)&&m.gradeRecords?.[currentId]?.finalDecimal!=null&&!String(m.month||'').toLowerCase().includes('trimes'))
   .sort((a,b)=>String(a.cycle||'').localeCompare(String(b.cycle||''))||Number(a.quarter||0)-Number(b.quarter||0)||order.indexOf(a.month)-order.indexOf(b.month)||String(a.updated||'').localeCompare(String(b.updated||'')));
 const monthCards=monthly.map(m=>{
   const g=m.gradeRecords?.[currentId]||{};
   const pct=Math.min(100,(Number(g.finalDecimal||0)/10)*100);
   return `<div class="card">
     <div style="font-size:.78rem;font-weight:900;letter-spacing:.08em">CALIFICACIÓN MENSUAL</div>
     <h3>${esc(m.month||'Mes')}</h3>
     ${!m.closed?'<p>Calificación provisional. Puede cambiar antes del cierre del periodo.</p>':''}
     <h1>${Number(g.finalDecimal).toFixed(2)}</h1>
     <div class="progress"><i style="width:${pct}%"></i></div>
     <p>Redondeada: <b>${g.rounded??'—'}</b></p>
   </div>`;
 }).join('');
 const q=(bundle.quarterSummaries||[]).slice().sort((a,b)=>Number(b.quarter||0)-Number(a.quarter||0))[0]||null;
 $('#gradeContent').innerHTML=`
   <h3 style="margin-bottom:12px">Calificaciones mensuales</h3>
   ${monthCards||'<div class="card muted">Todavía no hay calificaciones mensuales publicadas.</div>'}
   <h2 style="margin-top:28px;font-size:1.55rem">Calificación trimestral</h2>
   ${quarterSummaryHtml(q)}
   <div class="card"><p>Puntos disponibles: <b>${pointsAvailable().toFixed(2)}</b></p></div>`;
}
function renderMaterials(){
 $('#materialCards').innerHTML=bundle.materials.length?bundle.materials.map(m=>`<button class="card action" data-material="${esc(m.id)}"><b>${esc(m.title)}</b><p class="muted">${esc(m.type)} · ${m.source==='file'?'Archivo':'Enlace'}</p>${m.fileName?`<small class="muted">${esc(m.fileName)}</small>`:''}</button>`).join(''):'<div class="card muted">Sin materiales publicados.</div>';
 $$('[data-material]').forEach(b=>b.onclick=()=>openMaterial(b.dataset.material));
}
async function openMaterial(id){
 const m=bundle.materials.find(x=>x.id===id);if(!m)return;
 if(m.publicUrl){
   try{
     const r=await fetch(m.publicUrl,{method:'HEAD',cache:'no-store'});
     if(r.ok){window.open(m.publicUrl,'_blank');return}
   }catch(e){}
   alert('El archivo todavía no está disponible en Supabase. Pide al profesor que pulse “Sincronizar ahora” una vez más.');
   return;
 }
 if(m.url){window.open(m.url,'_blank');return}
 alert('Este material todavía no tiene un archivo o enlace disponible.');
}
function studySentences(topic){
 const raw=[topic.title,topic.notes,topic.description,topic.content].filter(Boolean).join('. ');
 return raw.split(/[.!?;\n]+/).map(x=>x.trim()).filter(x=>x.length>12);
}
function studyWords(topic){
 const stop=new Set(['para','como','esta','este','estos','estas','desde','entre','sobre','todo','todos','todas','pero','porque','cuando','donde','quien','cual','unos','unas','del','las','los','una','uno','que','con','por','más','muy','sin','sus','son','ser','es','se','la','el','un','y','o','a','de','en']);
 return [...new Set(studySentences(topic).join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-zñ]{5,}/g)||[])].filter(w=>!stop.has(w));
}
function shuffled(a){return [...a].sort(()=>Math.random()-.5)}
function makeStudyQuestions(topic,count=10){
 const sentences=studySentences(topic),words=studyWords(topic),qs=[];
 for(let i=0;i<count;i++){
   const s=sentences[i%Math.max(sentences.length,1)]||`El tema trabajado es ${topic.title}.`;
   let candidates=words.filter(w=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(w));
   let answer=candidates[Math.floor(Math.random()*Math.max(candidates.length,1))]||words[i%Math.max(words.length,1)]||String(topic.title||'tema').split(/\s+/)[0];
   let re=new RegExp(`\\b${answer}\\b`,'i');
   let prompt=s.replace(re,'_____');
   if(prompt===s)prompt=`¿Cuál de estas palabras se relaciona directamente con el tema "${topic.title}"?`;
   let distract=shuffled(words.filter(w=>w!==answer)).slice(0,3);
   while(distract.length<3)distract.push(['concepto','ejemplo','contexto','lectura'][distract.length]);
   qs.push({prompt,answer,options:shuffled([answer,...distract])});
 }
 return qs;
}
function ensureStudyModal(){
 let el=$('#studyModal');if(el)return el;
 document.body.insertAdjacentHTML('beforeend',`<div id="studyModal" class="study-modal hidden"><div class="study-panel"><button id="closeStudyModal" class="study-close">×</button><div id="studyGame"></div></div></div>`);
 $('#closeStudyModal').onclick=()=>$('#studyModal').classList.add('hidden');
 return $('#studyModal');
}
function openStudyMode(topicId,mode){
 const topic=bundle.studyTopics.find(t=>String(t.id)===String(topicId));if(!topic)return;
 ensureStudyModal();const modal=$('#studyModal'),game=$('#studyGame');modal.classList.remove('hidden');
 if(mode==='review'){
   const parts=studySentences(topic);
   game.innerHTML=`<h2>Repaso · ${esc(topic.title)}</h2><p class="muted">Lee cada tarjeta antes de continuar.</p>${(parts.length?parts:[topic.notes||`Tema: ${topic.title}`]).map((x,i)=>`<div class="study-flash"><b>${i+1}</b><p>${esc(x)}</p></div>`).join('')}`;
   return;
 }
 const qs=makeStudyQuestions(topic,mode==='daily'?1:10);let index=0,score=0,locked=false;
 const title=mode==='quiz'?'Trivia rápida':mode==='exam'?'Examen':'Pregunta del día';
 function paint(){
   if(index>=qs.length){game.innerHTML=`<h2>${esc(title)}</h2><div class="study-result"><b>${score}/${qs.length}</b><p>${score>=Math.ceil(qs.length*.7)?'¡Buen trabajo!':'Conviene hacer un repaso y volver a intentarlo.'}</p><button id="studyAgain" class="action primary">Intentar de nuevo</button></div>`;$('#studyAgain').onclick=()=>openStudyMode(topicId,mode);return}
   locked=false;let q=qs[index];
   game.innerHTML=`<h2>${esc(title)} · ${esc(topic.title)}</h2><p class="muted">Pregunta ${index+1} de ${qs.length}</p><div class="study-question">${esc(q.prompt)}</div><div class="study-options">${q.options.map(o=>`<button class="action study-option" data-answer="${esc(o)}">${esc(o)}</button>`).join('')}</div><div id="studyFeedback"></div>`;
   $$('.study-option').forEach(b=>b.onclick=()=>{if(locked)return;locked=true;let ok=b.dataset.answer===q.answer;if(ok)score++;$('#studyFeedback').innerHTML=`<div class="${ok?'study-good':'study-bad'}">${ok?'✓ Correcto':'✗ Respuesta correcta: '+esc(q.answer)}</div><button id="studyNext" class="action primary">${index+1===qs.length?'Ver resultado':'Siguiente'}</button>`;$('#studyNext').onclick=()=>{index++;paint()}});
 }
 paint();
}
function renderStudy(){
 $('#studyTopics').innerHTML=bundle.studyTopics.length?bundle.studyTopics.map(t=>`<div class="card"><b>${esc(t.title)}</b><p class="muted">${esc(t.notes||'Tema trabajado')}</p><div class="question-actions"><button class="action" data-study="${esc(t.id)}" data-mode="quiz">Trivia rápida</button><button class="action" data-study="${esc(t.id)}" data-mode="exam">Examen</button><button class="action" data-study="${esc(t.id)}" data-mode="daily">Pregunta del día</button><button class="action" data-study="${esc(t.id)}" data-mode="review">Repaso</button></div><small class="muted">Las preguntas se crean automáticamente a partir del contenido publicado por el profesor.</small></div>`).join(''):'<div class="card muted">Todavía no hay temas publicados.</div>';
 $$('[data-study]').forEach(b=>b.onclick=()=>openStudyMode(b.dataset.study,b.dataset.mode));
}
function studentChatAvailability(){
 const a=bundle?.availability||{};
 const today=studentChatTodayKey();
 const overrideToday=String(a.studentChatOverrideDate||'')===today;
 const mode=a.studentChatOverride||'auto';
 if(overrideToday&&mode==='open')return {open:true,reason:'manual-open'};
 if(overrideToday&&mode==='closed')return {open:false,reason:'manual-closed'};
 const now=new Date(),day=now.getDay(),hm=now.toTimeString().slice(0,5);
 const open=day>=1&&day<=5&&hm<'14:00';
 return {open,reason:open?'schedule-open':'schedule-closed'};
}
function renderStudentChatAvailability(){
 const state=studentChatAvailability();
 $('#chat')?.classList.toggle('chat-closed',!state.open);
 if($('#sendStudentMessage'))$('#sendStudentMessage').disabled=!state.open;
 if($('#chatTopicSelect'))$('#chatTopicSelect').disabled=!state.open;
 if($('#studentMessage'))$('#studentMessage').disabled=!state.open;
 if(!state.open){
   $('#chatWindowState').textContent='Chat cerrado';
   $('#chatWaitingNotice').textContent=state.reason==='manual-closed'
     ?'El profesor cerró temporalmente el chat durante hoy.'
     :'El chat está cerrado. Horario de atención: lunes a viernes hasta las 2:00 p. m.';
 }else if(!chatConversationState().active){
   $('#chatWindowState').textContent=state.reason==='manual-open'?'Abierto por el profesor':'Chat abierto';
   $('#chatWaitingNotice').textContent='Selecciona un tema, escribe tu mensaje y envíalo.';
 }
 return state.open;
}

async function sendMessage(){
 if(!renderStudentChatAvailability()){$('#chatStatus').textContent='El chat está cerrado en este momento.';return}
 const state=chatConversationState();
 let text=$('#studentMessage').value.trim();if(!text)return;

 let category='';
 if(state.active){
   category=state.latest?.category||selectedChatTopic||$('#chatTopicSelect')?.value||'';
 }else{
   category=$('#chatTopicSelect')?.value||selectedChatTopic||'';
   if(category)newChatDraftOpen=true;
 }

 if(!category){
   $('#chatStatus').textContent='Primero selecciona un tema.';
   return;
 }

 let a=bundle.availability||{},now=new Date(),day=now.getDay(),hm=now.toTimeString().slice(0,5),date=now.toISOString().slice(0,10),vac=a.vacationStart&&a.vacationEnd&&date>=a.vacationStart&&date<=a.vacationEnd,closed=a.suspended||vac||(a.technicalCouncilDates||[]).includes(date)||!(a.days||[]).includes(day)||hm<a.start||hm>a.end;
 let r=await portalSendMessage(currentToken,category,text);
 if(!r?.ok)return $('#chatStatus').textContent='No se pudo enviar el mensaje.';
 try{await sendPortalPushEvent(currentToken,'new_message',{message:text,category})}catch(e){console.warn('push message',e)}
 $('#studentMessage').value='';
 selectedChatTopic=category;
 if($('#chatTopicSelect'))$('#chatTopicSelect').value=category;
 newChatDraftOpen=false;
 $('#chatStatus').textContent=closed?'Tu mensaje fue recibido. Será respondido el siguiente día hábil dentro del horario de atención.':'Tu mensaje fue recibido dentro del horario de atención.';
 await refreshStudentPortal();
}
window.addEventListener('message',e=>{if(e.data?.type==='OPEN_PUSH_TARGET'){const t=(e.data.target==='chat'?'home':(e.data.target||'home'));$$('.nav-btn').forEach(x=>x.classList.toggle('active',x.dataset.view===t));$$('.view').forEach(v=>v.classList.toggle('active',v.id===t));if(t==='chat')refreshStudentPortal().catch(()=>{})}});
init().catch(showStudentBootRecovery);


let studentRealtimeClient=null;
let studentActivityChannel=null;
let studentRealtimeRefreshBusy=false;

async function studentPortalTokenHash(token){
 const bytes=new TextEncoder().encode(String(token||''));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

async function refreshStudentActivitiesRealtime(){
 if(studentRealtimeRefreshBusy||!currentToken)return;
 studentRealtimeRefreshBusy=true;
 try{
   await refreshStudentPortal();
 }catch(e){
   console.warn('No se pudo aplicar actualización inmediata en App Estudiante',e);
 }finally{
   studentRealtimeRefreshBusy=false;
 }
}

async function startStudentActivityRealtime(){
 if(!currentToken||!window.supabase?.createClient||!crypto?.subtle)return false;
 try{
   if(studentActivityChannel&&studentRealtimeClient){
     await studentRealtimeClient.removeChannel(studentActivityChannel).catch(()=>{});
     studentActivityChannel=null;
   }
   const hash=await studentPortalTokenHash(currentToken);
   studentRealtimeClient=studentRealtimeClient||window.supabase.createClient(
     SUPABASE_URL,
     SUPABASE_PUBLISHABLE_KEY,
     {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
   );
   studentActivityChannel=studentRealtimeClient
     .channel('portal:'+hash,{config:{private:false}})
     .on('broadcast',{event:'activity_changed'},()=>{refreshStudentActivitiesRealtime()})
     .subscribe((status,err)=>{
       if(status==='SUBSCRIBED')console.info('App Estudiante · actividades en tiempo real activas');
       else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Realtime App Estudiante',status,err||'');
     });
   return true;
 }catch(e){
   console.warn('No se pudo iniciar Realtime en App Estudiante',e);
   return false;
 }
}

/* v8.13.9 · recuperar Mis puntos y donaciones */
let studentPointSnapshot=null;
async function studentPointsRpc(name,args={}){
 if(!currentToken)throw Error('Inicia sesión para consultar tus puntos.');
 const response=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({p_token:currentToken,...args}),cache:'no-store'
 });
 const out=await response.json();
 if(!response.ok||!out?.ok)throw Error(out?.message||out?.reason||'No se pudo confirmar la operación.');
 return out;
}
async function refreshStudentPoints(render=true){
 const token=currentToken;if(!token)return;
 const out=await studentPointsRpc('portal_points_bundle');if(currentToken!==token)return;
 let quarterOut=null;try{quarterOut=await studentPointsRpc('portal_quarter_points_bundle')}catch(_){quarterOut=null}
 studentPointSnapshot={id:currentId,balance:Number(out.balance||0)};renderSummary();
 if(!render)return;
 const p=out.period,open=p?.state==='open';
 $('#studentPointsContent').innerHTML='<div class="card"><h3>Saldo disponible</h3><h1>'+Number(out.balance||0).toFixed(2)+'</h1><p>Es el mismo saldo para usar en el mes, donar o, si perteneces al grupo 22, aplicar hasta 3 puntos al trimestre.</p></div>'+
 '<div class="card"><h3>Dinámica del mes</h3>'+(p?'<p><b>'+esc(p.month)+' · Grupo '+esc(p.group_name)+'</b></p><p>'+esc(new Date(p.opens_at).toLocaleString('es-MX'))+' → '+esc(new Date(p.closes_at).toLocaleString('es-MX'))+'</p><p>'+esc(open?'Abierta para usar o donar puntos.':'La dinámica está programada; todavía no abre.')+'</p>':'<p>Tu profesor todavía no ha abierto una dinámica para tu grupo.</p>')+'</div>'+
 (open?'<form id="studentPointsUse" class="card"><h3>Usar en mi calificación mensual</h3><p>Actualmente aplicados: '+Number(p.points_used||0).toFixed(2)+'. Máximo para llegar a 10: '+Number(p.max_applicable||0).toFixed(2)+'.</p><label>Puntos adicionales a aplicar<input id="studentPointsUseAmount" type="number" min="0.01" step="0.01" value="" required></label><button type="submit">Sumar puntos a mi calificación mensual</button></form><form id="studentPointsDonate" class="card"><h3>Donar a un compañero de mi grupo</h3><label>ID de 5 dígitos del compañero<input id="studentPointsRecipient" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" required></label><label>Puntos a donar<input id="studentPointsDonation" type="number" min="0.01" step="0.01" required></label><button type="submit">Donar puntos</button></form>':'')+
 (quarterOut?.eligible?'<form id="studentQuarterPointsUse" class="card" style="border:2px solid #f5c400"><h3>Beneficio Mérito · usar puntos en el trimestre</h3><p>Puedes aplicar del mismo saldo hasta <b>3 puntos</b> directamente a tu calificación trimestral. Actualmente aplicados: <b>'+Number(quarterOut.used||0).toFixed(2)+'</b>.</p><p>Calificación antes de estos puntos: <b>'+(quarterOut.base_grade==null?'—':Number(quarterOut.base_grade).toFixed(2))+'</b> · máximo que puedes aplicar ahora: <b>'+Number(quarterOut.max_applicable||0).toFixed(2)+'</b>.</p><label>Total de puntos que quieres dejar aplicados al trimestre<input id="studentQuarterPointsAmount" type="number" min="0" max="'+Number(quarterOut.max_applicable||0).toFixed(2)+'" step="0.01" value="'+Number(quarterOut.used||0).toFixed(2)+'" required></label><button type="submit">Guardar puntos del trimestre</button><p class="muted">Puedes cambiar esta cantidad; si la reduces, los puntos regresan a tu saldo.</p></form>':'')+
 '<div class="card"><h3>Movimientos recientes</h3>'+out.transactions.map(t=>'<p><b>'+Number(t.amount).toFixed(2)+'</b> · '+esc(t.reason||t.type)+'<br><small>'+esc(new Date(t.created_at).toLocaleString('es-MX'))+'</small></p>').join('')+'</div>';
 $('#studentPointsUse')?.addEventListener('submit',e=>studentPointsAction(e,'portal_add_grade_points',{p_period_id:p.id,p_amount:Number($('#studentPointsUseAmount').value)},'Sumar estos puntos a los que ya aplicaste a tu calificación'));
 $('#studentPointsDonate')?.addEventListener('submit',e=>studentPointsAction(e,'portal_donate_points',{p_period_id:p.id,p_recipient_id:$('#studentPointsRecipient').value.trim(),p_amount:Number($('#studentPointsDonation').value)},'Donar '+$('#studentPointsDonation').value+' puntos al ID '+$('#studentPointsRecipient').value));
 $('#studentQuarterPointsUse')?.addEventListener('submit',e=>studentPointsAction(e,'portal_set_quarter_points',{p_amount:Number($('#studentQuarterPointsAmount').value)},'Guardar esta cantidad de puntos aplicada a tu calificación trimestral'));
}
let studentPointsBusy=false;
async function studentPointsAction(e,name,args,label){
 e.preventDefault();if(studentPointsBusy||!confirm(label+' ¿Continuar?'))return;
 let confirmed=false;studentPointsBusy=true;$('#studentPointsMessage').textContent='Guardando…';
 $('#studentPointsContent').querySelectorAll('button,input').forEach(x=>x.disabled=true);
 try{
  if(name==='portal_add_grade_points'){
   const key='studentPendingGradeAdd',fingerprint=JSON.stringify({student:currentId,...args});
   let pending;try{pending=JSON.parse(sessionStorage.getItem(key)||'null')}catch(_){}
   if(!pending||pending.fingerprint!==fingerprint){pending={fingerprint,id:crypto.randomUUID()};sessionStorage.setItem(key,JSON.stringify(pending));}
   await studentPointsRpc(name,{...args,p_request_id:pending.id});sessionStorage.removeItem(key);
  }else await studentPointsRpc(name,args);
  confirmed=true;if(name==='portal_add_grade_points'&&$('#studentPointsUseAmount'))$('#studentPointsUseAmount').value='';
  if(name==='portal_set_quarter_points'){const fresh=await portalGetBundle(currentToken);if(fresh?.ok){bundle=fresh;renderGrades();renderSummary();}}
  await refreshStudentPoints();$('#studentPointsMessage').textContent='✓ Operación guardada.';
 }catch(error){
  $('#studentPointsMessage').textContent=confirmed?'✓ Operación guardada. No se pudo refrescar la vista; pulsa Actualizar para consultar el saldo.':'No se pudo confirmar: '+error.message+'. Actualiza el saldo antes de volver a intentar.';
 }finally{studentPointsBusy=false;$('#studentPointsContent').querySelectorAll('button,input').forEach(x=>x.disabled=false);}
}
$('#studentPointsRefresh')?.addEventListener('click',()=>refreshStudentPoints().catch(e=>{$('#studentPointsMessage').textContent=e.message;}));

window.addEventListener('student-realtime-ready',()=>{if(currentToken)startStudentActivityRealtime().catch(()=>{})});
