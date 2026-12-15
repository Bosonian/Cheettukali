// The Vite build substitutes one cache version and the entry assets.
const version = 'turup-pwa-__VERSION__';
const shell = ['/', '/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png', /* ENTRY */];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(shell)));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('turup-pwa-') && k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request = event.request;
  const url = new URL(request.url);
  if(request.method!=='GET'||url.origin!==location.origin)return;
  if(request.mode==='navigate' && ['/','/index.html','/daily','/daily/','/learn/28','/learn/28/'].includes(url.pathname)){
    event.respondWith(fetch(request).catch(()=>caches.match('/')));
  } else if(url.pathname.startsWith('/assets/')||url.pathname.startsWith('/icons/')||url.pathname.startsWith('/fonts/')){
    event.respondWith((async()=>{
      const cache=await caches.open(version);
      const hit=await cache.match(request);
      if(hit)return hit;
      const response=await fetch(request);
      if(response.ok)await cache.put(request,response.clone()).catch(()=>{});
      return response;
    })());
  }
});
