const SUPABASE_URL="https://xqeyyjakmeiaahecfdmc.supabase.co",SUPABASE_KEY="sb_publishable_GY2NGAigumnZw3rIJKU7LA_a2qigAEA";
const $=s=>document.querySelector(s);let data=null,scheduledReveal='2026-11-03T07:30:00-06:00';
async function rpc(name,args={}){const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`,{method:'POST',cache:'no-store',headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const t=await r.text();let d;try{d=t?JSON.parse(t):null}catch{d=t}if(!r.ok)throw new Error(t||r.status);return d}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const openMovementGroups=new Set(),movementCache=new Map();
function movementDetailHtml(d){
 if(!d?.ok)return '<div class="movementEmpty">No se pudo consultar el detalle.</div>';
 const summary='<div class="movementSummary">'+
  (Number(d.bonus)?'<div class="movementStat bonus"><span>Bono de arranque</span><strong>+'+esc(d.bonus)+'</strong></div>':'')+
  '<div class="movementStat positive"><span>Puntos ganados</span><strong>+'+esc(d.earned||0)+'</strong></div>'+
  '<div class="movementStat negative"><span>Puntos perdidos</span><strong>−'+esc(d.lost||0)+'</strong></div>'+
  (Number(d.adjustment)?'<div class="movementStat adjust"><span>Ajuste de bitácora</span><strong>'+(Number(d.adjustment)>0?'+':'')+esc(d.adjustment)+'</strong></div>':'')+
  '<div class="movementStat total"><span>Total actual</span><strong>'+esc(d.total||0)+' pts</strong></div></div>';
 const rows=Array.isArray(d.details)?d.details:[];
 const details=rows.length?'<div class="movementReasons">'+rows.map(x=>{
   const pts=Number(x.points||0),sign=pts>0?'+':'−',cls=x.kind==='negative'?'negative':(x.kind==='bonus'?'bonus':'positive');
   return '<div class="movementReason '+cls+'"><div><b>'+esc(x.reason)+'</b>'+(Number(x.count)>1?'<small>'+esc(x.count)+' registros</small>':'')+'</div><strong>'+sign+esc(Math.abs(pts))+'</strong></div>';
 }).join('')+'</div>':'<div class="movementEmpty">Todavía no hay movimientos registrados en este periodo.</div>';
 return summary+details+'<p class="movementPrivacy">Se muestran motivos y puntajes. No se publican nombres de docentes ni de alumnos.</p>';
}
async function loadMovementDetail(groupCode){
 const box=document.querySelector('[data-movement-detail="'+CSS.escape(String(groupCode))+'"]');if(!box)return;
 const cached=movementCache.get(String(groupCode));
 if(cached){box.innerHTML=movementDetailHtml(cached);return}
 box.innerHTML='<div class="movementLoading">Consultando movimientos…</div>';
 try{
  const d=await rpc('merit_public_group_movements',{p_group_code:String(groupCode)});
  movementCache.set(String(groupCode),d);box.innerHTML=movementDetailHtml(d);
 }catch(_){box.innerHTML='<div class="movementEmpty">No se pudo consultar el detalle.</div>'}
}
function attachMovementButtons(){
 document.querySelectorAll('[data-movement-toggle]').forEach(btn=>btn.onclick=()=>{
  const g=String(btn.dataset.movementToggle||''),box=document.querySelector('[data-movement-detail="'+CSS.escape(g)+'"]');if(!box)return;
  if(openMovementGroups.has(g)){openMovementGroups.delete(g);box.classList.add('hidden');btn.textContent='Ver movimientos';return}
  openMovementGroups.add(g);box.classList.remove('hidden');btn.textContent='Ocultar movimientos';loadMovementDetail(g);
 });
 for(const g of openMovementGroups){
  const box=document.querySelector('[data-movement-detail="'+CSS.escape(g)+'"]'),btn=document.querySelector('[data-movement-toggle="'+CSS.escape(g)+'"]');
  if(box){box.classList.remove('hidden');if(btn)btn.textContent='Ocultar movimientos';loadMovementDetail(g)}
 }
}
function rankingCard(x,topClass=''){
 const g=esc(x.group_code),rank=esc(x.rank),score=esc(x.score);
 return '<div class="rankwrap '+topClass+'"><div class="rankrow"><div class="rank">'+rank+'.º</div><div class="grp">Grupo '+g+'</div><div class="score">'+score+' pts</div></div><button type="button" class="movementToggle" data-movement-toggle="'+g+'">Ver movimientos</button><div class="movementDetail hidden" data-movement-detail="'+g+'"></div></div>';
}

function countPending(){return Date.now()<new Date(scheduledReveal).getTime()}
function countView(){const d=new Date(scheduledReveal),dateLabel=d.toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'long'}),timeLabel=d.toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City',hour:'numeric',minute:'2-digit'});$('#periodName').textContent='Resultados de noviembre · Próximamente';$('#updated').textContent='';$('#leaderNow').innerHTML='<div class="countStage"><div class="countGlow"></div><div class="countSeal">MÉRITO GABINO A. PALMA</div><div class="countIcon">✦</div><div class="countKicker">CIERRE MENSUAL EN PROCESO</div><h2>Estamos contabilizando<br><em>los puntos del mes</em></h2><p class="countSubtitle">La clasificación está temporalmente oculta mientras se revisan los movimientos y se validan los resultados finales.</p><div class="countReveal"><span>REVELACIÓN OFICIAL</span><strong>'+dateLabel+'</strong><small>A partir de las '+timeLabel+'</small></div><p class="countFooter">Las posiciones y categorías permanecerán ocultas hasta la publicación oficial.</p></div>';$('#ranking').innerHTML='';$('#categories').innerHTML='';$('#remainingRanking').classList.add('hidden');document.body.classList.add('meritCounting');}
function removeObsoleteDeductionNotice(){
 const root=document.querySelector('#publicMain');if(!root)return;
 for(const el of root.querySelectorAll('section,aside,.card,[role="note"],.notice,.alert,p,div,span')){
  const t=(el.textContent||'').toLowerCase();
  if(t.includes('15 puntos')&&(t.includes('descont')||t.includes('indisciplina'))){
   const parent=el.closest('section[role="note"],aside,.card,.notice,.alert');
   (parent||el).remove();
  }
 }
}
function render(){removeObsoleteDeductionNotice();if(countPending()){countView();return;}document.body.classList.remove('meritCounting');
 $('#periodName').textContent=data?.period?.label||'Sin periodo abierto';
 const rows=Array.isArray(data?.ranking)?data.ranking:[],cats=Array.isArray(data?.category_leaders)?data.category_leaders:[];
 if(data?.state==='results_in_process'){ $('#leaderNow').innerHTML='<div class="empty"><div class="leaderCrown">🔒</div><h2>Se están contando los puntos</h2><p>La clasificación está temporalmente bloqueada mientras se revisan los movimientos y se determina el resultado.</p></div>';$('#ranking').innerHTML='';$('#categories').innerHTML='';$('#remainingRanking').classList.add('hidden');return }
 if(data?.state==='official'&&data?.official_result){const o=data.official_result;$('#leaderNow').innerHTML='<div class="leaderCrown">🏆</div><div class="leaderLabel">GANADOR OFICIAL</div><div class="leaderGroup">Grupo '+esc(o.overall_winner)+'</div><div class="leaderPoints">'+esc(o.overall_score)+' puntos</div>';$('#ranking').innerHTML='';$('#categories').innerHTML=cats.map(x=>'<div class="categoryTile"><div class="categoryName">'+esc(x.category)+'</div><div class="categoryWinner">🥇 Grupo '+esc(x.group_code)+'</div></div>').join('');return }
 $('#updated').textContent=data?.updated_at?'Actualizado '+new Date(data.updated_at).toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit',second:'2-digit'}):'';
 const grades=[1,2,3];
 const gradeLeaders=grades.map(g=>({grade:g,leaders:rows.filter(x=>Number(x.grade)===g&&Number(x.rank)===1)}));
 $('#leaderNow').innerHTML=gradeLeaders.some(x=>x.leaders.length)?'<div class="leaderCrown">🏆</div><div class="leaderLabel">1.er lugar por grado hasta el momento</div><div class="gradeLeaderGrid">'+gradeLeaders.map(x=>'<div class="gradeLeader"><span>'+x.grade+'.er grado</span><b>'+(x.leaders.length?x.leaders.map(r=>'Grupo '+esc(r.group_code)).join(' · '):'Sin registros')+'</b><strong>'+(x.leaders.length?esc(x.leaders[0].score)+' pts':'—')+'</strong></div>').join('')+'</div><div class="leaderNote">Cada grado compite de manera independiente.</div>':'<div class="empty">Aún no hay puntuación registrada.</div>';
 const topByGrade=grades.map(g=>({grade:g,rows:rows.filter(x=>Number(x.grade)===g&&Number(x.rank)<=3)}));
 const others=rows.filter(x=>Number(x.rank)>3);
 $('#ranking').innerHTML=topByGrade.map(s=>'<section class="gradeRankingBlock"><h3>'+s.grade+'.er grado</h3><div class="gradeRankingRows">'+s.rows.map(x=>rankingCard(x,'top'+Number(x.rank))).join('')+'</div></section>').join('');
 $('#remainingRanking').classList.toggle('hidden',!others.length);
 $('#remainingRows').innerHTML=grades.map(g=>{const rr=others.filter(x=>Number(x.grade)===g);return rr.length?'<section class="gradeRankingBlock compact"><h3>'+g+'.er grado</h3><div class="gradeRankingRows">'+rr.map(x=>rankingCard(x)).join('')+'</div></section>':''}).join('');
 attachMovementButtons();
 $('#categories').innerHTML=cats.length?cats.map(x=>`<div class="categoryTile"><div class="categoryName">${esc(x.category)}</div><div class="categoryWinner">🥇 Grupo ${esc(x.group_code)}</div><div class="categoryScore">${esc(x.score)} reconocimientos</div></div>`).join(''):'<div class="empty">Aún no hay categorías con reconocimientos.</div>';
}
function formatMeritTime(v){if(!v)return'—';const[hh,mm]=String(v).slice(0,5).split(':').map(Number),d=new Date();d.setHours(hh,mm,0,0);return d.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'})}
async function checkAccess(){try{const a=await rpc('merit_public_access_status'),block=$('#schoolHoursBlock'),main=$('#publicMain');if(a?.blocked){$('#schoolHoursTitle').textContent=a.message_title||'¡Ahora no, joven!';$('#schoolHoursMessage').textContent='Este portal está diseñado para consultarse fuera del horario de clases. Durante la jornada escolar, tu atención debe estar en tus clases, actividades y profesores, no en el celular.';$('#schoolHoursOpenTime').textContent=formatMeritTime(a.next_open);block.classList.remove('hidden');main.classList.add('hidden');return false}block.classList.add('hidden');main.classList.remove('hidden');return true}catch{return false}}
async function load(){try{const c=await rpc('merit_get_public_schedule');if(c?.reveal_at)scheduledReveal=c.reveal_at}catch(_){}if(countPending()){ $('#schoolHoursBlock')?.classList.add('hidden');$('#publicMain')?.classList.remove('hidden');countView();return;}if(!await checkAccess())return;try{data=await rpc('merit_live_ranking');render()}catch(e){$('#leaderNow').innerHTML='<div class="empty">No se pudo actualizar el ranking.</div>'}}
load();setInterval(load,15000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')load()});
if('serviceWorker'in navigator)navigator.serviceWorker.register('service-worker-v15.js?v=20').catch(()=>{});