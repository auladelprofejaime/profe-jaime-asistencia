
const $$=s=>[...document.querySelectorAll(s)];
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const same=(a,b)=>String(a||'').replace(/\s+/g,'').toUpperCase()===String(b||'').replace(/\s+/g,'').toUpperCase();

let parentWhatsappState=null;
let parentWhatsappOpened=false;
let parentWhatsappResolved=true;

async function parentWhatsappRpc(fn,payload={}){
  const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`,{
    method:'POST',
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
    body:JSON.stringify(payload)
  });
  if(!r.ok)throw new Error(`No se pudo consultar ${fn}.`);
  return await r.json();
}
function setParentWhatsappStep(step){
  const modal=$('#whatsappOnboarding');
  if(!modal)return;
  modal.classList.remove('hidden');
  document.body.classList.add('whatsapp-onboarding-lock');
  $('#whatsappInviteStep')?.classList.toggle('hidden',step!=='invite');
  $('#whatsappConfirmStep')?.classList.toggle('hidden',step!=='confirm');
  $('#whatsappDoneStep')?.classList.toggle('hidden',step!=='done');
}
function closeParentWhatsappOnboarding(){
  $('#whatsappOnboarding')?.classList.add('hidden');
  document.body.classList.remove('whatsapp-onboarding-lock');
  parentWhatsappResolved=true;
  parentWhatsappOpened=false;
}
async function checkParentWhatsappOnboarding(){
  if(!currentToken)return true;
  try{
    const state=await parentWhatsappRpc('portal_parent_whatsapp_status',{p_token:currentToken});
    parentWhatsappState=state;
    if(!state?.ok||!state.required){
      closeParentWhatsappOnboarding();
      return true;
    }
    parentWhatsappResolved=false;
    const grp=String(state.group_name||'').trim();
    const version=String(state.invite_version||'');
    const markerKey=`parentWhatsappOpened:${id}:${grp}:${version}`;
    parentWhatsappOpened=sessionStorage.getItem(markerKey)==='1';
    const label=grp==='__MONITOR_TEST__'?'Prueba del Monitor':(grp?`Grupo ${grp}`:'');
    if($('#whatsappOnboardingGroup'))$('#whatsappOnboardingGroup').textContent=label;
    setParentWhatsappStep(parentWhatsappOpened?'confirm':'invite');
    return false;
  }catch(e){
    console.warn('WhatsApp onboarding',e);
    closeParentWhatsappOnboarding();
    return true;
  }
}
function openParentWhatsappInvite(){
  const url=String(parentWhatsappState?.invite_url||'').trim();
  if(!url)return;
  parentWhatsappOpened=true;
  const grp=String(parentWhatsappState?.group_name||'').trim();
  const version=String(parentWhatsappState?.invite_version||'');
  sessionStorage.setItem(`parentWhatsappOpened:${id}:${grp}:${version}`,'1');
  try{window.location.href=url}catch(e){window.open(url,'_blank')}
}
function handleParentWhatsappReturn(){
  if(!parentWhatsappResolved&&parentWhatsappOpened)setParentWhatsappStep('confirm');
}
async function confirmParentWhatsappJoined(){
  const btn=$('#whatsappConfirmBtn');
  if(btn){btn.disabled=true;btn.textContent='Guardando…';}
  try{
    const r=await parentWhatsappRpc('portal_parent_whatsapp_confirm',{p_token:currentToken});
    if(!r?.ok)throw new Error('No se pudo guardar la confirmación.');
    const grp=String(parentWhatsappState?.group_name||'').trim();
    const version=String(parentWhatsappState?.invite_version||'');
    sessionStorage.removeItem(`parentWhatsappOpened:${id}:${grp}:${version}`);
    setParentWhatsappStep('done');
  }catch(e){
    alert(e.message||'No se pudo guardar la confirmación.');
  }finally{
    if(btn){btn.disabled=false;btn.textContent='Sí, ya me uní';}
  }
}
function setView(id){$$('.view').forEach(v=>v.classList.toggle('active',v.id===id));$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===id));window.scrollTo({top:0,behavior:'smooth'})}

async function openFamilyPushTarget(target){
 if(target==='reports'){await openPortalView('reports');return}
 if(target==='diagnostic'){await openPortalView('diagnostic');return}
 if(target==='activities'){await openPortalView('activities');return}
 if(target==='materials'){setView('materials');return}
 if(target==='notices'){setView('notices');return}
 if(target==='grades'){setView('grades');return}
 setView('home');
}
navigator.serviceWorker?.addEventListener('message',e=>{
 if(e.data?.type==='OPEN_PUSH_TARGET')openFamilyPushTarget(e.data.target);
});
document.addEventListener('visibilitychange',async()=>{
 if(document.visibilityState==='visible')handleParentWhatsappReturn();
 if(document.visibilityState==='visible'&&currentToken&&bundle){
   try{
     const fresh=await portalGetBundle(currentToken);
     if(fresh?.ok){
       bundle=fresh;
       normalizePortalMethodologies();
       renderAll();
     }
     await refreshPortalContentNow();
   }catch(e){console.warn('Actualización al volver a la app',e);}
 }
});

const initialPush=new URLSearchParams(location.search).get('push');
if(initialPush)setTimeout(()=>openFamilyPushTarget(initialPush),500);


async function rawPortalBundle(){
 if(!currentToken)return null;
 try{
   const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/portal_get_updates`,{
     method:'POST',
     headers:{
       apikey:SUPABASE_PUBLISHABLE_KEY,
       'Content-Type':'application/json'
     },
     body:JSON.stringify({p_token:currentToken})
   });
   if(!r.ok){console.warn('portal_get_updates HTTP',r.status);return null}
   return await r.json();
 }catch(e){console.warn('portal updates',e);return null}
}
function mergeFreshPortalContent(raw){
 if(!raw?.ok||!bundle)return;
 if(Array.isArray(raw.notices)){
   bundle.notices=raw.notices.map(n=>({...n,text:n.text??n.body??'',body:n.body??n.text??''}));
 }
 if(Array.isArray(raw.reports)) bundle.reports=raw.reports;
}
let familyPollTimer=null;
async function refreshFamilyBundleNow(){
 if(!currentToken)return false;
 const fresh=await portalGetBundle(currentToken);
 if(fresh?.ok){
   bundle=fresh;
   normalizePortalMethodologies();
   renderAll();
   return true;
 }
 return false;
}
function startFamilyPolling(){
 if(familyPollTimer)clearInterval(familyPollTimer);
 familyPollTimer=setInterval(()=>{
   if(document.visibilityState==='visible'&&currentToken&&bundle){
     refreshFamilyBundleNow().catch(()=>{});
   }
 },20000);
}

async function refreshPortalContentNow(){
 const raw=await rawPortalBundle();
 if(raw?.ok){
   mergeFreshPortalContent(raw);
   renderAll();
   return true;
 }
 return false;
}

