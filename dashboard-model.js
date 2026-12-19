/* Une mission liée au combat et à une campagne garde un seul identifiant. */
(function(root){
'use strict';
const E=root.DokkanEventModel || require('./event-model.js');
const sections={spotlight:'À la une',resume:'Reprendre',loot:'Récompenses',today:'Mes objectifs',newCards:'Nouvelles cartes',shortcuts:'Accès rapides'};
function order(input){
 return [...new Set([...(Array.isArray(input)?input:[]).filter(k=>typeof k==='string'&&Object.hasOwn(sections,k)),...Object.keys(sections)])];
}
function resource(r){
 if(r.kind==='stones')return 'stones';
 const name=E.norm(r.name);
 if(/ticket|billet/.test(name))return 'tickets';
 if(/vieux ka[iï]o shin/.test(name))return 'kais';
 if(/medaille/.test(name)||r.image?.includes('/awaken/'))return 'medals';
 return '';
}
function ledger(events,state,now=Date.now()){
 const groups={stones:[],tickets:[],kais:[],medals:[]},seen=new Set(),rows=[];
 for(const e of events){
  if(e.hidden||e.aliasOf||!['active','permanent'].includes(E.status(e,now)))continue;
  for(const m of e.missions||[]){
   if(!m.id||seen.has(m.id)||!E.missionAvailable(m,now)||state[m.id]?.claimed)continue;
   seen.add(m.id);
   const expires=Math.min(Date.parse(e.end)||Infinity,Date.parse(m.end)||Infinity);
   const row={e,m,done:!!state[m.id]?.done,expires,stones:0};
   const amounts={};
   for(const r of E.rewards(m)){
    const key=resource(r);
    if(key)amounts[key]=(amounts[key]||0)+r.amount;
   }
   row.stones=amounts.stones||0;
   for(const key of Object.keys(amounts))groups[key].push({...row,amount:amounts[key]});
   rows.push(row);
  }
 }
 const sort=(a,b)=>Number(b.done)-Number(a.done)||a.expires-b.expires||b.stones-a.stones;
 const totals={};
 for(const [key,list] of Object.entries(groups)){
  list.sort(sort);
  totals[key]=list.reduce((n,x)=>n+x.amount,0);
 }
 return {groups,totals,rows:rows.sort(sort)};
}
function priorities(ledger,favorites,suggestions,now=Date.now()){
 const chosen=[],seen=new Set(),used=new Set();
 function add(row,reason){
  if(!row||seen.has(row.e.id)||used.has(row.m.id))return;
  chosen.push({...row,reason});seen.add(row.e.id);used.add(row.m.id);
 }
 const todo=ledger.rows.filter(r=>!r.done);
 add(ledger.rows.find(r=>r.done&&r.stones),'À récupérer');
 add(todo.find(r=>r.expires<=now+7*86400000),'Fin proche');
 add(todo.find(r=>favorites.includes(r.e.id)),'Favori');
 for(const pair of suggestions){
  const n=chosen.length;
  add(todo.find(r=>r.m.id===pair.m.id),'Quotas dans ta box');
  if(chosen.length>n)break;
 }
 add(todo.filter(r=>r.stones).sort((a,b)=>b.stones-a.stones)[0],'Pierres Dragon');
 for(const r of todo){if(chosen.length>=3)break;add(r,'À jouer');}
 return chosen.slice(0,4);
}
const api={ledger,resource,order,sections,priorities};
if(typeof module!=='undefined')module.exports=api;
else root.DokkanDashboardModel=api;
})(typeof window==='undefined'?globalThis:window);
