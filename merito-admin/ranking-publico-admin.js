(function(){
 const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const time=v=>v?new Date(v).toLocaleString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'Sin movimientos';
 const movementOpen=new Set(),movementCache=new Map();
 function movementHtml(d){
  if(!d?.ok)return '<div class="movementEmpty">No se pudo consultar el detalle.</div>';
  const summary='<div class="movementSummary">'+
   (Number(d.bonus)?'<div class="movementStat bonus"><span>Bono de arranque</span><strong>+'+esc(d.bonus)+'</strong></div>':'')+
   '<div class="movementStat positive"><span>Puntos ganados</span><strong>+'+esc(d.earned||0)+'</strong></div>'+
   '<div class="movementStat negative"><span>Puntos perdidos</span><strong>−'+esc(d.lost||0)+'</strong></div>'+
   (Number(d.adjustment)?'<div class="movementStat adjust"><span>Ajuste de bitácora</span><strong>'+(Number(d.adjustment)>0?'+':'')+esc(d.adjustment)+'</strong></div>':'')+
   '<div class="movementStat total"><span>Total actual</span><strong>'+esc(d.total||0)+' pts</strong></div></div>';
  const rows=Array.isArray(d.details)?d.details:[];
  const details=rows.length?'<div class="movementReasons">'+rows.map(x=>{const pts=Number(x.points||0),sign=pts>0?'+':'−',cls=x.kind==='negative'?'negative':(x.kind==='bonus'?'bonus':'positive');return '<div class="movementReason '+cls+'"><div><b>'+esc(x.reason)+'</b>'+(Number(x.count)>1?'<small>'+esc(x.count)+' registros</small>':'')+'</div><strong>'+sign+esc(Math.abs(pts))+'</strong></div>'}).join('')+'</div>':'<div class="movementEmpty">Todavía no hay movimientos registrados.</div>';
  return summary+details;
 }
 async function toggleMovement(groupCode,btn){
  const g=String(groupCode),box=document.querySelector('[data-movement-detail="'+CSS.escape(g)+'"]');if(!box)return;
  if(movementOpen.has(g)){movementOpen.delete(g);box.classList.add('hidden');btn.textContent='Ver movimientos';return}
  movementOpen.add(g);box.classList.remove('hidden');btn.textContent='Ocultar movimientos';
  if(movementCache.has(g)){box.innerHTML=movementHtml(movementCache.get(g));return}
  box.innerHTML='<div class="movementLoading">Consultando movimientos…</div>';
  try{const d=await window.ProfeSupabase.rpc('merit_public_group_movements',{p_group_code:g});movementCache.set(g,d);box.innerHTML=movementHtml(d)}
  catch(_){box.innerHTML='<div class="movementEmpty">No se pudo consultar el detalle.</div>'}
 }
 function bindMovementButtons(){
  document.querySelectorAll('[data-movement-toggle]').forEach(b=>b.onclick=()=>toggleMovement(b.dataset.movementToggle,b));
 }
 function rankCard(x){
  const g=esc(x.group_code);
  return '<div class="rankwrap"><div class="rankrow top'+esc(x.rank)+'"><div class="rank">'+esc(x.rank)+'.º</div><div class="grp">Grupo '+g+'</div><div class="score">'+esc(x.score)+' pts</div></div><button type="button" class="movementToggle" data-movement-toggle="'+g+'">Ver movimientos</button><div class="movementDetail hidden" data-movement-detail="'+g+'"></div></div>';
 }
 async function load(){
  try{
   const periods=await window.ProfeSupabase.rpc('teacher_merit_periods',{});
   const schedule=await window.ProfeSupabase.rpc('merit_get_public_schedule',{});
   if(schedule?.counting){const date=new Date(schedule.reveal_at);const day=date.toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'long'});const hour=date.toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City',hour:'numeric',minute:'2-digit'});document.body.classList.add('meritCounting');$('#periodName').textContent='El gran anuncio se acerca';$('#updated').textContent='';$('#leaderNow').innerHTML='<div class="countStage"><div class="countSeal">MÉRITO GABINO A. PALMA</div><div class="countCrown">♛</div><div class="countKicker">LA ESPERA ESTÁ POR TERMINAR</div><h2>¿Quién se llevará<br><em>la corona?</em></h2><p class="countSubtitle">El conteo final está en marcha. Los resultados permanecen bajo reserva hasta revelar al grupo ganador del Mérito del Mes.</p><div class="countReveal"><span>GRAN REVELACIÓN</span><strong>'+esc(day)+'</strong><small>'+esc(hour)+'</small></div><p class="countFooter">Muy pronto conocerás al grupo ganador.</p></div>';$('#ranking').innerHTML='';$('#remainingRanking').style.display='none';$('#categories').innerHTML='';return;}document.body.classList.remove('meritCounting');
   if(!Array.isArray(periods))throw new Error('No se autorizó la consulta administrativa.');
   const nowMX=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
   const current=periods.filter(p=>p.starts_at<=nowMX&&p.ends_at>=nowMX&&['open','frozen','closed','published'].includes(p.status));
   const period=current.sort((a,b)=>String(b.starts_at).localeCompare(String(a.starts_at)))[0]||periods.find(p=>String(p.label||'').toLowerCase().includes('octubre 2026'));
   if(!period)throw new Error('No se encontró el periodo mensual actual; se evita mostrar una clasificación equivocada.');
   const ranking=await window.ProfeSupabase.rpc('teacher_merit_ranking',{p_period_id:period.id});
   const category_leaders=await window.ProfeSupabase.rpc('merit_distinct_category_leaders',{p_period_id:period.id});
   const d={period,ranking:Array.isArray(ranking)?ranking:[],category_leaders,state:'live'};
   $('#periodName').textContent=d?.period?.label||'Sin periodo abierto';
   $('#updated').textContent='Actualizado '+new Date().toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City'});
   if(d?.state==='results_in_process'){$('#leaderNow').textContent='Se están revisando los puntos';$('#ranking').innerHTML='';$('#remainingRanking').style.display='none';return}
   if(d?.state==='official'){$('#leaderNow').innerHTML='<div class="leaderCrown">🏆</div><div class="leaderLabel">GANADOR OFICIAL</div><div class="leaderGroup">Grupo '+esc(d.official_result?.overall_winner)+'</div><div class="leaderPoints">'+esc(d.official_result?.overall_score)+' puntos</div>';$('#remainingRanking').style.display='none';return}
   const rows=Array.isArray(d?.ranking)?d.ranking:[],cats=Array.isArray(d?.category_leaders)?d.category_leaders:[];
   const grades=[1,2,3],gradeLeaders=grades.map(g=>({grade:g,leaders:rows.filter(x=>Number(x.grade)===g&&Number(x.rank)===1)}));
   $('#leaderNow').innerHTML=gradeLeaders.some(x=>x.leaders.length)?'<div class="leaderCrown">🏆</div><div class="leaderLabel">1.er lugar por grado hasta el momento</div><div class="gradeLeaderGrid">'+gradeLeaders.map(x=>'<div class="gradeLeader"><span>'+x.grade+'.er grado</span><b>'+(x.leaders.length?x.leaders.map(r=>'Grupo '+esc(r.group_code)).join(' · '):'Sin registros')+'</b><strong>'+(x.leaders.length?esc(x.leaders[0].score)+' pts':'—')+'</strong></div>').join('')+'</div>':'Sin puntuaciones registradas';
   $('#ranking').innerHTML=grades.map(g=>{const rr=rows.filter(x=>Number(x.grade)===g&&Number(x.rank)<=3);return '<section class="gradeRankingBlock"><h3>'+g+'.er grado</h3><div class="gradeRankingRows">'+rr.map(rankCard).join('')+'</div></section>'}).join('');
   const rest=rows.filter(x=>Number(x.rank)>3);
   $('#remainingRanking').style.display=rest.length?'':'none';
   $('#remainingRows').innerHTML=grades.map(g=>{const rr=rest.filter(x=>Number(x.grade)===g);return rr.length?'<section class="gradeRankingBlock compact"><h3>'+g+'.er grado</h3><div class="gradeRankingRows">'+rr.map(rankCard).join('')+'</div></section>':''}).join('');
   bindMovementButtons();
   $('#categories').innerHTML=cats.map(x=>'<div class="categoryTile"><div class="categoryName">'+esc(x.category)+'</div><div class="categoryWinner">🥇 Grupo '+esc(x.group_code)+'</div><div class="categoryScore">'+esc(x.score)+' reconocimientos</div></div>').join('');
  }catch(e){$('#leaderNow').textContent='No se pudo abrir la página: '+(e.message||e)+'. Vuelve a administración e inicia sesión.'}
 }
 load();setInterval(load,15000);
})();