async function openPortalView(id){
 setView(id);

 if(id==='diagnostic'&&currentToken){
   try{
     await renderPublishedDiagnostic();
   }catch(e){
     console.error('No se pudo abrir Diagnóstico inicial',e);
     const box=$('#diagnosticResult');
     if(box){
       box.innerHTML=`<div class="card"><b>No se pudo abrir el diagnóstico.</b><p class="muted">${esc(e?.message||String(e))}</p></div>`;
     }
   }
   return;
 }

 if((id==='reports'||id==='notices'||id==='home'||id==='activities'||id==='grades'||id==='materials')&&currentToken){
   try{
     const fresh=await portalGetBundle(currentToken);
     if(fresh?.ok){
       bundle=fresh;
       normalizePortalMethodologies();
       renderAll();
     }
     await refreshPortalContentNow();
   }catch(e){console.warn('No se pudo actualizar el contenido del portal',e);}
 }
}
$$('[data-view]').forEach(b=>b.onclick=()=>openPortalView(b.dataset.view));

async function getPublishedDiagnostic(){
 if(!currentToken)return null;
 try{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/portal_get_diagnostic_result`,{
   method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${SUPABASE_PUBLISHABLE_KEY}`,'Content-Type':'application/json'},
   body:JSON.stringify({p_token:currentToken})
  });
  if(!r.ok)throw new Error('No se pudo consultar el diagnóstico.');
  return await r.json();
 }catch(e){
   console.warn('diagnostic result',e);
   throw e;
 }
}
function diagFriendlyArea(raw){
 const v=String(raw||"").trim();
 const key=v.toLowerCase()
   .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
   .replace(/[^a-z0-9]+/g," ").trim();

 // Nunca mostrar nombres de instrumentos en el reporte familiar.
 if(key.includes("sages")) return "Habilidades de lenguaje y razonamiento";
 if(key.includes("complec")||key.includes("lectura eficaz")) return "Comprensión y eficacia lectora";
 if(key.includes("proesc")) return "Escritura y ortografía";
 if(key.includes("casm")) return "Hábitos de estudio";

 const exact={
   "area i":"Hábitos para estudiar",
   "area 1":"Hábitos para estudiar",
   "area ii":"Realización de tareas",
   "area 2":"Realización de tareas",
   "area iii":"Preparación para exámenes",
   "area 3":"Preparación para exámenes",
   "area iv":"Atención durante las clases",
   "area 4":"Atención durante las clases",
   "area v":"Organización y acompañamiento del estudio",
   "area 5":"Organización y acompañamiento del estudio",
   "reflexion evaluacion":"Comprensión y reflexión sobre lo que lee",
   "reflexion y evaluacion":"Comprensión y reflexión sobre lo que lee",
   "pseudopalabras":"Relación entre sonidos y escritura",
   "ortografia arbitraria":"Ortografía de palabras de uso frecuente",
   "ortografia reglada":"Aplicación de reglas ortográficas",
   "acentuacion":"Uso de acentos",
   "mayusculas":"Uso de mayúsculas",
   "signos de puntuacion":"Uso de signos de puntuación",
   "planificacion":"Organización de ideas al escribir",
   "redaccion":"Expresión escrita",
   "escritura":"Expresión escrita",
   "comprension lectora":"Comprensión de lectura",
   "comprension":"Comprensión de lectura",
   "lengua":"Habilidades de lenguaje",
   "lengua y literatura ciencias sociales":"Habilidades de lenguaje",
   "razonamiento":"Razonamiento"
 };
 if(exact[key])return exact[key];

 if(key.includes("reflex"))return "Comprensión y reflexión sobre lo que lee";
 if(key.includes("pseudo"))return "Relación entre sonidos y escritura";
 if(key.includes("ortograf"))return "Ortografía";
 if(key.includes("acent"))return "Uso de acentos";
 if(key.includes("puntu"))return "Uso de signos de puntuación";
 if(key.includes("redac")||key.includes("escrit"))return "Expresión escrita";
 if(key.includes("comprens"))return "Comprensión de lectura";
 if(key.includes("razon"))return "Razonamiento";
 if(key.includes("lengua")||key.includes("verbal"))return "Habilidades de lenguaje";
 if(key.includes("habito")||key.includes("estudio"))return "Hábitos de estudio";
 return "Aspecto escolar";
}
function diagFriendlyText(raw){
 let t=String(raw||"").trim();
 if(!t)return "";
 t=t
   .replace(/\bSAGES(?:-2)?\b/gi,"")
   .replace(/\bCompLEC\b/gi,"")
   .replace(/\bLectura\s+Eficaz\b/gi,"")
   .replace(/\bPROESC(?:\s+abreviado)?\b/gi,"")
   .replace(/\bCASM(?:-85-R)?\b/gi,"")
   .replace(/\bÁrea\s*I\b/gi,"hábitos para estudiar")
   .replace(/\bÁrea\s*II\b/gi,"realización de tareas")
   .replace(/\bÁrea\s*III\b/gi,"preparación para exámenes")
   .replace(/\bÁrea\s*IV\b/gi,"atención durante las clases")
   .replace(/\bÁrea\s*V\b/gi,"organización y acompañamiento del estudio")
   .replace(/\bpseudopalabras\b/gi,"relación entre sonidos y escritura")
   .replace(/\bortografía arbitraria\b/gi,"ortografía de palabras de uso frecuente")
   .replace(/\breflexión\/evaluación\b/gi,"comprensión y reflexión sobre lo que lee")
   .replace(/\bpercentil(?:es)?\b/gi,"resultado")
   .replace(/\bcociente(?:s)?\b/gi,"resultado");
 return t;
}
function diagFamilyItems(items,emptyText){
 if(!Array.isArray(items)||!items.length)return `<div class="card muted">${esc(emptyText)}</div>`;
 return items.map(x=>{
   const rawArea=x.area||x.title||x.name||"";
   const area=diagFriendlyArea(rawArea);
   let text=diagFriendlyText(x.text||x.description||x.interpretation||"");
   if(!text){
     text=familyAreaExplanation(area+" "+rawArea);
   }
   return `<div class="card"><b>${esc(area)}</b><p>${esc(text)}</p></div>`;
 }).join("");
}
function diagFamilyPriority(v){
 if(v==="seguimiento_prioritario")return {
   title:"Requiere mayor acompañamiento",
   text:"Se identificaron algunos aspectos escolares que conviene atender con mayor prioridad durante las próximas semanas."
 };
 if(v==="seguimiento")return {
   title:"Conviene dar seguimiento",
   text:"Se identificaron algunos aspectos que pueden fortalecerse con acompañamiento y práctica."
 };
 return {
   title:"Seguimiento habitual",
   text:"Los resultados pueden acompañarse mediante el trabajo escolar cotidiano y las recomendaciones señaladas."
 };
}
function diagCasmSummary(tests, strengths){
 const casm=tests?.casm||{};
 const classes=casm.classifications||{};
 const vals=Object.values(classes).map(v=>String(v||"").toLowerCase());
 const hasPositive=vals.some(v=>v.includes("positivo")||v.includes("adecuado")||v.includes("alto"));
 const hasCasmStrength=Array.isArray(strengths)&&strengths.some(x=>{
   const a=String(x.area||x.source||"").toLowerCase();
   return a.includes("área")||a.includes("area")||a.includes("casm")||a.includes("estudio");
 });
 if(hasPositive||hasCasmStrength){
   return `<div class="card"><b>Hábitos de estudio</b><p>En conjunto, muestra hábitos y actitudes favorables para el trabajo escolar. Conviene mantener estas prácticas y utilizarlas para apoyar las áreas que necesita reforzar.</p></div>`;
 }
 return "";
}


