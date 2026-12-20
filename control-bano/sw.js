const CACHE='jaime-bath-terminal-v4';const FILES=['./','./index.html','./terminal.js','./manifest.webmanifest','./logo-jaime-512.png','./qr-install.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('jaime-bath-terminal-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{let r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(new URL('./',location.href).pathname))return;e.respondWith((async()=>{const c=await caches.open(CACHE);const cached=await c.match(r)|| (r.mode==='navigate'&&(u.pathname===new URL('./',location.href).pathname||u.pathname===new URL('./index.html',location.href).pathname)?await c.match('./'):null);return cached||fetch(r)})())});
