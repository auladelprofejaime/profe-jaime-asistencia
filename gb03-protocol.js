(function(root){
  function crc8(data){let crc=0;for(let n of data){crc^=n;for(let i=0;i<8;i++)crc=(crc&128)?((crc<<1)^7)&255:(crc<<1)&255;}return crc;}
  function frame(cmd,data){return Uint8Array.from([0x51,0x78,cmd,0,data.length&255,data.length>>8,...data,crc8(data),0xff]);}
  function hex(b){return Array.from(b,x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ');}
  function unpack(buf){let out=[];let pos=0;while(pos+7<buf.length){if(buf[pos]!==0x51||buf[pos+1]!==0x78){pos++;continue;}let len=buf[pos+4]+256*buf[pos+5];if(len>512){pos++;continue;}let end=pos+8+len;if(end>buf.length)break;let payload=buf.slice(pos+6,pos+6+len);out.push({cmd:buf[pos+2],direction:buf[pos+3],payload,valid:buf[end-1]===255&&crc8(payload)===buf[end-2]});pos=end;}return {frames:out,rest:buf.slice(pos)};}
  function row(pixels,width,y){let data=new Uint8Array(width/8);for(let x=0;x<width;x++){let i=(y*width+x)*4;let lum=.299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2];if(pixels[i+3]>127&&lum<128)data[x>>3]|=1<<(x&7);}return data;}
  const start=[0xaa,0x55,0x17,0x38,0x44,0x5f,0x5f,0x5f,0x44,0x38,0x2c],stop=[0xaa,0x55,0x17,0,0,0,0,0,0,0,0x17];
  root.GB03={crc8,frame,hex,unpack,row,start,stop};if(typeof module!=='undefined')module.exports=root.GB03;
})(typeof window!=='undefined'?window:globalThis);
