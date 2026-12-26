(()=>{'use strict';
 const q=id=>document.getElementById(id), view=q('schedule'), from=q('schedulePauseFrom'), to=q('schedulePauseTo'), save=q('schedulePauseSave'), single=q('schedulePauseSingle'), status=q('schedulePauseStatus'), list=q('schedulePauseRanges');
 if(!view||!from||!to||!save||!single||!status||!list)return;
 let state=null,busy=false;
 const rpc=(name,args={})=>window.ProfeSupabase.rpc(name,args);
 const fmt=d=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 function controls(){save.disabled=busy||!state;single.disabled=busy||!state;list.querySelectorAll('button').forEach(b=>b.disabled=busy)}
 function render(s){
  if(!s||!s.today||!Array.isArray(s.ranges))throw Error('Respuesta del servidor no válida');
  state=s;from.min=to.min=s.today;
  if(!from.value||from.value<s.today)from.value=s.today;
  if(!to.value||to.value<from.value)to.value=from.value;
  status.textContent=s.paused_today?'Avisos de clases pausados hoy.':'Avisos de clases activos hoy.';
  single.textContent=s.paused_today?'Reactivar avisos de hoy':'Pausar solo hoy';
  list.replaceChildren();
  for(const r of s.ranges){
   const row=document.createElement('div');row.className='row';
   const span=document.createElement('div'), title=document.createElement('strong'),small=document.createElement('small');
   title.textContent=r.from===r.to?fmt(r.from):fmt(r.from)+' – '+fmt(r.to);
   small.textContent=r.from<=s.today?'Pausa vigente':'Pausa programada';
   span.append(title,small);
   const button=document.createElement('button');button.className='secondary';button.type='button';button.textContent='Reactivar avisos';
   button.onclick=()=>{if(confirm('¿Reactivar los avisos de este periodo?'))change(r.from,r.to,false)};
   row.append(span,button);list.append(row);
  }
  if(!s.ranges.length){const empty=document.createElement('p');empty.className='hint';empty.textContent='No hay pausas vigentes ni programadas.';list.append(empty)}
  controls();
 }
 async function load(force=false){
  if(busy||(!force&&!view.classList.contains('active')))return;
  busy=true;controls();status.textContent='Consultando estado del servidor…';
  try{render(await rpc('teacher_schedule_pause_status'))}
  catch(e){state=null;list.replaceChildren();status.textContent='No se pudo verificar la pausa. Comprueba tu conexión y vuelve a abrir Mi horario.'}
  finally{busy=false;controls()}
 }
 async function change(a,b,paused){
  if(busy||!state)return;
  if(!a||!b||a<state.today||b<a){status.textContent='Selecciona fechas válidas desde hoy.';return}
  const n=(Date.parse(b)-Date.parse(a))/86400000;
  if(n>365){status.textContent='El rango máximo es de 366 días.';return}
  busy=true;controls();status.textContent='Guardando en el servidor…';
  try{render(await rpc('teacher_schedule_set_pause_range',{p_from:a,p_to:b,p_paused:paused}));
   status.textContent=(paused?'Pausa guardada. ':'Avisos reactivados. ')+status.textContent;
  }catch(e){status.textContent='No se confirmó el cambio: '+(e?.message||String(e))}
  finally{busy=false;controls()}
 }
 from.addEventListener('change',()=>{if(from.value&&(!to.value||to.value<from.value))to.value=from.value;to.min=from.value||state?.today||''});
 save.onclick=()=>change(from.value,to.value,true);
 single.onclick=()=>{if(state)change(state.today,state.today,!state.paused_today)};
 let wasActive=false;
 const onView=()=>{const active=view.classList.contains('active');if(active&&!wasActive)load(true);wasActive=active};
 new MutationObserver(onView).observe(view,{attributes:true,attributeFilter:['class']});
 window.addEventListener('online',()=>load());document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
 onView();
})();