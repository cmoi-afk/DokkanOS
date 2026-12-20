/* Composition estimates only. An in-game objective is never marked complete here. */
(function(root){
'use strict';
const T=root.DokkanTeamEngine||require('./team-engine.js');
const E=root.DokkanEventModel||require('./event-model.js');
const open=e=>!!e&&!e.hidden&&!e.aliasOf&&['active','permanent'].includes(E.status(e));
function level(e,m,stageId=''){
 if(!open(e)||e.teamMode==='special'||!E.missionAvailable(m)||m.combatEventId&&m.combatEventId!==e.id)return null;
 // Campaign totals, training and cumulative run counts cannot be earned in this single fight.
 const text=E.norm([m.title,m.description].join(' '));
 if(/toutes les missions|(?:ameliore|monte).*att sp|effectue l.eveil|(?:[2-9]|\d{2,}) fois\b|niveaux \d+ a \d+/.test(text))return null;
 if(!m.stageId&&!m.stageNumber&&(!/termine|reussis/.test(text)||e.stages?.length!==1))return null;
 const stages=(e.stages||[]).filter(s=>(!stageId||String(s.id)===String(stageId))&&E.matchesStage(m,s));
 return stages.length===1?stages[0]:null;
}
function remaining(e,stageId,state){
 const seen=new Set();
 return (e.missions||[]).filter(m=>{
  if(!m.id||seen.has(m.id)||state[m.id]?.done||!level(e,m,stageId))return false;
  seen.add(m.id);return true;
 });
}
function assess(pool,mission){
 const rules=mission.requirements||[],allowed=pool.filter(c=>T.mandatoryMember(c,mission)&&!rules.some(r=>r.kind==='excludeRarity'&&r.value===c.rarity));
 const rows=T.constraints(allowed,mission).rows;
 if(allowed.length<6||rows.some(x=>!x.unknown&&!x.ok&&x.count+Number(!!x.r.includeFriend&&x.r.kind!=='types'&&x.count>0)<x.need))return 'missing';
 if(rows.some(x=>x.unknown))return 'unknown';
 return 'possible';
}
function history(rows,event,stage){
 if(!event||!stage)return null;
 const matches=rows.filter(r=>r.objective?.event===event&&String(r.objective.stage)===String(stage));
 const last=matches.at(-1);
 if(!last)return null;
 const causes=last.result==='defeat'?last.causes||[]:[];
 return {wins:matches.filter(r=>r.result==='victory').length,losses:matches.filter(r=>r.result==='defeat').length,
  causes,combat:causes.includes('before')||causes.includes('locks')?'survival':causes.includes('damage')||causes.includes('build')?'short':'',last};
}
function rotationOrder(team,friend,rotations){
 const all=friend?[...team,friend]:team;
 const fixed=new Set(rotations.flatMap(r=>[r.a.boxId,r.b.boxId]));
 return [...new Map([...rotations.map(r=>r.third),...all].filter(c=>c&&!fixed.has(c.boxId)).map(c=>[c.boxId,c])).values()];
}
function weak(team,e){
 return team.map((card,i)=>{
  const p=e.profiles[i],warnings=e.bossFits[i]?.warnings||[],shared=Math.max(0,...(e.synergy.matrix[i]||[]).map(x=>x.length));
  const reasons=[!e.cover[i].covered&&'Hors couverture du leader',e.friendCover[i]&&!e.friendCover[i].covered&&'Hors couverture de l’ami',
   ...p.warnings,...warnings,p.slot1<20&&'Peu de protection repérée avant la SP',shared<2&&'Moins de deux liens avec chaque partenaire'].filter(Boolean);
  return {card,reasons,weight:(!e.cover[i].covered||e.friendCover[i]&&!e.friendCover[i].covered?100:0)+reasons.length*10-p.slot1/10};
 }).filter(x=>x.reasons.length).sort((a,b)=>b.weight-a.weight);
}
function opportunities(rows,pool,upgrades){
 // Count exact, independent quota changes. Each projection changes one card only.
 const seen=new Set(),targets=[];
 for(const {e,m,done} of rows){
  if(done||seen.has(m.id))continue;
  const s=level(e,m);
  if(!s)continue;
  const mission={requirements:[...(s.requirements||[]),...(m.requirements||[])]};
  if(!mission.requirements.length||mission.requirements.some(r=>!['category','type','class','card','types','excludeRarity'].includes(r.kind)))continue;
  const eligible=pool.filter(c=>T.mandatoryMember(c,mission)&&!mission.requirements.some(r=>r.kind==='excludeRarity'&&r.value===c.rarity));
  const counts=T.constraints(eligible,mission).rows;
  if(eligible.length<5||counts.some(x=>x.need-x.count>1+Number(!!x.r.includeFriend)))continue;
  if(assess(eligible,mission)==='missing'){seen.add(m.id);targets.push({m,mission});}
 }
 return upgrades.map(({from,to})=>{
  const next=pool.filter(c=>!from||T.identity(from)!==T.identity(c)).concat(to);
  const gains=targets.filter(t=>T.mandatoryMember(to,t.mission)&&assess(next,t.mission)==='possible').map(t=>t.m);
  return {from,to,gains};
 }).sort((a,b)=>b.gains.length-a.gains.length);
}
async function plan({event,stageId,pool,known,context,boss},progress,cancelled){
 const S=root.DokkanTeamSearch||require('./team-search.js');
 const stage=event.stages.find(s=>String(s.id)===String(stageId));
 if(!stage||!open(event)||event.teamMode==='special')throw Error('Choisis un niveau classique disponible.');
 const targets=remaining(event,stageId,{}),todo=new Set(targets.map(m=>m.id)),groups=[],pending=[];
 const single=m=>E.combine(event,stageId,[m.id]);
 const cache=new Map();
 async function solve(ids){
  if(cancelled())throw Error('Recherche annulée');
  const mission=E.combine(event,stageId,ids);
  if(E.missionTarget(event,stageId,ids).error||assess(pool,mission)!=='possible')return;
  const key=JSON.stringify([mission.requirements.map(r=>JSON.stringify(r)).sort(),mission.missions.flatMap(m=>E.norm(m.title).match(/\d+ tours?/g)||[]).sort()]);
  if(cache.has(key))return cache.get(key);
  const encounter=T.combatProfile(event,stage,boss,mission,'auto');
  const ctx={...context,boss,encounter,disableDodge:!!(stage.disableDodge||boss?.disableDodge),friend:'mirror',searchMode:'fast',compactSearch:true};
  const result=await S.run(T,{pool,compare:true,options:{known,mission,context:ctx}},()=>{},cancelled);
  const success=result.check?.ok&&result.cover.every(x=>x.covered)&&result.friendCover.length===6&&result.friendCover.every(x=>x.covered);
  cache.set(key,success?result:null);
  return cache.get(key);
 }
 const difficulty=m=>(m.requirements||[]).reduce((n,r)=>n+(r.count||1),0);
 const order=targets.slice().sort((a,b)=>difficulty(b)-difficulty(a));
 while(todo.size){
  progress({label:todo.size+' mission(s) à analyser…'});
  const active=order.filter(x=>todo.has(x.id));
  let result=await solve([...todo]);
  if(!result){
   // Try different starting quotas so a single restrictive objective need not monopolise the run.
   const signatures=new Set();
   let bestGain=0;
   for(const start of active){
    const key=JSON.stringify(start.requirements||[]);
    if(signatures.has(key))continue;
    signatures.add(key);
    const bundle=[];
    let candidate;
    for(const m of [start,...active.filter(x=>x!==start)]){
     const next=await solve([...bundle,m.id]);
     if(next){bundle.push(m.id);candidate=next;}
     else if(!bundle.length)break;
    }
    if(candidate&&bundle.length>bestGain){bestGain=bundle.length;result=candidate;}
    if(result&&(bestGain>=active.length-1||signatures.size>=4))break;
   }
  }
  if(!result)break;
  const friend={...result.leader,boxId:'FRIEND-'+result.leader.boxId,_friend:true};
  const covers=active.filter(m=>T.constraints(result.team,single(m),friend).ok).map(m=>m.id);
  if(!covers.length)break;
  const mission=E.combine(event,stageId,covers);
  if(E.missionTarget(event,stageId,covers).error||!T.constraints(result.team,mission,friend).ok)break;
  groups.push({cards:result.team.map(c=>c.boxId),leader:result.leader.boxId,covers,
   fragile:result.profiles.filter(p=>p.slot1>=32).length<2,manual:mission.manualCheck,
   projected:result.team.some(c=>c._kitProjected),incomplete:result.profiles.some(p=>!p.complete)||result.cover.some(c=>c.unknown)});
  covers.forEach(id=>todo.delete(id));
 }
 for(const m of targets)if(todo.has(m.id))pending.push({id:m.id,reason:assess(pool,single(m))});
 return {groups,pending};
}
const api={level,remaining,assess,plan,history,rotationOrder,weak,opportunities};
root.DokkanTacticsModel=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
