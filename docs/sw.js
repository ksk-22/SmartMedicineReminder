// GitHub Pages only. Never cache authenticated pages, API requests, photos or exports.
const prefix='smartmeds-shell-'+self.registration.scope+'-';
const cacheName=prefix+'v3';
const shell=['./','index.html','manifest.webmanifest','mark.svg','icon-192.png','icon-512.png',
  'DMSans_400Regular.ttf','DMSans_700Bold.ttf','style.css','insights.css','mobile.css',
  'app.js','account.js','features.js','insights.js','weekly.js','assistant.js','family.js','mobile.js'];
const urls=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(shell.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!urls.has(request.url.split("#")[0]))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try{
      const result=await fetch(request);
      if(result.ok && !result.redirected)await cache.put(request,result.clone());
      if(result.status<500)return result;
    }catch{}
    return await cache.match(request)||Response.error();
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window'});
    const target=tabs.find(tab=>tab.url.startsWith(self.registration.scope));
    if(target)return target.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
