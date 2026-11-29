(function(){
 const $=s=>document.querySelector(s);
 async function rpc(name,args={}){
   window.ProfeSupabase?.restore?.();
   if(!window.ProfeSupabase)throw new Error('No hay sesión administrativa');
   return window.ProfeSupabase.rpc(name,args);
 }
 function clean(v){return String(v??'').replace(/\s+/g,' ').trim()}
 function shortText(v,max=92){
   const s=clean(v);
   return s.length<=max?s:s.slice(0,max-1).trim()+'…';
 }
 function limitedLines(doc,text,width,maxLines){
   const lines=doc.splitTextToSize(clean(text),width);
   if(lines.length<=maxLines)return lines;
   const out=lines.slice(0,maxLines);
   out[maxLines-1]=String(out[maxLines-1]).replace(/[.…\s]+$/,'')+'…';
   return out;
 }
 function signed(n){n=Number(n||0);return (n>0?'+':'')+n}
 function sum(list){return (Array.isArray(list)?list:[]).reduce((a,x)=>a+Number(x.points||0),0)}
 function normalizedReason(reason){
   let r=clean(reason);
   if(r==='Descuento general de 15 puntos por situaciones recientes de indisciplina a nivel escolar'){
     return 'Ajuste general de convivencia escolar';
   }
   r=r
     .replace(/,?\s*de acuerdo con el reporte del profesor[^.]*\.?/gi,'')
     .replace(/,?\s*de acuerdo con el reporte de la profesora[^.]*\.?/gi,'')
     .replace(/,?\s*según el reporte del profesor[^.]*\.?/gi,'')
     .replace(/,?\s*según el reporte de la profesora[^.]*\.?/gi,'')
     .replace(/,?\s*reportado por el profesor[^.]*\.?/gi,'')
     .replace(/,?\s*reportado por la profesora[^.]*\.?/gi,'');
   return clean(r).replace(/[,.]\s*$/,'');
 }
 function compactReasons(list,limit=5){
   const a=(Array.isArray(list)?list:[]).map(x=>({...x,reason:normalizedReason(x.reason)}));
   if(a.length<=limit)return a;
   const keep=a.slice(0,limit);
   const rest=a.slice(limit);
   keep.push({reason:'Otros movimientos',points:sum(rest)});
   return keep;
 }
 function ordinalRank(n){
   n=Number(n||0);
   return n===1?'1.er lugar':n+'.º lugar';
 }
 function strengthsText(g){
   const pos=Array.isArray(g.positive_reasons)?g.positive_reasons:[];
   const strengths=pos.slice(0,3).map(x=>normalizedReason(x.reason)).filter(Boolean);
   if(strengths.length)return strengths.join(', ');
   return 'la participación y el esfuerzo sostenido del grupo';
 }
 function motivationalText(g){
   const rank=Number(g.rank||0);
   if(rank===1)return '¡Felicidades! Su constancia los llevó al primer lugar. Sigan cuidando lo que ya hacen bien y busquen superarse todavía más el próximo mes.';
   if(rank<=3)return 'Van por muy buen camino. Mantengan sus fortalezas, sigan participando y trabajen en los pequeños detalles que pueden llevarlos todavía más arriba.';
   if(Number(g.final_score||0)>=0)return 'El grupo tiene elementos positivos sobre los cuales seguir construyendo. Con constancia, organización y trabajo en equipo pueden subir posiciones el próximo mes.';
   return 'Hay mucho margen para crecer. Organícense, trabajen como equipo y tomen este resultado como un punto de partida para demostrar de lo que son capaces el próximo mes.';
 }
 function analysisText(g){
   const neg=(Array.isArray(g.negative_reasons)?g.negative_reasons:[])
     .filter(x=>clean(x.reason)!=='Descuento general de 15 puntos por situaciones recientes de indisciplina a nivel escolar')
     .map(x=>({...x,reason:normalizedReason(x.reason)}));
   const b=g.bitacora||{};
   const follow=Number(b.quality_adjustment||0)+Number(b.followup_extra||0);
   const loss=Number(b.loss_adjustment||0);
   const obs=Number(b.deduction||0);
   const issues=neg.slice(0,2).map(x=>shortText(x.reason,54)).filter(Boolean);
   if(obs<0)issues.push('observaciones de bitácora');
   if(follow<0)issues.push('seguimiento de bitácora');
   if(loss<0)issues.push('no entrega o extravío de bitácora');
   let t='El grupo cerró el periodo en '+ordinalRank(g.rank)+' con '+signed(g.final_score)+' puntos.';
   t+=' Entre sus fortalezas destacaron '+strengthsText(g)+'.';
   if(issues.length)t+=' El próximo mes pueden enfocarse especialmente en '+[...new Set(issues)].slice(0,3).join(', ')+'.';
   else t+=' El reto para el próximo mes será mantener la constancia y seguir participando con la misma actitud.';
   return t;
 }
 async function imageData(url){
   return new Promise((resolve,reject)=>{
     const img=new Image();img.crossOrigin='anonymous';
     img.onload=()=>{
       try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);resolve(c.toDataURL('image/png'))}catch(e){reject(e)}
     };
     img.onerror=reject;img.src=url+'?v=report1';
   });
 }
 function blockTitle(doc,title,y){
   doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(11,29,58);doc.text(title,16,y);
   doc.setDrawColor(201,164,73);doc.setLineWidth(.5);doc.line(16,y+2,200,y+2);
   return y+7;
 }
 function reasonList(doc,list,x,y,w,max=4){
   const rows=compactReasons(list,max);
   doc.setFontSize(7.8);
   if(!rows.length){doc.setFont('helvetica','normal');doc.setTextColor(102,112,133);doc.text('Sin movimientos registrados.',x,y);return y+4.5}
   rows.forEach(r=>{
     doc.setFont('helvetica','normal');doc.setTextColor(21,32,51);
     const txt=doc.splitTextToSize(clean(r.reason),w-25);
     doc.text(txt,x,y);
     doc.setFont('helvetica','bold');
     doc.text(signed(r.points),x+w,y,{align:'right'});
     const rowHeight=Math.max(1,txt.length)*3.25;
     y+=rowHeight+1.1;
   });
   return y;
 }
 function addPage(doc,g,label,logo){
   const W=215.9,H=279.4;
   doc.setFillColor(11,29,58);doc.rect(0,0,W,28,'F');
   if(logo){try{doc.addImage(logo,'PNG',14,5,18,18)}catch(_){}}
   doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);
   doc.text('MÉRITO GABINO A. PALMA',38,11);
   doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text('Reporte mensual de desempeño grupal',38,17);
   doc.text(label,38,22);

   doc.setTextColor(11,29,58);doc.setFont('helvetica','bold');doc.setFontSize(22);
   doc.text('Grupo '+g.group_code,16,42);
   doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(102,112,133);
   doc.text('Resumen para el jefe de grupo',16,48);

   doc.setFillColor(251,247,236);doc.roundedRect(16,54,184,27,3,3,'F');
   doc.setTextColor(139,107,32);doc.setFont('helvetica','bold');doc.setFontSize(9);
   doc.text('PUNTUACIÓN FINAL',24,63);doc.text('LUGAR OBTENIDO',114,63);
   doc.setTextColor(11,29,58);doc.setFontSize(18);
   doc.text(signed(g.final_score)+' pts',24,73);doc.text(ordinalRank(g.rank),114,73);

   let y=91;
   y=blockTitle(doc,'Así cerró tu grupo este mes',y);
   doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(21,32,51);
   const ana=doc.splitTextToSize(analysisText(g),184);doc.text(ana,16,y);y+=ana.length*3.8+3;
   doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);
   const mot=limitedLines(doc,motivationalText(g),184,3);doc.text(mot,16,y);y+=mot.length*3.8+4;

   y=blockTitle(doc,'Movimientos que sumaron puntos',y);
   y=reasonList(doc,g.positive_reasons,18,y,178,4)+2;

   y=blockTitle(doc,'Movimientos que restaron puntos',y);
   y=reasonList(doc,g.negative_reasons,18,y,178,4)+1.5;
   const generalConv=(Array.isArray(g.negative_reasons)?g.negative_reasons:[]).some(x=>clean(x.reason)==='Descuento general de 15 puntos por situaciones recientes de indisciplina a nivel escolar');
   if(generalConv){
     doc.setFillColor(247,248,250);doc.roundedRect(16,y,184,14,2,2,'F');
     doc.setFont('helvetica','bold');doc.setFontSize(8.3);doc.setTextColor(11,29,58);
     doc.text('Ajuste general del periodo',20,y+5);
     doc.setFont('helvetica','normal');doc.setFontSize(7.8);doc.setTextColor(21,32,51);
     const convivencia=limitedLines(doc,'Se aplicó un ajuste general de -15 puntos a todos los grupos por situaciones de convivencia escolar. No corresponde a una falta específica de este grupo.',174,2);
     doc.text(convivencia,20,y+9.5);
     y+=16;
   }else y+=1;

   const b=g.bitacora||{};
   const follow=Number(b.quality_adjustment||0)+Number(b.followup_extra||0);
   const loss=Number(b.loss_adjustment||0);
   const condition=Number(b.condition_adjustment||0);
   const bitTotal=Number(b.deduction||0)+follow+loss+condition;
   y=blockTitle(doc,'Bitácora del grupo',y);
   doc.setFontSize(8.8);doc.setTextColor(21,32,51);doc.setFont('helvetica','normal');
   const bitLines=[
     'Observaciones registradas: '+Number(b.observations||0),
     'Ajuste por número de observaciones: '+signed(b.deduction),
     'Seguimiento de la bitácora: '+signed(follow),
     'Condiciones y cuidado de la bitácora: '+signed(condition),
     'No entrega o extravío: '+signed(loss),
     'Resultado total de bitácora: '+signed(bitTotal)+' puntos'
   ];
   bitLines.forEach((t,i)=>{if(i===4)doc.setFont('helvetica','bold');doc.text(t,18,y);y+=3.9});

   y+=1.5;y=blockTitle(doc,'Recomendación para el próximo mes',y);
   doc.setFont('helvetica','normal');doc.setFontSize(8.4);doc.setTextColor(21,32,51);
   const recBase=clean(g.recommendation)||'Mantengan el buen trabajo en equipo y concéntrense en los aspectos que pueden ayudarles a seguir avanzando el próximo mes.';
   const rec=limitedLines(doc,recBase+' Confíen en el trabajo del grupo: con constancia y organización pueden mejorar su resultado.',184,2);
   doc.text(rec,16,y);
   y+=rec.length*3.5+3;

   doc.setDrawColor(220,226,236);doc.line(16,H-30,200,H-30);
   doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(11,29,58);
   doc.text('Administración del proyecto Mérito Gabino A. Palma',16,H-23);
   doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(21,32,51);
   doc.text('Jaime Armando Pérez Vázquez',16,H-18);
   doc.setFontSize(7.2);doc.setTextColor(102,112,133);
   doc.text('Este reporte resume los registros del periodo y busca orientar al grupo para seguir mejorando.',16,H-11);
 }

 const NEW_MODE_ACTIONS=[
  {title:'Limpieza',positive:[
   ['Salón limpio.',5],['Mobiliario limpio.',5],['Dejan limpio el salón al finalizar la clase.',5],['Cumplen con la limpieza asignada.',5],['Iniciativa propia para limpiar.',10],['Limpieza voluntaria de espacios comunes.',15]
  ],negative:[
   ['Salón sucio.',-5],['Mobiliario sucio.',-5],['Dejan basura al finalizar la clase.',-5],['Incumplen con la limpieza asignada.',-10],['No limpian pese a las indicaciones.',-10],['Ensucian intencionalmente espacios escolares.',-15]
  ]},
  {title:'Uniforme',positive:[
   ['Uniforme completo.',5],['Uniforme correspondiente al día.',5],['Calzado reglamentario.',5],['Uso adecuado del uniforme.',5],['Cumplimiento del uniforme en eventos.',5],['Cumplimiento grupal durante toda la semana.',10]
  ],negative:[
   ['Uniforme incompleto.',-5],['Uniforme incorrecto.',-5],['Calzado no reglamentario.',-5],['Uso inadecuado del uniforme.',-5],['Incumplimiento del uniforme en eventos.',-5],['Incumplimiento grupal reiterado del uniforme.',-10]
  ]},
  {title:'Puntualidad',positive:[
   ['Formación puntual al inicio de clases.',5],['Formación puntual después del receso.',5],['Inicio puntual de clase.',5],['Puntualidad en eventos escolares.',5],['Formación inicial por iniciativa propia.',10],['Formación después del receso por iniciativa propia.',10]
  ],negative:[
   ['Retraso en la formación inicial.',-5],['Retraso en la formación después del receso.',-5],['Retraso grupal a clase.',-5],['Retraso grupal en eventos.',-5],['No se forman al inicio pese a las indicaciones.',-10],['No se forman después del receso pese a las indicaciones.',-10]
  ]},
  {title:'Convivencia',positive:[
   ['Trato respetuoso entre compañeros.',5],['Respeto hacia el personal escolar.',5],['Integración de todos los compañeros.',5],['Colaboración y apoyo entre compañeros.',5],['Resolución pacífica de conflictos.',10],['Acción ejemplar de solidaridad e inclusión.',15]
  ],negative:[
   ['Burlas o expresiones ofensivas colectivas.',-10],['Faltas de respeto hacia el personal escolar.',-10],['Exclusión intencional de compañeros.',-10],['Juegos bruscos de carácter colectivo.',-5],['Conflictos colectivos que afectan la convivencia.',-10],['Agresiones colectivas comprobadas.',-15]
  ]},
  {title:'Responsabilidad',positive:[
   ['Materiales de trabajo completos.',5],['Cumplimiento de actividades asignadas.',5],['Buen trabajo durante la clase.',5],['Cuidado del mobiliario escolar.',5],['Cumplimiento de actividades durante suplencias.',10],['Cumplimiento destacado de responsabilidades grupales.',10]
  ],negative:[
   ['Falta generalizada de materiales.',-5],['Incumplimiento generalizado de actividades.',-5],['Falta generalizada de trabajo.',-5],['Daño intencional colectivo al mobiliario.',-15],['Incumplimiento durante suplencias.',-10],['Incumplimiento de compromisos grupales.',-10]
  ]},
  {title:'Actitud',positive:[
   ['Buen comportamiento en clase.',5],['Atienden las indicaciones.',5],['Formación ordenada al inicio de clases.',5],['Formación ordenada después del receso.',5],['Buena disposición para trabajar.',5],['Comportamiento ejemplar sin supervisión constante.',10]
  ],negative:[
   ['Interrupciones constantes en clase.',-5],['Ignoran reiteradamente las indicaciones.',-10],['Desorden durante la formación inicial.',-5],['Desorden durante la formación después del receso.',-5],['Negativa grupal a trabajar.',-10],['Uso generalizado del celular sin autorización.',-10]
  ]},
  {title:'Participación institucional',positive:[
   ['Participación en ceremonias cívicas.',5],['Participación en actividades institucionales.',5],['Participación en actividades deportivas o culturales.',5],['Apoyo en la organización de eventos.',10],['Participación destacada en concursos.',10],['Representación destacada de la institución.',15]
  ],negative:[
   ['Indisciplina durante ceremonias cívicas.',-5],['Incumplimiento injustificado de actividades institucionales.',-5],['Abandono colectivo de actividades sin autorización.',-10],['Incumplimiento de compromisos en eventos.',-10],['Interrupción intencional de eventos.',-10],['Conducta colectiva que impide el desarrollo de un evento.',-15]
  ]}
 ];

 function addGuideHeader(doc,g,logo,subtitle){
   const W=215.9;
   doc.setFillColor(11,29,58);doc.rect(0,0,W,27,'F');
   if(logo){try{doc.addImage(logo,'PNG',14,4,18,18)}catch(_){}}
   doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(13);
   doc.text('NUEVA MODALIDAD · MÉRITO GABINO A. PALMA',38,10);
   doc.setFont('helvetica','normal');doc.setFontSize(8);
   doc.text('Guía para el Grupo '+clean(g.group_code)+' · '+subtitle,38,16);
   doc.text('RECONOCEMOS LO QUE NOS HACE GRANDES',38,21);
 }

 function addNewModePage(doc,g,label,logo){
   const W=215.9,H=279.4;

   // FRENTE: explicación general de la nueva modalidad.
   doc.addPage('letter','portrait');
   addGuideHeader(doc,g,logo,'Aplicación desde diciembre–enero · Frente');
   let y=35;

   const section=(n,title)=>{
     doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(139,107,32);
     doc.text(n+'. '+title,14,y);y+=5;
   };
   const paragraph=(text,size=7.2,gap=4)=>{
     doc.setFont('helvetica','normal');doc.setFontSize(size);doc.setTextColor(21,32,51);
     const lines=doc.splitTextToSize(text,188);
     doc.text(lines,14,y);y+=lines.length*(size*.43)+gap;
   };

   section(1,'¿Qué cambia?');
   paragraph(
     'A partir de diciembre–enero, el Grupo '+clean(g.group_code)+' competirá únicamente contra los demás grupos de su mismo grado. Habrá tres ganadores del Mérito del mes: uno de 1.º, uno de 2.º y uno de 3.º. La nueva modalidad busca reconocer con mayor claridad el cumplimiento, la organización, la responsabilidad, la convivencia y el buen desempeño del grupo.'
   );

   section(2,'¿Cómo se asignarán los puntos?');
   paragraph(
     'Cada conducta de la nueva modalidad ya tiene un valor definido. Las acciones positivas pueden sumar +5, +10 o +15 puntos. Las acciones negativas pueden restar -5, -10 o -15 puntos. El valor depende de la conducta observada y de su importancia dentro de la categoría correspondiente.'
   );

   doc.setFillColor(247,248,250);doc.roundedRect(14,y,188,29,2,2,'F');
   doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(11,29,58);
   doc.text('Dos conteos al mismo tiempo',18,y+6);
   doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(21,32,51);
   const a=doc.splitTextToSize('Puntaje general: cada conducta suma o resta +5, +10, +15, -5, -10 o -15 puntos al resultado mensual.',176);
   doc.text(a,18,y+11);
   const bY=y+11+a.length*3.05+1;
   const b=doc.splitTextToSize('Marcador de categoría: cada registro positivo suma +1 y cada registro negativo resta -1 en la categoría correspondiente.',176);
   doc.text(b,18,bY);
   doc.setFont('helvetica','bold');doc.setTextColor(139,107,32);
   doc.text('Ejemplo: +10 en Limpieza = +10 puntos generales y +1 en Limpieza.',18,y+25);
   y+=34;

   section(3,'Banderines automáticos');
   paragraph(
     'Los siete banderines institucionales se asignarán automáticamente desde diciembre–enero. No habrá votación. Para decidir cada banderín se revisará, en este orden: puntuación neta de la categoría; menor cantidad de puntos descontados; constancia de los reconocimientos; participación de diferentes docentes; y suficiencia y validez de los registros. Ningún grupo podrá obtener más de un banderín durante el mismo periodo.',
     7.0,4
   );

   section(4,'Puntuaciones independientes de otras áreas');
   paragraph(
     'Además de los puntos registrados durante las clases, otras áreas de la escuela podrán otorgar o descontar puntos con base en sus propios registros. Estas puntuaciones son independientes de las siete categorías y se incorporarán al final del mes para formar parte del resultado oficial.',
     7.0,3
   );

   const areaRows=[
     ['Trabajo Social','Podrá reconocer al grupo con menor número de inasistencias y retardos, y aplicar descuentos de acuerdo con sus registros de asistencia y puntualidad.'],
     ['Dirección','Podrá otorgar puntos por buen desempeño general y descontar cuando existan situaciones o incumplimientos que lo ameriten.'],
     ['Orientación','Podrá reconocer a los grupos sin reportes o incidencias y aplicar descuentos cuando se acumulen reportes o incidencias registradas.'],
     ['Prefectura','Podrá sumar puntos por formación correcta y cumplimiento de indicaciones, y descontar cuando el grupo no se forme o no atienda las indicaciones.']
   ];
   areaRows.forEach(([name,desc])=>{
     doc.setFont('helvetica','bold');doc.setFontSize(7);doc.setTextColor(11,29,58);
     doc.text(name,16,y);
     doc.setFont('helvetica','normal');doc.setTextColor(21,32,51);
     const lines=doc.splitTextToSize(desc,151);
     doc.text(lines,47,y);
     y+=Math.max(1,lines.length)*3.05+2.2;
   });

   doc.setFillColor(251,247,236);doc.roundedRect(14,y,188,12,2,2,'F');
   doc.setFont('helvetica','bold');doc.setFontSize(7);doc.setTextColor(139,107,32);
   const endMonth=doc.splitTextToSize('Estas puntuaciones se incorporan al final del mes y pueden modificar el resultado final del periodo.',178);
   doc.text(endMonth,19,y+5);y+=17;

   section(5,'Bonos de arranque');
   paragraph(
     'Los tres mejores grupos de cada grado reciben +10, +7 y +5 puntos para iniciar el siguiente periodo. En cierres trimestrales también se reconocen los resultados académicos: +20 al mejor promedio de cada grado; +10 a todo grupo con promedio general de 8.5 o más; y +10 adicionales si alcanza 9.0 o más. Todos estos bonos son acumulables.',
     6.9,2
   );

   doc.setDrawColor(220,226,236);doc.line(14,H-18,202,H-18);
   doc.setFont('helvetica','bold');doc.setFontSize(6.6);doc.setTextColor(11,29,58);
   doc.text('Objetivo: reconocer lo que el grupo hace bien y dar oportunidades reales de mejorar durante todo el periodo.',14,H-12);

   // REVERSO: las siete categorías y todas sus conductas.
   doc.addPage('letter','portrait');
   addGuideHeader(doc,g,logo,'Aplicación desde diciembre–enero · Reverso');
   y=35;
   doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(139,107,32);
   doc.text('Las 7 categorías y sus puntuaciones',14,y);y+=5;
   doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(21,32,51);
   const catIntro=doc.splitTextToSize(
     'Estas son las conductas que pueden sumar o restar puntos al grupo. Cada registro también modifica en +1 o -1 el marcador de la categoría correspondiente.',
     188
   );
   doc.text(catIntro,14,y);y+=catIntro.length*3.05+5;

   const colX=[14,109],colW=90;
   let colY=[y,y];
   NEW_MODE_ACTIONS.forEach((cat,idx)=>{
     const col=idx<4?0:1;
     const x=colX[col];let cy=colY[col];
     doc.setFillColor(251,247,236);doc.roundedRect(x,cy,colW,6.2,1.5,1.5,'F');
     doc.setFont('helvetica','bold');doc.setFontSize(7.4);doc.setTextColor(11,29,58);
     doc.text(cat.title,x+2.5,cy+4.1);cy+=8.2;

     doc.setFont('helvetica','bold');doc.setFontSize(5.8);doc.setTextColor(25,92,65);
     doc.text('SUMA PUNTOS',x+2,cy);cy+=3;
     doc.setFont('helvetica','normal');doc.setFontSize(5.65);
     cat.positive.forEach(item=>{
       doc.setTextColor(25,92,65);
       const lines=doc.splitTextToSize('+'+item[1]+'  '+item[0],colW-4);
       doc.text(lines,x+2,cy);cy+=lines.length*2.45+.5;
     });

     cy+=1;
     doc.setFont('helvetica','bold');doc.setFontSize(5.8);doc.setTextColor(135,42,42);
     doc.text('RESTA PUNTOS',x+2,cy);cy+=3;
     doc.setFont('helvetica','normal');doc.setFontSize(5.65);
     cat.negative.forEach(item=>{
       doc.setTextColor(135,42,42);
       const lines=doc.splitTextToSize(String(item[1])+'  '+item[0],colW-4);
       doc.text(lines,x+2,cy);cy+=lines.length*2.45+.5;
     });
     colY[col]=cy+4;
   });

   const footY=Math.min(H-17,Math.max(colY[0],colY[1])+2);
   doc.setDrawColor(220,226,236);doc.line(14,H-18,202,H-18);
   doc.setFont('helvetica','bold');doc.setFontSize(6.5);doc.setTextColor(11,29,58);
   doc.text('Recuerda: cumplir sí tendrá beneficios. El buen desempeño sí será reconocido.',14,H-12);
 }
 async function generate(){
   const btn=$('#meritMonthlyGroupPdfBtn'),st=$('#meritMonthlyStatus'),sel=$('#meritMonthlyPeriod');
   if(!sel?.value)return;
   if(!window.jspdf?.jsPDF){if(st)st.textContent='No se pudo cargar el generador de PDF.';return}
   if(btn)btn.disabled=true;if(st)st.textContent='Generando reportes por grupo…';
   try{
     const data=await rpc('teacher_merit_monthly_group_report_data',{p_period_id:sel.value});
     if(!Array.isArray(data)||!data.length)throw new Error('No hay datos del periodo.');
     const {jsPDF}=window.jspdf;
     const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'letter'});
     let logo=null;try{logo=await imageData('./icon-192.png')}catch(_){}
     const label=(sel.options[sel.selectedIndex]?.textContent||'Periodo').split(' · ')[0];
     data.forEach((g,i)=>{
       if(i)doc.addPage('letter','portrait');
       addPage(doc,g,label,logo);
       addNewModePage(doc,g,label,logo);
     });
     const name='Reporte_Merito_'+label.replace(/\s+/g,'_').replace(/[^\wáéíóúÁÉÍÓÚñÑ-]/g,'')+'.pdf';
     doc.save(name);
     if(st)st.innerHTML='<span class="success">✓ Reporte generado: una página por grupo.</span>';
   }catch(e){if(st)st.textContent='No se pudo generar el reporte: '+(e.message||e)}
   finally{if(btn)btn.disabled=false}
 }
 function wire(){
   const b=$('#meritMonthlyGroupPdfBtn');if(b)b.addEventListener('click',generate);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire);else wire();
})();