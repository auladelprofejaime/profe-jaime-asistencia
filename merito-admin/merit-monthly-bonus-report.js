(function(){
 const $=s=>document.querySelector(s);
 async function rpc(name,args={}){
   window.ProfeSupabase?.restore?.();
   if(!window.ProfeSupabase)throw new Error('No hay sesión administrativa');
   return window.ProfeSupabase.rpc(name,args);
 }
 function clean(v){return String(v??'').replace(/\s+/g,' ').trim()}
 function ordinal(n){n=Number(n||0);return n===1?'1.er':n+'.º'}
 function bonus(rank){return rank===1?10:rank===2?7:rank===3?5:0}
 const labels={cleanliness:'Limpieza',uniform:'Uniforme',punctuality:'Puntualidad',coexistence:'Convivencia',responsibility:'Responsabilidad',attitude:'Actitud',institutional_participation:'Participación'};
 async function generate(){
   const btn=$('#meritMonthlyBonusPdfBtn'),st=$('#meritMonthlyStatus'),sel=$('#meritMonthlyPeriod');
   if(!sel?.value)return;
   if(!window.jspdf?.jsPDF){if(st)st.textContent='No se pudo cargar el generador de PDF.';return}
   if(btn)btn.disabled=true;
   if(st)st.textContent='Generando reporte final del cierre mensual…';
   try{
     const [d,groupData,vote,academic]=await Promise.all([
       rpc('teacher_merit_monthly_result',{p_period_id:sel.value}),
       rpc('teacher_merit_monthly_group_report_data',{p_period_id:sel.value}),
       rpc('teacher_merit_category_vote_status',{p_period_id:sel.value}),
       rpc('teacher_merit_academic_results',{p_period_id:sel.value})
     ]);
     if(!d?.overall?.group)throw new Error('No se encontró el ganador oficial del mes.');
     if(!Array.isArray(groupData)||groupData.length<18)throw new Error('No están disponibles los 18 resultados grupales.');
     if(vote?.status!=='closed'||!Array.isArray(vote.results)||vote.results.length!==7)throw new Error('Faltan los siete resultados definitivos de categorías.');
     const ranking=groupData.map(g=>({group_code:g.group_code,score:g.final_score}));
     const categories=vote.results;

     const rows=ranking.map(r=>({
       group_code:r.group_code,
       grade:Number(String(r.group_code||'').charAt(0)),
       score:Number(r.score??r.monthly_score??0)
     })).filter(r=>[1,2,3].includes(r.grade));

     const awards=[];
     [1,2,3].forEach(g=>{
       rows.filter(r=>r.grade===g)
         .sort((a,b)=>b.score-a.score||String(a.group_code).localeCompare(String(b.group_code),'es',{numeric:true}))
         .slice(0,3)
         .forEach((r,i)=>awards.push({...r,grade_rank:i+1,bonus:bonus(i+1)}));
     });

     const academicRows=(academic?.academic_closure && academic?.complete && Array.isArray(academic.rows))?academic.rows:[];
     const academicByGroup=Object.fromEntries(academicRows.map(x=>[String(x.group_code),Number(x.academic_bonus||0)]));
     const positionByGroup=Object.fromEntries(awards.map(x=>[String(x.group_code),Number(x.bonus||0)]));
     const bonusGroups=[...new Set([...Object.keys(positionByGroup),...Object.keys(academicByGroup)])]
       .map(code=>({
         group_code:code,
         grade:Number(String(code).charAt(0)),
         position_bonus:Number(positionByGroup[code]||0),
         academic_bonus:Number(academicByGroup[code]||0),
         total_bonus:Number(positionByGroup[code]||0)+Number(academicByGroup[code]||0)
       }))
       .filter(x=>x.total_bonus>0)
       .sort((a,b)=>b.total_bonus-a.total_bonus||a.grade-b.grade||String(a.group_code).localeCompare(String(b.group_code),'es',{numeric:true}));

     const {jsPDF}=window.jspdf;
     const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'letter'});
     const W=215.9,H=279.4;
     const label=(sel.options[sel.selectedIndex]?.textContent||'Periodo').split(' · ')[0];
     // Embed the existing official app icon; never redraw or modify the logo.
     const logo=await new Promise((resolve,reject)=>{
       const img=new Image();
       img.onload=()=>{try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);resolve(c.toDataURL('image/png'))}catch(e){reject(e)}};
       img.onerror=()=>reject(new Error('No se pudo cargar el logo del Mérito.'));
       img.src='./icon-192.png';
     });
     doc.setFillColor(11,29,58);doc.rect(0,0,W,29,'F');
     doc.addImage(logo,'PNG',15,4,21,21);
     doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);
     doc.text('MÉRITO GABINO A. PALMA',42,12);
     doc.setFont('helvetica','normal');doc.setFontSize(9);
     doc.text('Reporte final del cierre mensual · '+clean(label),42,20);
     let y=36;
     doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(139,107,32);
     doc.text('Ganador del Mérito del Mes',16,y);y+=4;
     doc.setFillColor(251,247,236);doc.roundedRect(16,y,184,19,3,3,'F');
     doc.setTextColor(11,29,58);doc.setFontSize(16);
     doc.text('Grupo '+clean(d.overall.group),23,y+12);
     doc.setFont('helvetica','normal');doc.setFontSize(9.5);
     doc.text('Puntaje final: '+String(d.overall.score??'—')+' puntos',120,y+12);
     y+=26;
     doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(139,107,32);
     doc.text('Ganadores por categoría',16,y);y+=5;
     doc.setDrawColor(201,164,73);doc.line(16,y,200,y);y+=5;
     doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(11,29,58);
     doc.text('Categoría',18,y);doc.text('Grupo ganador',105,y);y+=4.5;
     categories.forEach(cat=>{
       doc.setFont('helvetica','normal');doc.setTextColor(21,32,51);doc.setFontSize(9);
       doc.text(clean(labels[cat.criterion_code]||cat.label||cat.criterion_code||'Categoría'),18,y);
       doc.setFont('helvetica','bold');doc.text('Grupo '+clean(cat.winner_group||cat.group_code||'—'),105,y);
       y+=5;
     });
     y+=4;
     doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(139,107,32);
     doc.text('Reconocimiento por grado y bono de arranque',16,y);y+=5;
     doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(21,32,51);
     const intro=doc.splitTextToSize('Los tres mejores grupos de cada grado iniciarán el siguiente periodo con +10, +7 y +5 puntos, respectivamente. Estos bonos de posición pueden acumularse con los reconocimientos académicos trimestrales.',184);
     doc.text(intro,16,y);y+=intro.length*3.5+5;
     [1,2,3].forEach(g=>{
       doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(11,29,58);
       doc.text(g===1?'1.er grado':g===2?'2.º grado':'3.er grado',16,y);y+=4;
       doc.setDrawColor(220,226,236);doc.line(16,y,200,y);y+=4;
       doc.setFontSize(8);doc.text('Lugar',18,y);doc.text('Grupo',54,y);doc.text('Puntaje',108,y);doc.text('Bono',158,y);y+=4;
       awards.filter(a=>a.grade===g).forEach(a=>{
         doc.setFont('helvetica','normal');doc.setTextColor(21,32,51);doc.setFontSize(8.6);
         doc.text(clean(ordinal(a.grade_rank)+' lugar'),18,y);
         doc.setFont('helvetica','bold');doc.text('Grupo '+clean(a.group_code),54,y);
         doc.setFont('helvetica','normal');doc.text(String(a.score),110,y);
         doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);doc.text('+'+a.bonus+' puntos',158,y);
         y+=5;
       });
       y+=4;
     });
     if(y>H-32)throw new Error('El contenido excede una hoja; se canceló para evitar superposiciones.');

     if(academic?.academic_closure && academic?.complete && Array.isArray(academic.rows)){
       const best=academicRows.filter(x=>x.best_in_grade).sort((a,b)=>Number(a.grade)-Number(b.grade));
       const threshold=academicRows.filter(x=>x.meets_85).sort((a,b)=>Number(a.grade)-Number(b.grade)||Number(b.average)-Number(a.average));
       const excellence=academicRows.filter(x=>x.meets_90).sort((a,b)=>Number(a.grade)-Number(b.grade)||Number(b.average)-Number(a.average));
       doc.addPage('letter','portrait');
       doc.setFillColor(11,29,58);doc.rect(0,0,W,29,'F');
       doc.addImage(logo,'PNG',15,4,21,21);
       doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);
       doc.text('MÉRITO GABINO A. PALMA',42,12);
       doc.setFont('helvetica','normal');doc.setFontSize(9);
       doc.text('Reconocimientos académicos trimestrales · '+clean(label),42,20);

       let ay=40;
       doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(139,107,32);
       doc.text('Mejor promedio trimestral por grado',16,ay);ay+=5;
       doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(21,32,51);
       const ai=doc.splitTextToSize('El grupo con el mejor promedio general de cada grado obtiene +20 puntos de bono de arranque para el siguiente periodo.',184);
       doc.text(ai,16,ay);ay+=ai.length*3.7+6;
       doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(11,29,58);
       doc.text('Grado',18,ay);doc.text('Grupo',55,ay);doc.text('Promedio',112,ay);doc.text('Bono',162,ay);ay+=5;
       best.forEach(x=>{
         doc.setFont('helvetica','normal');doc.setTextColor(21,32,51);doc.setFontSize(9);
         doc.text(String(x.grade)+'º',18,ay);
         doc.setFont('helvetica','bold');doc.text('Grupo '+clean(x.group_code),55,ay);
         doc.setFont('helvetica','normal');doc.text(Number(x.average).toFixed(2),112,ay);
         doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);doc.text('+20 puntos',162,ay);
         ay+=6;
       });

       ay+=7;
       doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(139,107,32);
       doc.text('Grupos con promedio general de 8.5 o más',16,ay);ay+=5;
       doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(21,32,51);
       const ti=doc.splitTextToSize('Cada grupo que alcance al menos 8.5 de promedio general obtiene +10 puntos adicionales. Este bono es acumulable con el reconocimiento de mejor promedio del grado.',184);
       doc.text(ti,16,ay);ay+=ti.length*3.7+6;
       doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(11,29,58);
       doc.text('Grupo',18,ay);doc.text('Grado',70,ay);doc.text('Promedio',112,ay);doc.text('Bono',162,ay);ay+=5;
       threshold.forEach(x=>{
         doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(21,32,51);
         doc.text('Grupo '+clean(x.group_code),18,ay);
         doc.setFont('helvetica','normal');doc.text(String(x.grade)+'º',70,ay);doc.text(Number(x.average).toFixed(2),112,ay);
         doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);doc.text('+10 puntos',162,ay);
         ay+=6;
       });

       ay+=7;
       doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(139,107,32);
       doc.text('Grupos con promedio general de 9.0 o más',16,ay);ay+=5;
       doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(21,32,51);
       const ei=doc.splitTextToSize('Cada grupo que alcance al menos 9.0 de promedio general obtiene +10 puntos adicionales por excelencia académica. Este bono también es acumulable.',184);
       doc.text(ei,16,ay);ay+=ei.length*3.7+6;
       doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(11,29,58);
       doc.text('Grupo',18,ay);doc.text('Grado',70,ay);doc.text('Promedio',112,ay);doc.text('Bono',162,ay);ay+=5;
       excellence.forEach(x=>{
         doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(21,32,51);
         doc.text('Grupo '+clean(x.group_code),18,ay);
         doc.setFont('helvetica','normal');doc.text(String(x.grade)+'º',70,ay);doc.text(Number(x.average).toFixed(2),112,ay);
         doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);doc.text('+10 puntos',162,ay);
         ay+=6;
       });

       ay+=8;
       doc.setFillColor(251,247,236);doc.roundedRect(16,ay,184,28,3,3,'F');
       doc.setTextColor(11,29,58);doc.setFont('helvetica','bold');doc.setFontSize(9);
       doc.text('Bonos académicos acumulables',22,ay+7);
       doc.setFont('helvetica','normal');doc.setFontSize(8.3);
       const note=doc.splitTextToSize('Los tres bonos académicos son acumulables: +20 por mejor promedio del grado, +10 por alcanzar 8.5 o más y +10 adicionales por alcanzar 9.0 o más. Un grupo puede recibir hasta +40 puntos académicos.',170);
       doc.text(note,22,ay+12);

       doc.setDrawColor(220,226,236);doc.line(16,H-29,200,H-29);
       doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(11,29,58);
       doc.text('Administración del proyecto Mérito Gabino A. Palma',16,H-23);
       doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(21,32,51);
       doc.text('Jaime Armando Pérez Vázquez',16,H-18);
       doc.setFontSize(7);doc.setTextColor(102,112,133);
       doc.text('Reconocimientos académicos calculados con los promedios trimestrales registrados en el cierre.',16,H-11);
     }

     // Última hoja: consolidado de todos los bonos de arranque.
     doc.addPage('letter','portrait');
     doc.setFillColor(11,29,58);doc.rect(0,0,W,29,'F');
     doc.addImage(logo,'PNG',15,4,21,21);
     doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);
     doc.text('MÉRITO GABINO A. PALMA',42,12);
     doc.setFont('helvetica','normal');doc.setFontSize(9);
     doc.text('Bonos de arranque consolidados · '+clean(label),42,20);

     let sy=40;
     doc.setFont('helvetica','bold');doc.setFontSize(13);doc.setTextColor(139,107,32);
     doc.text('¿Con cuántos puntos iniciará cada grupo?',16,sy);sy+=6;
     doc.setFont('helvetica','normal');doc.setFontSize(8.6);doc.setTextColor(21,32,51);
     const si=doc.splitTextToSize(
       academicRows.length
         ? 'Este concentrado suma el bono por posición obtenida dentro de su grado y los bonos académicos trimestrales. Todos los reconocimientos aplicables son acumulables.'
         : 'Este concentrado muestra el bono de arranque obtenido por la posición alcanzada dentro de cada grado.',
       184
     );
     doc.text(si,16,sy);sy+=si.length*3.8+7;

     doc.setFillColor(247,248,250);doc.roundedRect(16,sy,184,10,2,2,'F');
     doc.setFont('helvetica','bold');doc.setFontSize(8.2);doc.setTextColor(11,29,58);
     doc.text('Grupo',20,sy+6);doc.text('Bono por lugar',64,sy+6);doc.text('Bono académico',112,sy+6);doc.text('TOTAL',170,sy+6);
     sy+=16;

     bonusGroups.forEach(x=>{
       doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(21,32,51);
       doc.text('Grupo '+clean(x.group_code),20,sy);
       doc.setFont('helvetica','normal');doc.text(x.position_bonus?('+'+x.position_bonus):'—',72,sy);
       doc.text(x.academic_bonus?('+'+x.academic_bonus):'—',124,sy);
       doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);doc.text('+'+x.total_bonus+' pts',170,sy);
       sy+=7;
       doc.setDrawColor(235,238,243);doc.line(18,sy-3,198,sy-3);
     });

     sy+=5;
     doc.setFillColor(251,247,236);doc.roundedRect(16,sy,184,18,3,3,'F');
     doc.setTextColor(11,29,58);doc.setFont('helvetica','bold');doc.setFontSize(9);
     doc.text('Estos son los únicos grupos que iniciarán el siguiente periodo con bono de arranque.',22,sy+7);
     doc.setFont('helvetica','normal');doc.setFontSize(8);
     doc.text('El total mostrado ya incluye la suma de todos los bonos que correspondan a cada grupo.',22,sy+13);

     doc.setDrawColor(220,226,236);doc.line(16,H-29,200,H-29);
     doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(11,29,58);
     doc.text('Administración del proyecto Mérito Gabino A. Palma',16,H-23);
     doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(21,32,51);
     doc.text('Jaime Armando Pérez Vázquez',16,H-18);
     doc.setFontSize(7);doc.setTextColor(102,112,133);
     doc.text('Concentrado automático de bonos de arranque del siguiente periodo.',16,H-11);

     doc.setPage(1);
     doc.setDrawColor(220,226,236);doc.line(16,H-29,200,H-29);
     doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(11,29,58);
     doc.text('Administración del proyecto Mérito Gabino A. Palma',16,H-23);
     doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(21,32,51);
     doc.text('Jaime Armando Pérez Vázquez',16,H-18);
     doc.setFontSize(7);doc.setTextColor(102,112,133);
     doc.text('Documento generado con base en el cierre oficial del periodo.',16,H-11);

     const name='Cierre_Merito_'+clean(label).replace(/\s+/g,'_')+'.pdf';
     doc.save(name);
     if(st)st.innerHTML='<span class="success">✓ Reporte final del cierre generado correctamente.</span>';
   }catch(e){
     if(st)st.textContent='No se pudo generar el reporte final: '+(e.message||e);
   }finally{
     if(btn)btn.disabled=false;
   }
 }
 function wire(){
   const b=$('#meritMonthlyBonusPdfBtn');if(b)b.addEventListener('click',generate);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire);else wire();
})();