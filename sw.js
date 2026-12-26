// Hält die App offline bereit. Airtable-Daten laufen nie über diesen Zwischenspeicher.
const C='app-5', D=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','schrift.woff2'];
self.addEventListener('install',(e)=>e.waitUntil(caches.open(C).then((c)=>c.addAll(D)).then(()=>self.skipWaiting())));
self.addEventListener('activate',(e)=>e.waitUntil(caches.keys().then((k)=>Promise.all(k.filter((x)=>x.startsWith('app-')&&x!==C).map((x)=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',(e)=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  if(new URL(e.request.url).pathname.endsWith('/version.json'))return;
  e.respondWith(fetch(e.request.url,{cache:'no-cache'}).then((a)=>{if(a.ok){const k=a.clone();e.waitUntil(caches.open(C).then((c)=>c.put(e.request,k)))}return a}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then((a)=>a||caches.match('index.html'))));
});
