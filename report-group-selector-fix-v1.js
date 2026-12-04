/* Corrige acceso al reporte mensual y selector de grupos del turno. */
(function(){
'use strict';
const q=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function reportGroupsForShift(shift){
  if(typeof students!=='function')return [];
  const rows=await students();
  const same=typeof sameShift==='function'
    ? (a,b)=>sameShift(a,b)
    : (a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
  const groups=[...new Set(rows.filter(x=>same(x.shift,shift)).map(x=>String(x.group||'').trim()).filter(Boolean))];
  return groups.sort((a,b)=>a.localeCompare(b,'es',{numeric:true,sensitivity:'base'}));
}
async function repairGridGroupSelector(){
  const shiftEl=q('#gridShift'),groupEl=q('#gridGroup');
  if(!shiftEl||!groupEl)return;
  const shift=shiftEl.value;
  const old=groupEl.value;
  const groups=await reportGroupsForShift(shift);
  groupEl.innerHTML=groups.length?groups.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join(''):'<option>Sin grupo</option>';
  if(groups.includes(old))groupEl.value=old;
  else if(groups.includes('3A'))groupEl.value='3A';
  if(typeof refreshGridWeeks==='function')await refreshGridWeeks();
}
async function openMonthlyReport(){
  if(typeof setView==='function')setView('activities');
  if(typeof pane==='function')pane('act','grid');
  const shiftEl=q('#gridShift');
  if(shiftEl){
    const vals=[...shiftEl.options].map(o=>o.value);
    const ves=vals.find(v=>/^vespert/i.test(String(v||'')));
    if(ves)shiftEl.value=ves;
  }
  await repairGridGroupSelector();
  const month=q('#gridWeek');
  if(month){
    const vals=[...month.options].map(o=>o.value);
    const dec=vals.find(v=>String(v).includes('2026-12')||/diciembre/i.test(String(v)));
    if(dec){month.value=dec;if(typeof renderActivityGrid==='function')await renderActivityGrid();}
  }
  setTimeout(()=>q('#gridGroup')?.focus(),80);
}
function bind(){
  const shortcut=q('#weeklyReportShortcut');
  if(shortcut){
    shortcut.onclick=e=>{e.preventDefault();openMonthlyReport().catch(err=>{console.error(err);alert('No se pudo preparar el reporte: '+(err.message||err))})};
  }
  const shift=q('#gridShift');
  if(shift&&!shift.dataset.reportGroupFix){
    shift.dataset.reportGroupFix='1';
    shift.addEventListener('change',()=>repairGridGroupSelector().catch(console.error));
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
setTimeout(bind,500);
})();