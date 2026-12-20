const VERSION='3.2.0';
const CACHE='dokkanos-v'+VERSION;
const CORE=['./tactics-model.js','./tactics.js','./dashboard.css','./dashboard-model.js','./dashboard.js','./burst-model.js','./burst.js','./release.js','./release.json','./my-collection-model.js','./my-collection.js','./my-collection.css','./battle-dashboard.css','./team-locker.css','./team-locker.js','./fight-flow.js','./fight-flow.css','./f2p-model.js','./f2p.js','./f2p.css','./event-calendar.js','./event-images.js','./event-images.css','./resource-loader.js','./collection-tools-model.js','./collection-tools.js','./collection-tools.css','./mobile-comfort.js','./mobile-comfort.css','./capsule-preview.js','./capsule-preview.css','./visual.css','./workbench-model.js','./workbench.js','./workbench.css','./team-planner-model.js','./team-planner.js','./team-planner.css','./frontier.css','./frontier.js','./frontier-model.js','./frontier-worker.js','./frontier-data.json','./battlefield.css','./battlefield.js','./battlefield-model.js','./battlefield-worker.js','./battlefield-data.json','./','./index.html','./style.css','./interface.css','./interface.js','./experience.js','./teams-ui.js','./teams-ui.css','./verify-search.js','./verify-search.css','./verify-batch.js','./verify-batch.css','./tournament-model.js','./tournaments.js','./companion-model.js','./companion.js','./progress-model.js','./progression.js','./sync.js','./data-download.js','./data-download.json','./game-items.json','./progress-data.json','./copilot-model.js','./copilot.js','./copilot-worker.js','./visual-index.json','./events-preview.json','./app.js','./team-engine.js','./team-search.js','./teams.js','./team-battle-model.js','./team-battles.js','./event-model.js','./mission-migration.js','./events.js','./team-worker.js','./recent-cards.json','./catalog-model.js','./catalogue.js','./sa-farm.js','./sa-farm.json','./catalogue-report.json','./data.json','./collection.json','./overlap-map.json','./overlap-conflicts.json','./catalog.json','./manifest.webmanifest','./assets/icon-dokkan-180.png','./assets/icon-dokkan-192.png','./assets/icon-dokkan-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('message',e=>{
 if(e.data?.type==='APPLY_UPDATE')e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dokkanos-v')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const bulk=/\.(?:json|webp|png|jpg|jpeg)$/.test(url.pathname)&&!url.pathname.includes('/assets/icon-');if(bulk&&!['reload','no-store'].includes(e.request.cache)){const hit=await cache.match(e.request)||await cache.match(e.request,{ignoreSearch:true});if(hit)return hit;}
  try{const res=await fetch(e.request);if(res.ok)try{await cache.put(e.request,res.clone())}catch(cacheError){}return res}
  catch(error){
   const hit=await cache.match(e.request)||await cache.match(e.request,{ignoreSearch:true});
   if(hit)return hit;
   if(e.request.mode==='navigate')return await cache.match('./index.html')||Response.error();
   return Response.error();
  }
 })());
});
