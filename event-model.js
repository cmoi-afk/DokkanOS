/* Event progress is local and explicitly confirmed; composition never completes a mission. */
(function(root){'use strict';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// Link existing mission identities; never generate completion, rewards or fuzzy targets.
function linkMissions(events){
 const copies=events.map(e=>({...e,missions:[...(e.missions||[])]})),byId=new Map(copies.map(e=>[e.id,e])),byName=new Map();
 const combat=e=>!e.hidden&&!e.aliasOf&&!/^Missions/.test(e.kind||'')&&!/^mission-|^board-missions-/.test(e.id)&&e.kind!=='Burst Mode';
 const nameKey=s=>norm(s).replace(/[^a-z0-9]/g,'');
 for(const e of copies)if(combat(e)){const key=nameKey(e.name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(e);}
 const signature=m=>JSON.stringify([norm(m.description||m.title),m.stageId||'',m.stageNumber||'',m.start||'',m.end||'',(m.rewards||[]).map(r=>[r.kind,r.name,r.amount]).sort()]);
 const seen=new Map(copies.map(e=>[e.id,{ids:new Set(e.missions.map(m=>m.id)),signatures:new Set(e.missions.map(signature))}]));
 for(const source of events){
  if(source.aliasOf||source.kind==='Burst Mode')continue;
  const isEX=(source.missions||[]).some(m=>/missions?\s+EX\b/i.test(m.description||m.title||''))||/missions?\s+EX\b/i.test(source.name||'');
  for(const mission of source.missions||[]){
   let target=byId.get(mission.combatEventId);
   if(!target){const names=[...(mission.description||'').matchAll(/(?:événement|evenement)[^"«]{0,80}["«]([^"»]+)["»]/gi)].map(x=>x[1]),matches=[...new Set(names.flatMap(name=>byName.get(nameKey(name))||[]))];if(matches.length===1)target=matches[0];}
   if(!target||!combat(target)||target.id===source.id)continue;
   const linked={...mission,combatEventId:target.id,origin:{eventId:source.id,eventName:source.name,label:isEX?'Missions EX':source.kind||'Missions externes',source:source.source}};
   if(!linked.stageNumber&&!linked.stageId){const match=(linked.description||'').match(/\bniveau\s+(\d+)\b/i);if(match)linked.stageNumber=Number(match[1]);}
   if(!linked.start&&source.start)linked.start=source.start;if(!linked.end&&source.end)linked.end=source.end;
   const group=seen.get(target.id),key=signature(linked);if(group.ids.has(linked.id)||group.signatures.has(key))continue;
   target.missions.push(linked);group.ids.add(linked.id);group.signatures.add(key);
  }
 }
 return copies;
}
function missionSummary(events,state,now=Date.now()){const unique=new Map();for(const e of events){if(e.hidden)continue;const open=['active','permanent'].includes(status(e,now));for(const m of e.missions||[])if(!unique.has(m.id))unique.set(m.id,{m,open});else if(open)unique.get(m.id).open=true;}const rows=[...unique.values()];return {total:rows.length,completed:rows.filter(x=>done(x.m,state)).length,stones:rows.filter(x=>x.open).reduce((n,x)=>n+stones({missions:[x.m]},state,true,now),0)};}
function status(e,now=Date.now()){
 const start=Date.parse(e.start),end=Date.parse(e.end);
 if(Number.isFinite(start)&&now<start)return 'upcoming';
 if(e.datePrecision==='day'&&e.end&&new Date(now).toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})===e.end.slice(0,10))return 'unknown';
 if(Number.isFinite(end)&&now>=end)return 'closed';
 if(e.permanent)return 'permanent';
 if(e.status==='upcoming'&&Number.isFinite(start))return 'active';
 return ['active','closed','upcoming'].includes(e.status)?e.status:'unknown';
}
function missionAvailable(m,now=Date.now()){
 const start=Date.parse(m.start),end=Date.parse(m.end);
 return !(Number.isFinite(start)&&now<start)&&!(Number.isFinite(end)&&now>=end);
}
function done(m,progress){return progress[m.id]?.done===true;}
function rewards(m){return(m.rewards||[]).filter(r=>r&&typeof r.name==='string'&&Number.isFinite(r.amount)&&r.amount>0);}
function progress(e,state){const missions=e.missions||[],completed=missions.filter(m=>done(m,state)).length,claimed=missions.filter(m=>state[m.id]?.claimed===true).length;return {total:missions.length,completed,claimed,percent:missions.length?Math.round(100*completed/missions.length):0};}
function stones(e,state,onlyRemaining=true,now=Date.now()){return(e.missions||[]).filter(m=>!onlyRemaining||state[m.id]?.claimed!==true&&(!m.end||Date.parse(m.end)>now)&&(!m.start||Date.parse(m.start)<=now)).flatMap(rewards).filter(r=>r.kind==='stones').reduce((s,r)=>s+r.amount,0);}
function calendarOrder(a,b,status){
 if(status==='upcoming')return (Date.parse(a.start)||Infinity)-(Date.parse(b.start)||Infinity);
 if(status==='closed')return (Date.parse(b.end)||0)-(Date.parse(a.end)||0);
 return (Date.parse(a.end)||Infinity)-(Date.parse(b.end)||Infinity);
}
function filter(events,settings,state,now=Date.now()){const query=norm(settings.query);return events.filter(e=>!e.hidden&&(!query||norm([e.name,e.kind,...(e.missions||[]).flatMap(m=>[m.title,m.description,...(m.requirements||[]).map(r=>r.value)])].join(' ')).includes(query))&&(!settings.kind||e.kind===settings.kind)&&(!settings.status||settings.status==='all'||(settings.status==='available'?['active','permanent'].includes(status(e,now)):status(e,now)===settings.status))&&(!settings.todo||(e.missions||[]).some(m=>missionAvailable(m,now)&&!done(m,state)))&&(!settings.favorite||settings.favorites.includes(e.id))).sort((a,b)=>settings.sort==='stones'?stones(b,state,true,now)-stones(a,state,true,now):settings.sort==='name'?a.name.localeCompare(b.name,'fr'):calendarOrder(a,b,settings.status)||a.name.localeCompare(b.name,'fr'));}
// An exact stage ID identifies a difficulty. A number can cover several difficulties.
function matchesStage(m,stage){
 if(!stage)return true;
 if(m.stageId)return String(m.stageId)===String(stage.id);
 return !m.stageNumber||String(m.stageNumber)===String(stage.number);
}
// One card cannot simultaneously occupy two different type/class slots.
function typeConflict(requirements){
 for(const withFriend of [false,true]){
  const slots=new Map();
  for(const r of requirements){
   if(r.kind!=='type'||!r.value||(!withFriend&&r.includeFriend))continue;
   const row=slots.get(r.value)||{all:0,Super:0,'Extrême':0};
   const key=['Super','Extrême'].includes(r.requiredClass)?r.requiredClass:'all';
   row[key]=Math.max(row[key],Number(r.count)||1);
   slots.set(r.value,row);
  }
  const min=[...slots.values()].reduce((n,row)=>n+Math.max(row.all,row.Super+row['Extrême']),0);
  if(min>(withFriend?7:6))return 'Ces critères de type et de classe exigent au moins '+min+' cartes '+(withFriend?'avec l’ami':'hors ami')+'. Décoche une mission ou prévois deux combats.';
 }
 return '';
}
function missionTarget(event,stageId,ids,events=[]){
 const mixed={error:'Ces missions concernent des combats différents. Garde un seul niveau pour préparer une équipe.'};
 const wanted=new Set(ids);
 let missions=(event.missions||[]).filter(m=>wanted.has(m.id));
 const missing={error:'Une mission est introuvable pour ce combat. Vérifie ta sélection.'};
 if(missions.length!==wanted.size)return missing;
 const targets=new Set(missions.map(m=>m.combatEventId||event.id));
 if(targets.size>1)return mixed;
 const target=targets.values().next().value;
 if(target&&target!==event.id){
  event=events.find(e=>e.id===target);
  if(!event)return missing;
  missions=event.missions.filter(m=>wanted.has(m.id));
  if(missions.length!==wanted.size)return missing;
  stageId='';
 }
 const levels=event.stages||[];
 const numbers=new Set(missions.filter(m=>m.stageNumber).map(m=>String(m.stageNumber)));
 const exact=new Set(missions.filter(m=>m.stageId).map(m=>String(m.stageId)));
 if(numbers.size>1||exact.size>1)return mixed;
 const matches=levels.filter(s=>missions.every(m=>matchesStage(m,s))&&(!numbers.size||numbers.has(String(s.number))));
 if(levels.length&&(!matches.length||stageId&&!matches.some(s=>String(s.id)===String(stageId))))return mixed;
 const stage=stageId?matches.find(s=>String(s.id)===String(stageId)):matches.length===1?matches[0]:null;
 const error=typeConflict([...(stage?.requirements||[]),...missions.flatMap(m=>m.requirements||[])]);
 return {event,stage,missions,error,ambiguous:!stage&&numbers.size>0&&matches.length>1};
}
function combine(event,stageId,missionIds){const stage=(event?.stages||[]).find(s=>String(s.id)===String(stageId)),missions=(event?.missions||[]).filter(m=>missionIds.includes(m.id)),requirements=[...(stage?.requirements||[]),...missions.flatMap(m=>m.requirements||[])];const unique=new Map();for(const r of requirements){const key=JSON.stringify([r.kind,r.value,r.requiredClass,r.ids,r.includeFriend]);const old=unique.get(key);if(!old||r.count>old.count)unique.set(key,{...r});}return {requirements:[...unique.values()],stage,missions,manualCheck:!!stage?.manualCheck||missions.some(m=>m.manualCheck),title:missions.map(m=>m.title).join(' + ')||stage?.name||event?.name||'',notes:missions.map(m=>m.notes||m.description).filter(Boolean).join('\n'),disableDodge:!!stage?.disableDodge};}
const API={matchesStage,missionTarget,norm,status,missionAvailable,done,rewards,progress,stones,filter,combine,linkMissions,missionSummary};if(typeof module!=='undefined')module.exports=API;root.DokkanEventModel=API;
})(typeof window!=='undefined'?window:globalThis);
