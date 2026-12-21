(function(root){
'use strict';
const P=root.GB03,uuid=s=>'0000'+s+'-0000-1000-8000-00805f9b34fb',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const service=uuid('ae30'),advertised=uuid('af30'),writer=uuid('ae01'),notifier=uuid('ae02');
class Printer {
 constructor(onChange=()=>{}){this.onChange=onChange;this.device=null;this.tx=null;this.rx=null;this.active=false;this.busy=false;this.paused=false;this.cancelled=false;this.buffer=new Uint8Array();this.wait=null;this.stage='Sin conexión';this.received=this.received.bind(this);this.lost=this.lost.bind(this);}
 emit(message){this.stage=message;this.onChange(message,this.active)}
 lost(){this.cancelled=true;this.reset();this.emit('Impresora desconectada. Revisa el papel antes de reintentar.')}
 reset(){this.rx?.removeEventListener('characteristicvaluechanged',this.received);this.tx=null;this.rx=null;this.active=false;this.paused=false;this.buffer=new Uint8Array();if(this.wait){this.wait(null);this.wait=null;}}
 async connect(wide=false){
  if(this.busy||this.active)return;this.busy=true;this.cancelled=false;
  try{
   if(!navigator.bluetooth?.requestDevice)throw Error('Abre App Docente en Safari con la extensión beacio activada, o usa un navegador compatible con Web Bluetooth.');
   this.emit('Selecciona GB03');
   const options=wide?{acceptAllDevices:true,optionalServices:[service,advertised]}:{filters:[{namePrefix:'GB03'},{services:[advertised]}],optionalServices:[service,advertised]};
   const d=await navigator.bluetooth.requestDevice(options);
   if(!d||!/^GB03/i.test(d.name||''))throw Error('Selecciona únicamente la impresora GB03.');
   if(this.device)this.device.removeEventListener('gattserverdisconnected',this.lost);
   this.device=d;d.addEventListener('gattserverdisconnected',this.lost);
   this.emit('Conectando AE30');const g=await d.gatt.connect(),s=await g.getPrimaryService(service);
   this.tx=await s.getCharacteristic(writer);this.rx=await s.getCharacteristic(notifier);this.rx.addEventListener('characteristicvaluechanged',this.received);await this.rx.startNotifications();
   this.active=true;this.emit('GB03 conectada · AE30 / AE01 / AE02');
  }catch(e){this.disconnect();throw e}finally{this.busy=false;}
 }
 disconnect(){this.device?.removeEventListener('gattserverdisconnected',this.lost);try{this.device?.gatt.disconnect()}catch(_){}this.reset();this.device=null;this.emit('Sin conexión')}
 received(e){const v=e.target.value,b=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);this.buffer=Uint8Array.from([...this.buffer,...b]);const decoded=P.unpack(this.buffer);this.buffer=decoded.rest;
  for(const f of decoded.frames){if(!f.valid)continue;if(f.cmd===0xae&&f.payload.length)this.paused=f.payload[0]===16;if(f.cmd===0xa3&&f.direction===1&&f.payload.length&&this.wait){const fn=this.wait;this.wait=null;fn(f.payload[0]);}}
 }
 stop(){this.cancelled=true;}
 async send(cmd,data,delay=18){if(!this.tx||!this.active||this.cancelled)throw Error('Envío detenido');const packet=P.frame(cmd,data);
  for(let i=0;i<packet.length;i+=20){const start=Date.now();while(this.paused&&!this.cancelled&&Date.now()-start<5000)await sleep(50);
   if(this.paused||this.cancelled||!this.active)throw Error('Pausa persistente, cancelación o desconexión');
   const chunk=packet.slice(i,i+20),tx=this.tx;
   if(tx.properties?.writeWithoutResponse!==false&&typeof tx.writeValueWithoutResponse==='function')await tx.writeValueWithoutResponse(chunk);
   else if(tx.properties?.write!==false&&typeof tx.writeValueWithResponse==='function')await tx.writeValueWithResponse(chunk);
   else if(typeof tx.writeValue==='function')await tx.writeValue(chunk);else throw Error('Escritura AE01 incompatible');
   await sleep(delay);
  }
 }
 async status(){if(this.wait)throw Error('Consulta A3 ocupada');let timer;const promise=new Promise(r=>{this.wait=r;timer=setTimeout(()=>r(null),3500)});try{await this.send(0xa3,[0]);return await promise}finally{clearTimeout(timer);this.wait=null}}
 async ready(){const end=Date.now()+15000;do{const status=await this.status();if(status===0)return;if(status!==0x80)throw Error(status===null?'Sin respuesta A3':'Impresora no lista (A3 0x'+status.toString(16)+')');await sleep(350)}while(Date.now()<end);throw Error('Impresora ocupada demasiado tiempo')}
 async print(canvas,{density=16000,delay=18,onProgress=()=>{},onStart=()=>{}}={}){
  if(this.busy||!this.active)throw Object.assign(Error('Conecta primero la GB03'),{uncertain:false});this.busy=true;this.cancelled=false;let started=false,ever=false;
  try{
   const h=canvas.height,pix=canvas.getContext('2d').getImageData(0,0,384,h).data;
   await this.ready();if(this.cancelled)throw Error('Cancelado');
   onStart();ever=true;started=true;await this.send(0xa6,P.start,delay);await this.send(0xbd,[25],delay);if([12000,16000].includes(density))await this.send(0xaf,[density&255,density>>8],delay);await this.send(0xbe,[1],delay);
   for(let y=0;y<h;y++){await this.send(0xa2,P.row(pix,384,y),delay);if(y%24===0||y===h-1)onProgress(y+1,h);}
   await this.send(0xa6,P.stop,delay);started=false;await this.send(0xa1,[128,0],delay);
   return {sent:true,rows:h};
  }catch(e){if(started&&this.active){try{this.cancelled=false;await this.send(0xa6,P.stop);this.cancelled=true}catch(_){} }e.uncertain=ever;throw e;}finally{this.busy=false;}
 }
 async waitReady(){if(!this.active)throw Error('Impresora desconectada');this.cancelled=false;await this.ready();}
}
root.GB03Printer=Printer;if(typeof module!=='undefined')module.exports=Printer;
})(typeof window!=='undefined'?window:globalThis);