function familyAreaExplanation(area){
 const k=String(area||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 if(k.includes("reflex")||k.includes("evaluac")) return "Necesita fortalecer la capacidad de comprender información que no siempre aparece de manera directa en un texto, relacionar ideas, explicar por qué una respuesta es adecuada y expresar con sus propias palabras lo que entendió.";
 if(k.includes("infer")) return "Conviene practicar cómo obtener información que el texto sugiere aunque no la diga de forma directa, utilizando pistas y relacionando distintas partes de la lectura.";
 if(k.includes("recuper")||k.includes("localiz")) return "Conviene reforzar la búsqueda y localización de información importante dentro de un texto, identificando datos, ideas principales y detalles relevantes.";
 if(k.includes("comprens")) return "Necesita seguir desarrollando estrategias para comprender textos, identificar información importante, relacionar ideas y explicar lo leído con claridad.";
 if(k.includes("pseudo")||k.includes("sonidos")) return "Conviene reforzar la relación entre los sonidos de las palabras y la manera correcta de representarlos por escrito. Esto ayuda especialmente al escribir palabras nuevas o poco conocidas.";
 if(k.includes("ortograf")&&k.includes("arbitr")) return "Necesita practicar la escritura correcta de palabras cuya ortografía se aprende principalmente mediante la lectura frecuente, la observación y la práctica.";
 if(k.includes("ortograf")||k.includes("regla")) return "Conviene reforzar el uso de reglas ortográficas y revisar con mayor atención la escritura de las palabras antes de entregar un trabajo.";
 if(k.includes("acent")) return "Necesita practicar la colocación correcta de acentos y reconocer con mayor seguridad cuándo una palabra debe llevar tilde.";
 if(k.includes("puntu")) return "Conviene reforzar el uso de puntos, comas y otros signos para organizar mejor las ideas y facilitar la comprensión de sus escritos.";
 if(k.includes("mayus")) return "Necesita prestar mayor atención al uso de mayúsculas al inicio de los textos y en nombres propios.";
 if(k.includes("redac")||k.includes("escrit")||k.includes("planific")) return "Conviene fortalecer la organización de ideas antes de escribir y revisar que sus textos tengan claridad, orden y suficiente información para que el lector comprenda lo que quiere comunicar.";
 if(k.includes("lengua")||k.includes("verbal")) return "Este aspecto se relaciona con comprender y utilizar el lenguaje para interpretar información, expresar ideas y resolver actividades escolares.";
 if(k.includes("razon")) return "Este aspecto se relaciona con analizar información, encontrar relaciones entre ideas y utilizar lo aprendido para resolver situaciones nuevas.";
 if(k.includes("habito")||k.includes("estudio")) return "Muestra recursos favorables para organizarse y responder a las actividades escolares. Mantener horarios, materiales ordenados y constancia puede ayudarle a aprovechar mejor estas fortalezas.";
 return "Este aspecto forma parte de las habilidades escolares revisadas en el diagnóstico. Conviene trabajarlo de manera gradual mediante las actividades de clase y la práctica en casa.";
}
function familyRecommendationExplanation(area,raw){
 const k=String(area||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 if(k.includes("lect")||k.includes("comprens")||k.includes("reflex")||k.includes("infer"))
   return "En casa pueden ayudar con lecturas breves. Después de leer, pídanle que explique qué ocurrió, cuál considera que es la idea principal, qué información tuvo que deducir y en qué parte del texto se apoyó para responder. Es preferible conversar sobre pocas preguntas y pedirle que explique su respuesta, en lugar de hacer muchas preguntas de memoria.";
 if(k.includes("ortograf")||k.includes("pseudo")||k.includes("acent")||k.includes("puntu"))
   return "Puede practicar con palabras y oraciones breves, revisar lo que escribió y comparar su escritura con el modelo correcto. Es útil identificar el error, corregirlo y volver a escribir la palabra u oración, sin convertir la práctica en una actividad excesivamente larga.";
 if(k.includes("redac")||k.includes("escrit")||k.includes("planific"))
   return "Antes de escribir, ayúdenle a ordenar qué quiere decir: inicio, ideas principales y cierre. Al terminar, puede releer su texto para comprobar si se entiende, si faltan palabras o información y si utilizó adecuadamente mayúsculas y signos de puntuación.";
 if(k.includes("habito")||k.includes("estudio")||k.includes("tarea"))
   return "Mantengan una rutina sencilla de estudio: horario definido, materiales preparados y un espacio con pocas distracciones. Es mejor trabajar durante periodos breves y constantes que dejar todo para una sola sesión larga.";
 const cleaned=diagFriendlyText(raw||"");
 return cleaned && !/^dificultad/i.test(cleaned) ? cleaned : "Acompañen este aspecto con práctica breve y constante. El profesor también lo considerará al planear actividades de refuerzo durante el trabajo escolar.";
}

function familyStrengthExplanation(area,rawArea,rawText){
 const k=(String(area||"")+" "+String(rawArea||"")).toLowerCase()
   .normalize("NFD").replace(/[\u0300-\u036f]/g,"");

 if(k.includes("lengua")||k.includes("verbal"))
   return "Mostró recursos favorables para comprender y utilizar información verbal, relacionar ideas y desenvolverse en actividades que requieren el uso del lenguaje.";
 if(k.includes("recuper")||k.includes("localiz")||k.includes("comprension"))
   return "Mostró mayor facilidad para localizar información importante dentro de los textos e identificar datos e ideas que aparecen de manera directa.";
 if(k.includes("redac")||k.includes("expresion escrita")||k.includes("escritura"))
   return "Mostró recursos favorables para organizar y desarrollar ideas por escrito de manera comprensible.";
 if(k.includes("razon"))
   return "Mostró recursos favorables para analizar información, encontrar relaciones entre ideas y utilizar lo aprendido para resolver actividades.";
 if(k.includes("acent"))
   return "Mostró un manejo favorable del uso de acentos en las actividades realizadas.";
 if(k.includes("mayus"))
   return "Mostró un manejo favorable del uso de mayúsculas en las actividades realizadas.";
 if(k.includes("puntu"))
   return "Mostró un manejo favorable de los signos de puntuación para organizar sus escritos.";
 if(k.includes("ortograf"))
   return "Mostró recursos favorables en la escritura correcta de palabras y en la aplicación de conocimientos ortográficos.";
 if(k.includes("habito")||k.includes("estudio"))
   return "Muestra hábitos y actitudes favorables para organizarse y responder a las actividades escolares.";

 const cleaned=diagFriendlyText(rawText||"");
 return cleaned || "Mostró un desempeño favorable en este aspecto durante las actividades del diagnóstico.";
}

function familyStrengthTitle(x){
 const raw=String(x?.area||x?.title||x?.name||"");
 const source=String(x?.source||"").toLowerCase();
 const k=raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");

 if(k.includes("lengua")||source.includes("sages")&&k.includes("lengua")) return "Habilidades de lenguaje";
 if(k.includes("recuper")||k.includes("localiz")) return "Comprensión de lectura";
 if(k.includes("redac")||k.includes("escrit")) return "Expresión escrita";
 if(k.includes("razon")) return "Razonamiento";
 if(k.includes("acent")) return "Uso de acentos";
 if(k.includes("mayus")) return "Uso de mayúsculas";
 if(k.includes("puntu")) return "Uso de signos de puntuación";
 if(k.includes("ortograf")) return "Ortografía";
 return diagFriendlyArea(raw||source);
}

function familyStrengthCards(items,tests){
 const cards=[];
 const seen=new Set();

 // Hábitos de estudio se sintetizan en una sola fortaleza, no en Área I–V.
 const casm=diagCasmSummary(tests,items);
 if(casm){
   cards.push(casm);
   seen.add("Hábitos de estudio");
 }

 (Array.isArray(items)?items:[]).forEach(x=>{
   const rawArea=String(x.area||x.title||x.name||"");
   const src=String(x.source||"").toLowerCase();
   const norm=rawArea.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");

   // Las cinco áreas de hábitos ya quedaron resumidas arriba.
   if(src.includes("casm") || /^area\s*(i|ii|iii|iv|v|[1-5])$/i.test(norm)) return;

   const title=familyStrengthTitle(x);
   if(!title || title==="Aspecto escolar" || seen.has(title)) return;

   const text=familyStrengthExplanation(title,rawArea,x.text||x.description||x.interpretation||"");
   cards.push(`<div class="card"><b>${esc(title)}</b><p>${esc(text)}</p></div>`);
   seen.add(title);
 });

 if(!cards.length){
   return '<div class="card"><p>Se identificaron recursos favorables para el trabajo escolar. El profesor utilizará esta información para orientar el acompañamiento durante el ciclo.</p></div>';
 }
 return cards.join("");
}

function familySupportCards(items){
 if(!Array.isArray(items)||!items.length)return '<div class="card"><b>Sin aspectos prioritarios señalados</b><p>Con la información disponible, no se identificó un aspecto específico que requiera atención prioritaria. Se recomienda mantener el acompañamiento escolar habitual.</p></div>';
 return items.map(x=>{
   const area=diagFriendlyArea(x.area||x.title||x.name||x.source);
   return `<div class="card"><b>${esc(area)}</b><p>${esc(familyAreaExplanation(area+" "+(x.area||"")))}</p></div>`;
 }).join("");
}
function familyRecommendationCards(items){
 if(!Array.isArray(items)||!items.length)return '<div class="card"><b>Acompañamiento cotidiano</b><p>Mantengan una rutina de estudio, lectura frecuente y revisión de actividades escolares. Lo importante es trabajar de manera constante y sin sesiones excesivamente largas.</p></div>';
 return items.map(x=>{
   const area=diagFriendlyArea(x.area||x.title||x.name||x.source);
   return `<div class="card"><b>${esc(area)}</b><p>${esc(familyRecommendationExplanation(area+" "+(x.area||""),x.text||x.description||x.interpretation||""))}</p></div>`;
 }).join("");
}


function familyReadingInterpretation(f){
 if(!f?.comparison_available)return "";
 const r=f.reading||{};
 const dVE=Number(r.change?.ve);
 const dCL=Number(r.change?.cl);
 const dEL=Number(r.change?.el);

 let opening="";
 if(Number.isFinite(dEL)){
   if(dEL>=15)opening="Se observa un avance importante en la eficacia lectora respecto al punto de partida.";
   else if(dEL>0)opening="Se observa un avance ligero en la eficacia lectora respecto al punto de partida.";
   else if(dEL===0)opening="La eficacia lectora se mantuvo estable entre ambas aplicaciones.";
   else opening="En la aplicación final la eficacia lectora fue menor que al inicio, por lo que conviene mantener un acompañamiento cercano.";
 }else opening="La comparación permite observar la evolución de la lectura durante el ciclo escolar.";

 let detail="";
 if(Number.isFinite(dVE)&&Number.isFinite(dCL)){
   const veTxt=dVE>0?"la velocidad de lectura mejoró":dVE<0?"la velocidad de lectura disminuyó":"la velocidad de lectura se mantuvo estable";
   const clTxt=dCL>0?"la comprensión también mejoró":dCL<0?"la comprensión mostró un resultado menor":"la comprensión se mantuvo estable";
   detail=`En particular, ${veTxt} y ${clTxt}.`;
 }

 let rec="";
 if(Number.isFinite(dVE)&&dVE>0 && Number.isFinite(dCL)&&dCL<=0){
   rec="Conviene continuar trabajando estrategias de comprensión para que el aumento en fluidez también se refleje en una mejor comprensión del texto.";
 }else if(Number.isFinite(dCL)&&dCL<0){
   rec="Se recomienda reforzar identificación de ideas principales, inferencias, relectura y explicación con palabras propias.";
 }else if(Number.isFinite(dEL)&&dEL>0){
   rec="Es recomendable mantener la práctica frecuente de lectura y comprensión para consolidar este progreso.";
 }else{
   rec="Conviene mantener lectura frecuente, relectura y preguntas de comprensión para favorecer un avance progresivo.";
 }
 return `${opening} ${detail} ${rec}`.replace(/\s+/g," ").trim();
}

function familyWritingInterpretation(f){
 if(!f?.comparison_available)return "";
 const w=f.writing||{}, ch=w.change||{};
 const vals=[
   Number(ch.writing_total),
   Number(ch.words_score),
   Number(ch.pseudowords_score),
   Number(ch.orthographic_rules_score),
   Number(ch.accents_score),
   Number(ch.capitals_score),
   Number(ch.punctuation_score)
 ].filter(Number.isFinite);

 const positives=vals.filter(v=>v>0).length;
 const negatives=vals.filter(v=>v<0).length;

 let opening="";
 if(positives>=4&&negatives===0)opening="Se observa un avance favorable en la escritura.";
 else if(positives>negatives)opening="Se observan avances en varios aspectos de la escritura.";
 else if(positives===0&&negatives===0)opening="El desempeño escrito se mantuvo estable entre ambas aplicaciones.";
 else if(negatives>positives)opening="La aplicación final muestra áreas de escritura que requieren continuar reforzándose.";
 else opening="El desempeño escrito muestra cambios mixtos entre ambas aplicaciones.";

 const improvements=[];
 if(Number(ch.writing_total)>0)improvements.push("la redacción");
 if(Number(ch.words_score)>0)improvements.push("la escritura correcta de palabras de uso frecuente");
 if(Number(ch.orthographic_rules_score)>0)improvements.push("la aplicación de reglas ortográficas");
 if(Number(ch.accents_score)>0)improvements.push("el uso de acentos");
 if(Number(ch.capitals_score)>0)improvements.push("el uso de mayúsculas");
 if(Number(ch.punctuation_score)>0)improvements.push("la puntuación");

 let detail="";
 if(improvements.length===1)detail=`Mejoró ${improvements[0]}.`;
 else if(improvements.length===2)detail=`Mejoraron ${improvements[0]} y ${improvements[1]}.`;
 else if(improvements.length>2)detail=`Se identificaron mejoras en ${improvements.slice(0,-1).join(", ")} y ${improvements.at(-1)}.`;

 const rec=negatives>0
   ?"Conviene continuar con práctica guiada de escritura y revisión de errores, dando especial atención a los aspectos que todavía muestran dificultad."
   :"Es recomendable continuar reforzando la revisión de textos, ortografía y puntuación para consolidar los progresos observados.";

 return `${opening} ${detail} ${rec}`.replace(/\s+/g," ").trim();
}

function familyFollowupCard(f){
 if(!f?.comparison_available)return "";
 return `<div class="card familyFollowupCard">
   <h3>Avance durante el ciclo escolar</h3>
   <div class="familyFollowupNarrative">
     <div><b>Lectura</b><p>${esc(familyReadingInterpretation(f))}</p></div>
     <div><b>Escritura</b><p>${esc(familyWritingInterpretation(f))}</p></div>
   </div>
   <p class="muted">Este seguimiento es pedagógico y busca orientar el acompañamiento; no representa una calificación.</p>
 </div>`;
}

async function renderPublishedDiagnostic(){
 const box=$('#diagnosticResult');if(!box)return;
 box.innerHTML='<div class="card muted">Consultando resultado…</div>';
 const d=await getPublishedDiagnostic();
 if(!d){
   box.innerHTML='<div class="card"><b>No se pudo consultar el resultado.</b><p class="muted">Revisa tu conexión e intenta nuevamente.</p></div>';return;
 }
 if(!d.ok||!d.published){
   box.innerHTML='<div class="card"><b>Diagnóstico aún no publicado</b><p class="muted">Cuando el profesor publique el resultado del diagnóstico inicial, aparecerá en esta sección.</p></div>';return;
 }
 const r=d.result||{}, summary=r.summary||{}, tests=r.tests||{};
 const follow=diagFamilyPriority(summary.priority_level);
 const reading=tests?.lectura_eficaz||null;
 const followup=r.followup||null;
 const readingCard=reading?`
   <div class="card">
     <h3>Lectura</h3>
     <p><b>${esc(reading.level||"Resultado disponible")}</b></p>
     <p>La lectura inicial permitió observar de manera conjunta la fluidez y la comprensión. Este dato se utilizará como punto de partida para valorar el avance durante el ciclo escolar.</p>
   </div>`:"";


 box.innerHTML=`
   <div class="card">
     <small class="muted">${esc(d.period_name||"Diagnóstico inicial")}</small>
     <h3>Resumen del diagnóstico</h3>
     <p><b>${esc(follow.title)}</b></p>
     <p>${esc(follow.text)}</p>
     <p>Este resultado sirve para reconocer qué habilidades están más consolidadas y cuáles conviene trabajar con mayor atención al inicio del ciclo escolar. No se trata de una calificación.</p>
     ${d.published_at?`<p class="muted">Resultado publicado el ${new Date(d.published_at).toLocaleDateString("es-MX")}.</p>`:""}
   </div>

   <h3 class="section-title">Fortalezas observadas</h3>
   ${familyStrengthCards(summary.strengths,tests)}

   <h3 class="section-title">Aspectos que conviene reforzar</h3>
   ${familySupportCards(summary.support_areas)}

   <h3 class="section-title">¿Cómo pueden apoyarlo en casa?</h3>
   ${familyRecommendationCards(summary.recommendations)}

   ${readingCard}

   ${familyFollowupCard(followup)}

   <div class="card">
     <h3>¿Qué información tomó en cuenta este diagnóstico?</h3>
     <p>Se revisaron habilidades necesarias para el trabajo escolar: comprensión y uso del lenguaje, razonamiento, comprensión de textos, escritura, ortografía y hábitos de estudio.</p>
     <p>El profesor utilizará esta información para identificar necesidades de apoyo, ajustar actividades y dar seguimiento al avance del alumno durante el ciclo escolar.</p>
   </div>

   <div class="card muted">Este resultado corresponde a un diagnóstico educativo inicial. Su finalidad es orientar el acompañamiento escolar y la planeación del profesor; no es una calificación ni un diagnóstico clínico o psicológico.</div>`;
}


import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,portalLogin,changePortalPin,portalLogout,portalGetBundle,registerPortalPush,WEB_PUSH_VAPID_PUBLIC_KEY} from '../shared/supabase-adapter.js?v=811';
import {normalizePhone} from '../shared/data-contract.js';
let id='',bundle=null,currentToken='';

let familySWRegistration=null;

async function ensureFamilyServiceWorker(){
 if(!('serviceWorker' in navigator))throw new Error('Este navegador no admite service workers.');
 familySWRegistration=await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});
 await navigator.serviceWorker.ready;
 return familySWRegistration;
}
function vapidBytes(base64String){
 const padding='='.repeat((4-base64String.length%4)%4),base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
 const raw=atob(base64);return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));
}
async function syncFamilyPushSubscription(){
 if(!currentToken)throw new Error('Primero inicia sesión en Seguimiento Familiar.');
 if(!('Notification' in window))throw new Error('Este dispositivo no admite notificaciones web.');
 if(Notification.permission!=='granted')throw new Error('El permiso de notificaciones no está concedido.');
 if(!('PushManager' in window))throw new Error('Web Push no está disponible. En iPhone abre Seguimiento Familiar desde el icono agregado a la pantalla de inicio.');
 const reg=familySWRegistration||await ensureFamilyServiceWorker();
 let sub=await reg.pushManager.getSubscription();
 if(!sub){
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidBytes(WEB_PUSH_VAPID_PUBLIC_KEY)});
 }
 await registerPortalPush(currentToken,sub);
 localStorage.setItem(`familyPushRegistered:${id}`,'1');
 updateFamilyPushStatus();
 return true;
}
function updateFamilyPushStatus(){
 const el=$('#familyPushStatus');if(!el)return;
 if(Notification.permission==='granted'&&localStorage.getItem(`familyPushRegistered:${id}`)==='1'){
   el.innerHTML='<b>✓ Este dispositivo está registrado para recibir notificaciones push.</b>';
 }else if(Notification.permission==='denied'){
   el.textContent='Las notificaciones están bloqueadas en este dispositivo.';
 }else{
   el.textContent='Las notificaciones todavía no están activadas en este dispositivo.';
 }
}
async function enableFamilyNotifications(){
 const status=$('#familyPushStatus');
 try{
   if(status)status.textContent='Preparando notificaciones…';
   await ensureFamilyServiceWorker();
   if(!('Notification' in window))throw new Error('Este dispositivo no admite notificaciones web.');
   let permission=Notification.permission;
   if(permission!=='granted')permission=await Notification.requestPermission();
   if(permission!=='granted')throw new Error('No se concedió permiso para notificaciones.');
   await syncFamilyPushSubscription();
   alert('Notificaciones de Seguimiento Familiar activadas correctamente.');
 }catch(e){
   console.error(e);
   if(status)status.textContent='No se pudo activar: '+(e.message||e);
   alert('No se pudo activar las notificaciones: '+(e.message||e));
 }
}

