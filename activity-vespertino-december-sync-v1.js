// Sincroniza actividades de Evaluación de diciembre de 3.º Vespertino desde Supabase al IndexedDB docente.
(function(){
const IDS=["a8737227-401a-4ec2-90d4-20537f33117d","9af9ca42-c37e-4bd9-a0d1-6dbf0a2f0d04","04e3e4a2-61ed-477a-a607-2226cdcc5a19","99c01b6c-d42f-451e-a2a3-a93d7fae026b","18d0187a-ed1f-40bd-ac99-c2b16207d9be","a85718ef-bd6d-4308-aeb3-d818729d51e5","b833a86e-2dd6-44e2-9848-6c7c8c4a60ec","19768ef9-dab4-4d39-b2d6-f7c6e4acc760","515ef1a5-a229-4aa1-93a5-8b1e1492b686","8351e75d-e8ba-4524-9058-598d46e0c1c2","d4078912-8ab1-44cd-8f05-f589b7200ab5","53b778c2-5dac-46af-a336-c70a2d6193f6"];
let running=false;
function txPut(storeName,value){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(storeName,'readwrite');
  tx.objectStore(storeName).put(value);
  tx.oncomplete=resolve;
  tx.onerror=()=>reject(tx.error);
 });
}
async function sync(){
 if(running||!window.ProfeSupabase||typeof db==='undefined'||!db)return;
 running=true;
 try{
  for(let index=0;index<IDS.length;index++){
   const id=IDS[index];
   const rows=await window.ProfeSupabase.select('activities',
     'select=id,group_name,shift,title,activity_date,due_date,evaluation_type,closed,data&id=eq.'+encodeURIComponent(id)+'&limit=1');
   const row=Array.isArray(rows)?rows[0]:null;
   if(!row)continue;
   const d=(row.data&&typeof row.data==='object')?row.data:{};
   const activity={
    ...d,
    id:String(row.id),
    group:String(row.group_name||d.group||'3A'),
    groups:Array.isArray(d.groups)&&d.groups.length?d.groups:['3A','3B','3C'],
    shift:row.shift||d.shift||'Vespertino',
    name:row.title||d.name||'Actividad',
    date:row.activity_date||d.date||'',
    dueDate:row.due_date||d.dueDate||row.activity_date||'',
    evaluationMode:row.evaluation_type||d.evaluationMode||'delivery',
    closed:!!row.closed,
    type:d.type||'Actividad',
    week:d.week||'30 nov–4 dic',
    order:Number(d.order)||(1796244110913+index)
   };
   await txPut('activities',activity);

   const recs=await window.ProfeSupabase.select('activity_records',
     'select=activity_id,student_id,delivered,score,delivery_date,data&activity_id=eq.'+encodeURIComponent(id)+'&limit=1000');
   for(const r of (Array.isArray(recs)?recs:[])){
    const rd=(r.data&&typeof r.data==='object')?r.data:{};
    const rec={
      ...rd,
      key:String(id)+'|'+String(r.student_id),
      activityId:String(id),
      studentId:String(r.student_id),
      timestamp:r.delivery_date||rd.timestamp||new Date().toISOString()
    };
    if(r.score!==null&&r.score!==undefined)rec.score=Number(r.score);
    if(r.delivered===true)rec.status='yes';
    else if(r.delivered===false)rec.status='no';
    await txPut('activityRecords',rec);
   }
  }
  if(typeof refreshActivitySelectors==='function')await refreshActivitySelectors();
  if(typeof refreshGridWeeks==='function')await refreshGridWeeks();
  if(typeof renderActivities==='function')await renderActivities();
  if(typeof renderActivityGrid==='function')await renderActivityGrid();
 }catch(e){console.warn('Sincronización de actividades de diciembre vespertino pendiente:',e)}
 finally{running=false}
}
window.addEventListener('focus',()=>setTimeout(sync,700));
window.addEventListener('online',()=>setTimeout(sync,700));
setTimeout(sync,1800);
})();