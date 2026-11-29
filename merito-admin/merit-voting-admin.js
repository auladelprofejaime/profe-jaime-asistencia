(function(){
 const $=s=>document.querySelector(s);
 async function rpc(name,args={}){
  window.ProfeSupabase?.restore?.();
  if(!window.ProfeSupabase)throw new Error('No hay sesión administrativa');
  return window.ProfeSupabase.rpc(name,args);
 }
 function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 async function loadPeriods(){
  const sel=$('#meritVotingPeriod');if(!sel)return;
  const periods=await rpc('teacher_merit_periods',{});
  if(!Array.isArray(periods))return;
  const old=sel.value;
  sel.innerHTML=periods.filter(p=>!String(p.label||'').toLowerCase().startsWith('prueba'))
    .map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+' · '+esc(p.status)+'</option>').join('');
  if([...sel.options].some(o=>o.value===old))sel.value=old;
 }
 async function refresh(){
  const sel=$('#meritVotingPeriod'),box=$('#meritVotingSummary'),st=$('#meritVotingStatus');
  if(!sel?.value||!box)return;
  st.textContent='Calculando asignación automática…';
  try{
   const d=await rpc('teacher_merit_category_vote_status',{p_period_id:sel.value});
   const rows=Array.isArray(d?.live_standings)?d.live_standings:[];
   if(!rows.length){
    box.innerHTML='<p class="hint">Aún no hay datos suficientes para calcular los banderines.</p>';
    st.textContent='';return;
   }
   box.innerHTML='<h3 style="margin-top:0">Asignación automática provisional</h3>'+
    '<p class="hint">Se muestra un solo grupo por categoría y ningún grupo puede repetirse. El cierre mensual volverá a calcular la asignación con los registros definitivos.</p>'+
    '<div class="tablewrap"><table><thead><tr><th>Categoría</th><th>Grupo</th><th>Neto</th><th>Descuentos</th><th>Constancia</th><th>Docentes</th><th>Registros válidos</th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td>'+esc(r.category||r.criterion_code)+'</td><td><b>Grupo '+esc(r.group_code)+'</b></td>'+
      '<td><b>'+Number(r.category_score||0)+'</b></td><td>'+Number(r.discounted_points||0)+'</td>'+
      '<td>'+Number(r.constancy_days||0)+' día(s)</td><td>'+Number(r.different_staff||0)+'</td>'+
      '<td>'+Number(r.valid_records||0)+'</td></tr>').join('')+'</tbody></table></div>';
   st.innerHTML='<span class="success">✓ Vista previa calculada con los criterios automáticos aprobados.</span>';
  }catch(e){st.textContent='No se pudo calcular la asignación automática: '+(e.message||e)}
 }
 async function init(){
  try{await loadPeriods();await refresh()}catch(_){}
  $('#meritVotingPeriod')?.addEventListener('change',refresh);
  $('#meritVotingRefresh')?.addEventListener('click',refresh);
  document.querySelector('.meritNav[data-merit-pane="voting"]')?.addEventListener('click',()=>setTimeout(async()=>{await loadPeriods();await refresh()},80));
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();