async function init(){
 const loading=$('#sessionLoading');
 const login=$('#loginGate');
 let released=false;

 const releaseToLogin=()=>{
   if(released)return;
   const portal=$('#portalApp');
   if(portal && !portal.classList.contains('hidden')){
     released=true;
     loading?.classList.add('hidden');
     login?.classList.add('hidden');
     return;
   }
   released=true;
   loading?.classList.add('hidden');
   login?.classList.remove('hidden');
 };

 // Seguro anti-bloqueo: nunca quedarse en Recuperando sesión.
 const hardTimeout=setTimeout(releaseToLogin,4000);

 try{
   // El service worker se prepara EN SEGUNDO PLANO.
   // Nunca debe bloquear la entrada a la app.
   ensureFamilyServiceWorker().catch(e=>console.warn('SW',e));

   $('#loginBtn').onclick=doLogin;
   $('#logoutBtn').onclick=logout;
   $('#contactTeacher').onclick=openWhatsApp;
   $('#enableFamilyNotif')&&($('#enableFamilyNotif').onclick=enableFamilyNotifications);
   $('#whatsappJoinBtn')&&($('#whatsappJoinBtn').onclick=openParentWhatsappInvite);
   $('#whatsappConfirmBtn')&&($('#whatsappConfirmBtn').onclick=confirmParentWhatsappJoined);
   $('#whatsappContinueBtn')&&($('#whatsappContinueBtn').onclick=closeParentWhatsappOnboarding);
   window.addEventListener('focus',handleParentWhatsappReturn);

   const tm=$('#contactTestMode');
   if(tm){
     tm.checked=localStorage.getItem('familyContactTestMode')==='1';
     tm.onchange=()=>localStorage.setItem('familyContactTestMode',tm.checked?'1':'0');
   }

   const saved=localStorage.getItem('familySession')||sessionStorage.getItem('familySession');

   if(saved){
     try{
       const s=JSON.parse(saved);
       id=s.studentId||'';
       currentToken=s.token||'';

       if(currentToken){
         // La validación también tiene límite de tiempo.
         const entered=await Promise.race([
           enterPortal(),
           new Promise(resolve=>setTimeout(()=>resolve(false),3500))
         ]);

         if(entered){
           clearTimeout(hardTimeout);
           released=true;
           return;
         }
       }
     }catch(e){
       console.warn('Sesión familiar guardada inválida',e);
     }
   }
 }catch(e){
   console.warn('Inicio App padres',e);
 }

 clearTimeout(hardTimeout);
 releaseToLogin();
}
function saveSession(remember){const data=JSON.stringify({studentId:id,role:'parent',token:currentToken});(remember?localStorage:sessionStorage).setItem('familySession',data)}
function clearSession(){localStorage.removeItem('familySession');sessionStorage.removeItem('familySession')}
async function doLogin(){
 const sid=$('#loginId').value.trim(),pin=$('#loginPin').value.trim(),error=$('#loginError');error.textContent='';
 if(!sid||!pin){error.textContent='Escribe el ID del alumno y tu PIN.';return}
 try{
   const result=await portalLogin(sid,'parent',pin,$('#rememberSession').checked);
   if(!result.ok){if(result.reason==='locked')error.textContent='Has excedido el número de intentos permitidos. Intenta nuevamente en 10 minutos.';else if(result.reason==='shift')error.textContent='Seguimiento Familiar solo está disponible para el turno matutino.';else if(result.reason==='not_provisioned')error.textContent='El acceso familiar todavía no ha sido preparado por el profesor.';else error.textContent='ID o PIN incorrecto.';return}
   id=sid;currentToken=result.token;if(result.must_change){await forceChangePin();return}saveSession($('#rememberSession').checked);await enterPortal();
 }catch(e){error.textContent='No se pudo conectar con el sistema. Revisa tu internet e intenta nuevamente.'}
}
async function forceChangePin(){
 const remember=$('#rememberSession')?.checked||false;
 $('#loginGate').innerHTML=`<div class="login-card"><div class="change-pin"><h2>Bienvenido</h2><p>Por seguridad debes crear un PIN personal para la familia.</p><label>Nuevo PIN<input id="newPersonalPin" type="password" inputmode="numeric" maxlength="8"></label><label>Confirmar PIN<input id="confirmPersonalPin" type="password" inputmode="numeric" maxlength="8"></label><button id="savePersonalPin" class="action">Guardar nuevo PIN</button><div id="changePinError" class="login-error"></div></div></div>`;
 $('#savePersonalPin').onclick=async()=>{let a=$('#newPersonalPin').value.trim(),b=$('#confirmPersonalPin').value.trim();if(!/^\d{4,8}$/.test(a))return $('#changePinError').textContent='El PIN debe tener de 4 a 8 números.';if(a!==b)return $('#changePinError').textContent='Los PIN no coinciden.';let r=await changePortalPin(currentToken,a);if(!r?.ok)return $('#changePinError').textContent='No se pudo guardar el PIN.';saveSession(remember);await enterPortal()};
}
async function enterPortal(){
 try{
   const raw=await portalGetBundle(currentToken);
   if(!raw?.ok)return false;

   bundle=raw;
   id=bundle.student.id;
   normalizePortalMethodologies();

   $('#sessionLoading')?.classList.add('hidden');
   $('#loginGate')?.classList.add('hidden');
   $('#portalApp')?.classList.remove('hidden');

   await load();
   await checkParentWhatsappOnboarding();
   $('#sessionLoading')?.classList.add('hidden');
   $('#loginGate')?.classList.add('hidden');
   $('#portalApp')?.classList.remove('hidden');
   return true;
 }catch(e){
   console.warn('No se pudo recuperar la sesión',e);
   return false;
 }
}
async function load(){
 bundle=await portalGetBundle(currentToken);
 if(!bundle?.ok)return;
 normalizePortalMethodologies();
 const raw=await rawPortalBundle();
 if(raw?.ok)mergeFreshPortalContent(raw);
 $('#familyHello').textContent=`Familia de ${bundle.student.name||'alumno'}`;
 renderAll();
 startFamilyPolling();
 startFamilyActivityRealtime().catch(e=>console.warn('Realtime App Padres',e));
 await updateContact();
 updateFamilyPushStatus();
 if(Notification.permission==='granted')syncFamilyPushSubscription().catch(()=>{});
}
async function logout(){try{if(currentToken)await portalLogout(currentToken)}catch(e){}clearSession();location.reload()}
function portalDate(v){
 if(!v)return 'Sin fecha';
 const d=new Date(v+'T12:00:00');
 if(Number.isNaN(d.getTime()))return String(v);
 return d.toLocaleDateString('es-MX',{day:'numeric',month:'long'});
}
function familyActivityState(a,r){
 const mode=a.evaluationMode||'delivery';
 const isSeptemberExam=String(a?.name||'').trim().toLowerCase()==='examen mensual (septiembre)';
 const isGrinchWhiteSheets=String(a?.id||'')==='e73e27e2-bb93-4df1-aacb-6a2919dc03e7';
 if(isSeptemberExam&&mode==='numeric'){
   if(typeof r?.score==='number')return {label:'Calificada',cls:'ok'};
   return {label:'Pendiente de calificación',cls:'warn'};
 }
 if(mode==='numeric'&&typeof r?.score==='number')return {label:'Entregada',cls:'ok'};
 if(r?.status==='yes')return {label:'Entregada',cls:'ok'};
 if(r?.status==='no')return {label:'No entregada',cls:'bad'};
 if(isGrinchWhiteSheets)return {label:'Pendiente de entrega/revisión',cls:'warn'};
 return {label:'Pendiente',cls:'warn'};
}

