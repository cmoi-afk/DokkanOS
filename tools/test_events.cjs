const assert=require('node:assert/strict'),fs=require('node:fs'),M=require('../event-model.js'),E=require('../team-engine.js');
const e={id:'test',name:'Combat testé',kind:'Défi',permanent:true,stages:[{id:'4',name:'Niveau 4',disableDodge:true,requirements:[{kind:'category',value:'Saga de Boo',count:3,includeFriend:false}]}],missions:[{id:'one',title:'Mission Boo',requirements:[{kind:'category',value:'Saga de Boo',count:6,includeFriend:false}],manualCheck:true,rewards:[{name:'Pierre Dragon',kind:'stones',amount:5}]},{id:'two',title:'Autre catégorie',requirements:[{kind:'category',value:'Dernier atout',count:3,includeFriend:false}],rewards:[]}]};
assert.equal(M.status(e), 'permanent');assert.equal(M.status({...e,end:'2020-01-01'}),'closed');assert.equal(M.status({...e,start:'2030-01-01'}),'upcoming');
const merged=M.combine(e,'4',['one','two']);assert.equal(merged.requirements.length,2);assert.equal(merged.requirements[0].count,6);assert(merged.disableDodge);assert(merged.manualCheck);
assert.equal(M.stones(e,{one:{done:true,claimed:false}}),5);assert.equal(M.stones(e,{one:{done:true,claimed:true}}),0);assert.deepEqual(M.progress(e,{one:{done:true,claimed:true}}),{total:2,completed:1,claimed:1,percent:50});
assert.equal(M.filter([e,{...e,id:'hidden',hidden:true}],{query:'boo',status:'available',favorites:[]},{},Date.now()).length,1);
const cards=Array.from({length:6},(_,i)=>({id:String(i),categories:['Saga de Boo',...(i<3?['Dernier atout']:[])]}));assert(E.constraints(cards,merged).ok);assert(!E.constraints(cards.slice(0,5),merged).ok);
const data=JSON.parse(fs.readFileSync('events.json'));for(const event of data.events){assert(Array.isArray(event.missions));for(const stage of event.stages||[]){assert(stage.id);assert(Array.isArray(stage.requirements));for(const r of stage.rewards||[])assert(r.amount>0);}}
console.log('Event status, multi-mission constraints, stage dodge rule, unclaimed rewards, explicit progress, search and schema: OK');

const calendar=require('../event-calendar.js');
const campaign=calendar.apply([{id:'quest-1524',permanent:true,missions:[],stages:[]}],'2026-10-30');
const burst=campaign.find(e=>e.id==='burst-quest-1524');
const open=Date.parse(burst.start),close=Date.parse(burst.end);
assert.equal(M.status(burst,open-1),'upcoming');
assert.equal(M.status(burst,open),'active');
assert.equal(M.status(burst,close-1),'active');
assert.equal(M.status(burst,close),'closed');
assert.equal(M.status(campaign.find(e=>e.id==='quest-1524'),close),'permanent');
assert.equal(M.missionAvailable({end:burst.end},close),false);
assert.equal(M.status({...burst,status:'upcoming'},open),'active');
assert.equal(M.filter([burst],{status:'available'},{},close).length,0);
assert.equal(M.filter([burst],{status:'closed'},{},close).length,1);

// The French Battlefield fallback must preserve existing mission identities and rewards.
{
 const strict=require('node:assert/strict'),calendar=require('../event-calendar.js');
 const snapshot=require('../events.json');
 const full=calendar.apply(snapshot.events,snapshot.verifiedAt);
 const event=full.find(e=>e.id==='event-rmbattle-110');
 strict.equal(event.missions.length,8);
 const rewards=event.missions.flatMap(m=>m.rewards);
 strict.equal(rewards.filter(r=>r.kind==='stones').reduce((total,r)=>total+r.amount,0),10);
 strict.equal(rewards.filter(r=>r.itemType==='TreasureItem'&&r.itemId==='2000').reduce((total,r)=>total+r.amount,0),50000);
 const ids=full.flatMap(e=>e.missions.map(m=>m.id));
 strict.equal(ids.length,new Set(ids).size);
 strict.deepEqual(calendar.apply(full,snapshot.verifiedAt),full);
}

// Multi-selection keeps the explicit difficulty, including linked and manual missions.
const battle={id:'combat',stages:[{id:'normal',number:1},{id:'hard',number:1},{id:'two',number:2}],missions:[
 {id:'a',stageNumber:1},{id:'b',stageId:'hard'},{id:'c',stageNumber:2},{id:'manual',manualCheck:true},
 ...['Super','Extrême'].map(requiredClass=>({id:requiredClass,requirements:['AGI','TEC','INT','PUI','END'].map(value=>({kind:'type',value,requiredClass,count:1}))}))
]};
assert.equal(M.missionTarget(battle,'hard',['a','manual']).stage.id,'hard');
assert.equal(M.missionTarget(battle,'',['a','b']).stage.id,'hard');
assert(M.missionTarget(battle,'',['a','c']).error);
assert(M.missionTarget(battle,'normal',['b']).error);
assert(M.missionTarget(battle,'',['a','unknown']).error);
assert(M.missionTarget(battle,'',['Super','Extrême']).error.includes('10 cartes'));
assert(!M.missionTarget(battle,'',['Super','Super','manual']).error);
const external={id:'campaign',missions:[{id:'a',combatEventId:'combat'},{id:'b',combatEventId:'combat'}]};
assert.equal(M.missionTarget(external,'',['a','b'],[battle]).stage.id,'hard');
