let eventFiltersOpen=false;
/* GLOBAL FR catalogue, explicit progress and event-to-team workflow. */
const EM=window.DokkanEventModel;
let eventSettings={query:'',kind:'',status:'available',todo:false,missionTodo:false,favorite:false,sort:'deadline',favorites:[],selected:'',stage:'',missions:[],page:0,missionPage:0};
let eventProgress={},eventLoadError=false,eventDailyUndo=null;
try{const x=JSON.parse(storageRead('dokkanos-events-settings-v1')||'{}');if(record(x))Object.assign(eventSettings,x);}catch(e){}
try{const x=JSON.parse(storageRead('dokkanos-events-progress-v1')||'{}');if(record(x))eventProgress=x;}catch(e){}
eventProgress=Object.fromEntries(Object.entries(eventProgress).map(([id,x])=>[id,{done:x?.done===true,claimed:x?.done===true&&x?.claimed===true}]));
for(const k of ['query','kind','status','sort','selected','stage'])if(typeof eventSettings[k]!=='string')eventSettings[k]='';
for(const k of ['favorites','missions'])eventSettings[k]=Array.isArray(eventSettings[k])?eventSettings[k].filter(x=>typeof x==='string'):[];
if(!['available','closed','upcoming','unknown'].includes(eventSettings.status))eventSettings.status='available';
eventSettings.page=0;eventSettings.missionPage=0;eventSettings.todo=eventSettings.todo===true;eventSettings.missionTodo=eventSettings.missionTodo===true;eventSettings.favorite=eventSettings.favorite===true;
const eventSave=()=>storageWrite('dokkanos-events-settings-v1',JSON.stringify(eventSettings));
const eventState=m=>eventProgress[m.id]||{done:storageRead('dokkanos-mission-done-'+m.id)==='yes',claimed:false};
function eventAllProgress(){const state={...eventProgress};for(const e of teamEvents.events)for(const m of e.missions||[])if(!state[m.id])state[m.id]=eventState(m);return state;}
const eventStatusLabels={active:'En cours',permanent:'Permanent',closed:'Fermé / à son retour',upcoming:'À venir',unknown:'Disponibilité à vérifier'};
function eventRewardText(m){const items=EM.rewards(m);return items.length?items.map(r=>r.amount.toLocaleString('fr-FR')+' × '+r.name).join(' · '):'Récompense non renseignée';}
function eventDate(value,precision){const n=Date.parse(value);return Number.isFinite(n)?new Date(n).toLocaleString('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric',...(precision==='day'?{}:{hour:'2-digit',minute:'2-digit'})}):'';}
function eventRequirementText(r){if(r.kind==='category')return `${r.count} carte(s) ${r.value}`;if(r.kind==='types')return `${r.count} types différents`;if(r.kind==='allowedCards')return 'Uniquement les cartes autorisées pour ce niveau';if(r.kind==='excludeRarity')return 'Sans '+r.value;return `${r.count||1} carte(s) ${r.requiredClass?r.requiredClass+' ':''}${r.value||r.kind}`;}
const eventTabs=[['available','En jeu'],['upcoming','À venir'],['closed','Historique'],['unknown','À vérifier']];
function eventCatalogCard(e,state,index){
 const status=EM.status(e),missions=status==='closed'?e.missions:e.missions.filter(m=>EM.missionAvailable(m));
 const progress=EM.progress({...e,missions},state);
 const date=status==='permanent'?'':eventDate(status==='upcoming'?e.start:e.end,e.datePrecision);
 const timing=status==='unknown'?'Disponibilité à vérifier':date?(status==='upcoming'?'Ouverture le ':status==='closed'?'Terminé le ':'Fin le ')+date:status==='active'?'Fin à confirmer':eventStatusLabels[status];
 const id=teamEsc(e.id),favorite=eventSettings.favorites.includes(e.id);
 const art=window.DokkanEventImages?.render(e,false,index<2)||'';
 const stones=EM.stones({...e,missions},state);
 const resume=progress.completed>0||eventSettings.lastOpened===e.id;
 return `<article class="event-card event-gallery-card">${art}<div class="event-gallery-copy">
 <div class="event-card-top"><span class="event-kind">${teamEsc(e.kind)}</span><button data-event-favorite="${id}" aria-label="${favorite?'Retirer des favoris':'Ajouter aux favoris'}" aria-pressed="${favorite}">${favorite?'★':'☆'}</button></div>
 <h3><button data-event-open="${id}">${teamEsc(e.name)}</button></h3><p class="event-deadline${status==='active'&&Date.parse(e.end)-Date.now()<7*86400000?' urgent':''}">${teamEsc(timing)}</p>
 ${progress.total?`<p class="event-count">${progress.completed===progress.total?'✓ ':''}${progress.completed} / ${progress.total} missions ${stones&&['active','permanent'].includes(status)?`<b>${stones} DS restantes</b>`:''}</p><progress value="${progress.completed}" max="${progress.total}" aria-label="Progression des missions"></progress>`:''}
 <button data-event-open="${id}" class="event-open">${status==='closed'?'Voir l’historique':progress.total&&progress.total===progress.completed?'Voir les missions terminées':resume&&status!=='upcoming'?'Reprendre':'Voir l’événement'}</button></div></article>`;
}
function renderEvents(){
 const host=$('#events main');if(!host)return;
 if(teamEvents.preview&&!eventLoadError){host.innerHTML='<div class="panel"><h2>Événements</h2><p>Chargement des missions et restrictions complètes…</p><button data-event-retry>Réessayer</button></div>';ensureEvents();return;}
 if(eventLoadError&&(teamEvents.preview||!teamEvents.events.length)){host.innerHTML='<p>Missions indisponibles hors connexion. <button data-event-retry>Réessayer</button></p>';return;}
 const events=teamEvents.events||[],state=eventAllProgress();
 const latest=new Set(window.DokkanDownload?.data?.events?.map(x=>x.id)||[]);
 const now=Date.now(),rows=EM.filter(events,eventSettings,state,now).filter(e=>{
  if(eventSettings.latest&&!latest.has(e.id))return false;
  if(eventSettings.finished){
   const missions=e.missions.filter(m=>EM.missionAvailable(m,now));
   if(!missions.length||missions.some(m=>!state[m.id]?.done))return false;
  }
  return true;
 }).filter(e=>!eventSettings.closingSoon||Date.parse(e.end)>now&&Date.parse(e.end)<=now+7*86400000);
 const pageCount=Math.max(1,Math.ceil(rows.length/24));
 eventSettings.page=Math.min(eventSettings.page,pageCount-1);
 const selected=events.find(e=>e.id===eventSettings.selected),families=[...new Set(events.filter(e=>!e.hidden).map(e=>e.kind))].sort();
 host.innerHTML=`<div class="event-heading"><div><span class="eyebrow">GLOBAL · HEURE DE PARIS</span><h2>Événements</h2></div></div>
 <div class="event-calendar-tabs" role="group" aria-label="Disponibilité des événements">${eventTabs.map(([value,label])=>`<button data-event-tab="${value}" aria-pressed="${value===eventSettings.status}">${label}</button>`).join('')}</div>
 <div class="event-quick-filters" role="group" aria-label="Objectifs d’événement"><button data-event-quick="todo" aria-pressed="${eventSettings.todo}">Missions restantes</button><button data-event-quick="closingSoon" aria-pressed="${!!eventSettings.closingSoon}">Ferme sous 7 jours</button>${[['latest','Nouveautés'],['finished','Terminés'],['favorite','★ Favoris']].map(([k,label])=>`<button data-event-quick="${k}" aria-pressed="${!!eventSettings[k]}">${label}</button>`).join('')}</div>
 <div class="event-filters"><input id="eventSearch" aria-label="Rechercher un événement" type="search" placeholder="Événement, catégorie ou mission…" value="${teamEsc(eventSettings.query)}">
 <details id="eventFilterOptions" class="event-filter-options" ${eventFiltersOpen?'open':''}><summary>Filtres</summary><div class="event-filter-fields"><label>Famille<select data-event-setting="kind">${teamOption('','Toutes',eventSettings.kind)}${families.map(k=>teamOption(k,k,eventSettings.kind)).join('')}</select></label><label>Trier<select data-event-setting="sort">${[['deadline','Date de fin'],['stones','Pierres à obtenir'],['name','Nom']].map(([v,l])=>teamOption(v,l,eventSettings.sort)).join('')}</select></label><label><input type="checkbox" data-event-setting="todo" ${eventSettings.todo?'checked':''}> Missions à faire</label><label><input type="checkbox" data-event-setting="favorite" ${eventSettings.favorite?'checked':''}> Mes favoris</label></div></details></div>
 ${eventSettings.status==='closed'?'<p><button data-c-tool="journal">Mes essais et réussites</button></p>':''}${selected?eventDetail(selected,state):''}
 <div class="event-grid">${rows.slice(eventSettings.page*24,(eventSettings.page+1)*24).map((e,i)=>eventCatalogCard(e,state,i)).join('')||'<p>Aucun événement dans cette vue avec ces filtres.</p>'}</div>
 ${pageCount>1?`<div class="event-pagination"><button data-event-page="-1" ${eventSettings.page===0?'disabled':''}>Précédent</button><span>Page ${eventSettings.page+1}/${pageCount}</span><button data-event-page="1" ${eventSettings.page+1>=pageCount?'disabled':''}>Suivant</button></div>`:''}
 <details class="event-data-note"><summary>Source du calendrier</summary><p class="event-source-note">Catalogue Global FR vérifié le ${teamEsc(eventDate(teamEvents.targetedVerifiedAt||teamEvents.verifiedAt,'day')||'jour indiqué dans la source')}. Une disponibilité non confirmée apparaît dans « À vérifier ».</p><p><a href="https://www.dbz-dokkanbattle.com/announcement/107378" target="_blank" rel="noopener">Annonce de la campagne d’automne</a></p>${eventLoadError?'<p role="alert">Chargement indisponible. Rouvre l’app avec une connexion pour récupérer les événements.</p>':''}</details>`;
}
function eventCombatProfile(e,s){const b=TE.bossAnalysis(teamBossData?.profiles?.[s.source],s.notes||[]),p=TE.combatProfile(e,s,b);return '<div class="event-combat-profile"><b>'+teamEsc(p.strategy)+'</b><p class="muted">'+(p.confidence==='estimated'?'Durée estimée selon le format du niveau.':'Durée à confirmer.')+' '+(p.danger==='high'?'Pression élevée : sécuriser les premiers coups.':'')+(p.unknown?' Fiche détaillée de boss incomplète.':'')+'</p></div>';}
function eventDetail(e,state){const stage=(e.stages||[]).find(s=>String(s.id)===eventSettings.stage),missions=(e.missions||[]).filter(m=>EM.matchesStage(m,stage)).filter(m=>!eventSettings.missionTodo||!state[m.id]?.done),p=EM.progress(e,state),missionPages=Math.max(1,Math.ceil(missions.length/40));eventSettings.missionPage=Math.max(0,Math.min(eventSettings.missionPage,missionPages-1));return `<section class="panel event-detail" id="eventDetail">${window.DokkanEventImages?.render(e,true)||''}<div class="event-detail-heading"><div><span>${teamEsc(e.kind)}</span><h3>${teamEsc(e.name)}</h3></div><button data-event-close="true" aria-label="Fermer la fiche">Fermer</button></div>${window.DokkanFightFlow?.eventTop(e,state)||''}${window.DokkanBurst?.render(e)||''}${p.total?`<p>${p.completed}/${p.total} missions réalisées · ${p.claimed} récompenses récupérées</p><label class="mobile-mission-todo"><input type="checkbox" data-event-setting="missionTodo" ${eventSettings.missionTodo?'checked':''}> Seulement les missions à terminer</label>`:''}<p class="event-rewards">${e.stonesTotal!=null?e.stonesTotal+' pierres au total selon la source (niveaux et missions ; non additionnées ici).':'Total des récompenses non renseigné.'}</p>${e.rewards?.length?'<p class="event-rewards">Aperçu des récompenses annoncées (sans addition au total) : '+teamEsc(eventRewardText(e))+'</p>':''}<a href="${teamEsc(e.source)}" target="_blank" rel="noopener">Voir la fiche source et les récompenses de niveaux</a>${e.detailsLoaded===false?'<p class="event-source-note">La source n’a pas répondu : missions, récompenses et restrictions à vérifier.</p>':''}${e.relatedEventId?'<button data-event-open="'+teamEsc(e.relatedEventId)+'">Voir le combat de base</button>':''}${e.rulesCoverage?'<p class="event-source-note">'+teamEsc(e.rulesCoverage)+'</p>':''}${e.teamMode==='special'?'<p class="event-source-note">Mode spécial : vérifie ses règles avant de préparer les cartes. La validation d’une équipe standard ne garantit pas l’éligibilité dans ce mode.</p>':''}${e.notes?.length?`<p>${teamEsc(e.notes.join(' · '))}</p>`:''}<label class="mission-level">Niveau<select data-event-setting="stage">${teamOption('','Tous les niveaux',eventSettings.stage)}${(e.stages||[]).map(s=>teamOption(String(s.id),[s.number?'Niv. '+s.number:'',s.name.replace(/^\d+\s*·\s*/,''),s.difficulty&&!s.name.includes(s.difficulty)?s.difficulty:''].filter(Boolean).join(' · '),eventSettings.stage)).join('')}</select></label>${stage?`<div class="event-combat"><h4>${teamEsc(stage.name)}</h4><p>${teamEsc([stage.difficulty,stage.act!=null?'ACT '+stage.act:''].filter(Boolean).join(' · '))}</p>${stage.rewards?.length?'<p>'+ (e.kind==='Combat Z suprême'?'Première réussite : ':'Pierres de première réussite et objets listés : ')+teamEsc(eventRewardText(stage))+'</p>':''}${stage.source?'<a href="'+teamEsc(stage.source)+'" target="_blank" rel="noopener">Boss et restrictions du niveau</a>':''}<div class="tags">${(stage.requirements||[]).map(r=>'<span>'+teamEsc(eventRequirementText(r))+'</span>').join('')}${stage.disableDodge?'<span>Esquive désactivée</span>':''}</div>${eventCombatProfile(e,stage)}${stage.notes?.length?'<details><summary>Effets ennemis à connaître</summary>'+stage.notes.map(n=>'<p>'+teamEsc(n)+'</p>').join('')+'</details>':''}</div>`:''}<div class="event-team-action"><button class="primary" data-event-team="${teamEsc(e.id)}" ${e.kind==='Pettan Battle'?'disabled':''}>Préparer l’équipe pour ${eventSettings.missions.length?'les '+eventSettings.missions.length+' missions choisies':'ce combat'}</button><p>${e.kind==='Pettan Battle'?'Ce mode utilise des stickers ; consulte la série dans la source.':e.teamMode==='special'?'Le constructeur aide à choisir les cartes pour un combat. Les effectifs et règles de ce mode restent à vérifier.':'La recherche utilise la source choisie dans Équipes : catalogue complet ou Box. Choisis plusieurs missions pour cumuler leurs contraintes.'}</p></div>${e.kind==='Missions quotidiennes'?'<div class="event-pagination"><button data-event-reset-daily="'+teamEsc(e.id)+'">Recommencer le suivi quotidien</button>'+(eventDailyUndo?.event===e.id?'<button data-event-undo-daily="true">Annuler la remise à zéro</button>':'')+'</div><p class="event-source-note">Après le renouvellement des missions en jeu, remets ce suivi local à zéro. Le jeu reste inchangé.</p>':''}<h4>Missions ${stage?'de ce niveau':'de l’événement'}</h4><p>Coche les titres pour préparer une seule équipe. Confirme les réussites et les récompenses après le combat.</p><div class="event-missions">${missions.slice(eventSettings.missionPage*40,(eventSettings.missionPage+1)*40).map(m=>eventMissionCard(e,m,state)).join('')||(!p.total?'<p>Les missions de cet événement ne sont pas renseignées dans DokkanOS. Vérifie-les dans le jeu.</p>':eventSettings.missionTodo?'<p>Aucune mission à terminer avec ce filtre. Décoche le filtre pour revoir les missions terminées.</p>':'<p>Aucune mission renseignée pour ce niveau. Essaie la vue d’ensemble.</p>')}</div>${missionPages>1?'<div class="event-pagination"><button data-event-mission-page="-1" '+(eventSettings.missionPage===0?'disabled':'')+'>Missions précédentes</button><span>'+(eventSettings.missionPage+1)+'/'+missionPages+'</span><button data-event-mission-page="1" '+(eventSettings.missionPage+1>=missionPages?'disabled':'')+'>Missions suivantes</button></div>':''}</section>${window.DokkanBattles?.eventTeams(e.id,eventSettings.stage)||''}${e.kind==='Tenkaichi Budokai'?(window.DokkanTournaments?.render(e.id.split('-').at(-1))||''):''}`;}
function eventMissionCard(e,m,state){const x=state[m.id]||{},selected=eventSettings.missions.includes(m.id);return `<article class="event-mission ${selected?'mission-focus':''} ${x.done?'completed':''}"><div class="event-mission-heading"><label><input type="checkbox" data-event-pick="${teamEsc(m.id)}" ${selected?'checked':''}> <span><small><span data-pick-label>${selected?"Sélectionnée":"Sélectionner"}</span>${m.stageNumber?" · Niveau "+teamEsc(m.stageNumber):""}</small><b>${teamEsc(m.title)}</b></span></label></div>${m.origin?`<p class="event-source-note"><span class="badge neutral">${teamEsc(m.origin.label)}</span> · Mission externe liée à ce combat <a href="${teamEsc(m.origin.source)}" target="_blank" rel="noopener">Voir la source de cette mission</a></p>`:''}${m.description?`<p>${teamEsc(m.description)}</p>`:''}<p class="event-rewards">${teamEsc(eventRewardText(m))}</p><div class="tags">${(m.requirements||[]).map(r=>`<span>${teamEsc(eventRequirementText(r))} · ami ${r.includeFriend?'inclus':'exclu'}</span>`).join('')}</div>${EM.rewards(m).some(r=>r.identified===false&&r.image)?'<div class="event-item-preview">'+EM.rewards(m).filter(r=>r.identified===false&&r.image).map(r=>'<span><img loading="lazy" src="'+teamEsc(r.image)+'" alt="" width="32" height="32"><small>'+teamEsc(r.name)+' × '+r.amount+'</small></span>').join('')+'</div>':''}${m.notes?`<p>${teamEsc(m.notes)}</p>`:''}${m.manualCheck?'<small>Les actions en combat restent à valider en jeu.</small>':''}${m.end&&Date.parse(m.end)<=Date.now()?'<p class="ai-warning">Mission expirée · conservée pour ton historique, pas disponible actuellement.</p>':''}${m.start&&Date.parse(m.start)>Date.now()?'<p class="event-deadline">Disponible dès le '+teamEsc(eventDate(m.start))+'</p>':''}${m.end?'<p class="event-deadline">Fin : '+teamEsc(eventDate(m.end))+'</p>':''}<div class="event-mission-controls"><label><input type="checkbox" data-event-done="${teamEsc(m.id)}" ${x.done?'checked':''}> Réalisée</label><label><input type="checkbox" data-event-claimed="${teamEsc(m.id)}" ${x.claimed?'checked':''} ${!x.done?'disabled':''}> Récompense récupérée</label>${m.combatEventId&&m.combatEventId!==e.id?'<button data-event-open="'+teamEsc(m.combatEventId)+'">Voir le combat concerné</button>':''}${e.kind==='Pettan Battle'?'':`<button data-event-single-team="${teamEsc(m.id)}" data-event-id="${teamEsc(e.id)}" ${eventSettings.missions.length&&!selected?'hidden':''}>${eventTeamLabel()}</button>`}</div></article>`;}
function eventTeamLabel(){
 const count=eventSettings.missions.length;
 return count>1?'Préparer pour les '+count+' missions':'Équipe pour cette mission';
}
function updateEventSelection(ids){
 eventSettings.missions=[...new Set(ids)];
 eventSave();
 const root=document.getElementById('eventDetail');
 if(!root)return;
 const picked=new Set(ids);
 for(const input of root.querySelectorAll('[data-event-pick]')){
  const active=picked.has(input.dataset.eventPick),row=input.closest('.event-mission');
  input.checked=active;
  row.classList.toggle('mission-focus',active);
  row.querySelector('[data-pick-label]').textContent=active?'Sélectionnée':'Sélectionner';
  const action=row.querySelector('[data-event-single-team]');
  if(action){action.hidden=!!picked.size&&!active;action.textContent=eventTeamLabel();}
 }
 const level=root.querySelector('.event-team-action button');
 if(level)level.textContent=picked.size?eventTeamLabel():'Préparer l’équipe pour ce combat';
 const hero=root.querySelector('.fight-event-next');
 if(hero){
  const event=teamEvents.events.find(x=>x.id===eventSettings.selected);
  const progress=Object.fromEntries(event.missions.map(m=>[m.id,eventState(m)]));
  const updated=window.DokkanFightFlow.eventTop(event,progress);
  if(updated)hero.outerHTML=updated;else hero.hidden=true;
 }
 window.DokkanWorkbench?.refreshMissions();
}
async function eventPrepareTeam(eventId,missionIds){
 if(teamEvents.preview)await ensureEvents();
 const source=teamEvents.events.find(x=>x.id===eventId);
 if(!source||source.kind==='Pettan Battle')return;
 missionIds=[...new Set(missionIds)];
 const target=EM.missionTarget(source,eventSettings.selected===eventId?eventSettings.stage:'',missionIds,teamEvents.events);
 if(target.error){window.DokkanExperience?.notify(target.error);return;}
 const e=target.event,stageId=String(target.stage?.id||'');
 if(e.id==='burst-quest-1524')return window.DokkanBurst?.prepare(missionIds);
 window.DokkanTeamLocker?.beginEvent();
 cancelTeamJob();rememberTeam();teamSettings.event=e.id;teamSettings.mission=missionIds[0]||'';teamSettings.eventMissions=[...missionIds];teamSettings.eventStage=stageId;teamSettings.duration='auto';teamSettings.category='';teamSettings.types=0;teamSettings.disableDodge=EM.combine(e,stageId,missionIds).disableDodge;const encounter=teamEncounter();teamSettings.combat=encounter.duration==='short'?'short':encounter.danger==='high'?'survival':'synergy';teamVariants=[];teamStatusText=target.ambiguous?'Plusieurs difficultés possibles. Choisis celle du combat dans Réglages avancés.':'Les critères de composition sont vérifiés ensemble. Confirme les autres conditions en jeu.';saveTeamState();switchView('teams');}