function normalizePortalMethodologies(){
 if(!bundle)return;
 bundle.methodologies=(bundle.methodologies||[]).map(m=>{
   if(m?.data&&typeof m.data==='object'){
     return {
       ...m.data,
       id:m.id??m.data.id,
       closed:m.closed??m.data.closed,
       cycle:m.cycle??m.data.cycle,
       quarter:m.quarter??m.data.quarter,
       month:m.month??m.data.month,
       shift:m.shift??m.data.shift,
       group:m.group_name??m.data.group
     };
   }
   return m;
 });
}
const FAMILY_MONTH_ORDER=['Agosto','Septiembre','Octubre','Noviembre','Diciembre','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio'];
function familyMethodTimestamp(m){return String(m.updated||m.closedAt||m.created||'')}
function familyIsQuarterSummary(m){return !!(m?.isQuarterSummary||m?.periodType==='quarter'||m?.data?.isQuarterSummary)}
function familyGradeModel(){
 normalizePortalMethodologies();
 const all=bundle?.methodologies||[];
 const monthly=all.filter(m=>!familyIsQuarterSummary(m)&&((m.closed===true&&m.published!==false)||m.provisionalPublished===true)&&m.gradeRecords?.[id]?.finalDecimal!=null)
   .sort((a,b)=>String(b.cycle||'').localeCompare(String(a.cycle||''))||
     Number(b.quarter||0)-Number(a.quarter||0)||
     FAMILY_MONTH_ORDER.indexOf(b.month)-FAMILY_MONTH_ORDER.indexOf(a.month)||
     familyMethodTimestamp(b).localeCompare(familyMethodTimestamp(a)));
 const quarters=all.filter(m=>familyIsQuarterSummary(m)&&m.closed===true&&m.published===true&&m.gradeRecords?.[id]?.finalDecimal!=null)
   .sort((a,b)=>String(b.cycle||'').localeCompare(String(a.cycle||''))||
     Number(b.quarter||0)-Number(a.quarter||0)||
     familyMethodTimestamp(b).localeCompare(familyMethodTimestamp(a)));
 const current=monthly.slice().sort((a,b)=>familyMethodTimestamp(b).localeCompare(familyMethodTimestamp(a)))[0]||null;
 return {monthly,quarters,current};
}
function grade(){
 const m=familyGradeModel().current;
 return m?.gradeRecords?.[id]||null;
}

