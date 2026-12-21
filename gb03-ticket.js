(function(root){
'use strict';
const width=384,margin=16,max=352;
const fonts={title:'bold 27px Arial, sans-serif',group:'bold 21px Arial, sans-serif',type:'bold 36px Arial, sans-serif',body:'600 22px Arial, sans-serif',teacher:'bold 22px Arial, sans-serif',signature:'bold 20px Arial, sans-serif'};
let logoPromise;
function logo(){if(!logoPromise)logoPromise=new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>img.naturalWidth&&img.naturalHeight?resolve(img):reject(Error('Logotipo inválido'));img.onerror=()=>reject(Error('No se pudo cargar el logotipo'));img.src=new URL('gb03-logo.png?v=1',document.baseURI).href;}).catch(e=>{logoPromise=null;throw e});return logoPromise}
function wrap(ctx,text,font=fonts.body){ctx.font=font;const lines=[];for(const paragraph of String(text??'').replace(/\r\n/g,'\n').split('\n')){let line='';for(const word of paragraph.trim().split(/\s+/u)){if(!word)continue;let test=line?line+' '+word:word;if(ctx.measureText(test).width<=max){line=test;continue}if(line){lines.push(line);line=''}let piece='';for(const ch of Array.from(word)){if(piece&&ctx.measureText(piece+ch).width>max){lines.push(piece);piece=ch}else piece+=ch}line=piece;}lines.push(line);}return lines}
function label(ctx,s,y,font,align='center'){ctx.font=font;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillStyle='black';ctx.strokeStyle='black';ctx.lineWidth=.6;ctx.lineJoin='round';ctx.fillText(s,align==='center'?192:margin,y);ctx.strokeText(s,align==='center'?192:margin,y)}
async function render(notice,{short=false}={}){
 const canvas=document.createElement('canvas');canvas.width=width;const ctx=canvas.getContext('2d');
 if(short){canvas.height=60;ctx.fillStyle='white';ctx.fillRect(0,0,width,60);label(ctx,'PROFE JAIME',5,'bold 44px Arial, sans-serif');return mono(canvas)}
 const image=await logo(),lh=Math.round(288*image.naturalHeight/image.naturalWidth),date=String(notice.incident_date).split('-').reverse().join('/');
 const blocks=[wrap(ctx,'Fecha: '+date),wrap(ctx,'Alumno: '+notice.name),wrap(ctx,notice.detail),wrap(ctx,'Solicito su apoyo para dialogar sobre lo ocurrido.')];
 const height=lh+12+120+blocks.reduce((acc,l)=>acc+l.length*27,0)+9+7+4+61+34;
 if(height>16000)throw Error('Aviso demasiado largo para el lienzo; no se imprimió.');
 canvas.height=height;ctx.fillStyle='white';ctx.fillRect(0,0,width,height);ctx.drawImage(image,48,4,288,lh);
 const offset=lh+12;label(ctx,'AVISO A PADRES',offset,fonts.title);label(ctx,'Grupo: '+(notice.group_name==='3A'?'3.º A':notice.group_name),offset+33,fonts.group);label(ctx,notice.kind==='anotacion'?'ANOTACIÓN':'OBSERVACIÓN',offset+62,fonts.type);ctx.fillRect(margin,offset+108,max,2);
 let y=offset+120;for(let i=0;i<blocks.length;i++){if(i===2)y+=9;if(i===3)y+=7;for(const line of blocks[i]){label(ctx,line,y,fonts.body,'left');y+=27;}}
 y+=4;label(ctx,'Prof. Jaime Pérez',y,fonts.teacher);y+=61;ctx.fillRect(margin,y,max,2);label(ctx,'Firma del padre o tutor',y+7,fonts.signature);
 return mono(canvas)
}
function mono(canvas){const c=canvas.getContext('2d'),img=c.getImageData(0,0,width,canvas.height),d=img.data;for(let i=0;i<d.length;i+=4){const b=d[i+3]>127&&.299*d[i]+.587*d[i+1]+.114*d[i+2]<128?0:255;d[i]=d[i+1]=d[i+2]=b;d[i+3]=255}c.putImageData(img,0,0);return canvas}
root.GB03Ticket={render,wrap,logo};if(typeof module!=='undefined')module.exports=root.GB03Ticket;
})(typeof window!=='undefined'?window:globalThis);
