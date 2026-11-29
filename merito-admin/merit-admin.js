/* App Docente v8.23.35 · Periodos + matriz mensual de bitácoras */
(function(){
  const $=s=>document.querySelector(s);
  const $$=s=>[...document.querySelectorAll(s)];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let retryTimer=null;

  function restoreSession(){
    try{window.ProfeSupabase?.restore?.()}catch(_){}
  }
  async function rpc(name,args={}){
    restoreSession();
    if(!window.ProfeSupabase)throw new Error('Supabase no está disponible.');
    return await window.ProfeSupabase.rpc(name,args);
  }
  function deduction(n){
    n=Number(n);
    if(!Number.isFinite(n)||n<=2)return 0;
    if(n<=4)return -2;
    if(n<=6)return -5;
    if(n<=9)return -8;
    return -10;
  }
  function currentMonthlyId(){return $('#meritMonthlyPeriod')?.value||''}
  function bitacoraId(){return $('#meritBitacoraPeriod')?.value||currentMonthlyId()}

  function fillSelect(el,rows){
    if(!el)return;
    const old=el.value;
    el.innerHTML=rows.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+' · '+esc(p.status)+'</option>').join('');
    if(rows.some(p=>String(p.id)===String(old)))el.value=old;
  }

  function renderPeriodList(rows){
    const box=$('#meritPeriodsList'); if(!box)return;
    if(!rows.length){box.innerHTML='<p class="hint">Aún no hay periodos.</p>';return;}
    box.innerHTML='<table><thead><tr><th>Periodo</th><th>Fechas</th><th>Estado</th><th>Portal</th><th>Acciones</th></tr></thead><tbody>'+
      rows.map(p=>{
        const canDelete=!(p.status==='closed'||p.status==='published');
        return '<tr><td><b>'+esc(p.label)+'</b><br><small>'+esc(p.school_year||'')+'</small></td>'+
          '<td>'+esc(p.starts_at)+' → '+esc(p.ends_at)+'</td><td>'+esc(p.status)+'</td><td>'+esc(p.public_state)+'</td>'+
          '<td><button type="button" class="secondary meritEditPeriodBtn27" data-id="'+esc(p.id)+'">Editar</button> '+
          (canDelete?'<button type="button" class="secondary meritDeletePeriodBtn27" data-id="'+esc(p.id)+'" data-label="'+esc(p.label)+'">Eliminar periodo</button>':'')+'</td></tr>';
      }).join('')+'</tbody></table>';
    $$('.meritEditPeriodBtn27').forEach(b=>b.onclick=()=>{
      if(typeof window.meritOpenPeriodEditV8151==='function')window.meritOpenPeriodEditV8151(b.dataset.id);
      else if(typeof window.openMeritPeriodEdit==='function')window.openMeritPeriodEdit(b.dataset.id);
    });
    $$('.meritDeletePeriodBtn27').forEach(b=>b.onclick=()=>{
      if(typeof window.deleteMeritPeriodV8164==='function')window.deleteMeritPeriodV8164(b.dataset.id,b.dataset.label);
    });
  }

  async function loadPeriods(showError=true){
    const configStatus=$('#meritConfigStatus');
    try{
      restoreSession();
      const rowsRaw=await rpc('teacher_merit_periods',{});
      const rows=Array.isArray(rowsRaw)?rowsRaw:(Array.isArray(rowsRaw?.periods)?rowsRaw.periods:[]);
      window.meritPeriodsCache=rows;
      ['meritRankingPeriod','meritMovementPeriod','meritWeeklyPeriod','meritBenefitsPeriod'].forEach(id=>fillSelect($('#'+id),rows));
      const monthlyRows=rows.filter(p=>!String(p.label||'').trim().toLowerCase().startsWith('tramo final'));
      ['meritMonthlyPeriod','meritBitacoraPeriod'].forEach(id=>fillSelect($('#'+id),monthlyRows));
      renderPeriodList(rows);
      const benefitsSelect=$('#meritBenefitsPeriod');
      if(benefitsSelect && rows.length){
        const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        const current=rows.find(p=>today>=String(p.starts_at||'')&&today<=String(p.ends_at||'')&&!String(p.label||'').toLowerCase().startsWith('prueba'));
        if(current && !benefitsSelect.dataset.periodInitialized){benefitsSelect.value=String(current.id);benefitsSelect.dataset.periodInitialized='1';}
        if($('#merit-benefits')?.classList.contains('active') && typeof window.loadMeritBenefits==='function')window.loadMeritBenefits().catch(()=>{});
      }
      if(configStatus && rows.length)configStatus.textContent='✓ '+rows.length+' periodo'+(rows.length===1?'':'s')+' disponible'+(rows.length===1?'':'s')+'.';
      if($('#meritBitacoras')?.classList.contains('active'))setTimeout(loadBitacoraMatrix,40);
      return rows;
    }catch(e){
      const msg=String(e?.message||e||'');
      if(configStatus && showError)configStatus.textContent='No se pudieron cargar los periodos: '+msg;
      const box=$('#meritPeriodsList');
      if(box)box.innerHTML='<p class="message">No se pudieron cargar los periodos. '+esc(msg)+'</p>';
      clearTimeout(retryTimer);
      retryTimer=setTimeout(()=>loadPeriods(false).catch(()=>{}),1400);
      throw e;
    }
  }

  function ensureBitacoraPane(){
    let nav=$('.meritNav[data-merit-pane="bitacoras"]');
    const navBox=$('#merit .merit-nav');
    if(!nav && navBox){
      nav=document.createElement('button');
      nav.type='button';nav.className='secondary meritNav';nav.dataset.meritPane='bitacoras';nav.textContent='📋 Bitácoras';
      const monthly=$('.meritNav[data-merit-pane="monthly"]');
      navBox.insertBefore(nav,monthly||null);
    }
    let pane=$('#merit-bitacoras');
    if(!pane){
      pane=document.createElement('div');
      pane.id='merit-bitacoras';pane.className='merit-pane card';
      pane.innerHTML=`
        <div class="section"><div><h2>Revisión mensual de bitácoras</h2>
        <p class="hint">Captura las observaciones del grupo y, aparte, valora el cuidado y seguimiento de su bitácora. Ambos ajustes se reflejan en el cierre mensual.</p></div>
        <button id="meritBitacoraRefresh27" class="secondary" type="button">Actualizar</button></div>
        <label>Periodo<select id="meritBitacoraPeriod"></select></label>
        <div style="padding:10px 12px;border-radius:12px;background:#fffaf0;margin:10px 0">
          <b>Observaciones:</b> 0–2 = 0 · 3–4 = −2 · 5–6 = −5 · 7–9 = −8 · 10 o más = −10<br><b>Calidad de bitácora:</b> +20 = excelente seguimiento · 0 = sin ajuste · −10 = maltratada o con seguimiento deficiente
        </div>
        <p id="meritBitacoraSummary27" class="message"></p>
        <div id="meritBitacoraMatrix27" class="tablewrap"></div>
        <div class="actions" style="margin-top:12px"><button id="meritBitacoraSave27" class="primary" type="button">Guardar revisión de las 18 bitácoras</button></div>
        <p id="meritBitacoraStatus27" class="message"></p>`;
      const monthlyPane=$('#merit-monthly');
      if(monthlyPane?.parentNode)monthlyPane.parentNode.insertBefore(pane,monthlyPane);
      else $('#merit')?.appendChild(pane);
    }

    if(nav && !nav.dataset.wired27){
      nav.dataset.wired27='1';
      nav.addEventListener('click',()=>{
        $$('#merit .meritNav').forEach(b=>b.classList.remove('active'));
        $$('#merit .merit-pane').forEach(p=>p.classList.remove('active'));
        nav.classList.add('active');pane.classList.add('active');
        loadPeriods(false).then(loadBitacoraMatrix).catch(()=>loadBitacoraMatrix());
      });
    }
    $$('#merit .meritNav:not([data-merit-pane="bitacoras"])').forEach(b=>{
      if(b.dataset.bitHide27)return;b.dataset.bitHide27='1';
      b.addEventListener('click',()=>pane.classList.remove('active'));
    });
    $('#meritBitacoraRefresh27').onclick=()=>loadBitacoraMatrix();
    $('#meritBitacoraPeriod').onchange=()=>loadBitacoraMatrix();
    $('#meritBitacoraSave27').onclick=()=>saveBitacoraMatrix();
    return pane;
  }

  function refreshBitRow(row){
    const input=row.querySelector('.bitObs27');
    const dcell=row.querySelector('.bitDed27');
    const qcell=row.querySelector('.bitQualityValue27');
    const fcell=row.querySelector('.bitFinal27');
    const base=Number(row.dataset.base||0),raw=input.value.trim(),quality=Number(row.dataset.quality||0);
    if(raw===''){dcell.textContent='—';qcell.textContent=quality>0?'+'+quality:String(quality);fcell.textContent='—';return;}
    const n=Math.max(0,parseInt(raw,10)||0),d=deduction(n);
    dcell.textContent=d===0?'0':String(d);
    qcell.textContent=quality>0?'+'+quality:String(quality);
    fcell.textContent=String(base+d+quality);
  }

  async function loadBitacoraMatrix(){
    ensureBitacoraPane();
    const id=bitacoraId(),box=$('#meritBitacoraMatrix27'),sum=$('#meritBitacoraSummary27'),st=$('#meritBitacoraStatus27');
    if(!box)return;
    if(!id){
      box.innerHTML='<p class="hint">Selecciona un periodo.</p>';
      if(st)st.textContent='Los periodos se están cargando…';
      try{await loadPeriods(false)}catch(_){}
      return;
    }
    if(st)st.textContent='Cargando revisión…';
    try{
      const [m,r]=await Promise.all([
        rpc('teacher_merit_bitacora_matrix',{p_period_id:id}),
        rpc('teacher_merit_ranking',{p_period_id:id})
      ]);
      if(!m?.ok)throw new Error(m?.reason||'No se pudo cargar la revisión.');
      const ranks=Array.isArray(r)?r:[],byGroup=Object.fromEntries(ranks.map(x=>[String(x.group_code),Number(x.score||0)]));
      const rows=Array.isArray(m.rows)?m.rows:[];
      const editable=m.period_status==='open';
      if(!m.required)sum.innerHTML='<span class="success">Este periodo de prueba no requiere revisión de bitácoras.</span>';
      else if(m.complete)sum.innerHTML='<span class="success">✓ Revisión completa: '+m.saved_groups+' de '+m.total_groups+' grupos.</span>';
      else sum.innerHTML='<b>Pendiente:</b> '+m.saved_groups+' de '+m.total_groups+'. Debes capturar los 18 grupos, incluso con 0 observaciones.';
      box.innerHTML='<table><thead><tr><th>Grupo</th><th>Puntos</th><th>Observaciones</th><th>Descuento</th><th>Calidad de bitácora</th><th>Ajuste</th><th>Final estimado</th></tr></thead><tbody>'+
        rows.map(x=>{
          const base=byGroup[String(x.group_code)]||0,val=x.saved?Number(x.observation_count):'',d=x.saved?Number(x.deduction||0):null,qadj=Number(x.quality_adjustment||0);
          const btn=(value,label)=>'<button type="button" class="'+(qadj===value?'primary':'secondary')+' bitQualityBtn27" data-quality="'+value+'" '+(editable?'':'disabled')+'>'+label+'</button>';
          return '<tr class="bitRow27" data-group="'+esc(x.group_code)+'" data-base="'+base+'" data-quality="'+qadj+'"><td><b>'+esc(x.group_code)+'</b></td><td>'+base+'</td>'+
            '<td><input class="bitObs27" type="number" min="0" step="1" inputmode="numeric" value="'+val+'" '+(editable?'':'disabled')+' style="width:90px"></td>'+
            '<td class="bitDed27">'+(d===null?'—':d)+'</td>'+
            '<td><div class="actions" style="gap:5px;flex-wrap:wrap">'+btn(20,'+20 Excelente')+btn(0,'0 Sin ajuste')+btn(-10,'−10 Deficiente')+'</div></td>'+
            '<td class="bitQualityValue27">'+(qadj>0?'+'+qadj:String(qadj))+'</td>'+
            '<td class="bitFinal27">'+(d===null?'—':base+d+qadj)+'</td></tr>';
        }).join('')+'</tbody></table>';
      $$('.bitObs27').forEach(i=>i.addEventListener('input',()=>refreshBitRow(i.closest('.bitRow27'))));
      $$('.bitQualityBtn27').forEach(b=>b.addEventListener('click',()=>{
        const row=b.closest('.bitRow27');if(!row)return;
        row.dataset.quality=String(Number(b.dataset.quality||0));
        row.querySelectorAll('.bitQualityBtn27').forEach(x=>{x.classList.toggle('primary',x===b);x.classList.toggle('secondary',x!==b)});
        refreshBitRow(row);
      }));
      const save=$('#meritBitacoraSave27'); if(save)save.disabled=!editable||!m.required;
      if(st)st.textContent=!editable?'Este periodo ya no admite cambios.':(m.required?'Escribe 0 cuando el grupo no tenga observaciones.':'No se requiere captura en este periodo de prueba.');
    }catch(e){
      box.innerHTML='';
      if(sum)sum.textContent='';
      if(st)st.textContent='No se pudo cargar la matriz: '+(e.message||e);
    }
  }

  async function saveBitacoraMatrix(){
    const id=bitacoraId(),st=$('#meritBitacoraStatus27'),btn=$('#meritBitacoraSave27');
    const rows=$$('.bitRow27');
    if(!id||!rows.length)return;
    const missing=rows.filter(r=>r.querySelector('.bitObs27').value.trim()==='');
    if(missing.length){
      if(st)st.textContent='Faltan '+missing.length+' grupo(s). Escribe 0 cuando no haya observaciones.';
      missing[0].querySelector('.bitObs27')?.focus();return;
    }
    const payload=rows.map(r=>({
      group_code:r.dataset.group,
      observation_count:Math.max(0,parseInt(r.querySelector('.bitObs27').value,10)||0),
      quality_adjustment:Number(r.dataset.quality||0)
    }));
    if(!confirm('¿Guardar la revisión de las 18 bitácoras?\n\nSe aplicará el descuento por observaciones y también el ajuste de calidad (+20, 0 o −10) de cada grupo.'))return;
    if(btn)btn.disabled=true;if(st)st.textContent='Guardando…';
    try{
      const d=await rpc('teacher_merit_save_bitacora_matrix',{p_period_id:id,p_rows:payload});
      if(!d?.ok)throw new Error(d?.reason||'No se pudo guardar.');
      if(st)st.innerHTML='<span class="success">✓ Revisión guardada. El ajuste se aplicará al cierre mensual.</span>';
      await loadBitacoraMatrix();
    }catch(e){if(st)st.textContent='No se pudo guardar: '+(e.message||e)}
    finally{if(btn)btn.disabled=false}
  }


  function ensureAcademicBox(){
    const pane=$('#merit-monthly'); if(!pane)return null;
    let box=$('#meritAcademicTermBox27');
    if(!box){
      box=document.createElement('div');
      box.id='meritAcademicTermBox27';
      box.style.marginTop='18px';
      box.style.display='none';
      box.innerHTML=`
        <div class="section"><div><h3>Promedios trimestrales</h3>
        <p class="hint">Solo aparece en cierres trimestrales. El mejor promedio de cada grado obtiene +20 puntos; todo grupo con promedio general de 8.5 o más obtiene +10 adicionales; y todo grupo con 9.0 o más obtiene otros +10. Los bonos son acumulables.</p></div>
        <button id="meritAcademicRefresh27" class="secondary" type="button">Actualizar</button></div>
        <p id="meritAcademicSummary27" class="message"></p>
        <div id="meritAcademicTable27" class="tablewrap"></div>
        <div class="actions" style="margin-top:10px"><button id="meritAcademicSave27" class="primary" type="button">Guardar promedios trimestrales</button></div>
        <p id="meritAcademicStatus27" class="message"></p>`;
      const result=$('#meritMonthlyResult');
      pane.insertBefore(box,result||null);
      $('#meritAcademicRefresh27').onclick=()=>loadAcademicResults();
      $('#meritAcademicSave27').onclick=()=>saveAcademicResults();
    }
    return box;
  }

  async function loadAcademicResults(){
    const box=ensureAcademicBox(),id=currentMonthlyId();
    if(!box||!id)return;
    const table=$('#meritAcademicTable27'),sum=$('#meritAcademicSummary27'),st=$('#meritAcademicStatus27');
    try{
      const d=await rpc('teacher_merit_academic_results',{p_period_id:id});
      if(!d?.ok)throw new Error(d?.reason||'No se pudieron cargar los promedios.');
      if(!d.academic_closure){box.style.display='none';return;}
      box.style.display='';
      const rows=Array.isArray(d.rows)?d.rows:[];
      const editable=['open','frozen'].includes(String(d.period_status||''));
      sum.innerHTML=d.complete?'<span class="success">✓ Promedios trimestrales completos.</span>':'Captura los 18 promedios grupales del trimestre.';
      table.innerHTML='<table><thead><tr><th>Grupo</th><th>Promedio</th><th>Mejor del grado</th><th>≥ 8.5</th><th>≥ 9.0</th><th>Bono académico</th></tr></thead><tbody>'+
        rows.map(x=>'<tr class="academicRow27" data-group="'+esc(x.group_code)+'"><td><b>'+esc(x.group_code)+'</b></td>'+
          '<td><input class="academicAvg27" type="number" min="0" max="10" step="0.01" value="'+(x.average==null?'':Number(x.average).toFixed(2))+'" '+(editable?'':'disabled')+' style="width:90px"></td>'+
          '<td>'+(x.best_in_grade?'<b>+20</b>':'—')+'</td><td>'+(x.meets_85?'<b>+10</b>':'—')+'</td>'+
          '<td>'+(x.meets_90?'<b>+10</b>':'—')+'</td><td><b>+'+Number(x.academic_bonus||0)+'</b></td></tr>').join('')+'</tbody></table>';
      const save=$('#meritAcademicSave27');if(save)save.disabled=!editable;
      st.textContent=editable?'Los bonos académicos se reflejarán en el reporte final del cierre.':'Este periodo ya no admite cambios.';
    }catch(e){
      if(box)box.style.display='';
      if(table)table.innerHTML='';
      if(sum)sum.textContent='';
      if(st)st.textContent='No se pudieron cargar los promedios: '+(e.message||e);
    }
  }

  async function saveAcademicResults(){
    const id=currentMonthlyId(),st=$('#meritAcademicStatus27'),btn=$('#meritAcademicSave27');
    const rows=$('.academicRow27');
    if(!id||!rows.length)return;
    const missing=rows.filter(r=>r.querySelector('.academicAvg27').value.trim()==='');
    if(missing.length){st.textContent='Faltan '+missing.length+' grupo(s). Captura los 18 promedios.';missing[0].querySelector('.academicAvg27')?.focus();return;}
    const payload=rows.map(r=>({group_code:r.dataset.group,average:Number(r.querySelector('.academicAvg27').value)}));
    if(payload.some(x=>!Number.isFinite(x.average)||x.average<0||x.average>10)){st.textContent='Revisa los promedios: deben estar entre 0 y 10.';return;}
    if(!confirm('¿Guardar los 18 promedios trimestrales?\n\nSe calcularán automáticamente los bonos académicos del cierre.'))return;
    if(btn)btn.disabled=true;st.textContent='Guardando promedios…';
    try{
      const d=await rpc('teacher_merit_save_academic_results',{p_period_id:id,p_rows:payload});
      if(!d?.ok)throw new Error(d?.reason||'No se pudieron guardar los promedios.');
      st.innerHTML='<span class="success">✓ Promedios guardados y bonos académicos calculados.</span>';
      await loadAcademicResults();
    }catch(e){st.textContent='No se pudieron guardar los promedios: '+(e.message||e)}
    finally{if(btn)btn.disabled=false}
  }

  const previousClose=window.closeMeritMonth;
  window.closeMeritMonth=async function(){
    const id=currentMonthlyId(),st=$('#meritMonthlyStatus');
    if(id){
      try{
        const p=await rpc('teacher_merit_close_preview',{p_period_id:id});
        if(p?.bitacora_required&&!p?.bitacora_complete){
          if(st)st.textContent='Antes de cerrar el mes debes revisar y guardar las 18 bitácoras.';
          const nav=$('.meritNav[data-merit-pane="bitacoras"]');nav?.click();
          const sel=$('#meritBitacoraPeriod');if(sel)sel.value=id;
          await loadBitacoraMatrix();return;
        }
      }catch(e){if(st)st.textContent='No se pudo verificar la revisión de bitácoras: '+(e.message||e);return;}
    }
    if(typeof previousClose==='function')return previousClose();
  };

  function wire(){
    restoreSession();
    ensureBitacoraPane();
    ensureAcademicBox();
    const monthlySel=$('#meritMonthlyPeriod');
    if(monthlySel && !monthlySel.dataset.academicWired27){
      monthlySel.dataset.academicWired27='1';
      monthlySel.addEventListener('change',()=>loadAcademicResults());
    }
    [250,900,1800,3500].forEach(ms=>setTimeout(()=>loadPeriods(false).then(()=>loadAcademicResults()).catch(()=>{}),ms));
    window.addEventListener('focus',()=>loadPeriods(false).catch(()=>{}));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadPeriods(false).catch(()=>{})});
    const original=window.loadMeritPeriods;
    window.loadMeritPeriods=async function(){return await loadPeriods(true)};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire);else wire();
})();