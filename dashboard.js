/* DokkanOS 3.2 — présentation et raccourcis. Les validations restent explicites. */
(function(){
'use strict';
const D=window.DokkanDashboardModel,esc=teamEsc,key='dokkanos-dashboard-v1';
const raw=storedJSON(key,{})||{};
const prefs={hidden:Array.isArray(raw.hidden)?raw.hidden.filter(k=>Object.hasOwn(D.sections,k)):[],order:D.order(raw.order),album:raw.album==='detail'?'detail':'grid',seen:typeof raw.seen==='string'?raw.seen:''};
let ledger,activeSlide=0,loadRequested=false;
const save=()=>storageWrite(key,JSON.stringify(prefs));
const icons={
 stones:'M3 9l5-6h8l5 6-9 12zm0 0h18M8 3l4 6 4-6M9 9l3 12 3-12',
 tickets:'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM15 6v2m0 3v2m0 3v2',
 medals:'M4 3h5l4 7M20 3h-5l-4 7M18 15a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM10 15l2 2 3-4',
 kais:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
 tune:'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M12 4v4M6 10v4M14 16v4',
 fight:'M14 2 4 14h7l-1 8 10-13h-7z',
 team:'M12 9a3 3 0 1 1 0-6 3 3 0 1 1 0 6M6 21v-3a6 6 0 0 1 12 0v3M2 18v-3a4 4 0 0 1 4-4m16 7v-3a4 4 0 0 0-4-4',
 cards:'M7 4h13v16H7zM4 6 2 18l3 1M10 8h7m-7 4h5',
 up:'M5 12l7-7 7 7m-7-7v15',
 next:'M9 5l7 7-7 7',check:'M4 12l5 5L20 6',
};
function icon(id){return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';}
const labels={stones:'Pierres Dragon',tickets:'Tickets',kais:'Vieux Kaïo Shin',medals:'Médailles'};
const fmt=n=>n.toLocaleString('fr-FR');
const date=t=>new Date(t).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris',day:'numeric',month:'short'});
const until=t=>!Number.isFinite(t)?'':t-Date.now()<86400000?'Moins de 24 h':'Fin le '+date(t);
const missionAttrs=x=>'data-c-event="'+esc(x.e.id)+'" data-c-mission="'+esc(x.m.id)+'"';
const trigger=(name,attr,label)=>'<button '+attr+' aria-label="'+esc(label)+'">'+icon(name)+'<span>'+esc(label)+'</span></button>';
const dialog=document.createElement('dialog');
dialog.className='dash-sheet';dialog.setAttribute('aria-labelledby','dashTitle');
document.body.append(dialog);
function popup(title,content){
 dialog.innerHTML='<div class="dash-heading"><h2 id="dashTitle">'+esc(title)+'</h2><button data-dismiss aria-label="Fermer">×</button></div>'+content;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function arrange(){
 popup('Organiser mon accueil',prefs.order.map((k,i)=>'<div class="dash-sort"><b>'+D.sections[k]+'</b><button data-hide="'+k+'" aria-label="Afficher '+D.sections[k]+'" aria-pressed="'+!prefs.hidden.includes(k)+'">'+(prefs.hidden.includes(k)?'Masqué':'Visible')+'</button>'+[-1,1].map(step=>'<button data-move="'+i+'" data-step="'+step+'" aria-label="'+(step===1?'Descendre ':'Monter ')+D.sections[k]+'" '+(!prefs.order[i+step]?'disabled':'')+'>'+(step===1?'↓':'↑')+'</button>').join('')+'</div>').join('')+'<button data-default>Ordre initial</button> <button class="primary" data-dismiss>Terminé</button>');
}
function rewards(kind,filter='all',limit=25){
 const group=ledger.groups[kind],ready=group.filter(x=>x.done).reduce((n,x)=>n+x.amount,0);
 const list=group.filter(x=>filter==='all'||x.done===(filter==='ready'));
 if(filter==='owned'){
  const pool=teamOwnedCards(),model=window.DokkanTacticsModel;
  for(let i=list.length-1;i>=0;i--){
   const {e,m}=list[i],stage=model.level(e,m);
   if(!stage||model.assess(pool,EM.combine(e,stage.id,[m.id]))!=='possible')list.splice(i,1);
  }
  list.sort((a,b)=>b.amount-a.amount||a.expires-b.expires);
 }
 if(filter==='max')list.sort((a,b)=>b.amount-a.amount||a.expires-b.expires);
 if(filter==='soon'){
  for(let i=list.length-1;i>=0;i--)if(!Number.isFinite(list[i].expires))list.splice(i,1);
  list.sort((a,b)=>a.expires-b.expires||b.amount-a.amount);
 }
 if(filter.startsWith('level-')){
  const level=filter.slice(6);
  for(let i=list.length-1;i>=0;i--)if(window.DokkanTacticsModel.level(list[i].e,list[i].m)?.difficulty!==level)list.splice(i,1);
  list.sort((a,b)=>b.amount-a.amount||a.expires-b.expires);
 }
 const tabs=[['all','Tout'],['play','À jouer'],['ready','À récupérer']];
 if(kind==='stones')tabs.push(['max','Maximiser mes DS'],['owned','Quotas de ma Box'],['soon','Fin proche']);
 const difficulties=kind==='stones'?[...new Set(group.filter(x=>!x.done).map(x=>window.DokkanTacticsModel?.level(x.e,x.m)?.difficulty).filter(Boolean))].sort():[];
 const levels=difficulties.length?'<details '+(filter.startsWith('level-')?'open':'')+'><summary>Difficulté du niveau</summary><div class="dash-filters">'+difficulties.map(l=>'<button data-loot="stones" data-filter="level-'+esc(l)+'" aria-pressed="'+(filter==='level-'+l)+'">'+esc(l)+'</button>').join('')+'</div></details>':'';
 const top=dialog.scrollTop;
 popup(labels[kind],' <p>'+fmt(ledger.totals[kind]-ready)+' à gagner · '+fmt(ready)+' à récupérer</p><small>Estimation selon tes validations. Une mission liée à plusieurs événements compte une seule fois. Vérifie les conditions en jeu.</small><div class="dash-filters">'+tabs.map(([id,title])=>'<button aria-pressed="'+(filter===id)+'" data-loot="'+kind+'" data-filter="'+id+'">'+title+'</button>').join('')+'</div>'+
 levels+(filter==='owned'?'<small>Filtre indicatif sur les quotas des niveaux identifiés. Leader et conditions de combat à vérifier.</small>':'')+(kind==='stones'?'<p>'+fmt(list.reduce((n,x)=>n+x.amount,0))+' DS dans cette sélection</p>':'')+
 (list.slice(0,limit).map(x=>'<button class="dash-line" '+missionAttrs(x)+'><span><small>'+esc(x.e.name)+'</small><b>'+esc(x.m.title)+'</b><small>'+esc([x.done?'Réussie':'À jouer',until(x.expires),eventRewardText(x.m)].filter(Boolean).join(' · '))+'</small></span><strong>×'+fmt(x.amount)+'</strong></button>').join('')||'<p>Aucune récompense dans cette sélection.</p>')+
 (limit<list.length?'<button data-loot="'+kind+'" data-filter="'+esc(filter)+'" data-limit="'+(limit+25)+'">Voir la suite ('+(list.length-limit)+')</button>':''));
 if(limit>25)dialog.scrollTop=top;
}
function slider(open,state,download){
 const art=window.DokkanEventImages;
 const featured=new Map((download?.events||[]).map((e,i)=>[e.id,i]));
 const slides=open.filter(e=>art?.resolve(art.data,e.artId||e.id))
 .filter(e=>e.missions.some(m=>EM.missionAvailable(m)&&!state[m.id]?.done)||!e.missions.length)
 .sort((a,b)=>(featured.get(a.id)??100)-(featured.get(b.id)??100)||(Date.parse(a.end)||Infinity)-(Date.parse(b.end)||Infinity)).slice(0,6);
 if(!slides.length)return '';
 activeSlide=Math.min(activeSlide,slides.length-1);
 return '<section class="spotlight" aria-label="Événements à la une"><div class="slides">'+slides.map((e,i)=>{
  const amount=EM.stones(e,state);
  return '<button class="slide" data-c-event="'+esc(e.id)+'" aria-label="'+esc(e.name)+'">'+art.render(e,true,i===activeSlide)+'<span><b>'+esc(e.name)+'</b><small>'+esc(until(Date.parse(e.end))||eventStatusLabels[EM.status(e)])+(amount?' · '+amount+' DS restantes':'')+(e.missions.some(m=>m.origin&&m.end&&EM.missionAvailable(m)&&!state[m.id]?.claimed)?' · Missions limitées incluses':'')+'</small></span>'+icon('next')+'</button>';
 }).join('')+'</div>'+(slides.length>1?'<div class="dots">'+slides.map((e,i)=>'<button data-slide="'+i+'" aria-label="Bannière '+(i+1)+'" aria-pressed="'+(i===activeSlide)+'"></button>').join('')+'</div>':'')+'</section>';
}
function bindSlider(host){
 const rail=host.querySelector('.slides');if(!rail)return;
 rail.scrollLeft=rail.clientWidth*activeSlide;
 const dots=host.querySelectorAll('[data-slide]');
 rail.addEventListener('scroll',()=>{
  if(!rail.clientWidth)return;
  activeSlide=Math.round(rail.scrollLeft/rail.clientWidth);
  dots.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===activeSlide)));
 },{passive:true});
}
function render({host,open,state,saved,pool,suggestions,prefs:comp,missionAction,combatAction,resume,victories}){
 const full=teamEvents.events.length&&!teamEvents.preview;
 if(!full&&!loadRequested){loadRequested=true;setTimeout(()=>ensureEvents(),0);}
 const download=window.DokkanDownload?.data;
 ledger=full?D.ledger(open,state):null;
 const additions=(download?.catalogue?.addedIds||[]).slice().reverse().map(verifyCandidate).filter(Boolean);
 const news=[...new Set(additions.map(c=>c.name))].map(name=>additions.find(c=>c.name===name));
 news.push(...additions.filter(c=>!news.includes(c)));
 const fresh=download&&prefs.seen!==download.id;
 const parts={spotlight:slider(open,state,download)};
 const realResume=resume.includes('data-fight-play')||resume.includes('Reprendre l’événement');
 parts.resume=realResume?resume:'';
 parts.loot=ledger?'<section><div class="dash-heading"><h2>Récompenses restantes</h2><small>Selon ton suivi</small></div><div class="dash-loot">'+Object.keys(labels).map(k=>'<button data-loot="'+k+'">'+icon(k)+'<b>'+fmt(ledger.totals[k])+'</b><small>'+labels[k]+'</small></button>').join('')+'</div></section>':
 '<section role="status">'+(teamEvents.coverage?.error?'Missions indisponibles. <button data-dash-retry>Réessayer</button>':'Chargement des récompenses…')+'</section>';
 const actions=ledger?D.priorities(ledger,[...eventSettings.favorites,...(window.DokkanMobileComfort?.prefs.pins||[])],suggestions):[];
 const candidates=window.DokkanMyCollection?.gather().filter(x=>x.todo)||[];
 const row=candidates.sort((a,b)=>b.priority-a.priority)[0];
 const task=row?.tasks.find(t=>t.kind==='todo');
 const recommended=ledger&&pool.length>=6&&!prefs.hidden.includes('today')?window.DokkanTactics?.today(ledger.rows,state)||'':'';
 const daily=recommended+actions.map(x=>{
  return '<button class="dash-line" '+missionAttrs(x)+'><span class="dash-symbol">'+icon(x.done?'check':'fight')+'</span><span><small>'+esc([x.reason,until(x.expires)].filter(Boolean).join(' · '))+'</small><b>'+esc(x.e.name)+'</b><em>'+esc(x.m.title)+'</em></span>'+(x.stones?'<strong>+'+x.stones+' DS</strong>':icon('next'))+'</button>';
 }).join('')+(task?'<button class="dash-line" data-mc-profile="'+esc(row.id)+'">'+teamImage(row.card)+'<span><small>Ma collection</small><b>'+esc(row.card.name)+'</b><em>'+esc(task.label)+'</em></span>'+icon('next')+'</button>':'');
 parts.today='<section><div class="dash-heading"><h2>Que faire aujourd’hui ?</h2><button data-open-view="events">Tout voir</button></div><button data-tac-gains="box">Mes éveils prioritaires</button><div class="day-list">'+(daily||'<button data-open-view="events">Explorer les événements</button>')+'</div></section>';
 parts.newCards=download?'<section><div class="dash-heading"><h2>Dernières cartes</h2><button data-pilot="updates" data-news>'+(fresh?'Nouveau · ':'')+date(download.verifiedAt)+' ↗</button></div><button data-tac-gains="news">Impact sur ma Box</button><div class="dash-strip">'+news.map(c=>'<button data-c-card="'+esc(c.id)+'" data-news>'+teamImage(c)+'<small>'+esc(c.name)+'</small></button>').join('')+'</div></section>':'';
 const pins=saved.filter(s=>comp.pins.includes(s.id)).map(s=>'<button data-c-load-team="'+esc(s.id)+'">'+esc(s.name)+'</button>').join('')+open.filter(e=>eventSettings.favorites.includes(e.id)).map(e=>'<button data-c-event="'+esc(e.id)+'">★ '+esc(e.name)+'</button>').join('');
 parts.shortcuts='<section id="wbHome"><h2>Accès rapides</h2><div class="session-actions">'+trigger('fight',missionAction,'Réussir une mission')+trigger('cards','data-c-tool="plan"','Préparer mes cartes')+trigger('team',combatAction,'Suivi du combat')+'</div><div class="wb-mode-cards">'+['classic','frontier','battlefield'].map((id,i)=>'<button data-wb-resume="'+id+'">'+['Équipe','Frontier','Battlefield'][i]+'</button>').join('')+'</div><div class="dash-pins">'+pins+'</div></section>';
 host.innerHTML='<div class="dashboard session-home"><div class="dash-heading"><div><small class="dash-date">'+new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Paris'})+'</small><h1>Aujourd’hui</h1></div><button data-arrange aria-label="Personnaliser mon accueil">'+icon('tune')+'</button></div>'+prefs.order.filter(k=>!prefs.hidden.includes(k)).map(k=>parts[k]).join('')+
 '<details class="dash-summary"><summary>Ma progression et mes données</summary><p>'+pool.length+' cartes · '+saved.length+' équipes · '+victories+' victoires dans le carnet</p><p>Dernier export préparé · '+(comp.lastExport?date(comp.lastExport):'aucun')+'</p><div class="dash-pins"><button data-c-tool="backup">Sauvegarder</button><button data-c-tool="journal">Carnet</button><button data-c-tool="freshness">Version et données</button><button data-pilot="guide">Copilote</button><button data-c-tool="f2p">Farm F2P</button><button data-pilot="performance">Stockage et réglages</button></div></details></div>';
 bindSlider(host);
}
function layout(){
 document.documentElement.dataset.album=prefs.album;
 document.querySelectorAll('[data-album]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.album===prefs.album)));
}
function quick(button){
 const id=button.dataset.mcCard||button.dataset.catalogOpen;
 const c=verifyCandidate(id);if(!c)return;
 const row=window.DokkanMyCollection.gather().find(x=>x.id===id);
 popup(c.name,'<div class="quick-card">'+teamImage(c)+'<div><b>'+esc(c.rarity+' · '+c.type)+'</b><p>'+esc(c.title)+'</p></div></div><div class="dash-pins"><button data-c-card="'+esc(id)+'">Ouvrir la fiche</button>'+
 (row?'<button data-mc-profile="'+esc(id)+'">Modifier mon profil</button><button data-mc-favorite="'+esc(id)+'">'+(row.favorite?'Retirer des favoris':'Ajouter aux favoris')+'</button>':'')+'<button data-pilot="farmSources" data-pilot-card="'+esc(id)+'">Où farmer</button></div>');
}
let touch,press,suppress;
const gridSelector='#mcResults .mc-open,#missingList [data-catalog-open]';
document.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 const card=e.target.closest(gridSelector),sheet=e.target.closest('#sheet.on');
 if(!card&&!sheet)return;
 if(sheet&&e.target.closest('select,input,textarea,.card-chain,.card-sheet-tabs,.ux-segments,button'))return;
 touch={x:e.clientX,y:e.clientY,card,sheet};
 if(card)press=setTimeout(()=>{suppress=card;touch=null;quick(card);setTimeout(()=>{suppress=null;},700);},500);
});
document.addEventListener('contextmenu',e=>{if(e.target.closest(gridSelector))e.preventDefault();});
document.addEventListener('pointermove',e=>{
 if(!touch)return;
 if(Math.abs(e.clientY-touch.y)>18||(touch.card&&Math.abs(e.clientX-touch.x)>12)){clearTimeout(press);touch=null;}
});
document.addEventListener('pointercancel',()=>{clearTimeout(press);touch=null;});
document.addEventListener('pointerup',e=>{
 clearTimeout(press);
 const t=touch;touch=null;
 if(!t?.sheet||Math.abs(e.clientX-t.x)<65||Math.abs(e.clientY-t.y)>24)return;
 const ids=[...document.querySelector('.view.on').querySelectorAll(gridSelector)].map(b=>b.dataset.mcCard||b.dataset.catalogOpen);
 const i=ids.indexOf(t.sheet.dataset.cardId),next=ids[i+(e.clientX<t.x?1:-1)];
 if(i>=0&&next){openCard('CATALOG-'+next);t.sheet.scrollTop=0;}
});
function strategy(team,e,friend,mission,floaters){
 if(window.DokkanTacticsModel)floaters=window.DokkanTacticsModel.rotationOrder(team,friend,e.rotations);
 const tile=(c,label)=>'<div>'+teamImage(c)+'<small>'+esc(label)+(c._friend?' · Ami':'')+'</small></div>';
 const lanes=e.rotations.map((r,i)=>'<section><b>Duo '+(i+1)+'</b><div>'+tile(r.a,'1')+tile(r.b,'2')+'</div><small>'+r.links.length+' liens communs</small></section>').join('');
 const count=e.cover.filter(x=>x.covered).length;
 const valid=e.check.rows.filter(x=>x.ok&&!x.unknown).length;
 const check=mission.manualCheck||e.check.unknown?'À vérifier':e.check.rows.length?valid+'/'+e.check.rows.length:mission.missions?.length?'En jeu':'Libre';
 const stats=[['Leader',teamLeader?count+'/'+team.length:'À choisir'],['Critères',check],['Liens par duo',e.rotations.map(x=>x.links.length).join(' · ')||'—']];
 return '<div class="dash-metrics">'+stats.map(([name,v])=>'<span><small>'+name+'</small><b>'+v+'</b></span>').join('')+'</div>'+
 (friend?'<button class="dash-friend" data-locker="friend">'+teamImage(friend)+'<span><small>Leader ami · Modifier</small><b>'+esc(friend.name)+'</b></span>'+icon('next')+'</button>':'<button data-locker="friend">Choisir un leader ami</button>')+
 (lanes?'<div class="dash-lanes">'+lanes+'</div><div class="dash-float"><b>Flotteurs</b>'+floaters.map((c,i)=>tile(c,'F'+(i+1))).join('')+'</div>':'')+
 (team.length===6&&lanes?'<button data-strategy>Mode combat · rotations</button>':'');
}
function focusMission(id){
 const root=document.getElementById('eventDetail');
 root?.querySelector('[data-ux-event-tab="missions"]')?.click();
 const card=[...root?.querySelectorAll('[data-event-pick]')||[]].find(c=>c.dataset.eventPick===id)?.closest('.event-mission');
 if(!card)return;
 card.classList.add('mission-focus');
 card.tabIndex=-1;card.focus({preventScroll:true});card.scrollIntoView({block:'center',behavior:'instant'});
}
const top=document.createElement('button');
top.className='dash-top';top.setAttribute('aria-label','Revenir en haut');top.innerHTML=icon('up');top.hidden=true;document.body.append(top);
top.onclick=()=>window.scrollTo({top:0,behavior:'auto'});
let last=0;
window.addEventListener('scroll',()=>{
 const y=Math.max(0,window.scrollY);
 top.hidden=y<700;
 if(Math.abs(y-last)>12||y<60){
  document.body.classList.toggle('dash-down',y>last&&y>140);
  last=y;
 }
},{passive:true});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(suppress===b){e.preventDefault();e.stopImmediatePropagation();suppress=null;return;}
 const d=b.dataset;
 if(dialog.contains(b)&&d.move===undefined&&!d.hide&&!d.loot&&d.default===undefined)dialog.close();
 if(d.dashRetry!==undefined)ensureEvents();
 if(d.slide!==undefined){
  const rail=document.querySelector('.slides');
  rail.scrollTo({left:Number(d.slide)*rail.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 if(d.news!==undefined){prefs.seen=window.DokkanDownload?.data?.id;save();}
 if(d.arrange!==undefined)arrange();
 if(d.default!==undefined||d.move!==undefined||d.hide){
  if(d.default!==undefined){prefs.order=D.order();prefs.hidden=[];}
  else if(d.hide)prefs.hidden=prefs.hidden.includes(d.hide)?prefs.hidden.filter(k=>k!==d.hide):prefs.hidden.concat(d.hide);
  else{
   const i=Number(d.move),j=i+Number(d.step);
   [prefs.order[i],prefs.order[j]]=[prefs.order[j],prefs.order[i]];
  }
  save();window.DokkanCompanion.renderHome();arrange();
 }
 if(d.loot&&ledger)rewards(d.loot,d.filter||'all',Number(d.limit)||25);
 if(d.album){prefs.album=d.album;layout();save();}
 if(d.strategy!==undefined){
  const plan=document.querySelector('#lockerPlan');
  popup('Rotations de combat',plan.querySelector('.dash-lanes').outerHTML+plan.querySelector('.dash-float').outerHTML+(window.DokkanTactics?.turns()||'<p>Alterne les deux duos. Adapte les positions aux attaques du boss.</p>')+'<div class="dash-pins"><button class="primary" data-pilot="combat">Suivre les tours et les SP</button><button data-fight-result>Noter le résultat</button></div>');
 }
},true);
layout();
window.DokkanDashboard={render,strategy,focusMission};
if(document.body.dataset.view==='home')window.DokkanCompanion.renderHome();
})();