document.addEventListener('input',e=>{if(e.target.id!=='eventSearch')return;const caret=e.target.selectionStart;eventSettings.query=e.target.value;eventSettings.page=0;eventSave();renderEvents();const next=$('#eventSearch');next?.focus();if(caret!==null&&next?.type==='text')next.setSelectionRange(caret,caret);});
document.addEventListener('change',e=>{const d=e.target.dataset;if(d.eventSetting){const key=d.eventSetting;if(!Object.hasOwn(eventSettings,key))return;eventSettings[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(key==='todo'&&eventSettings.todo)eventSettings.finished=false;eventSettings.page=0;if(key==='stage'){
 const event=teamEvents.events.find(x=>x.id===eventSettings.selected);
 const stage=event?.stages?.find(s=>String(s.id)===eventSettings.stage);
 eventSettings.missions=eventSettings.missions.filter(id=>event?.missions.some(m=>m.id===id&&EM.matchesStage(m,stage)));
 eventSettings.missionPage=0;
}eventSave();renderEvents();return;}if(d.eventPick){
 updateEventSelection(e.target.checked?[...eventSettings.missions,d.eventPick]:eventSettings.missions.filter(id=>id!==d.eventPick));
 return;
}const id=d.eventDone||d.eventClaimed;if(!id)return;const m=teamEvents.events.flatMap(e=>e.missions||[]).find(m=>m.id===id);if(!m)return;const old=eventState(m),next={...old};if(d.eventDone){next.done=e.target.checked;if(!next.done)next.claimed=false;storageWrite('dokkanos-mission-done-'+id,next.done?'yes':'no');}else if(next.done)next.claimed=e.target.checked;eventProgress[id]=next;storageWrite('dokkanos-events-progress-v1',JSON.stringify(eventProgress));renderEvents();});
document.addEventListener('click',e=>{
 const key=e.target.closest?.('button')?.dataset.eventQuick;
 if(!['todo','closingSoon','latest','finished','favorite'].includes(key))return;
 eventSettings[key]=!eventSettings[key];if(key==='todo')eventSettings.finished=false;if(key==='finished')eventSettings.todo=false;
 eventSettings.selected='';eventSettings.missions=[];eventSettings.status='available';eventSettings.page=0;eventSave();renderEvents();
 const active=document.querySelector('[data-event-quick="'+key+'"]');active?.scrollIntoView?.({block:'nearest',inline:'nearest'});
});
document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(!b)return;const d=b.dataset;if(d.eventTab){eventSettings.todo=eventSettings.closingSoon=eventSettings.finished=eventSettings.latest=false;eventSettings.status=d.eventTab;eventSettings.selected='';eventSettings.page=0;eventSettings.missions=[];eventSave();renderEvents();$('[data-event-tab="'+d.eventTab+'"]')?.focus();return;}if(d.eventRetry!==undefined){ensureEvents().then(renderEvents);return;}if(d.eventResetDaily){const daily=teamEvents.events.find(x=>x.id===d.eventResetDaily&&x.kind==='Missions quotidiennes');if(daily){eventDailyUndo={event:daily.id,states:daily.missions.map(m=>({id:m.id,state:{...eventState(m)}}))};for(const m of daily.missions)eventConfirmMission(m.id,false);renderEvents();}return;}if(d.eventUndoDaily&&eventDailyUndo){for(const x of eventDailyUndo.states){eventProgress[x.id]=x.state;storageWrite('dokkanos-mission-done-'+x.id,x.state.done?'yes':'no');}storageWrite('dokkanos-events-progress-v1',JSON.stringify(eventProgress));eventDailyUndo=null;renderEvents();return;}if(d.eventMissionPage){eventSettings.missionPage+=Number(d.eventMissionPage);renderEvents();}if(d.eventOpen){if(eventSettings.selected!==d.eventOpen){eventSettings.missionPage=0;eventSettings.stage='';eventSettings.missions=[];}eventSettings.selected=d.eventOpen;eventSettings.lastOpened=d.eventOpen;eventSave();renderEvents();$('#eventDetail')?.scrollIntoView({block:'start',behavior:'smooth'});}if(d.eventClose){eventSettings.missionPage=0;eventSettings.selected='';eventSettings.missions=[];eventSave();renderEvents();}if(d.eventFavorite){eventSettings.favorites=eventSettings.favorites.includes(d.eventFavorite)?eventSettings.favorites.filter(id=>id!==d.eventFavorite):[...eventSettings.favorites,d.eventFavorite];eventSave();renderEvents();}if(d.eventPage){eventSettings.page+=Number(d.eventPage);renderEvents();$('#events')?.scrollIntoView({block:'start'});}if(d.eventTeam)eventPrepareTeam(d.eventTeam,eventSettings.missions);if(d.eventSingleTeam){
 const picked=eventSettings.selected===d.eventId?eventSettings.missions:[];
 const ids=[...new Set([...picked,d.eventSingleTeam])];
 if(!picked.length){eventSettings.missions=ids;eventSave();}
 eventPrepareTeam(d.eventId,ids);
}});
window.addEventListener('dokkanos-events-loaded',()=>{eventLoadError=!!teamEvents.coverage?.error;if($('#events')?.classList.contains('on'))renderEvents();});

