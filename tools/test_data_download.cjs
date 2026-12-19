const fs=require('fs'),assert=require('assert'),vm=require('vm'),C=require('../catalog-model.js'),E=require('../event-model.js'),T=require('../team-engine.js');
const read=p=>JSON.parse(fs.readFileSync(p)),d=read('data-download.json'),events=read('events.json'),recent=read('recent-cards.json'),boss=read('boss-profiles.json');
assert.equal(d.region,'GLOBAL');assert.equal(d.id,'global-2026-12-19');const boo=read('card-meta.json').cards['1026431'];assert(boo.name&&boo.rarity==='LR');assert.equal(boo.upcomingAwakenings.length,0);assert(C.variants(boo).some(v=>v.kind==='zlr'));assert.equal(C.selectKit(boo,'zlr')._kitVersion,'zlr');assert(C.selectKit(boo,'zlr').passive.includes('Garde activée'));assert(C.selectKit(boo,'zlr').ultraSuperAttack.description.includes('5 %'));assert(d.awakening.available);assert(d.catalogue.cards===read('catalog.json').cards.length);
const planned=read('docs/data-download-2026-10-02.json').awakening,fixture={...boo,zAwakenings:[],upcomingAwakenings:[planned]};assert.equal(C.variants(fixture).length,0);assert.equal(C.selectKit(fixture,'zlr')._kitVersion,'base');
const babidi=events.events.find(e=>e.id==='quest-1777'),red=events.events.find(e=>e.id==='quest-1782'),coord=events.events.find(e=>e.id==='quest-1723');assert.equal(babidi.missions.length,4);assert.equal(red.missions.length,8);assert.equal(E.stones(babidi,{},false),20);assert.equal(E.stones(red,{},false),40);assert.equal(E.status(red,Date.parse('2026-10-02T12:00:00Z')),'upcoming');assert(coord.stages.some(s=>s.number===11));const quota=red.missions.find(m=>m.stageNumber===2&&m.requirements.length);assert.equal(quota.requirements[0].count,4);assert.equal(quota.requirements[0].includeFriend,false);
const cards=Array.from({length:6},(_,i)=>({id:String(i),categories:i<4?['Explosion de colère']:[]}));assert(T.constraints(cards,quota).ok);cards[3].categories=[];assert(!T.constraints(cards,quota).ok);
const patch=read('docs/data-download-2026-10-02.json');for(const e of patch.events)for(const s of e.stages||[])assert(s.number!==null);for(const url of Object.keys(patch.bossProfiles))assert.equal(boss.profiles[url].status,'verified');assert.equal(d.supportItems[0].id,'1910');assert(d.supportItems[0].description.includes('non cumulatif'));const burst=events.events.find(e=>e.id==='burst-503-2026-10-05');assert(!burst.end);assert.equal(burst.teamMode,'special');assert.equal(burst.missions.length,0);
const objects=read('game-items.json');assert(objects.items.length>3000);assert.equal(new Set(objects.items.map(i=>i.key)).size,objects.items.length);assert.equal(objects.items.find(i=>i.key==='SupportItem:1910').description,d.supportItems[0].description);
let ctx={window:{},document:{addEventListener(){}},fetch:()=>new Promise(()=>{}),Date};vm.runInNewContext(fs.readFileSync('data-download.js','utf8'),ctx);const html=ctx.window.DokkanDownload.preview(fixture);assert(html.includes('05/10/2026'));assert(html.includes('après vérification'));assert(!html.includes('data-card-use-kit'));assert(ctx.window.DokkanDownload.preview({})==='');assert(ctx.window.DokkanDownload.preview(boo)==='');assert(d.supportItems[0].availability.includes('30 exemplaires'));assert(d.supportItems[0].conversionAt);assert(!d.announced.some(a=>a.source.endsWith('/107308')));
console.log('GLOBAL download: dated availability, released EZA selection and historical preview isolation, source boss profiles, rewards and four-card mission quota: OK');

const calendar = require('../event-calendar.js');
const published = E.linkMissions(calendar.apply(events.events, events.verifiedAt));
const lineage = published.find(event => event.id === 'quest-1785');
const ex = lineage.missions.filter(mission => mission.origin?.eventId === 'mission-10438');
assert.equal(ex.length, 5);
const rainbow = ['AGI', 'TEC', 'INT', 'PUI', 'END', 'TEC'].map(type => ({ type, class: 'Super' }));
for (const requiredClass of ['Super', 'Extrême']) {
  const mission = ex.find(m => m.requirements[0]?.requiredClass === requiredClass);
  assert(mission);
  assert.equal(T.constraints(rainbow, mission).ok, requiredClass === 'Super');
  const mixed = rainbow.map(card => ({ ...card, class: requiredClass }));
  assert(T.constraints(mixed, mission).ok);
  mixed[0].class = requiredClass === 'Super' ? 'Extrême' : 'Super';
  assert(!T.constraints(mixed, mission, { type: 'AGI', class: requiredClass }).ok);
}
const afterEX = Date.parse('2026-12-29T09:00:00+01:00');
assert(ex.every(m => !E.missionAvailable(m, afterEX)));
assert.equal(E.status(lineage, afterEX), 'permanent');
const battlefield = published.find(e => e.id === 'event-rmbattle-114');
assert.equal(battlefield.missions.length, 9);
assert.equal(E.stones(battlefield, {}, false, Date.parse('2026-12-19T12:00:00Z')), 15);
assert(!published.find(e => e.id === 'quest-1525').missions.some(m => m.origin?.eventId === 'mission-4053'));
console.log('December GLOBAL missions, class and type quotas, Burst isolation and deadlines OK');
