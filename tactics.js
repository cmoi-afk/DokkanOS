/* DokkanOS 3.2 · on-demand tools for a single fight or the confirmed Box. */
(function(){
'use strict';
const M=window.DokkanTacticsModel,T=window.DokkanTeamEngine,E=window.DokkanEventModel,esc=teamEsc;
const sheet=document.createElement('dialog');
sheet.className='dash-sheet tactics';sheet.setAttribute('aria-labelledby','tacticsTitle');document.body.append(sheet);
const portraits=cards=>'<div class="tac-cards">'+cards.map(teamImage).join('')+'</div>';
const fmt=n=>n.toLocaleString('fr-FR');
const cards=()=>teamOwnedCards();
const title=c=>esc(c.name)+' · '+esc(c.type)+' '+esc(c.rarity);
const modes={synergy:'Équilibre',survival:'Sécurité',short:'Offensive'};
const last=(e,s)=>M.history(window.DokkanBattles.rows(),e,s);
let serial=0,worker,fail,choices=[],stamp;
function stop(){
 serial++;worker?.terminate();worker=null;
 if(fail)fail(Error('Annulé'));
 fail=null;
}
sheet.addEventListener('cancel',stop);
function popup(name,body){
 sheet.innerHTML='<div class="dash-heading"><h2 id="tacticsTitle">'+esc(name)+'</h2><button data-tac-close aria-label="Fermer">×</button></div>'+body;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}
function status({label}){const el=sheet.querySelector('[role=status]');if(el)el.textContent=label;}
function signature(){return JSON.stringify([teamJob,selectedTeam,teamLeader,teamSettings,teamKitContext().realProfiles]);}
async function task(name,fn){
 stop();const token=serial;stamp=signature();choices=[];
 popup(name,'<p role="status">Analyse en cours…</p><button data-tac-close>Annuler</button>');
 await new Promise(resolve=>setTimeout(resolve,25));
 if(token!==serial)return;
 try{const content=await fn(token);if(token===serial)popup(name,content);}
 catch(err){if(token===serial)popup(name,'<p>'+esc(err.message||'Analyse indisponible')+'</p>');}
 finally{if(token===serial){worker?.terminate();worker=null;fail=null;}}
}
function run(payload,token){
 const fallback=()=>payload.action==='plan'?M.plan(payload,status,()=>token!==serial):window.DokkanTeamSearch.run(T,payload,status,()=>token!==serial);
 if(typeof Worker!=='function')return fallback();
 return new Promise((resolve,reject)=>{
  fail=reject;
  try{
   worker??=new Worker('team-worker.js?v=3200');
   worker.onmessage=({data})=>{
    if(data.id!==token+1||token!==serial)return;
    if(data.progress)return status(data.progress);
    fail=null;
    if(data.error)reject(Error(data.error));else resolve(data.result);
   };
   worker.onerror=()=>{worker?.terminate();worker=null;if(token===serial)resolve(fallback());};
   worker.postMessage({...payload,id:token+1});
  }catch{resolve(fallback());}
 });
}
const button=(choice,text)=>'<button class="primary" data-tac-apply="'+(choices.push(choice)-1)+'">'+text+'</button>';
const stale='La sélection a changé. Relance l’analyse.';
function apply(index){
 const choice=choices[index];
 if(!choice||teamBusy||stamp!==signature())throw Error(stale);
 const {event,stage,covers,combat,leader,ids}=choice;
 const settings={...teamSettings,combat};
 if(event){
  if(!covers.every(id=>event.missions.some(m=>id===m.id&&!eventState(m).done&&M.level(event,m,stage.id))))throw Error(stale);
  Object.assign(settings,{event:event.id,eventStage:String(stage.id),eventMissions:covers,mission:covers[0],pool:'owned',friend:'mirror',leaderMode:'auto',locked:[],excluded:[],preferredDuo:[],bossTarget:'',duration:'auto',category:'',leadCategory:'',types:0,disableDodge:!!stage.disableDodge,savedSource:'',searchMode:'fast'});
 }
 const pool=new Map(teamPool(settings).map(c=>[c.boxId,c]));
 const team=ids.map(id=>pool.get(id)).filter(Boolean);
 if(team.length!==6||new Set(team.map(T.identity)).size!==6||!ids.includes(leader)||!settings.locked.every(id=>ids.includes(id)))throw Error(stale);
 const ctx={...teamKitContext(),...settings},lead=T.combatCard(pool.get(leader),ctx);
 const friend=settings.friend==='mirror'?{...lead,boxId:'FRIEND-'+leader,_friend:true}:teamFriend(lead);
 const mission=event?E.combine(event,stage.id,covers):teamMission();
 if(!friend||!T.constraints(team,mission,friend).ok||!team.every(c=>T.coverage(lead,c,teamKnown()).covered&&T.coverage(friend,c,teamKnown()).covered))throw Error(stale);
 cancelTeamJob();rememberTeam();teamLeader=leader;selectedTeam=ids.slice();teamVariants=[];
 teamSettings={...settings,leaderCatalog:T.identity(lead),replace:''};
 teamStatusText='Équipe prête · '+esc(modes[combat]||'Liens')+' · vérifie les conditions en jeu.';
 saveTeamState();sheet.close();stop();
 window.DokkanTeamLocker.showEditor();
 if(document.body.dataset.view!=='teams')switchView('teams');else renderTeam();
 document.querySelector('#teamComposition')?.scrollIntoView({block:'start'});
}
function plan(event,stage){
 return task('Mes combats',async token=>{
  if(!stage||!event)throw Error('Choisis un niveau pour réunir ses missions.');
  const missions=M.remaining(event,stage.id,eventAllProgress()),pool=cards();
  if(!missions.length)throw Error('Aucune mission disponible à préparer sur ce niveau.');
  if(pool.length<6)throw Error('Confirme au moins six cartes en forme finale dans Ma collection pour lancer cette analyse.');
  await teamBossReady;if(token!==serial)return;
  const boss=T.bossAnalysis(teamBossData?.profiles?.[stage.source],stage.notes||[]);
  const history=last(event.id,stage.id),combat=history?.combat||(boss.pressure?'survival':'synergy');
  const memory=history?.combat?'<p>Dernière défaite sur ce niveau · priorité '+modes[combat].toLowerCase()+' d’après ton carnet.</p>':'';
  const context={pool:'owned',combat,useZA:teamSettings.useZA,realProfiles:teamKitContext().realProfiles};
  const copy={...event,stages:[stage],missions};
  const {groups,pending}=await run({action:'plan',event:copy,stageId:stage.id,pool,known:teamKnown(),context,boss},token);
  const byId=id=>missions.find(m=>m.id===id);
  const map=new Map(pool.map(c=>[c.boxId,c]));
  const show=m=>'<li><details><summary>'+esc(m.title)+'</summary>'+esc(m.description||m.title)+'</details><small>'+esc(eventRewardText(m))+'</small></li>';
  const ds=ids=>ids.flatMap(id=>E.rewards(byId(id))).filter(x=>x.kind==='stones').reduce((n,x)=>n+x.amount,0);
  const gains=pending.length?M.opportunities(pending.map(x=>({m:byId(x.id),e:copy})),pool,upgrades(pool)):[];
  const summary=groups.length?groups.length+' combat'+(groups.length>1?'s':'')+' proposé'+(groups.length>1?'s':'')+' · '+ds(groups.flatMap(g=>g.covers))+' DS':'Aucune équipe trouvée';
  return '<small>'+esc(event.name)+'</small><h3>'+esc(stage.name)+'</h3><b>'+summary+'</b><p>Ma Box · ami identique au leader. Regroupement estimé selon la composition. Vérifie les actions, les tours et les répétitions en jeu.</p>'+memory+
  groups.map((g,i)=>{
   const label=[g.fragile&&'Protection à surveiller',g.projected&&'Éveil Z projeté',g.incomplete&&'Fiches incomplètes'].filter(Boolean).join(' · ')||'Composition compatible';
   return '<section><h3>Combat '+(i+1)+' · '+g.covers.length+(g.covers.length===1?' mission · ':' missions · ')+ds(g.covers)+' DS</h3>'+
   '<b class="tac-'+(g.fragile?'warn':g.projected?'gold':g.incomplete?'neutral':'ok')+'">'+label+'</b>'+portraits(g.cards.map(id=>map.get(id)))+
   '<small>Leader et ami · '+title(map.get(g.leader))+'</small>'+
   button({ids:g.cards,leader:g.leader,event,stage,covers:g.covers,combat},'Ouvrir cette équipe')+
   '<details><summary>Conditions et récompenses</summary><ul>'+g.covers.map(id=>show(byId(id))).join('')+'</ul></details>'+'</section>';
  }).join('')+pending.map(x=>{
   const up=gains.find(r=>r.gains.some(m=>m.id===x.id));
   return '<section><b class="tac-'+(up?'gold':x.reason==='missing'?'bad':'neutral')+'">'+(up?'Après éveil à vérifier · '+title(up.to):x.reason==='missing'?'Cartes insuffisantes':x.reason==='unknown'?'Critères incomplets':'Aucune composition trouvée')+'</b><ul>'+show(byId(x.id))+'</ul></section>';
  }).join('');
 });
}
function variants(){
 return task('Comparer les équipes',async token=>{
  await teamBossReady;if(teamEvents.preview)await ensureEvents();
  if(token!==serial)return;
  if(teamEvents.preview)throw Error('Attends le chargement des missions.');
  const event=teamEvents.events.find(e=>e.id===teamSettings.event);
  const conflict=event&&E.missionTarget(event,teamSettings.eventStage,teamMissionIds(),teamEvents.events).error;
  if(conflict)throw Error(conflict);
  const pool=teamPool(),leader=resolveCard(teamLeader),compare=teamSettings.leaderMode==='auto';
  const req=buildTeamRequest(pool,leader,compare),seen=new Set();
  if(!compare&&!leader)throw Error('Choisis un leader ou active le choix automatique.');
  let html='<p>'+(teamSettings.pool==='catalog'?'Catalogue · possession à vérifier':'Ma Box')+' · mêmes missions, verrous et ami. Indices relatifs calculés à partir des passifs.</p>';
  for(const [combat,name] of Object.entries(modes)){
   if(token!==serial)return;
   const options={...req.options,context:{...req.options.context,combat,searchMode:'fast',compactSearch:true}};
   const r=await run({...req,seed:[],options},token);
   if(r.error||!r.check?.ok){html+='<p>'+name+' · aucune composition trouvée.</p>';continue;}
   const ids=r.team.map(c=>c.boxId),key=r.leader.boxId+ids.slice().sort().join('|');
   const sum=k=>Math.round(r.profiles.reduce((n,p)=>n+p[k],0));
   html+='<section><h3>'+name+'</h3>'+portraits(r.team)+'<small>'+title(r.leader)+' · Leader</small>'+
    '<p>Défense '+sum('defense')+' · Attaque '+sum('offense')+' · '+r.profiles.filter(p=>p.slot1>=32).length+' profils en position 1</p>'+
    (seen.has(key)?'<small>Même composition que ci-dessus</small>':'')+button({ids,leader:r.leader.boxId,combat},'Choisir · '+name)+'</section>';
   seen.add(key);
  }
  return html;
 });
}
function replace(target){
 return task('Remplaçants de ma Box',async token=>{
  const team=teamCards(),index=team.findIndex(c=>c.boxId===target),leader=resolveCard(teamLeader);
  if(index<0||team.length!==6||!leader)throw Error('Complète ton équipe avant de comparer.');
  await teamBossReady;if(token!==serial)return;
  const pool=[...new Map([...team,...cards()].map(c=>[T.identity(c),c])).values()];
  const req=buildTeamRequest(pool,leader),r=await run({...req,action:'replace',team,target},token);
  if(r.error)throw Error(r.error);
  const other=team.filter(c=>c.boxId!==target);
  return '<p>À la place de '+title(team[index])+'. Tes cinq autres cartes restent en place.</p>'+r.choices.map(({card})=>{
   const best=other.map(c=>({c,n:T.links(c,card).length})).sort((a,b)=>b.n-a.n)[0];
   const p=T.passive(card,[...other,card,req.options.friend].filter(Boolean),req.options.context);
   return '<section><div class="quick-card">'+teamImage(card)+'<div><b>'+title(card)+'</b><p>'+esc(p.roles.join(' · ')||'Rôle à vérifier')+'</p></div></div><small>'+best.n+' liens avec '+esc(best.c.name)+'</small>'+
    button({ids:team.map((c,i)=>i===index?card.boxId:c.boxId),leader:teamLeader,combat:teamSettings.combat},'Remplacer')+'</section>';
  }).join('');
 });
}
function upgrades(pool){
 const owned=new Set(pool.map(T.identity)),out=[],seen=new Set();
 for(const from of ownedTeamCards()){
  let id=T.identity(from);const chain=new Set();
  while(META.cards[id]?.awakensTo&&!chain.has(id)){chain.add(id);id=String(META.cards[id].awakensTo);}
  if(!chain.size||owned.has(id)||seen.has(id))continue;
  const to=verifyCandidate(id);
  if(to&&isPlayableCard(to)&&teamFinalForm(to)){out.push({from,to});seen.add(id);}
 }
 return out;
}
function priorities(news){
 return task(news?'Nouveautés pour ma Box':'Éveils prioritaires',async token=>{
  if(news)await window.DokkanSAFarm.ensure();
  if(token!==serial)return;
  const pool=cards(),download=window.DokkanDownload?.data;
  const owned=new Set(pool.map(T.identity));
  const ids=[...new Set([...(download?.catalogue?.addedIds||[]),...(download?.releasedAwakenings||[]).map(x=>x.cardId)].map(String))];
  const fresh=ids.map(verifyCandidate).filter(c=>c&&isPlayableCard(c));
  const candidates=news?fresh.map(to=>({to})):upgrades(pool);
  const ledger=window.DokkanDashboardModel.ledger(teamEvents.events,eventAllProgress());
  const rows=M.opportunities(ledger.rows,pool,candidates.filter(x=>!owned.has(T.identity(x.to))&&teamFinalForm(x.to)));
  const saved=teamSaved().map(s=>({s,leader:resolveCard(s.leader),team:s.cards.map(resolveCard).filter(Boolean)}));
  const farm=window.DokkanSAFarm.data?.acquisition;
  const list=news?candidates.map(x=>rows.find(row=>row.to===x.to)||{...x,gains:[]}):rows.filter(row=>row.gains.length);
  return '<p>Nombre de missions dont les quotas deviendraient accessibles avec une carte en plus, avant vérification du leader et du combat.</p>'+
  (list.map(({from,to,gains})=>{
   const id=T.identity(to),paths=farm?.[id]?window.DokkanF2PModel.acquisitionLocations(farm[id],'event'):[];
   const active=paths.find(l=>{const e=teamEvents.events.find(e=>e.id===l.event);return e&&['permanent','active'].includes(E.status(e));});
   const best=pool.filter(c=>T.identity(c)!==id).map(c=>({c,n:T.links(c,to).length})).sort((a,b)=>b.n-a.n).slice(0,2).filter(x=>x.n);
   const fits=saved.filter(x=>x.leader&&T.coverage(T.combatCard(x.leader,teamKitContext()),to,teamKnown()).covered);
   const leads=saved.filter(x=>x.team.length===6&&x.team.every(c=>T.coverage(T.combatCard(to,teamKitContext()),c,teamKnown()).covered));
   return '<section><button class="dash-line" data-c-card="'+esc(id)+'">'+teamImage(to)+'<span><b>'+title(to)+'</b><small>'+esc(to.title)+'</small></span></button>'+
   (from?'<small>Depuis '+title(from)+'</small>':owned.has(id)?'<small>Déjà dans ma Box</small>':'')+
   (gains.length?'<details><summary>+'+gains.length+(gains.length===1?' mission possible':' missions possibles')+'</summary><ul>'+gains.map(m=>'<li>'+esc(m.description||m.title)+'</li>').join('')+'</ul></details>':'')+
   (best.length?'<p>Liens communs · '+best.map(x=>esc(x.c.name)+' ('+x.n+')').join(' · ')+'</p>':'')+
   (fits.length?'<p>Sous le leader de '+esc(fits.map(x=>x.s.name).join(', '))+'</p>':'')+
   (leads.length?'<p>Peut couvrir les six cartes de '+esc(leads.map(x=>x.s.name).join(', '))+'</p>':'')+
   (active?'<button data-sa-event="'+esc(active.event)+'">F2P · '+esc(active.name)+'</button>':paths.length?'<small>Événement F2P à vérifier</small>':'')+
   (from?'<button data-pilot="farm" data-pilot-card="'+esc(id)+'">Préparer cet éveil</button>':'')+'</section>';
  }).join('')||'<p>'+(news?'Aucun ajout documenté.':'Aucun éveil isolé ne suffit à débloquer un quota identifié dans ta Box.')+'</p>');
 });
}
function danger(boss){
 return '<details><summary>Boss et attaques par phase</summary><p>Valeurs de la fiche avant tes protections. Les effets du tour peuvent les modifier.</p>'+
 (boss.bosses.map(b=>'<article><b>'+esc(b.phase)+' · '+esc(b.name)+'</b><p>ATT '+esc(b.stats?.ATK||'inconnue')+' · PV '+esc(b.stats?.PV||'inconnus')+'</p>'+
 ((b.supers||[]).map(s=>'<p>'+esc(s.name)+' · '+esc(s.damage||'Dégâts inconnus')+'<br>'+esc(s.description)+'</p>').join('')||'<p>SP inconnue</p>')+
 '<ul>'+(b.effects||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></article>').join('')||'<p>Données de phase indisponibles.</p>')+'</details>';
}
function analysis(team,e,friend){
 if(team.length!==6)return '';
 const weak=M.weak(team,e).slice(0,2),h=last(teamSettings.event,teamSettings.eventStage);
 return '<div class="tac-review">'+
 (h?'<details><summary>Sur ce niveau · '+h.wins+' victoire(s), '+h.losses+' défaite(s)</summary><p>'+esc(h.last.note)+'</p>'+
 window.DokkanWorkbenchModel.advice(h.causes).map(x=>'<p><b>'+esc(x.title)+'</b> · '+esc(x.detail)+'</p>').join('')+
 (h.combat?'<button data-team-priority="'+h.combat+'">Privilégier '+modes[h.combat]+'</button>':'')+'</details>':'')+
 (weak.length?'<details><summary>Cartes à surveiller · '+weak.length+'</summary>'+weak.map(({card,reasons})=>'<p><b>'+title(card)+'</b> · '+esc(reasons.slice(0,2).join(' · '))+'</p>'+
 (card.boxId===teamLeader||teamSettings.locked.includes(card.boxId)?'':'<button data-tac-swap="'+esc(card.boxId)+'">Voir les remplaçants</button>')).join('')+'</details>':'')+
 (teamSettings.event?danger(teamBoss())+teamBossFitView(e,team):'')+
 compareLeaders(team,friend)+teamLeaderBonusView(e,team).replace('id="teamLeaderBonuses"','class="tac-bonuses"')+'</div>';
}
function turns(){
 const {team,friend,context,leader,mission}=window.DokkanCopilot.all();
 const e=cachedTeamEvaluation(team,leader,friend,mission,teamKnown(),teamContext());
 const floaters=M.rotationOrder(team,friend,e.rotations);
 if(floaters.length!==3||e.rotations.length!==2)return '';
 return '<p>Une fois les duos en place, le troisième personnage revient trois tours plus tard. Adapte le départ au tirage.</p>'+
 Array.from({length:6},(_,i)=>{
  const r=e.rotations[i%2],f=floaters[i%3],rot=[r.a,r.b,f],pair=T.links(r.a,r.b),other=T.links(r.b,f);
  return '<details '+(i===0?'open':'')+'><summary>Tour '+(i+1)+' · Duo '+(1+i%2)+' · F'+(1+i%3)+'</summary><div class="tac-turn">'+
  rot.map((c,k)=>'<div>'+teamImage(c)+'<small>'+['1 · Avant SP','2 · Relais','3 · Flotteur'][k]+(c._friend?' · Ami':'')+'</small></div>').join('')+
  '</div><small>1 + 2 · '+esc(pair.join(', ')||'Aucun lien')+'<br>2 + 3 · '+esc(other.join(', ')||'Aucun lien')+'</small>'+
  '<p>'+esc(T.placementProfile(r.a,1,[...team,friend],context,rot).summary[0])+'</p></details>';
 }).join('');
}
function compareLeaders(team,friend){
 const chosen=team.map(c=>{
  if(!c.leader)return null;
  const benefits=team.map(x=>T.coverage(c,x,teamKnown()));
  if(!benefits.every(x=>x.covered))return null;
  const means=['hp','atk','def'].map(k=>Math.round(benefits.reduce((n,x)=>n+x[k],0)/6));
  const mirror=teamSettings.friend==='mirror'?{...c,_friend:true,boxId:'FRIEND-'+c.boxId}:friend;
  if(!T.constraints(team,teamMission(),mirror).ok)return null;
  return {c,means,min:Math.min(...benefits.map(x=>x.def)),score:means.reduce((n,v)=>n+v,0)};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||b.min-a.min);
 if(chosen.length<2)return '';
 return '<details><summary>Comparer les leaders de ces six cartes</summary><p>Bonus moyens du leader seul, hors ami. Les six membres doivent être couverts.</p>'+
 chosen.map(({c,means,min})=>'<button class="dash-line tac-lead" data-tac-leader="'+esc(c.boxId)+'" '+(teamLeader===c.boxId?'disabled':'')+'>'+teamImage(c)+'<span><b>'+esc(c.name)+(teamLeader===c.boxId?' · Actuel':'')+'</b><small>PV +'+means[0]+' % · ATT +'+means[1]+' % · DÉF +'+means[2]+' %</small><small>DÉF minimum +'+min+' %</small></span></button>').join('')+'</details>';
}
function inBattle(c,i,row,roster){
 const context=teamContext(),p=T.passive(c,roster,context),k=T.temporalKit(c),sa=c.superAttack?.description||c.superAttack,ultra=c.ultraSuperAttack?.description||c.ultraSuperAttack;
 const supports=T.supports(c,roster,{context}),buffs=[...new Set(supports.map(x=>x.rule.text||x.rule.label))];
 const lead=T.combatCard(resolveCard(teamLeader),context),friend=teamFriend(lead);
 const own=lead&&T.coverage(lead,c,teamKnown()),ally=friend&&T.coverage(friend,c,teamKnown());
 const base=Number(c.maxDEF);
 const estimate=base>0&&own?.covered&&ally?.covered&&!own.unknown&&!ally.unknown?
  '<p>DÉF de base au niveau max · '+fmt(base)+'<br>Avec les deux leaders ≈ '+fmt(Math.floor(base*(100+own.def+ally.def)/100))+'<br><small>Hors potentiel, passifs, liens et SP.</small></p>':'<p>DÉF de départ inconnue</p>';
 const count=(row.normal||0)+(row.ultimate||0);
 const special=(kind,label,description)=>{
  if(typeof description!=='string'||!description.trim())return '';
  const t=k[kind];
  const duration=t.defTurns?t.defTurns+' tour'+(t.defTurns>1?'s':''):'durée limitée';
  const effect=t.stackDef?'Cumul DÉF possible':t.temporaryDef?'DÉF pendant '+duration:'';
  return '<p><b>'+label+' × <span data-tac-sp="'+i+'-'+kind+'">'+(row[kind]||0)+'</span></b>'+
   (effect?' · '+effect:'')+'<br>'+esc(description)+'</p>';
 };
 const effects=p.effects.filter(x=>x.state!=='missing'&&/garde|esquiv|réduction|dégâts|d[eé]f/i.test(x.text));
 return '<details class="tac-live"><summary>Avant et après SP</summary>'+estimate+
 '<p>Avant · '+esc([p.guard?'Garde détectée':'',p.reduction?'Réduction '+p.reduction+' %':'',context.disableDodge?'Esquive annulée':p.roles.includes('Esquive')?'Esquive possible':''].filter(Boolean).join(' · ')||'Protection inconnue')+'</p>'+
 '<p>Après attaque · <span data-tac-total="'+i+'">'+count+'</span> SP au total</p>'+
 special('normal','SP normale',sa)+special('ultimate','SP ultime',ultra)+
 (buffs.length?'<p>Soutien possible · '+esc(buffs.join(' · '))+'</p>':'')+
 (c.transformations?.length?'<p>Transformation · '+esc(c.transformations.map(x=>x.name||x.condition||x.id||'à vérifier').join(' · '))+'</p>':'')+
 effects.map(x=>'<p>'+esc(x.condition)+' · '+esc(x.text)+'</p>').join('')+
 '<small>Lecture du kit. Déclenchements et DÉF finale à vérifier en jeu.</small></details>';
}
function today(rows,state){
 const ranks=new Map(),pool=cards();
 for(const {e,m,done,stones,expires} of rows){
  if(done||!stones)continue;
  const stage=M.level(e,m);if(!stage)continue;
  const key=e.id+'/'+stage.id;
  if(!ranks.has(key))ranks.set(key,{stage,e,amount:0,expires});
  const x=ranks.get(key);x.amount+=stones;x.expires=Math.min(x.expires,expires);
 }
 const sorted=[...ranks.values()].sort((a,b)=>Number(b.expires<Date.now()+7*86400000)-Number(a.expires<Date.now()+7*86400000)||b.amount-a.amount);
 if(pool.length<6)return '';
 const x=sorted.find(({e,stage})=>M.remaining(e,stage.id,state).some(m=>E.rewards(m).some(r=>r.kind==='stones')&&M.assess(pool,E.combine(e,stage.id,[m.id]))==='possible'));
 if(!x)return '';
 return '<button class="dash-line" data-tac-plan="'+esc(x.e.id)+'" data-tac-stage="'+esc(x.stage.id)+'"><span><small>Ma Box · jusqu’à '+x.amount+' DS</small><b>'+esc(x.stage.name)+'</b><em>Préparer mes combats du jour →</em></span></button>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('button');if(!b)return;
 const d=b.dataset;
 if(sheet.contains(b)){
  if(d.tacApply!==undefined){try{apply(Number(d.tacApply));}catch(err){popup('Équipe conservée','<p>'+esc(err.message)+'</p>');}return;}
  stop();sheet.close();
 }
 if(teamBusy){if(d.tacPlan||d.tacSwap||d.tacVariants!==undefined)popup('Calcul en cours','<p>Termine ou annule la recherche d’équipe avant de lancer une autre comparaison.</p>');return;}
 if(d.tacLeader&&selectedTeam.includes(d.tacLeader)){
  cancelTeamJob();rememberTeam();
  teamLeader=d.tacLeader;teamSettings.leaderCatalog=T.identity(resolveCard(teamLeader));teamSettings.leaderMode='manual';
  selectedTeam=[teamLeader,...selectedTeam.filter(id=>id!==teamLeader)];teamVariants=[];
  teamStatusText='Leader modifié · les six cartes sont conservées.';saveTeamState();renderTeam();
 }
 if(d.tacVariants!==undefined)variants();
 if(d.tacSwap)replace(d.tacSwap);
 if(d.tacPlan){
  const event=teamEvents.events.find(x=>x.id===d.tacPlan);
  plan(event,event?.stages?.find(s=>String(s.id)===d.tacStage));
 }
 if(d.tacGains!==undefined)priorities(d.tacGains==='news');
});
window.DokkanTactics={analysis,turns,inBattle,today};
})();