function eventConfirmMission(id,done){const m=teamEvents.events.flatMap(e=>e.missions||[]).find(m=>m.id===id);if(!m)return;eventProgress[id]={...eventState(m),done,claimed:done?eventState(m).claimed:false};storageWrite('dokkanos-events-progress-v1',JSON.stringify(eventProgress));storageWrite('dokkanos-mission-done-'+id,done?'yes':'no');}

let eventBatchUndo=null;
function eventPersistBatch(next,ids){
 const values={'dokkanos-events-progress-v1':JSON.stringify(next)};
 for(const id of ids)values['dokkanos-mission-done-'+id]=next[id].done?'yes':'no';
 const before=Object.fromEntries(Object.keys(values).map(k=>[k,storageRead(k)]));
 try{for(const [k,v]of Object.entries(values))if(!storageWrite(k,v))throw Error('La validation groupée n’a pas pu être sauvegardée.');}
 catch(error){let reverted=true;for(const [k,v]of Object.entries(before))try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(e){reverted=false;}throw Error(error.message+(reverted?' Aucun changement conservé.':' Exporte tes données : le stockage est bloqué.'));}
 eventProgress=next;
}
function eventConfirmMissions(eventId,ids,{stage='',claimed=false}={}){
 const event=teamEvents.events.find(e=>e.id===eventId),state=eventAllProgress(),next=window.DokkanWorkbenchModel.batch(event,stage,ids,state,claimed),unique=[...new Set(ids)];
 eventPersistBatch(next,unique);eventBatchUndo={event:eventId,before:Object.fromEntries(unique.map(id=>[id,state[id]||{done:false,claimed:false}])),after:Object.fromEntries(unique.map(id=>[id,next[id]]))};return unique.length;
}
function eventUndoBatch(){
 if(!eventBatchUndo)throw Error('Aucune validation groupée à annuler.');
 const current=eventAllProgress(),undo=eventBatchUndo;
 if(Object.entries(undo.after).some(([id,v])=>JSON.stringify(current[id])!==JSON.stringify(v)))throw Error('Ces missions ont été modifiées depuis : annulation groupée indisponible.');
 eventPersistBatch({...current,...undo.before},Object.keys(undo.before));eventBatchUndo=null;
}

