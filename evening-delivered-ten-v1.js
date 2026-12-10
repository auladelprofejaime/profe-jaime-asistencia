/* Vespertino: mostrar entregas como 10 en la cuadrícula, sin alterar Matutino ni datos. */
(function(){
  'use strict';

  const style=document.createElement('style');
  style.id='evening-delivered-ten-style';
  style.textContent=`
    #activityGrid td.mark.delivered-ten{
      background:#fff !important;
      color:inherit !important;
      font-weight:900;
    }
  `;
  document.head.appendChild(style);

  const originalRenderActivityGrid=window.renderActivityGrid;
  if(typeof originalRenderActivityGrid!=='function')return;

  window.renderActivityGrid=async function(){
    if(!db)return;
    let shift=$('#gridShift').value,
        group=$('#gridGroup').value,
        s=(await students()).filter(x=>sameShift(x.shift,shift)&&sameGroup(x.group,group)).sort(compareStudentsForList),
        acts=await currentWeekActivities(),
        records=await all('activityRecords'),
        map=new Map(records.map(x=>[x.key,x]));

    await renderActivityOrder();
    let box=$('#activityGrid');
    if(!s.length||!acts.length){
      box.innerHTML='<div class="empty">Carga alumnos y crea actividades para esta semana.</div>';
      return;
    }

    const isEvening=String(shift||'').trim().toLowerCase()==='vespertino';

    box.innerHTML=`<table class="matrix"><thead><tr><th class="num">#</th><th class="name">Alumno</th>${acts.map(a=>`<th title="${safe(a.type)} · ${safe(a.date)}">${safe(a.name)}<br><small>${(a.evaluationMode||'delivery')==='numeric'?'0–10':'Entrega'}</small></th>`).join('')}</tr></thead><tbody>${s.map(st=>`<tr><td class="num">${safe(st.number)}</td><td class="name">${safe(studentListDisplayName(st))}</td>${acts.map(a=>{
      let rec=map.get(`${a.id}|${st.id}`),mode=a.evaluationMode||'delivery';
      if(mode==='numeric'){
        let value=rec&&typeof rec.score==='number'?rec.score:'';
        return `<td class="mark numeric"><input class="numeric-score" data-score="${a.id}|${st.id}" type="number" min="0" max="10" step="0.1" inputmode="decimal" value="${value}" placeholder="—"></td>`;
      }
      let v=rec?.status||'blank';
      if(isEvening&&(v==='yes'||v==='no')){
        return `<td class="mark delivered-ten" data-mark="${a.id}|${st.id}">${v==='yes'?10:0}</td>`;
      }
      return `<td class="mark ${v}" data-mark="${a.id}|${st.id}">${v==='yes'?'●':v==='no'?'●':''}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;

    $$('[data-mark]').forEach(c=>c.onclick=async()=>{
      let [aid,sid]=c.dataset.mark.split('|'),
          old=await req(store('activityRecords').get(c.dataset.mark)),
          next=!old||old.status==='blank'?'yes':old.status==='yes'?'no':'blank';
      if(next==='blank')await del('activityRecords',c.dataset.mark);
      else{
        let rec={key:c.dataset.mark,activityId:aid,studentId:sid,status:next,timestamp:new Date().toISOString()};
        await put('activityRecords',rec);
        if(next==='yes'){
          let act=(await all('activities')).find(x=>x.id===aid);
          notifyParentActivityUpdate(act,sid,rec).catch(()=>{});
        }
      }
      window.renderActivityGrid();
    });

    $$('[data-score]').forEach(inp=>{
      inp.onchange=async()=>{
        let [aid,sid]=inp.dataset.score.split('|'),raw=inp.value.trim(),key=inp.dataset.score;
        if(raw===''){await del('activityRecords',key);return}
        let score=Number(raw);
        if(!Number.isFinite(score)||score<0||score>10){
          alert('La calificación debe estar entre 0 y 10.');
          let old=await req(store('activityRecords').get(key));
          inp.value=typeof old?.score==='number'?old.score:'';
          return;
        }
        score=Math.round(score*10)/10;
        inp.value=score;
        let rec={key,activityId:aid,studentId:sid,score,timestamp:new Date().toISOString()};
        await put('activityRecords',rec);
        let act=(await all('activities')).find(x=>x.id===aid);
        notifyParentActivityUpdate(act,sid,rec).catch(()=>{});
      };
    });
  };
})();