function familyQuarterHtml(q){
 if(!q)return '<div class="card muted">Todavía no hay una calificación trimestral publicada.</div>';
 const months=Array.isArray(q.monthly)?q.monthly:[];
 const monthlyText=months.length?months.map(x=>`${esc(x.month)}: <b>${Number(x.grade).toFixed(1)}</b>${x.closed?'':' (provisional)'}`).join(' · '):'Sin meses disponibles';
 const avg=Number(q.monthly_average),project=Number(q.project?.score_out_of_35||0),exam=Number(q.exam?.grade),resp=Number(q.responsibility?.grade);
 const items=q.project?.items||[],delivered=items.filter(x=>x.status&&x.status!=='missing').length,total=items.length;
 const provisional=months.some(x=>!x.closed);
 return `<div class="card" style="border:2px solid #173457">
   <div style="font-size:.78rem;font-weight:900;letter-spacing:.12em;color:#173457">CALIFICACIÓN TRIMESTRAL</div>
   <h2 style="margin:.4rem 0">Trimestre ${esc(q.quarter||'—')}</h2>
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
   ${q.preview?'<p class="muted"><b>Vista MONITOR:</b> esta tarjeta es una muestra del formato que reciben las familias.</p>':''}
 </div>`;
}

function renderAll(){
 let g=grade(),att=bundle.attendance,map=new Map((bundle.activityRecords||[]).map(r=>[r.key,r]));
 let pending=(bundle.activities||[]).filter(a=>{
   let r=map.get(`${a.id}|${id}`),st=familyActivityState(a,r);
   return st.label==='Pendiente'||st.label==='Vencida'||st.label==='No entregada';
 }).length;

 $('#familyStats').innerHTML=[
   ['Asistencia',att.length],
   ['Pendientes',pending],
   ['Promedio',g?.finalDecimal?.toFixed(2)||'—'],
   ['Avisos',bundle.notices.length]
 ].map(x=>`<div class="stat-card"><b>${x[1]}</b><span>${x[0]}</span></div>`).join('');

 $('#familyNotice').innerHTML=bundle.notices.slice(0,2).map(n=>`<div class="notice"><b>${esc(n.title)}</b><p>${esc(n.text??n.body??'')}</p></div>`).join('')||'<div class="notice muted">Sin avisos recientes.</div>';

 $('#familyNotices').innerHTML=bundle.notices.length?bundle.notices.map(n=>`<div class="card"><b>${esc(n.title)}</b><p>${esc(n.text??n.body??'')}</p></div>`).join(''):'<div class="card muted">Sin avisos.</div>';

 $('#familyMaterials').innerHTML=bundle.materials.length?bundle.materials.map(m=>`<div class="card"><b>${esc(m.title)}</b><p class="muted">${esc(m.type||'Material')}</p>${m.publicUrl||m.url?`<button class="action material-open" data-url="${esc(m.publicUrl||m.url)}">Abrir material</button>`:''}</div>`).join(''):'<div class="card muted">Sin materiales.</div>';
 $$('.material-open').forEach(b=>b.onclick=()=>window.open(b.dataset.url,'_blank'));

 $('#familyAttendance').innerHTML=att.length?att.sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,40).map(a=>`<div class="card"><b>${esc(a.date)}</b> <span class="status ${a.status==='Falta'?'bad':a.status==='Retardo'?'warn':'ok'}">${esc(a.status||'Presente')}</span></div>`).join(''):'<div class="card muted">Sin registros.</div>';

 let acts=[...(bundle.activities||[])].sort((a,b)=>{
   const ad=a.dueDate||'9999-12-31',bd=b.dueDate||'9999-12-31';
   return ad.localeCompare(bd)||String(b.date||'').localeCompare(String(a.date||''));
 });
 $('#familyActivities').innerHTML=acts.length?acts.map(a=>{
   let r=map.get(`${a.id}|${id}`),st=familyActivityState(a,r);
   return `<div class="card delivery-card">
     <div class="delivery-title">${esc(a.name)}</div>
     <div class="delivery-line"><b>Actividad:</b> ${esc(a.name)}</div>
     <div class="delivery-line"><b>Asignada:</b> ${esc(portalDate(a.date))}</div>
     <div class="delivery-line"><b>Entrega:</b> ${esc(portalDate(a.dueDate))}</div>
     <div class="delivery-line"><b>Estado:</b> <span class="status ${st.cls}">${st.label}</span></div>
     ${typeof r?.score==='number'?`<div class="delivery-line"><b>Calificación:</b> ${r.score}/10</div>`:''}
   </div>`;
 }).join(''):'<div class="card muted">No hay próximas entregas publicadas.</div>';

 {
   const gm=familyGradeModel();
   const months=gm.monthly.map(m=>{
     const x=m.gradeRecords?.[id];
     return `<div class="card">
       <div style="display:flex;justify-content:space-between;gap:10px;align-items:start">
         <div><h3 style="margin:0">${esc(m.month||'Mes')}</h3><p class="muted" style="margin:4px 0 0">Trimestre ${esc(m.quarter||'—')} · ${esc(m.cycle||'')}</p></div>
         <span class="status ok">${m.closed?'Definitiva':'Provisional'}</span>
       </div>
       <h1 style="margin-bottom:4px">${Number(x.finalDecimal).toFixed(2)}</h1>
       <p>Redondeada: <b>${x.rounded??'—'}</b></p>
     </div>`;
   }).join('');
   const q=(bundle.quarterSummaries||[]).slice().sort((a,b)=>Number(b.quarter||0)-Number(a.quarter||0))[0]||null;
   $('#familyGrades').innerHTML=`
     <h3>Calificaciones mensuales</h3>
     ${months||'<div class="card muted">Todavía no hay una calificación mensual calculada.</div>'}
     <h2 style="margin-top:26px">Calificación trimestral</h2>
     ${familyQuarterHtml(q)}`;
 }
 $('#familyReports').innerHTML=bundle.reports.length?bundle.reports.map(r=>`<button class="big-button" data-r="${r.id}"><b>📄</b><span>${esc(r.title)}${r.report_date?`<small>${esc(portalDate(r.report_date))}</small>`:''}</span></button>`).join(''):'<div class="card muted">Sin reportes disponibles.</div>';
 $$('[data-r]').forEach(b=>b.onclick=()=>openReport(b.dataset.r));
}
async function openReport(rid){
 const r=(bundle?.reports||[]).find(x=>String(x.id)===String(rid));
 if(!r)return alert('No se encontró el reporte.');
 const d=r.data||{};
 if(r.report_type==='weekly_deliveries'||d.activities){
   const acts=Array.isArray(d.activities)?d.activities:[];
   const rows=acts.map(a=>{
     const cls=a.code==='yes'?'ok':a.code==='no'?'bad':a.code==='numeric'?'ok':'warn';
     return `<div class="card delivery-card">
       <div class="delivery-title">${esc(a.name||'Actividad')}</div>
       <div class="delivery-line"><b>Tipo:</b> ${esc(a.type||'Actividad')}</div>
       <div class="delivery-line"><b>Asignada:</b> ${esc(portalDate(a.assigned)||'—')}</div>
       <div class="delivery-line"><b>Entrega:</b> ${esc(portalDate(a.due)||'—')}</div>
       <div class="delivery-line"><b>Estado:</b> <span class="status ${cls}">${esc(a.status||'Pendiente')}</span></div>
     </div>`;
   }).join('');
   const html=`<button class="back-home" id="backReports">← Reportes</button>
     <h2>${esc(r.title||'Reporte semanal de entregas')}</h2>
     <div class="card">
       <p><b>Alumno:</b> ${esc(d.student_name||bundle?.student?.name||'')}</p>
       <p><b>Grupo:</b> ${esc(d.group_name||bundle?.student?.group_name||'')}</p>
       <p><b>Semana:</b> ${esc(d.week||'')}</p>
       <p><b>Entregadas / registradas:</b> ${esc(d.delivered??0)} de ${esc(d.total??acts.length)}</p>
     </div>${rows||'<div class="card muted">Sin actividades en este reporte.</div>'}`;
   const view=$('#reports');
   view.innerHTML=html;
   $('#backReports').onclick=()=>{view.innerHTML='<button class="back-home" data-view="home">← Inicio</button><h2>Reportes</h2><div id="familyReports" class="cards"></div>';view.querySelector('[data-view="home"]').onclick=()=>setView('home');renderAll();openPortalView('reports')};
   return;
 }
 alert('Este reporte no tiene un formato compatible con esta versión.');
}
async function isAvailable(){let a=bundle.availability||{},now=new Date(),date=now.toISOString().slice(0,10),hm=now.toTimeString().slice(0,5),vac=a.vacationStart&&a.vacationEnd&&date>=a.vacationStart&&date<=a.vacationEnd;return {a,open:!a.suspended&&!vac&&!(a.technicalCouncilDates||[]).includes(date)&&(a.days||[]).includes(now.getDay())&&hm>=a.start&&hm<=a.end}}
async function updateContact(){let {a,open}=await isAvailable();$('#contactSchedule').textContent=`Horario de atención: lunes a viernes, ${a.start||'12:00'} a ${a.end||'15:00'}.`;$('#contactTeacher').disabled=!open;$('#contactMessage').textContent=open?'El botón está disponible dentro del horario de atención.':'El horario de atención es de lunes a viernes de 12:00 p.m. a 3:00 p.m. Los mensajes enviados fuera de este horario serán respondidos el siguiente día hábil.'}
async function openWhatsApp(){
 const box=$('#contactMessage');
 try{
   if(!bundle?.student){
     if(box)box.textContent='No se pudieron cargar los datos del alumno.';
     return;
   }

   const available=await isAvailable();
   if(!available.open){
     await updateContact();
     return;
   }

   const studentName=String(bundle.student.name||'').trim()||'el alumno';
   const group=String(bundle.student.group_name||bundle.student.group||'').trim()||'sin grupo';
   const teacherPhone='527731931419';
   const message=`Buen día, profesor Jaime. Soy padre, madre o tutor de ${studentName}, del grupo ${group}. Me comunico por el siguiente motivo:`;
   window.location.href=`https://wa.me/${teacherPhone}?text=${encodeURIComponent(message)}`;
 }catch(e){
   console.error(e);
   if(box)box.textContent='No se pudo abrir WhatsApp. Inténtalo nuevamente.';
 }
}

