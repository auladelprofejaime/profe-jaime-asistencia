(()=>{
'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data={roster:[],ready:[]},busy=false;
const rec=id=>data.ready.find(x=>x.student_id===id);
function status(t,bad=false){const e=$('#s3nStatus');if(e){e.textContent=t||'';e.className=bad?'message bad':'message'}}
function render(){
 const done=data.roster.filter(s=>rec(s.id)).length;
 $('#s3nCount').textContent=done+'/'+data.roster.length;
 $('#s3nPendingCount').textContent=String(data.roster.length-done);
 $('#s3nList').innerHTML=data.roster.map(s=>'<div class="s3n-row '+(rec(s.id)?'ok':'pending')+'"><span><b>'+s.list_number+'. '+esc(s.name)+'</b><small>'+(rec(s.id)?'Cuaderno recibido · código listo':'Pendiente')+'</small></span><strong>'+(rec(s.id)?'✓':'—')+'</strong></div>').join('');
 $('#s3nScan').disabled=busy;$('#s3nRegister').disabled=busy;
}
async function load(){
 if(busy)return;busy=true;status('Cargando…');
 try{data=await window.ProfeSupabase.rpc('teacher_third_a_notebook_setup_load',{});render();status('Registro actualizado.')}
 catch(e){status('No se pudo cargar: '+(e.message||e),true)}
 finally{busy=false;render();setTimeout(()=>$('#s3nScan')?.focus(),50)}
}
async function scan(){
 if(busy)return;const input=$('#s3nScan'),code=input.value.trim();if(!code)return;
 busy=true;input.disabled=true;status('Registrando…');
 try{
  const out=await window.ProfeSupabase.rpc('teacher_third_a_notebook_setup_scan',{p_code:code});
  data.ready=data.ready.filter(x=>x.student_id!==out.record.student_id).concat(out.record);
  input.value='';render();status('✓ '+out.student.name+' · cuaderno recibido y código listo');
 }catch(e){status(e.message||String(e),true)}
 finally{busy=false;render();input.disabled=false;input.focus()}
}
function build(){
 const root=$('#titular');if(!root||$('#s3nCard'))return;
 const card=document.createElement('div');card.id='s3nCard';card.className='card';card.innerHTML=`
 <style>
 #s3nCard .s3n-head{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
 #s3nCard .s3n-big{font-size:2rem;font-weight:900}
 #s3nCard .s3n-scan{display:grid;grid-template-columns:1fr auto;gap:8px;margin:12px 0}
 #s3nCard .s3n-row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:10px 12px;border-bottom:1px solid #eee;border-radius:10px}
 #s3nCard .s3n-row small{display:block;margin-top:2px;opacity:.7}
 #s3nCard .s3n-row.ok{background:#eaf7ee}.s3n-row.pending{background:#fff8e8}
 @media(max-width:620px){#s3nCard .s3n-scan{grid-template-columns:1fr}}
 </style>
 <div class="s3n-head"><div><span class="eyebrow">3.º A · HOY</span><h2>Entrega de cuaderno de tareas</h2><p class="hint">Escanea el código pegado en el cuaderno. Un solo escaneo confirma que entregó el cuaderno y que su código ya está listo.</p></div><div><span class="s3n-big" id="s3nCount">0/0</span><small>listos</small></div></div>
 <div class="s3n-scan"><input id="s3nScan" inputmode="numeric" autocomplete="off" placeholder="Escanea el código del cuaderno"><button id="s3nRegister" class="primary" type="button">Registrar</button></div>
 <p id="s3nStatus" class="message" aria-live="polite"></p>
 <p><b>Pendientes: <span id="s3nPendingCount">0</span></b></p>
 <details><summary><b>Ver lista completa</b></summary><div id="s3nList"></div></details>`;
 root.prepend(card);
 $('#s3nRegister').onclick=scan;$('#s3nScan').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scan()}});
 load();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();