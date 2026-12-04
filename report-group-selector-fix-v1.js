/* Reporte mensual: turno y grupo dentro del cuadro de reporte. */
(function(){
'use strict';
const q=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let originalReport=null,reopening=false;

async function allReportStudents(){
  return typeof students==='function'?await students():[];
}
async function shifts(){
  const rows=await allReportStudents();
  return [...new Set(rows.map(x=>String(x.shift||'').trim()).filter(Boolean))]
    .sort((a,b)=>a.localeCompare(b,'es',{numeric:true,sensitivity:'base'}));
}
async function groupsFor(shift){
  const rows=await allReportStudents();
  const same=typeof sameShift==='function'
    ? (a,b)=>sameShift(a,b)
    : (a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
  return [...new Set(rows.filter(x=>same(x.shift,shift)).map(x=>String(x.group||'').trim()).filter(Boolean))]
    .sort((a,b)=>a.localeCompare(b,'es',{numeric:true,sensitivity:'base'}));
}
async function syncMainSelectors(shift,group){
  const shiftEl=q('#gridShift'),groupEl=q('#gridGroup');
  if(!shiftEl||!groupEl)return;
  if([...shiftEl.options].some(o=>o.value===shift))shiftEl.value=shift;
  if(typeof fillGroups==='function')await fillGroups('grid');
  const groups=[...groupEl.options].map(o=>o.value);
  if(groups.includes(group))groupEl.value=group;
  else if(groups.length)groupEl.value=groups[0];
  if(typeof refreshGridWeeks==='function')await refreshGridWeeks();
}
async function injectReportSelectors(){
  const body=q('#dialogBody');
  if(!body||q('#weeklyReportShift'))return;
  const shiftEl=q('#gridShift'),groupEl=q('#gridGroup');
  const currentShift=shiftEl?.value||'';
  const currentGroup=groupEl?.value||'';
  const ss=await shifts();
  const gs=await groupsFor(currentShift);

  const wrap=document.createElement('div');
  wrap.id='weeklyReportContext';
  wrap.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;padding:12px;border:1px solid #ead9a8;border-radius:12px;background:#fffaf0';
  wrap.innerHTML=
    '<label><strong>Turno</strong><select id="weeklyReportShift" style="margin-top:6px;width:100%">'+
      ss.map(v=>'<option value="'+esc(v)+'" '+(v===currentShift?'selected':'')+'>'+esc(v)+'</option>').join('')+
    '</select></label>'+
    '<label><strong>Grupo</strong><select id="weeklyReportGroup" style="margin-top:6px;width:100%">'+
      gs.map(v=>'<option value="'+esc(v)+'" '+(v===currentGroup?'selected':'')+'>'+esc(v)+'</option>').join('')+
    '</select></label>';

  body.prepend(wrap);

  const reopen=async()=>{
    if(reopening)return;
    reopening=true;
    try{
      const s=q('#weeklyReportShift')?.value||currentShift;
      const g=q('#weeklyReportGroup')?.value||currentGroup;
      await syncMainSelectors(s,g);
      if(q('#dialog')?.open)q('#dialog').close();
      await originalReport();
      await injectReportSelectors();
      toggleMorningBatch();
    }finally{reopening=false}
  };

  q('#weeklyReportShift').addEventListener('change',async()=>{
    const s=q('#weeklyReportShift').value;
    const groups=await groupsFor(s);
    const g=groups[0]||'';
    await syncMainSelectors(s,g);
    if(q('#dialog')?.open)q('#dialog').close();
    await originalReport();
    await injectReportSelectors();
    toggleMorningBatch();
  });
  q('#weeklyReportGroup').addEventListener('change',reopen);
}
function toggleMorningBatch(){
  const box=q('#morningBatchReports');
  if(!box)return;
  const shift=q('#gridShift')?.value||'';
  box.style.display=/matutino/i.test(shift)?'block':'none';
}
function install(){
  if(typeof window.showWeeklyReportOptions!=='function')return false;
  if(window.showWeeklyReportOptions.__groupSelectorV2)return true;
  originalReport=window.showWeeklyReportOptions;
  const wrapped=async function(){
    await originalReport.apply(this,arguments);
    await injectReportSelectors();
    setTimeout(toggleMorningBatch,40);
    setTimeout(toggleMorningBatch,180);
  };
  wrapped.__groupSelectorV2=true;
  window.showWeeklyReportOptions=wrapped;

  const btn=q('#gridPdf');
  if(btn)btn.onclick=()=>window.showWeeklyReportOptions();

  const shortcut=q('#weeklyReportShortcut');
  if(shortcut)shortcut.onclick=async e=>{
    e.preventDefault();
    if(typeof setView==='function')setView('activities');
    if(typeof pane==='function')pane('act','grid');
    const shift=q('#gridShift');
    if(shift){
      const ves=[...shift.options].map(o=>o.value).find(v=>/^vespert/i.test(String(v||'')));
      if(ves)shift.value=ves;
    }
    if(typeof fillGroups==='function')await fillGroups('grid');
    if(q('#gridGroup')&&[...q('#gridGroup').options].some(o=>o.value==='3A'))q('#gridGroup').value='3A';
    if(typeof refreshGridWeeks==='function')await refreshGridWeeks();
    await window.showWeeklyReportOptions();
  };
  return true;
}
function boot(){
  if(install())return;
  let tries=0;
  const t=setInterval(()=>{tries++;if(install()||tries>40)clearInterval(t)},250);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();