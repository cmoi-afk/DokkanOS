/* Cooperative orchestration; search work stays in a persistent worker when supported. */
(function(root){'use strict';
const results=new Map();
const pools=new WeakMap();let poolSequence=0;
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
function valid(r){return !r.error&&r.team?.length===6&&!r.check?.deficit&&!r.check?.rows?.some(x=>!x.ok&&!x.unknown);}
function compareTeams(a,b){
 if(valid(a)!==valid(b))return valid(a)?-1:1;
 if(!!a.error!==!!b.error)return a.error?1:-1;
 const deficit=(a.check?.deficit??Infinity)-(b.check?.deficit??Infinity);
 if(deficit)return deficit;
 const unknown=Number(!!a.check?.unknown)-Number(!!b.check?.unknown);
 if(unknown)return unknown;
 return (b.score??-Infinity)-(a.score??-Infinity)||0;
}
function better(a,b){return !a||compareTeams(a,b)>0?b:a;}
async function run(E,request,progress=()=>{},cancelled=()=>false){
 const {pool,leader,options,compare,seed=[]}=request,start=Date.now();
 if(request.action==='replace'){
  progress({label:'Recherche de la meilleure alternative · cinq cartes conservées…'});
  await pause();if(cancelled())throw Error('Recherche annulée');
  const result=E.replace(pool,request.team,request.target,leader,options);
  if(cancelled())throw Error('Recherche annulée');
  return {...result,elapsedMs:Date.now()-start};
 }
 if(!pools.has(pool))pools.set(pool,++poolSequence);
 const key=JSON.stringify([pools.get(pool),leader,options,compare,seed.map(E.identity)]);
 if(results.has(key)){progress({label:'Composition identique réutilisée.'});return {...results.get(key),elapsedMs:Date.now()-start,cached:true};}
 const deep=options.context.searchMode==='deep';
 if(cancelled())throw Error('Recherche annulée');
 const leaders=compare?E.leaderCandidates(pool,options).map(x=>x.c):[leader];
 const compact=options.context.compactSearch||leaders.length>12||pool.length>80;
 const previews=[];
 let best,checked=0;
 for(let i=0;i<leaders.length;i++){
  if(i%4===0||!compact)await pause();
  if(cancelled())throw Error('Recherche annulée');
  const c=leaders[i];
  const base={...options,friend:options.context.friend==='mirror'?{...c,boxId:'FRIEND-'+c.boxId,_friend:true}:options.friend};
  if(i%4===0||!compact)progress({label:'Recherche rapide · leader '+(i+1)+'/'+leaders.length});
  const fast={...base,context:{...base.context,searchMode:'fast',compactSearch:compact,quick:compact}};
  let quick={...E.build(pool,c,{...fast,seed:!compare&&seed.length<6?seed:[]}),leader:c};
  if(!valid(quick)&&seed.length&&seed.length<6&&!compare)quick={...E.build(pool,c,fast),leader:c};
  const prev=best;best=better(best,quick);checked++;
  if(!compact&&valid(best)&&best!==prev)progress({label:'Équipe rapide prête.',result:best});
  previews.push(quick);previews.sort(compareTeams);
  if(previews.length>8)previews.pop();
  // All leaders were ranked on six eligible cards. Keep searching past the budget if quotas fail.
  if(valid(best)&&(!compare||compact&&checked>=(deep?24:8)))break;
 }
 if(compact||deep){
  const finalists=previews.slice(0,compact?(deep?3:2):8);
  if(compact)best=undefined;
  for(let i=0;i<finalists.length;i++){
   await pause();if(cancelled())throw Error('Recherche annulée');
   const c=finalists[i].leader;
   const base={...options,friend:options.context.friend==='mirror'?{...c,boxId:'FRIEND-'+c.boxId,_friend:true}:options.friend};
   progress({label:'Optimisation des meilleures équipes · '+(i+1)+'/'+finalists.length});
   if(compact){
    const t=finalists[i];
    if(!t.error){
     const full={...t,...E.evaluate(t.team,c,base.friend,base.mission,base.known,base.context)};
     best=better(best,full);
     if(valid(best))progress({label:'Équipe rapide prête.',result:best});
    }else best=better(best,t);
   }
   if(deep||compact&&!valid(best)){
    const full={...E.build(pool,c,{...base,context:{...base.context,compactSearch:false,searchMode:deep?'deep':'fast'}}),leader:c};
    best=better(best,full);
    if(valid(best))progress({label:'Comparaison des variantes · '+(i+1)+'/'+finalists.length,result:best});
   }
  }
 }
 const result={...(best||{error:'Aucun leader compatible avec les cartes conservées.'}),leadersRanked:leaders.length,leadersTried:checked,elapsedMs:Date.now()-start,searchMode:deep?'deep':'fast'};
 if(valid(result)){if(results.size>=8)results.delete(results.keys().next().value);results.set(key,result);}
 return result;
}
root.DokkanTeamSearch={run};if(typeof module!=='undefined')module.exports={run};
})(typeof window!=='undefined'?window:globalThis);