init();

let familyLiveRefreshTimer=null;
function startFamilyLiveRefresh(){
 if(familyLiveRefreshTimer)clearInterval(familyLiveRefreshTimer);
 familyLiveRefreshTimer=setInterval(async()=>{
   if(!currentToken||!bundle||document.hidden)return;
   try{
     const fresh=await portalGetBundle(currentToken);
     if(fresh?.ok){
       bundle=fresh;
       normalizePortalMethodologies();
       renderAll();
     }
   }catch(e){console.warn('Actualización automática de App Padres',e);}
 },20000);
}
window.addEventListener('focus',async()=>{
 if(!currentToken||!bundle)return;
 try{
   const fresh=await portalGetBundle(currentToken);
   if(fresh?.ok){
     bundle=fresh;
     normalizePortalMethodologies();
     renderAll();
   }
 }catch(e){console.warn('Actualización al enfocar App Padres',e);}
});
setTimeout(startFamilyLiveRefresh,1200);


let familyRealtimeClient=null;
let familyActivityChannel=null;
let familyRealtimeRefreshBusy=false;

async function portalTokenHash(token){
 const bytes=new TextEncoder().encode(String(token||''));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

async function refreshFamilyActivitiesRealtime(){
 if(familyRealtimeRefreshBusy||!currentToken)return;
 familyRealtimeRefreshBusy=true;
 try{
   const fresh=await portalGetBundle(currentToken);
   if(fresh?.ok){
     bundle=fresh;
     normalizePortalMethodologies();
     renderAll();
   }
 }catch(e){
   console.warn('No se pudo aplicar actualización inmediata en App Padres',e);
 }finally{
   familyRealtimeRefreshBusy=false;
 }
}

async function startFamilyActivityRealtime(){
 if(!currentToken||!window.supabase?.createClient||!crypto?.subtle)return false;
 try{
   if(familyActivityChannel&&familyRealtimeClient){
     await familyRealtimeClient.removeChannel(familyActivityChannel).catch(()=>{});
     familyActivityChannel=null;
   }
   const hash=await portalTokenHash(currentToken);
   familyRealtimeClient=familyRealtimeClient||window.supabase.createClient(
     SUPABASE_URL,
     SUPABASE_PUBLISHABLE_KEY,
     {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
   );
   familyActivityChannel=familyRealtimeClient
     .channel('portal:'+hash,{config:{private:false}})
     .on('broadcast',{event:'activity_changed'},()=>{refreshFamilyActivitiesRealtime()})
     .subscribe((status,err)=>{
       if(status==='SUBSCRIBED')console.info('App Padres · actividades en tiempo real activas');
       else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Realtime App Padres',status,err||'');
     });
   return true;
 }catch(e){
   console.warn('No se pudo iniciar Realtime en App Padres',e);
   return false;
 }
}
