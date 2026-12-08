/* Corrige la fecha visible de las citas con padres usando start_local de Supabase. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
let cache=[],busy=false;

function dateText(v){
  const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return 'Fecha no disponible';
  const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
  if(Number.isNaN(d.getTime()))return 'Fecha no disponible';
  return d.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
}
function norm(v){
  return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
}
function replaceInvalidDate(root,replacement){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;
  while((node=walker.nextNode())){
    if(node.nodeValue&&node.nodeValue.includes('Invalid Date')){
      node.nodeValue=node.nodeValue.replace(/Invalid Date/g,replacement);
      return true;
    }
  }
  return false;
}
function patchRows(){
  const list=$('#appointmentList');
  if(!list||!cache.length)return;
  const rows=[...list.children];
  for(const a of cache){
    const name=norm(a.student_name);
    const row=rows.find(el=>norm(el.textContent).includes(name));
    if(!row)continue;
    replaceInvalidDate(row,dateText(a.start_local));
  }
}
async function refreshData(){
  if(busy||!window.ProfeSupabase?.rpc)return;
  busy=true;
  try{
    const out=await window.ProfeSupabase.rpc('teacher_appointment_list',{});
    cache=Array.isArray(out?.appointments)?out.appointments:[];
    patchRows();
  }catch(e){console.warn('No se pudo corregir la fecha de las citas:',e)}
  finally{busy=false}
}
function install(){
  const list=$('#appointmentList');
  if(list&&!list.dataset.dateFixInstalled){
    list.dataset.dateFixInstalled='1';
    const obs=new MutationObserver(()=>{
      patchRows();
      if(list.textContent.includes('Invalid Date'))refreshData();
    });
    obs.observe(list,{childList:true,subtree:true,characterData:true});
  }
  const btn=$('#appointmentRefresh');
  if(btn&&!btn.dataset.dateFixInstalled){
    btn.dataset.dateFixInstalled='1';
    btn.addEventListener('click',()=>setTimeout(refreshData,300));
  }
  refreshData();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,900));
else setTimeout(install,900);
document.addEventListener('click',e=>{
  if(e.target?.closest?.('[data-go="schedule"]'))setTimeout(install,350);
});
})();