document.addEventListener('toggle',e=>{if(e.target.id==='eventFilterOptions')eventFiltersOpen=e.target.open;},true);

let eventCalendarTimer,lastCalendarCheck=Date.now();
function refreshEventCalendar(force=false){
 clearTimeout(eventCalendarTimer);
 const now=Date.now(),previous=lastCalendarCheck;
 lastCalendarCheck=now;
 let next=Infinity,changed=force;
 const boundary=value=>{
  const time=Date.parse(value);
  if(time>now)next=Math.min(next,time);
  else if(time>previous)changed=true;
 };
 for(const event of teamEvents.events){
  boundary(event.start);
  boundary(event.end);
  if(event.datePrecision==='day'&&EM.status(event,previous)!==EM.status(event,now))changed=true;
  for(const mission of event.missions){
   boundary(mission.start);
   boundary(mission.end);
  }
 }
 if(changed&&document.body.dataset.view==='events'){
  const selected=teamEvents.events.find(e=>e.id===eventSettings.selected);
  if(selected&&eventSettings.status==='available'&&!['active','permanent'].includes(EM.status(selected,now))){
   eventSettings.selected='';
   eventSettings.missions=[];
   eventSave();
  }
  renderEvents();
 }
 if(changed&&document.body.dataset.view==='home')window.DokkanCompanion?.renderHome();
 eventCalendarTimer=setTimeout(refreshEventCalendar,Math.max(1,Math.min(60000,next-now)));
 eventCalendarTimer?.unref?.();
}
window.addEventListener('dokkanos-events-loaded',()=>refreshEventCalendar());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshEventCalendar();});
window.addEventListener('pageshow',()=>refreshEventCalendar());
