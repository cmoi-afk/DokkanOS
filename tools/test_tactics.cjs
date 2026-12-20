const assert=require('node:assert/strict'),M=require('../tactics-model'),T=require('../team-engine'),S=require('../team-search');
const card=(category,i)=>({id:category+i,boxId:category+i,name:category+i,rarity:'UR',type:'INT',class:'Super',categories:[category,'Shared'],links:['Lien'],passive:'*Effets de base*\nATT et DÉF +150 %',leader:i===0?'Ki +3, PV, ATT et DÉF +200 % pour la catégorie "Shared"':''});
const pool=['A','B'].flatMap(k=>Array.from({length:6},(_,i)=>card(k,i)));
const stage={id:'1',number:1};
const objective=(id,r=[])=>({id,stageNumber:1,title:'Termine le niveau 1',requirements:r});
const req=value=>[{kind:'category',value,count:6,includeFriend:false}];
const event={id:'q',permanent:true,stages:[stage,{id:'2',number:2}],missions:[
 ...Array.from({length:14},(_,i)=>objective('plain'+i)),...['A','B','C'].map(k=>objective(k,req(k))),
 {...objective('other'),stageNumber:2},{...objective('past'),end:'2020-01-01'},objective('unknown',[{kind:'unsupported'}]),
 {id:'meta',title:'Termine toutes les missions'}, {...objective('runs'),title:'Termine 3 fois le niveau 1'},objective('plain1')
]};
(async()=>{
 const kit=T.temporalKit({superAttack:{description:"Augmente l’ATT, augmente la DÉF \npendant 1 tour, inflige des dégâts"},ultraSuperAttack:{description:"Augmente la DÉF, ATT +58 % pendant 4 tours et inflige des dégâts"}});
 assert(kit.normal.stackAtk&&!kit.normal.stackDef&&kit.normal.defTurns===1);
 assert(kit.ultimate.stackDef&&!kit.ultimate.temporaryDef&&kit.ultimate.temporaryAtk);
 assert.equal(T.temporalKit({superAttack:"ATT et DÉF +58 % pendant 1 tour et inflige des dégâts"}).normal.defTurns,1);
 assert(!T.temporalKit({superAttack:"Augmente l’ATT et inflige des dégâts et réduit la DÉF"}).stackDef);
 const snapshot=JSON.stringify({pool,event});
 const remaining=M.remaining(event,'1',{plain1:{done:true}});
 assert.equal(remaining.length,17);
 assert(!remaining.some(m=>['plain1','other','past','runs','meta'].includes(m.id)));
 assert.equal(M.level({...event,teamMode:'special'},event.missions[0]),null);
 const options={event:{...event,missions:remaining},stageId:'1',known:['A','B','Shared'],context:{combat:'synergy'},pool,boss:{}};
 const result=await M.plan(options,()=>{},()=>false);
 assert.equal(result.groups.length,2);
 const ids=result.groups.flatMap(g=>g.covers);
 assert.equal(ids.length,15);assert.equal(new Set(ids).size,15);
 assert.deepEqual(result.pending,[{id:'C',reason:'missing'},{id:'unknown',reason:'unknown'}]);
 for(const g of result.groups){
  const cards=g.cards.map(id=>pool.find(x=>x.boxId===id));
  assert(g.cards.includes(g.leader));assert.equal(new Set(g.cards).size,6);
  for(const id of g.covers)assert(T.constraints(cards,event.missions.find(m=>m.id===id)).ok);
 }
 await assert.rejects(M.plan(options,()=>{},()=>true),/annulée/);
 assert.equal(JSON.stringify({pool,event}),snapshot);
 const five=pool.slice(1),m=event.missions.find(m=>m.id==='A');
 assert.equal(M.opportunities([{e:event,m},{e:event,m}],five,[{to:pool[0]}])[0].gains.length,1);
 const history=[{result:'defeat',objective:{event:'q',stage:'1'},causes:['before']},{result:'victory',objective:{event:'q',stage:'2'}}];
 assert.equal(M.history(history,'q','1').combat,'survival');assert.equal(M.history(history,'q','2').losses,0);
 const friend={...pool[0],boxId:'friend'},rotations=[{a:pool[0],b:pool[1],third:friend},{a:pool[2],b:pool[3],third:pool[5]}];
 assert.deepEqual(M.rotationOrder(pool.slice(0,6),friend,rotations).map(x=>x.boxId),['friend','A5','A4']);
 const large=Array.from({length:90},(_,i)=>({...card('A',i),leader:pool[0].leader.replace('200',i===89?'240':'170')}));
 const o={known:options.known,context:{friend:'mirror'},mission:m,locked:[large[4]]};
 const r=await S.run(T,{pool:large,options:o,compare:true});
 assert.equal(r.leader.id,'A89');assert.equal(r.leadersRanked,90);assert(r.leadersTried<90);assert(r.team.some(c=>c.id==='A4'));
 assert.equal(r.rotations.length,2);assert(r.cover.every(x=>x.def===240));assert(r.friendCover.every(x=>x.def===240));
 const swap=T.replace(large,r.team,r.team.find(c=>c.id!=='A4'&&c.id!=='A89').id,r.leader,{...o,friend:{...r.leader,boxId:'friend'}});
 assert.equal(swap.choices.length,5);
 assert(!swap.choices.some(x=>r.team.some(c=>c.id===x.card.id)));
 console.log('3.2: joint objectives, independent leaders, scoped history, eligibility, faster ranking, replacements and three floaters OK');
})().catch(e=>{console.error(e);process.exitCode=1});
