/* DokkanOS: conservative, explainable team analysis. No combat simulation. */
(function(root){
'use strict';
const NORMALIZED=new Map();
const norm=value=>{const s=String(value||'');if(NORMALIZED.has(s))return NORMALIZED.get(s);const n=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();if(NORMALIZED.size>=8192)NORMALIZED.clear();NORMALIZED.set(s,n);return n;};
const ALIASES={
 'dernier recours':'dernier atout','final trump card':'dernier atout','saiyans purs':'saiyan pur','pure saiyans':'saiyan pur',
 'sworn enemies':'ennemi jure','ennemis jures':'ennemi jure','demonic power':'pouvoir demoniaque','puissance demoniaque':'pouvoir demoniaque',
 'majin buu saga':'saga de boo','majin power':'pouvoir de majin','golden fighters':'combattant dore','combattants dores':'combattant dore',
 'famille de goku':'famille de son goku',"goku's family":'famille de son goku','saiyans de sang mele':'saiyan de sang-mele',
 'race saiyan':'race guerriere saiyan','saiyan warrior race':'race guerriere saiyan','prepared for battle':'pare au combat',
 'fierce battle':'combat acharne','legendary power':'pouvoir legendaire','infinite regeneration':'regeneration infinie',
 'big bad bosses':'boss','jugement serein':'jugement froid','genie':'prodiges','intello':'cerveau'
};
const canonical=s=>ALIASES[norm(s)]||norm(s);
const className=s=>norm(s)==='extreme'?'extreme':norm(s);
const TYPES=['AGI','TEC','INT','PUI','END'], aliases={AGL:'AGI',TEQ:'TEC',STR:'PUI',PHY:'END'};
const type=s=>aliases[String(s).toUpperCase()]||String(s).toUpperCase();
const skill=v=>typeof v==='string'?v:Array.isArray(v)?v.map(skill).join(' '):v?.description||'';
const identity=c=>String(c.candidateId||c.id||c.boxId);
const instance=c=>String(c.boxId||identity(c));
const same=(a,b)=>norm(a.name)&&norm(a.name)===norm(b.name);
const links=(a,b)=>same(a,b)?[]:[...new Set(a.links||[])].filter(x=>(b.links||[]).some(y=>canonical(y)===canonical(x)));
const CATEGORY_CACHE=new WeakMap();
const cats=c=>{const key=(c.categories||[]).join('\u0000'),old=CATEGORY_CACHE.get(c);if(old?.key===key)return old.value;const value=new Set((c.categories||[]).map(canonical));CATEGORY_CACHE.set(c,{key,value});return value;};
function quoted(s){return [...s.matchAll(/["«“]([^"»”]+)["»”]/g)].map(x=>x[1]);}
function percentages(s){s=s.replace(/\//g,' et ');const out={hp:0,atk:0,def:0};let found=false;for(const m of s.matchAll(/((?:(?:PV|HP|ATT|ATK|D[EÉ]F|DEF|et|and|,|\s)+))\s*\+\s*(\d+)\s*%/gi)){const k=norm(m[1]),p=+m[2];if(/\b(pv|hp)\b/.test(k))out.hp=p;if(/\b(att|atk)\b/.test(k))out.atk=p;if(/\bdef\b/.test(k))out.def=p;found=true;}return {stats:out,found};}
function selector(s,known){let q=quoted(s),categories=q.length?q:known.filter(c=>norm(s).includes(norm(c)));const types=TYPES.filter(t=>new RegExp('\\b'+t+'\\b','i').test(s)).concat(Object.keys(aliases).filter(t=>new RegExp('\\b'+t+'\\b','i').test(s)).map(type));const n=norm(s),classes=[];if(/extreme|\bext\.|type e\./.test(n))classes.push('extreme');if(/\bsuper\b|type s\.|\bs\.\s*(agi|tec|int|pui|end)/.test(n))classes.push('super');return {categories,types:[...new Set(types)],classes,all:/tous les types|all types/.test(n)};}
function matches(rule,c){const ct=cats(c);if(rule.categories.length)return rule.categories.some(x=>ct.has(canonical(x)));if(rule.types.length||rule.classes.length)return (!rule.types.length||rule.types.includes(type(c.type)))&&(!rule.classes.length||rule.classes.includes(className(c.class)));return rule.all;}
const LEADER_RULE_CACHE=new WeakMap();
function leaderRules(c,known=[]){if(!c)return parseLeaderRules(c,known);const old=LEADER_RULE_CACHE.get(c),key=skill(c.leader);if(old&&old.known===known&&old.key===key&&old.rules===c.teamRules?.leader)return old.value;const value=parseLeaderRules(c,known);LEADER_RULE_CACHE.set(c,{known,key,rules:c.teamRules?.leader,value});return value;}
function parseLeaderRules(c,known=[]){if(c?.teamRules?.leader)return {clauses:c.teamRules.leader,verified:true};const s=skill(c?.leader).replace(/\n/g,' ');if(!s)return {clauses:[],unknown:true};
 // Explicit additional clauses never grant base coverage on their own.
 const split=s.split(/(?:;\s*|\s+(?:et|and)\s+)?(?=(?:PV|HP|ATT|ATK|D[EÉ]F)(?:\s|,|et|and|PV|HP|ATT|ATK|D[EÉ]F)*\+\s*\d+\s*%\s*(?:supplementaires|supplémentaires|en plus|additional))/i);
 const base=split.shift()||'',bonus=split.join(' ');const chunks=base.split(/\s*(?:;|\bou\b|\bor\b)\s*(?=ki\s*\+)/i);let clauses=chunks.map(t=>{const p=percentages(t),r=selector(t,known);return {...r,...p.stats,kind:'base',known:p.found&&(r.categories.length>0||r.types.length>0||r.classes.length>0||r.all)};});
 if(bonus){const p=percentages(bonus);clauses.push({...selector(bonus,known),...p.stats,kind:'bonus',known:p.found});}
 return {clauses,unknown:clauses.some(x=>!x.known),verified:false};}
function leaderCategories(leader,known=[]){return [...new Set(leaderRules(leader,known).clauses.filter(r=>r.kind!=='bonus'&&r.known).flatMap(r=>r.categories||[]))];}
function inCategory(c,category){return !category||cats(c).has(canonical(category));}
const COVERAGE_CACHE=new WeakMap();
function coverage(leader,c,known=[]){if(!leader||!c)return calculateCoverage(leader,c,known);let byCard=COVERAGE_CACHE.get(leader);if(!byCard)COVERAGE_CACHE.set(leader,byCard=new WeakMap());const rules=leaderRules(leader,known),categories=cats(c),key=type(c.type)+':'+className(c.class),old=byCard.get(c);if(old?.rules===rules&&old.categories===categories&&old.key===key)return old.value;const value=calculateCoverage(leader,c,known);byCard.set(c,{rules,categories,key,value});return value;}
function calculateCoverage(leader,c,known=[]){const r=leaderRules(leader,known),base=r.clauses.filter(x=>x.kind!=='bonus'&&x.known&&matches(x,c));if(!base.length)return {covered:false,unknown:!!r.unknown||!r.clauses.length,hp:0,atk:0,def:0,reasons:[]};let best=base.sort((a,b)=>(b.hp+b.atk+b.def)-(a.hp+a.atk+a.def))[0],bonus=r.clauses.filter(x=>x.kind==='bonus'&&x.known&&matches(x,c)),extra={hp:0,atk:0,def:0};bonus.forEach(x=>['hp','atk','def'].forEach(k=>extra[k]=Math.max(extra[k],x[k]||0)));return {covered:true,unknown:!!r.unknown,...Object.fromEntries(['hp','atk','def'].map(k=>[k,(best[k]||0)+extra[k]])),reasons:best.categories.length?best.categories:best.types.length?best.types:best.classes.length?best.classes:['Tous types']};}
// Keep a manually selected Z kit; otherwise the optional projection uses verified available kits.
const PROJECTED_CACHE=new WeakMap();
const REAL_KIT_CACHE=new WeakMap();
function selectCombatCard(c,context={}){const p=c&&!c._friend&&!String(c.boxId||'').startsWith('FRIEND-')?context.realProfiles?.[identity(c)]:null;if(p&&p.awakening&&p.awakening!=='unknown'){if(p.awakening==='base'){if(!c._kitVersion||c._kitVersion==='base')return c;return {...c,...c._baseCombatKit,_kitVersion:'base',_kitProjected:false};}const v=(c.zAwakenings||[]).find(v=>v.kind===p.awakening&&v.verified===true&&v.available!==false&&v.kit);if(v){const old=REAL_KIT_CACHE.get(c);if(old?.variant===v)return old.card;const card={...c,...v.kit,fr:undefined,_kitVersion:v.kind,_kitLabel:v.kind,_kitProjected:false};REAL_KIT_CACHE.set(c,{variant:v,card});return card;}return c;}if(!c||context.useZA!==true||c._kitVersion&&c._kitVersion!=='base')return c;const order={ztur:1,zlr:1,superZtur:2,superZlr:2};const v=(c.zAwakenings||[]).filter(x=>x.verified===true&&x.available!==false&&x.kit&&order[x.kind]).sort((a,b)=>order[b.kind]-order[a.kind])[0];if(!v)return c;const old=PROJECTED_CACHE.get(c);if(old?.variant===v&&old.kit===v.kit)return old.card;const card={...c,...v.kit,fr:undefined,_kitVersion:v.kind,_kitLabel:({ztur:'ZTUR',zlr:'ZLR',superZtur:'Super ZTUR',superZlr:'Super ZLR'})[v.kind],_kitProjected:true};PROJECTED_CACHE.set(c,{variant:v,kit:v.kit,card});return card;}
const SURVIVAL_KIT_CACHE=new WeakMap();
function combatCard(c,context={}){const card=selectCombatCard(c,context),p=card&&!card._friend?context.realProfiles?.[identity(card)]:null;if(context.survival&&p?.survivalVerified&&p.survivalPassive?.trim()){const old=SURVIVAL_KIT_CACHE.get(card);if(old?.text===p.survivalPassive)return old.card;const value={...card,passive:p.survivalPassive,_survivalVerified:true};SURVIVAL_KIT_CACHE.set(card,{text:p.survivalPassive,card:value});return value;}return card;}
function effectWeight(e,context){if(e.state==='active')return 1;if(e.state==='missing'||e.state==='unknown')return 0;const n=norm(e.condition),duration=context.encounter?.duration,short=duration==='short'||(!duration||duration==='unknown')&&context.combat==='short';
 // Enemy/HP/random/one-shot effects do not become guaranteed strength.
 if(/pv|hp|ennemi|enemy|chance|[1１] fois|activation.*active/.test(n))return .15;
 if(/2e|3e|2nd|3rd/.test(n))return .65;
 if(/1re|1er|1st/.test(n))return .45;
 if(/lors de l'attaque|when attacking|ki a (12|18)|au moment d'encaisser/.test(n))return .7;
 if(/chaque attaque|chaque att sp|attaques.*combat|att sp.*combat/.test(n))return short?.25:context.encounter?.duration==='long'?.8:.6;
 if(/tours.*apparition|tour.*apparition/.test(n))return short?.9:context.encounter?.duration==='long'?.25:.45;
 if(/sph.*ki|ki.*24/.test(n))return .35;
 return .2;}
function guaranteedGuard(text){return String(text).split(/\n|;/).some(line=>/garde.*(?:toutes|tous)|guard.*all/.test(norm(line))&&!/chance|probabilite|probability/.test(norm(line)));}
function effectFeatures(text,context={}){const n=norm(text),stats=percentages(text).stats;
 const reduction=Math.min(90,[...n.matchAll(/(?:reduction des degats|damage reduction)[^\d%]{0,24}\+?\s*(\d+)\s*%/g)].reduce((v,x)=>v+Number(x[1]),0));
 const guard=guaranteedGuard(text),dodge=!context.disableDodge&&/esquiv|dodge/.test(n);
 return {stats,reduction,guard,dodge,defense:Math.min(35,stats.def/12)+reduction*.55+(guard?28:0)+(dodge?16:0),offense:Math.min(40,stats.atk/12)+(/critique|critical/.test(n)?10:0)+(/att sp supplementaire|attaque supplementaire|additional/.test(n)?14:0),ki:/ki.*(?:en plus|arc-en-ciel)|changement.*sph/.test(n)?6:0};}
const PASSIVE_CACHE=new WeakMap();
function passive(c,team=[],context={}){const text=skill(c.passive);if(/\*[^*]*(?:alli[eé]|equipe|équipe|team|cat[eé]gorie|category)[^*]*\*/i.test(text))return parsePassive(c,team,context);const key=[text,skill(c.superAttack),skill(c.ultraSuperAttack),context.combat,context.encounter?.duration,!!context.disableDodge,c.links?.length,c.categories?.length,c.categoriesComplete].join(' '),old=PASSIVE_CACHE.get(c);if(old?.key===key)return old.value;const value=parsePassive(c,team,context);PASSIVE_CACHE.set(c,{key,value});return value;}
function parsePassive(c,team=[],context={}){const text=skill(c.passive),sections=text.split(/\*([^*]+)\*/),effects=[],warnings=[];if(sections[0].trim())effects.push({condition:'À vérifier',text:sections[0],state:'unknown'});for(let i=1;i<sections.length;i+=2){const condition=sections[i],n=norm(condition);let state=/effets de base|basic effect|unconditional/.test(n)?'active':'conditional';const requirements=quoted(condition);if(requirements.length&&/alli|equipe|team|categorie|category/.test(n)&&!/tour|rotation|turn|pv|hp|ennemi|enemy|pour chaque|for each/.test(n)){
 const others=team.filter(x=>instance(x)!==instance(c));
 const count=Math.max(0,...requirements.map(r=>others.filter(x=>/categorie|category/.test(n)?cats(x).has(canonical(r)):norm(x.name)===norm(r)).length));
 const needed=Number(n.match(/(?:au moins|at least)\s*(\d+)/)?.[1]||1);
 state=/tous les allies|all allies/.test(n)?(team.length>=7&&team.every(x=>requirements.some(r=>cats(x).has(canonical(r))))?'active':'conditional'):count>=needed?'active':'missing';
 }if(/esquiv|dodge/.test(n)&&context.disableDodge)state='missing';effects.push({condition,text:sections[i+1]||'',state});}
 if(!text)warnings.push('Passif absent : puissance non évaluée.');const active=effects.filter(x=>x.state==='active').map(x=>x.text).join(' '),conditional=effects.filter(x=>x.state!=='active').map(x=>x.text).join(' ');const n=norm(active),all=norm(text),roles=[];const reduction=Math.max(0,...[...n.matchAll(/(?:reduction des degats|damage reduction)[^\d%]{0,20}?\+?\s*(\d+)\s*%/g)].map(x=>+x[1]));const healing=Math.max(0,...[...n.matchAll(/(?:recuperation|recupere|soin|recover)[^\d%]{0,20}?(\d+)\s*%/g)].map(x=>+x[1]));if(healing)roles.push('Soin');const guard=guaranteedGuard(active);const dodge=!context.disableDodge&&/esquiv|dodge/.test(n);if(reduction||guard)roles.push('Protection détectée');if(dodge)roles.push('Esquive');if(/alli[eé]s|allies/.test(n)&&/ki|att|atk|def/.test(n))roles.push('Soutien');if(/critique|critical/.test(n))roles.push('Critique');if(/supplementaire|additional/.test(n))roles.push('Attaques supplémentaires');if(/reanim|reviv/.test(all))roles.push('Réanimation conditionnelle');const timing=temporalKit(c);if(timing.stackDef)roles.push('Accumulation DEF possible');if(timing.stackAtk)roles.push('Accumulation ATT possible');if(context.disableDodge&&/esquiv|dodge/.test(all))warnings.push('Esquive désactivée pour ce combat.');effects.filter(x=>x.state==='missing').forEach(x=>warnings.push('Condition non remplie : '+x.condition));const base=effectFeatures(active,context),projected=effects.filter(e=>e.state==='conditional').map(e=>({e,f:effectFeatures(e.text,context),w:effectWeight(e,context)}));
 const potentialDefense=Math.min(45,projected.reduce((v,x)=>v+x.f.defense*x.w,0)),potentialOffense=Math.min(55,projected.reduce((v,x)=>v+x.f.offense*x.w,0));
 let defense=base.defense+Math.min(15,healing*.3)+potentialDefense,utility=(roles.includes('Soutien')?8:0)+base.ki,offense=base.offense+potentialOffense;
 // Slot 1 cannot rely on bonuses that require launching an attack first.
 const slot1=base.defense+Math.min(24,projected.filter(x=>/1re|1er|avant.*attaque|au moment d.encaisser|tours.*(?:apparition|debut)/.test(norm(x.e.condition))&&!/a partir|ecoule/.test(norm(x.e.condition))).reduce((v,x)=>v+x.f.defense*(/tours?.*(?:apparition|debut)/.test(norm(x.e.condition))&&!/a partir|ecoule|pv|hp|chance|ennemi/.test(norm(x.e.condition))?Math.max(x.w,.8):x.w),0));
 const sa=norm(skill(c.superAttack)+' '+skill(c.ultraSuperAttack));if(/augmente.*def|raises.*def/.test(sa))defense+=/fortement|greatly/.test(sa)?12:8;
 if(potentialDefense>0)roles.push('Protection conditionnelle');return {effects,roles,reduction,healing,guard,defense,slot1,potentialDefense,potentialOffense,utility,offense,conditional:!!conditional,warnings,complete:!!text&&!!c.links?.length&&!!c.categories?.length&&c.categoriesComplete!==false};}
// A sourced threat summary. Unknown effects remain visible, never guessed.
function bossAnalysis(profile,notes=[],target=''){
 const entries=(profile?.phases||[]).flatMap((p,i)=>(p.bosses||[]).map((b,j)=>({...b,key:(profile?.source||'')+'#'+i+':'+j,phase:p.name||'Phase '+(i+1)}))),selected=entries.find(b=>b.key===target),bosses=selected?[selected]:entries;
 const effects=bosses.flatMap(b=>b.effects||[]),specials=bosses.flatMap(b=>(b.supers||[]).flatMap(s=>[s.description,...(s.conditions||[])])),sourceText=[...effects,...(!entries.length?notes:[])],n=norm(sourceText.join(' ')),sa=norm(specials.join(' '));
 const flag=re=>re.test(n),number=v=>Number(String(v||'').replace(/[^\d.]/g,''))||0;
 const out={source:profile?.source||'',verifiedAt:profile?.verifiedAt||'',bosses,entries,selected:!!selected,available:!!entries.length,notes,disableDodge:flag(/annule.*(?:capacite d.esquive|esquive)|desactive.*esquive|attaques infaillibles/),immuneStun:flag(/(?:empeche|annule|immun).*etourdissement|etourdissement impossible/),immuneSeal:flag(/annule.*blocage.*(?:attaques? speciales?|att sp)|blocage.*impossible/),immuneAtk:flag(/annule.*(?:reduction|reduit).*\batt\b/),immuneDef:flag(/annule.*reduction.*\bdef\b|annule.*reduction.*att et.*def/),disableNull:flag(/desactive.*annulation.*attaque speciale/),locks:flag(/verrouille.*(?:deplacement|personnage)|bloque.*deplacement/),kiDisrupt:flag(/ki\s*-\s*\d|sph.*(?:aleatoire|sucrer|bloqu)|transforme.*sph/),seals:/(?:bloque|blocage).*attaque.*speciale/.test(sa),stuns:/etourdi/.test(sa),heals:flag(/recupere.*pv|regenere|regeneration/),growth:sourceText.some(e=>/att\s*\+|augmente.*att/.test(norm(e))&&/chaque tour|chaque fois|chaque attaque|soudainement/.test(norm(e))),bossDodge:flag(/esquive parfois|possible d.esquiver|chances d.esquive/),resistsSuper:flag(/reduit.*degats.*types super/),resistsExtreme:flag(/reduit.*degats.*types extreme/),maxAttack:Math.max(0,...bosses.map(b=>number(b.stats?.ATK))),maxSuper:Math.max(0,...bosses.flatMap(b=>(b.supers||[]).map(s=>number(s.damage)))),maxHits:Math.max(0,...bosses.map(b=>number(b.stats?.['Max att / tour'])))};
 const opening=(profile?.phases||[]).filter(p=>p.name===profile.phases?.[0]?.name).flatMap(p=>p.bosses||[]);out.openingSuper=Math.max(0,...opening.flatMap(b=>(b.supers||[]).map(s=>number(s.damage))));out.openingAttack=Math.max(0,...opening.map(b=>number(b.stats?.ATK)));
 out.phaseCount=new Set((profile?.phases||[]).map(p=>norm(p.name)).filter(Boolean)).size;
 out.categoryHazards=effects.filter(e=>/s.il y a.*(?:perso|personnage).*categorie/i.test(norm(e))&&/\batt\b.*\+\s*\d+/.test(norm(e))).flatMap(e=>quoted(e).map(category=>({category,text:e,percent:Number(e.match(/\+\s*(\d+)\s*%/)?.[1]||0)})));
 out.pressure=Math.min(2,out.maxSuper/5000000+out.maxHits/15+(out.growth?.25:0));return out;
}
function bossTips(b={},mission={}){
 const tips=[],add=(title,detail)=>tips.push({title,detail}),n=norm((b.bosses||[]).flatMap(x=>x.effects||[]).join(' '));
 if(!b.available)add('Profil incomplet','Ces conseils utilisent seulement les effets connus du niveau. Vérifie la fiche ennemie en jeu avant de choisir une protection.');
 if(b.maxSuper)add('Préparer la première position','La fiche indique une spéciale ennemie jusqu’à '+b.maxSuper.toLocaleString('fr-FR')+' de dégâts bruts. Ce chiffre ne correspond pas aux PV que tu perdras. Choisis une protection disponible avant attaque et regarde les coups placés avant ta spéciale.');
 if(b.disableDodge)add('Jouer sans compter sur l’esquive','L’adversaire peut annuler l’esquive. Privilégie une garde ou une réduction de dégâts réellement active ; un bonus obtenu après avoir esquivé peut être inaccessible.');
 if(b.immuneStun||b.immuneSeal||b.immuneAtk||b.immuneDef){const controls=[b.immuneStun?'étourdissement':'',b.immuneSeal?'blocage de spéciale':'',b.immuneAtk?'baisse d’ATT':'',b.immuneDef?'baisse de DÉF':''].filter(Boolean);add('Ne pas miser sur ces contrôles','Immunités recensées : '+controls.join(', ')+'. Construis la survie avec les protections de tes cartes ; ces contrôles ne sécurisent pas le tour contre cet adversaire.');}
 if(b.kiDisrupt)add('Distribuer le ki avant de lancer le tour','Les sphères ou le ki peuvent être perturbés. Priorise la spéciale qui augmente la DÉF, vérifie le seuil exact de ki du passif, puis donne le reste aux autres cartes. Un soutien de ki ou un changement de sphères peut faciliter le départ.');
 if(b.locks)add('Prévoir un placement forcé','Le déplacement peut être verrouillé. Vérifie la protection du personnage bloqué avant de compter sur la rotation idéale. Si les règles autorisent les objets, envisage un soutien défensif avant de lancer un tour dangereux.');
 if(b.disableNull)add('Vérifier l’annulation de spéciale','Le boss peut désactiver l’annulation de spéciale. Prévois une autre protection et relis les conditions de cette aptitude.');
 if(b.stuns||b.seals)add('Protéger les attaques du tour','La spéciale ennemie peut '+[b.stuns?'étourdir':'',b.seals?'bloquer les spéciales':''].filter(Boolean).join(' ou ')+'. Une protection adaptée contre cet effet aide ; ne suppose pas que la carte pourra attaquer ou obtenir sa DÉF de spéciale après avoir été touchée.');
 if(b.heals)add('Éviter un combat qui s’éternise','Une récupération de PV est recensée. Prépare le ki et les aptitudes offensives disponibles pour concentrer les dégâts, tout en gardant un premier personnage protégé. Vérifie le moment et les conditions du soin sur la fiche.');
 if(b.growth)add('Surveiller la montée en puissance','Un bonus d’ATT évolutif est recensé. Consulte son déclencheur : tours écoulés ou attaques encaissées. Réévalue la première position quand le bonus augmente ; les protections suffisantes au départ peuvent ne plus l’être.');
 if(/att\s*-\s*\d.*chaque fois.*attaque.*encaissee/.test(n))add('Exploiter la baisse d’ATT propre au boss','La fiche indique une baisse d’ATT lorsqu’il encaisse des attaques, limitée pendant le tour. Des attaques supplémentaires peuvent aider à construire cette baisse avant les coups placés ensuite ; elle ne protège pas contre les attaques ennemies déjà effectuées.');
 if(/att\s*\+.*pv.*ou moins/.test(n))add('Anticiper le seuil de PV ennemi','Un bonus d’ATT sous un seuil de PV est recensé. Relis le seuil exact ci-dessous et prévois la protection du tour où tu l’atteins. Ne suppose pas que le boss est moins dangereux parce qu’il lui reste peu de PV.');
 if(/degats equivalents.*pv max/.test(n))add('Surveiller les dégâts de PV du niveau','Un effet de dégâts liés aux PV max est recensé. Vérifie les PV après son application et les conditions de tes soins ou actives ; la DÉF ne suffit pas à décrire cet effet.');
 if(b.bossDodge)add('Prévoir des attaques esquivées','L’ennemi peut esquiver. Vérifie ses conditions et privilégie une attaque infaillible seulement si le kit la garantit réellement ; critique et dégâts élevés ne garantissent pas de toucher.');
 if(b.resistsSuper||b.resistsExtreme)add('Tenir compte de la classe résistée','Résistance recensée aux attaques de classe '+[b.resistsSuper?'Super':'',b.resistsExtreme?'Extrême':''].filter(Boolean).join(' ou ')+'. Compare une autre classe si le leader et les missions le permettent, sans sacrifier la protection ni les quotas.');
 for(const r of b.categoryHazards||[])add('Attention à la catégorie « '+r.category+' »','Cette catégorie peut déclencher un bonus ennemi : '+r.text+'. Si elle n’est pas imposée par une mission, compare une composition qui évite ce déclencheur.');
 if(b.maxHits>=8)add('Répartir les nombreuses attaques','Jusqu’à '+b.maxHits+' attaques par tour sont recensées. Vérifie aussi le flottant : un troisième personnage fragile reste exposé. Les bonus après coups reçus ne sont pas acquis avant le premier coup.');
 if(mission.requirements?.length||mission.manualCheck)add('Respecter l’objectif choisi','Garde les catégories, types et cartes imposés. Les actions en combat, limites de tours et restrictions d’objets restent à vérifier dans les conditions de mission ; ne les considère pas validées par la composition seule.');
 if(!tips.length)add('Installer les rotations prudemment','Rassemble les duos progressivement. Vérifie les attaques avant ta spéciale, les bonus temporaires et les conditions de passif à chaque apparition.');
 return tips;
}
function bossFit(c,p,context={}){
 const temporal=encounterFit(c,p,context.encounter),b=context.boss;if(!b)return temporal;let score=temporal.score;const reasons=[...temporal.reasons],warnings=[...temporal.warnings],text=norm(skill(c.passive)+' '+skill(c.superAttack)+' '+skill(c.ultraSuperAttack)),controlText=text.split(/\n|;/).filter(line=>!/(?:annule|immun|empeche).*reduction|sa propre|propre def/.test(line)).join(' '),active=norm(p.effects.filter(e=>e.state==='active').map(e=>e.text).join(' '));
 const protect=p.guard||p.reduction>=30;
 if(b.pressure){score+=Math.min(35,p.slot1*.25*b.pressure);if(protect)reasons.push('Garde ou réduction de base utiles face aux dégâts ennemis recensés.');else if(p.slot1<20)warnings.push('Protection avant attaque limitée face à ce boss.');}
 if(b.disableDodge&&/esquiv/.test(text))warnings.push('Ce combat annule l’esquive : elle ne compte pas dans la protection.');
 const controls=[['immuneStun',/etourdi/,'étourdissement'],['immuneSeal',/(?:bloque|blocage).*attaque.*speciale/,'blocage de spéciale'],['immuneAtk',/(?:reduit|reduction|diminue|baisse).*\batt\b/,'baisse d’ATT'],['immuneDef',/(?:reduit|reduction|diminue|baisse).*\bdef\b/,'baisse de DÉF']];
 for(const [key,re,label]of controls)if(re.test(controlText)){if(b[key]){score-=5;warnings.push('Le boss résiste à : '+label+'.');}else if(b.available){score+=3;reasons.push(label+' possible si l’adversaire du tour y est sensible.');}}
 if(b.kiDisrupt){if(/ki\s*\+|changement.*sph|change.*sph/.test(active)){score+=9;reasons.push('Ki ou changement de sphères de base utiles avec les perturbations de ki.');}else warnings.push('Sphères ou ki perturbés : vérifier le seuil de spéciale.');}
 if(b.locks){score+=Math.min(15,p.slot1*.15);warnings.push('Positions verrouillables : prévoir une protection avant attaque même hors rotation idéale.');}
 if(b.disableNull&&/annul.*attaque.*speciale/.test(text)){score-=8;warnings.push('L’annulation de spéciale peut être désactivée par ce boss.');}
 if(b.stuns&&/(?:immun|annule|empeche).*etourdissement/.test(active)){score+=8;reasons.push('Protection de base contre l’étourdissement détectée.');}
 if(b.seals&&/(?:immun|annule|empeche).*blocage/.test(active)){score+=8;reasons.push('Protection de base contre le blocage de spéciale détectée.');}
 if(b.bossDodge){if(/attaques? infaillibles|ne peu(?:t|vent) pas etre esquiv/.test(active)){score+=10;reasons.push('Attaques de base infaillibles utiles face à l’esquive ennemie.');}else warnings.push('Esquive ennemie recensée : les dégâts ne sont pas garantis.');}
 if(b.burstEffects){
  const burst=b.burstEffects;
  if(burst.atk||burst.special){score+=Math.min(30,p.slot1*.3);if(!protect)warnings.push('Burst : forte hausse ATT ennemie, vérifier la protection avant attaque.');}
  if(burst.threshold||burst.def||burst.hp||burst.reduction){score+=Math.min(30,p.offense*.25);warnings.push('Burst : résistance et seuil de dégâts à franchir. Les dégâts réels de cette carte ne sont pas simulés.');}
  if(burst.ki)warnings.push('Burst : Ki −'+burst.ki+' pour les alliés, minimum 0.');
  if(burst.orbs)warnings.push('Burst : 7 % des PV max perdus par sphère du type avantageux contre ce personnage, sans KO.');
 }
 for(const r of b.categoryHazards||[])if(inCategory(c,r.category))warnings.push('Condition de bonus ennemi liée à ta catégorie : '+r.text);
 if(b.heals||b.growth){score+=Math.min(12,p.offense*.15);reasons.push('Éviter de prolonger le combat : soin ou montée en puissance ennemie recensés.');}
 if(b.resistsSuper&&className(c.class)==='super'||b.resistsExtreme&&className(c.class)==='extreme'){score-=10;warnings.push('Classe résistée par au moins un adversaire sélectionné ; vérifier la route choisie.');}
 return {score,reasons:[...new Set(reasons)],warnings:[...new Set(warnings)]};
}
// A planning estimate, never a simulation of exact turns or incoming damage.
function combatProfile(event={},stage={},boss={},mission={},preference='auto'){
 const evidence=[],name=norm((event.name||'')+' '+(stage.name||'')),difficulty=stage.difficulty||'',phaseCount=boss.phaseCount||0;
 let duration='unknown',confidence='unknown';
 if(/combat furieux|histoire de dragon ball|histoire infinie/.test(name)){duration='long';confidence='estimated';evidence.push('Format du niveau : succession de combats prolongée.');}
 else if(phaseCount>=5){duration='long';confidence='estimated';evidence.push(phaseCount+' phases distinctes recensées.');}
 else if(phaseCount>=2){duration='progressive';confidence='estimated';evidence.push(phaseCount+' phases distinctes recensées ; longueur dépendante de l’équipe.');}
 else if(/battle road|bataille royale|combat z supreme|zone z supreme/.test(norm(event.kind+' '+event.name))){duration='short';confidence='estimated';evidence.push('Format à rencontres courtes : préparer chaque départ.');}
 else if(/normal|difficile|z.hard/.test(norm(difficulty))&&['Histoire','DB Stories','Préparation','Quête'].includes(event.kind)){duration='short';confidence='estimated';evidence.push('Niveau de farming : priorité aux dégâts disponibles rapidement.');}
 else if(boss.available&&phaseCount===1){duration='short';confidence='estimated';evidence.push('Une phase recensée ; sa durée réelle dépend des PV, résistances et dégâts de l’équipe.');}
 const objective=(mission.missions||[mission]).map(m=>m.title||m.description||'').join(' '),turns=norm(objective).match(/(?:en|moins de|maximum de)\s*(\d+)\s*tours?|(?:\b)(\d+)\s*tours?\s*(?:ou moins|max)/),turnLimit=turns?Number(turns[1]||turns[2]):null;if(turnLimit&&turnLimit<=5){duration='short';confidence='estimated';evidence.unshift('Limite de tours dans l’objectif : privilégier une préparation rapide.');}
 if(['short','long','progressive'].includes(preference)){duration=preference;confidence='manual';evidence.unshift('Durée choisie manuellement.');}
 const danger=boss.maxSuper>=3000000||boss.maxAttack>=1000000||boss.maxHits>=8?'high':boss.available?'measured':'unknown';
 const openingDanger=boss.openingSuper>=3000000||boss.openingAttack>=1000000?'high':boss.available?'measured':'unknown',demanding=/super/.test(norm(difficulty))||['Défi','Zone Z suprême','Combat Z suprême','Burst Mode'].includes(event.kind);
 const unknown=!boss.available,urgency=!!(boss.growth||boss.heals),setup=duration==='long'?'extended':duration==='short'?'limited':'uncertain';
 const strategy=duration==='long'?'Accumuler ATT/DÉF tout en sécurisant le départ':duration==='short'?'Dégâts immédiats et protection dès l’entrée':duration==='progressive'?'Installer les cartes avant les phases difficiles':'Équilibre prudent · durée non confirmée';
 return {duration,confidence,turnLimit,difficulty,phaseCount,danger,openingDanger,demanding,unknown,urgency,setup,strategy,evidence,source:stage.source||boss.source||'',stageId:stage.id||'',eventId:event.id||'',limits:'Estimation de préparation : aucun nombre de tours ni dégât subi exact n’est simulé.'};
}
const TEMPORAL_CACHE=new WeakMap();
// A line wrap in the source can separate a stat from its duration.
// Read each increase separately and stop before damage and enemy debuffs.
function superTiming(sa){
 const stats={stackAtk:false,stackDef:false,temporaryAtk:false,temporaryDef:false,temporaryTurns:0,defTurns:0};
 const lead=norm(skill(sa)).split(/inflige|causes/)[0];
 for(const n of lead.split(/[,;]|\bet (?=augmente\b)|\band (?=(?:greatly )?raises\b)/)){
  if(!/\b(?:augmente|raises)\b|\+\s*\d+\s*%/.test(n)||/ennemi|enemy|allies|chance|diminue|lowers/.test(n))continue;
  const turns=Number(n.match(/(?:pendant|for)\s*(\d+)\s*(?:tour|turn)/)?.[1]||0);
  const prefix=turns||/(?:pendant|for).*?(?:tour|turn)/.test(n)?'temporary':'stack';
  if(/\b(?:att|atk)\b/.test(n))stats[prefix+'Atk']=true;
  if(/\bdef\b/.test(n)){stats[prefix+'Def']=true;stats.defTurns=Math.max(stats.defTurns,turns);}
  stats.temporaryTurns=Math.max(stats.temporaryTurns,turns);
 }
 return stats;
}
function temporalKit(c){const key=skill(c.passive)+'\0'+skill(c.superAttack)+'\0'+skill(c.ultraSuperAttack)+'\0'+JSON.stringify(c.supers||[]),old=TEMPORAL_CACHE.get(c);if(old?.key===key)return old.value;
 const sas=[...new Set([skill(c.superAttack),skill(c.ultraSuperAttack),...(c.supers||[]).map(s=>skill(s))].filter(Boolean))];
 const timings=sas.map(superTiming),normal=superTiming(c.superAttack),ultimate=superTiming(c.ultraSuperAttack);
 const stack={atk:timings.some(t=>t.stackAtk),def:timings.some(t=>t.stackDef)};
 const temporary={atk:timings.some(t=>t.temporaryAtk),def:timings.some(t=>t.temporaryDef)};
 const duration=Math.max(0,...timings.map(t=>t.temporaryTurns));
 const text=skill(c.passive),n=norm(text),effects=text.split(/\*([^*]+)\*/),build=[],entry=[],late=[];
 for(let i=1;i<effects.length;i+=2){const condition=norm(effects[i]),row={condition:effects[i],text:effects[i+1]||''};if(/chaque.*(?:attaque|att sp|coup)|attaques.*combat|attaques.*encaiss|apres.*(?:attaque|att sp)/.test(condition))build.push(row);if(/pendant.*tours?.*(?:apparition|debut)|tours?.*(?:apparition|debut)/.test(condition)&&!/a partir|apres \d+.*tours?|ecoule/.test(condition))entry.push(row);if(/a partir du.*tour|apres.*tours?|tours?.*ecoule/.test(condition))late.push(row);}
 const attacks=/attaque.*supplementaire|att sp supplementaire/.test(n),value={normal,ultimate,stackAtk:stack.atk,stackDef:stack.def,temporaryAtk:temporary.atk,temporaryDef:temporary.def,temporaryTurns:duration,buildUp:build.length>0,entry:entry.length>0,late:late.length>0,additional:attacks,build,entryEffects:entry,lateEffects:late};TEMPORAL_CACHE.set(c,{key,value});return value;
}
function encounterFit(c,p,encounter){if(!encounter)return {score:0,reasons:[],warnings:[]};const kit=temporalKit(c),reasons=[],warnings=[];let score=0;
 if(encounter.duration==='long'||encounter.duration==='progressive'){
  const weight=encounter.duration==='long'?1:.55;if(kit.stackDef){score+=24*weight;reasons.push('Accumulation de DÉF sans limite de tours indiquée dans la spéciale : intéressante sur la durée.');}if(kit.stackAtk){score+=15*weight;reasons.push('Accumulation d’ATT sans limite de tours indiquée : intérêt accru quand le combat se prolonge.');}if((kit.stackDef||kit.stackAtk)&&kit.additional){score+=6*weight;reasons.push('Les spéciales supplémentaires peuvent accélérer l’accumulation si leurs conditions sont remplies.');}if(kit.buildUp){score+=9*weight;reasons.push('Bonus à construire progressivement ; conditions à préparer avant la phase difficile.');}if(kit.late){score+=5*weight;reasons.push('Effets tardifs possibles si le combat dure suffisamment.');}if(kit.entry){warnings.push('Protection ou bonus d’entrée temporaires : vérifier leur expiration pendant ce combat.');score-=5*weight;}
 }
 if(encounter.duration==='short'){
  if(kit.stackAtk||kit.stackDef)warnings.push('Peu de temps prévu pour accumuler : les stacks ne sont pas acquis au premier tour.');if(kit.buildUp){score-=9;warnings.push('Bonus à construire : rendement potentiellement limité avant la fin de la rencontre.');}if(kit.late){score-=10;warnings.push('Effet tardif susceptible de rester inaccessible pendant une rencontre courte.');}if(kit.entry){score+=10;reasons.push('Bonus d’entrée temporaires utiles pour une rencontre courte.');}score+=Math.min(12,p.offense*.18);
 }
 if(encounter.danger==='high'){
  score+=Math.min(18,p.slot1*.25);if((kit.stackDef||kit.buildUp)&&p.slot1<25&&encounter.openingDanger==='high'){score-=16;warnings.push('Pression élevée : l’accumulation future ne protège pas contre les premiers coups.');}
 }
 if(encounter.demanding&&encounter.danger!=='high'){score+=Math.min(8,p.slot1*.12);if(p.slot1>=25)reasons.push('Difficulté ou format de défi : protection disponible avant attaque privilégiée.');}
 if(encounter.urgency){if(kit.buildUp||kit.stackAtk||kit.stackDef)warnings.push('Le boss progresse ou se soigne : ne prolonge pas le combat uniquement pour accumuler.');score+=Math.min(8,p.offense*.1);}
 if(kit.temporaryDef&&!kit.stackDef)reasons.push('DÉF de spéciale temporaire : aide après attaque, sans accumulation permanente confirmée.');
 return {score,reasons,warnings};
}

function battleContext(context={},mission={}){return {...context,disableDodge:!!(context.disableDodge||mission?.disableDodge||context.boss?.disableDodge),encounter:context.encounter||null};}
function constraints(team,mission={},friend=null){const rows=[];for(const r of mission.requirements||[]){let cards=r.includeFriend&&friend?[...team,friend]:team;let count=0,need=r.count||1;if(r.kind==='category')count=cards.filter(c=>cats(c).has(canonical(r.value))).length;else if(r.kind==='type'){
  count=cards.filter(c=>type(c.type)===type(r.value)&&(!r.requiredClass||className(c.class)===className(r.requiredClass))).length;
 }else if(r.kind==='class')count=cards.filter(c=>className(c.class)===norm(r.value)).length;else if(r.kind==='card')count=cards.filter(c=>String(c.candidateId||c.id)===String(r.value)).length;else if(r.kind==='cost'){const known=cards.length===7&&cards.every(c=>Number(c.cost)>0);const total=cards.reduce((n,c)=>n+(Number(c.cost)||0),0);rows.push({r,count:total,need:r.value,unknown:!known,ok:known&&total<=r.value});continue;}else if(r.kind==='types'){count=new Set(cards.map(c=>type(c.type)).filter(t=>TYPES.includes(t))).size;need=r.count||5;}else if(r.kind==='excludeRarity'){count=cards.filter(c=>c.rarity===r.value).length;rows.push({r,count,need:0,ok:count===0});continue;}else{rows.push({r,unknown:true,ok:false});continue;}rows.push({r,count,need,ok:count>=need});}return {rows,ok:team.length===6&&rows.every(x=>x.ok),deficit:rows.reduce((s,x)=>s+(x.r.kind==='cost'?(x.unknown?1000:Math.max(0,x.count-x.need)):(x.unknown?0:Math.max(0,x.need-x.count))),0),unknown:!!mission.manualCheck||rows.some(x=>x.unknown)};}
function interactionRows(c,team,rotation=null){const rules=[...(c.teamRules?.interactions||[])];
 // Official passive headings also describe rotation composition on cards without manual rules.
 if(!rules.length){const sections=skill(c.passive).split(/\*([^*]+)\*/);for(let i=1;i<sections.length;i+=2){const condition=sections[i],n=norm(condition),categories=quoted(condition);if(!categories.length||!/categorie|category/.test(n)||!/allies attaquants|meme tour|same turn|attacking.*turn/.test(n)||/ennemi|enemy|pour chaque|for each/.test(n))continue;const min=Number(n.match(/(\d+)\s*(?:persos|personnages|allies|characters)/)?.[1]||1);rules.push({id:'passive-'+i,kind:'category',scope:'rotation',categories,class:/classe extreme|extreme class/.test(n)?'extreme':/classe super|super class/.test(n)?'super':'',min,includeSelf:min>=3,label:condition,weight:12});}}
 return rules.map(rule=>{
 const all=rule.scope==='rotation'&&rotation?rotation:team;
 const pool=(rule.includeSelf===false?all.filter(x=>instance(x)!==instance(c)):all).filter(x=>!rule.class||className(x.class)===className(rule.class));
 let matching=[];
 if(rule.kind==='name')matching=pool.filter(x=>(rule.names||[]).some(n=>norm(x.name).includes(norm(n)))&&!(rule.excludeNames||[]).some(n=>norm(x.name).includes(norm(n))));
 else if(rule.kind==='allCategory')matching=pool.filter(x=>(rule.categories||[]).some(n=>cats(x).has(canonical(n))));
 else {matching=(rule.categories||[]).map(n=>pool.filter(x=>cats(x).has(canonical(n)))).sort((a,b)=>b.length-a.length)[0]||[];}
 const satisfied=rule.kind==='allCategory'?all.length>=7&&matching.length===pool.length:matching.length>=(rule.min||1);
 const state=rule.scope==='rotation'&&!rotation?(satisfied?'possible':'missing'):(satisfied?'available':rule.kind==='allCategory'&&all.length<7?'unknown':'missing');
 return {card:c,rule,state,count:matching.length,partners:matching.map(identity),weight:rule.weight||10};
 });}
function supportMatches(rule,c){return (!rule.class||className(c.class)===className(rule.class))&&(!rule.types?.length||rule.types.includes(type(c.type)))&&(!rule.categories?.length||rule.categories.some(n=>cats(c).has(canonical(n))))&&(!rule.names?.length||rule.names.some(n=>norm(c.name).includes(norm(n))))&&!(rule.excludeNames||[]).some(n=>norm(c.name).includes(norm(n)));}
function supports(c,team,options={}){
 const context=battleContext(options.context||{}),rotation=options.rotation,position=options.position,declared=c.teamRules?.support||[],rows=[];
 for(const [i,r]of declared.entries()){if(r.requiresAllCategory&&!(team.length>=7&&team.every(t=>cats(t).has(canonical(r.requiresAllCategory)))))continue;rows.push({...r,dodge:context.disableDodge?0:r.dodge,id:'declared-'+i,weight:r.scope==='rotation'&&!rotation?.4:1,timing:'start',label:r.label||'Soutien du passif'});}
 const p=passive(c,team,context),effects=declared.length?[]:p.effects;
 const superEffects=[['SP',c.superAttack],['Ultra-SP',c.ultraSuperAttack]].filter(([,s])=>skill(s)).map(([label,s])=>({condition:label+' lancée · ki requis à atteindre',text:skill(s),state:'conditional',special:label}));
 for(const e of [...effects,...superEffects]){
  if(e.state==='missing')continue;
  const lines=e.text.replace(/\n(?!\s*[-•])/g,' ').split(/\n|;/).map(s=>s.replace(/^\s*[-•]\s*/,'').trim()).filter(Boolean);
  for(const [i,line]of lines.entries()){
   const n=norm(line),hn=norm(e.condition);if(!/pour (?:tous |toutes )?(?:les |des )?(?:allies|persos|personnages)|pour soi et|for (?:all )?allies|all allies|pour ["«]/.test(n))continue;
   const stats=percentages(line).stats,ki=Number(n.match(/ki\s*\+\s*(\d+)/)?.[1]||0),crit=Number(n.match(/(?:coup critique|critical).*?\+\s*(\d+)\s*%/)?.[1]||0),reduction=Number(n.match(/reduction des degats.*?\+\s*(\d+)\s*%/)?.[1]||0),dodge=context.disableDodge?0:Number(n.match(/(?:esquive|dodge).*?\+\s*(\d+)\s*%/)?.[1]||0);
   if(!stats.atk&&!stats.def&&!ki&&!crit&&!reduction&&!dodge)continue;
   const target=line.match(/pour[\s\S]*$/i)?.[0]||line,q=quoted(target),categories=/categorie|category/.test(norm(target))?q:[],names=categories.length?[]:q;
   // An explicit but unreadable target never becomes an unrestricted team-wide buff.
   if(/categorie|category|nom comprend|name includes/.test(norm(target))&&!q.length)continue;
   const types=/type /.test(norm(target))?selector(target,[]).types:[],cls=/classe extreme|extreme class/.test(norm(target))?'Extrême':/classe super|super class/.test(norm(target))?'Super':'';
   const slots=positionSlots(e.condition+' '+line);if(position&&slots.length&&!slots.includes(position))continue;
   const attacking=e.special||/lors de l.attaque|en attaquant|when attacking/.test(hn+' '+n),hit=/au moment d.encaisser/.test(hn),future=/chaque.*(?:encaissee|esquive)|apres avoir|a partir|apparition|ecoule|\bpv\b|\bhp\b|sph|ki a|chance/.test(hn)||/rarement|parfois|sometimes/.test(n);
   const timing=e.special?'special':future?'conditional':hit?'hit':attacking?'attack':'start';
   let weight=e.special?.5:e.state==='active'?1:.3;
   if(slots.length)weight=position&&!future?1:.35;
   const qs=quoted(e.condition);
   if(/par allie|pour chaque allie|per ally/.test(hn)&&qs.length&&!team.some(x=>instance(x)!==instance(c)&&qs.some(q=>/categorie|category/.test(hn)?cats(x).has(canonical(q)):norm(x.name).includes(norm(q)))))continue;
   if(/allies attaquants|meme tour|same turn/.test(hn)&&qs.length){
    const pool=rotation||team,min=Number(hn.match(/(\d+)\s*(?:persos|personnages|allies)/)?.[1]||1),eligible=min>=3?pool:pool.filter(x=>instance(x)!==instance(c));
    const count=eligible.filter(x=>qs.some(q=>/categorie|category/.test(hn)?cats(x).has(canonical(q)):norm(x.name).includes(norm(q)))).length;
    if(rotation&&count<min)continue;weight=rotation&&!future?1:.3;
   }
   if(future)weight=Math.min(weight,context.encounter?.duration==='short'?.1:.25);
   if(attacking||hit)weight=Math.min(weight,.5);
   rows.push({id:(e.special||e.condition)+':'+i,categories,names,types,class:cls,atk:stats.atk,def:stats.def,ki,crit,reduction,dodge,scope:'rotation',weight,timing,label:e.condition,text:line,special:e.special||''});
  }
 }
 return rows.flatMap(rule=>(rotation||team).filter(t=>instance(t)!==instance(c)&&supportMatches(rule,t)).map(target=>({source:c,target,rule,conditional:rule.weight<1,value:((rule.atk||0)*.06+(rule.def||0)*.09*(context.combat==='survival'?1.5:1)+(rule.ki||0)*1.8+(rule.crit||0)*.04+(rule.reduction||0)*.6+(rule.dodge||0)*.12)*rule.weight}))).filter(x=>x.value>0);
}
function supportScore(rows,limit=2){const groups=new Map();for(const x of rows){const key=instance(x.source)+':'+x.rule.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x);}
 const specials=new Map();let score=0;
 for(const group of groups.values()){const value=group.sort((a,b)=>b.value-a.value).slice(0,limit).reduce((s,x)=>s+x.value,0),x=group[0];if(x.rule.special){const key=instance(x.source);if(!specials.has(key))specials.set(key,new Map());const by=specials.get(key);by.set(x.rule.special,(by.get(x.rule.special)||0)+value);}else score+=value;}
 return score+[...specials.values()].reduce((s,by)=>s+Math.max(0,...by.values()),0);
}
function synergy(team,friend=null,context={}){const all=friend?[...team,friend]:team;
 const support=all.flatMap(c=>supports(c,all,{context})),interactions=team.flatMap(c=>interactionRows(c,all));
 let linkTotal=0;const matrix=team.map((a,i)=>team.map((b,j)=>{const common=i===j?[]:links(a,b);if(j>i)linkTotal+=common.length;return common}));
 return {matrix,linkTotal,support,interactions,score:supportScore(support)+interactions.reduce((n,x)=>n+(x.state==='available'?x.weight:x.state==='possible'?x.weight*.35:x.state==='missing'?-x.weight*.3:0),0)};
}
// Placement is a timing estimate, not a damage simulator. Future stacks never protect the first hit.
function positionSlots(text){const n=norm(text),out=[];if(!/position|slot|attacking.*(?:first|second|third)/.test(n))return out;for(const [p,re]of [[1,/\b1(?:re|er|ere|st)\b|premiere|first/],[2,/\b2(?:e|eme|nd)\b|deuxieme|second/],[3,/\b3(?:e|eme|rd)\b|troisieme|third/]])if(re.test(n))out.push(p);return out;}
function placementProfile(c,position=1,team=[],context={},rotation=null){
 context=battleContext(context);const p=passive(c,team,context),rows=[],warnings=[],rotationCards=rotation||team;
 for(const e of p.effects){let state=e.state;const hn=norm(e.condition),qs=quoted(e.condition);
  if(qs.length&&/allies attaquants|meme tour|same turn|attacking.*turn/.test(hn)&&!/ennemi|enemy/.test(hn)){
   const min=Number(hn.match(/(\d+)\s*(?:persos|personnages|allies|characters)/)?.[1]||1),pool=(min>=3?rotationCards:rotationCards.filter(x=>instance(x)!==instance(c))).filter(x=>!/classe extreme|extreme class/.test(hn)||className(x.class)==='extreme').filter(x=>!/classe super|super class/.test(hn)||className(x.class)==='super');
   const count=pool.filter(x=>qs.some(q=>/categorie|category/.test(hn)?cats(x).has(canonical(q)):norm(x.name).includes(norm(q)))).length;
   state=rotation?(count>=min?'active':'missing'):'conditional';
  }
  if(state==='missing')continue;
  const lines=e.text.replace(/\n(?!\s*[-•])/g,' ').split(/\n|;/).map(s=>s.replace(/^\s*[-•]\s*/,'').trim()).filter(Boolean);
  for(const text of lines){const n=norm(text),headSlots=positionSlots(e.condition),lineSlots=positionSlots(text),slots=lineSlots.length?lineSlots:headSlots;if(headSlots.length&&!headSlots.includes(position)||slots.length&&!slots.includes(position))continue;
   if(/reduction des degats[^%]{0,35}-\s*\d+\s*%/.test(n)){warnings.push('Réduction de dégâts décroissante : vérifier sa valeur au tour actuel.');continue;}
   // Position-conditional ally support matters, but never becomes personal DEF.
   const allyOnly=/(?:pour tous les allies|all allies)/.test(n)&&!/pour soi|self/.test(n);
   const trigger=hn+' '+n,attack=/en attaquant|lors de l.attaque|when attacking|when performing|ki a \d+.*attaque|apres.*(?:son attaque|avoir attaque|avoir lance une|att sp lancee)|after attacking/.test(trigger);
   const build=/chaque.*(?:encaissee|esquive|att sp|attaque portee)|apres.*(?:encaisse|esquive)|a partir|ecoule|after receiving|after dodging|\d+.*(?:attaques|att sp).*(?:lance|effectue|encaisse)|after performing \d+/.test(trigger);
   const before=/avant.*(?:perso.*attaque|son attaque|d.attaquer|d.encaisser|de subir)|before.*(?:attack|receiving)/.test(trigger)&&!build;
   const onHit=/au moment d.encaisser|when receiving/.test(trigger)&&!build;
   const timing=build?'build':before?'before':onHit?'hit':attack?'attack':'start';
   const random=/chance|probabilite|sometimes|probability/.test(trigger)&&!/garantie/.test(trigger),restricted=/\bpv\b|\bhp\b|s.il y a.*ennemi|contre.*ennemi|face.*ennemi|enemy.*category|att sp de type|attaque speciale de type|sph|ki a|apparition|\[1 fois\]|par allie|pour chaque|(?:pendant|partir|apres).*tours?/.test(hn)||state==='unknown';
   const composed=state==='active'&&!restricted&&!build||!restricted&&!build&&!/esquiv/.test(hn)&&(slots.length||before||onHit||attack);
   let weight=composed?1:Math.min(.5,effectWeight({...e,state:'conditional'},context));if(random)weight*=.35;if(build)weight=Math.min(weight,.3);
   // A before-dodge bonus is conditional; it is not a permanent dodge rate.
   if(/avant.{0,40}(?:n.esquive|d.esquiver|son esquive)/.test(trigger)){weight=Math.min(weight,.45);warnings.push('Bonus d’esquive limité : vérifier sa condition pendant le tour.');}
   const f=effectFeatures(text,context),dodge=!allyOnly&&!context.disableDodge&&/esquiv|dodge/.test(n),defense=allyOnly?0:Math.min(18,f.stats.def/18)+f.reduction*.5+(f.guard?25:0)+(dodge?12:0),offense=allyOnly?0:Math.min(18,f.stats.atk/25)+(/supplementaire|additional|critique|critical/.test(n)?8:0);
   const targetCategories=quoted(text),targets=rotationCards.filter(x=>instance(x)!==instance(c)&&(!targetCategories.length||targetCategories.some(q=>cats(x).has(canonical(q))))&&(!/classe extreme/.test(n)||className(x.class)==='extreme')&&(!/classe super/.test(n)||className(x.class)==='super'));
   const support=allyOnly?(f.stats.atk*.06+f.stats.def*.09+Number(n.match(/ki\s*\+\s*(\d+)/)?.[1]||0)*1.8)*targets.length:0;
   const relevant=defense||offense||support||/ki\s*\+/.test(n);if(!relevant)continue;
   rows.push({condition:e.condition,text,timing,position:slots,weight,guaranteed:weight===1&&!random,defense,offense,support,guard:!allyOnly&&f.guard,reduction:allyOnly?0:f.reduction,dodge});
  }
 }
 const before=rows.filter(r=>['start','before','hit'].includes(r.timing)),after=rows.filter(r=>r.timing==='attack'),build=rows.filter(r=>r.timing==='build'),kit=temporalKit(c);
 const preDefense=before.reduce((s,r)=>s+r.defense*r.weight,0),postDefense=after.reduce((s,r)=>s+r.defense*r.weight,0)+(kit.stackDef||kit.temporaryDef?10:0),offense=rows.reduce((s,r)=>s+r.offense*r.weight,0);
 const guaranteedProtection=before.some(r=>r.guaranteed&&(r.guard||r.reduction>0));
 const positionBonus=rows.filter(r=>r.position.length).reduce((s,r)=>s+(r.defense*.65+r.offense*.7+r.support*.7)*r.weight,0);
 const retention=(kit.stackDef?12:0)+(kit.stackAtk?7:0)+(build.length?8:0),long=context.encounter?.duration==='long';
 const score=position===1?preDefense*(1+(context.boss?.pressure||0)*.4)+offense*.15+positionBonus:preDefense*.3+postDefense*.7+offense*.35+positionBonus+(position===2?retention*(long?1:.5):-retention*(long?1:.4));
 const summarize=r=>(r.weight<1?'À condition de '+r.condition.replace(/\n/g,' ').trim()+' : ':'')+r.text.replace(/\s+/g,' ').trim();
 const details=rows.map(r=>({timing:r.timing,text:summarize(r)}));
 const brief=r=>r.text.replace(/\s+/g,' ').trim()+(r.weight<1?' (condition à vérifier)':'');
 const parts=[],pos=rows.find(r=>r.position.length);if(pos)parts.push('Bonus de position : '+brief(pos));
 const safe=before.filter(r=>r.guard||r.reduction||r.dodge).sort((a,b)=>Number(b.guaranteed)-Number(a.guaranteed)||b.defense*b.weight-a.defense*a.weight)[0],hit=before.find(r=>r.timing==='hit'&&r.defense);if(safe&&safe!==pos)parts.push((safe.timing==='hit'?'Au moment du coup : ':'Avant d’attaquer : ')+brief(safe));else if(!safe&&hit&&hit!==pos)parts.push('Au moment du coup : '+brief(hit));
 for(const [label,t] of [['SP',kit.normal],['Ultra-SP',kit.ultimate]]){
  if(t.stackDef)parts.push('Après '+(label==='SP'?'la SP':'l’Ultra-SP')+' · cumul de DÉF possible.');
  if(t.temporaryDef)parts.push('Après '+(label==='SP'?'la SP':'l’Ultra-SP')+' · hausse de DÉF temporaire.');
 }
 if(after.some(r=>r.defense))parts.push('Après avoir attaqué : bonus de DÉF du passif.');
 if(build.length)parts.push('Montée en puissance : bonus non acquis au départ.');
 if(context.disableDodge&&/esquiv|dodge/.test(norm(skill(c.passive))))warnings.unshift('Esquive annulée dans ce combat, y compris les bonus qui exigent une esquive.');
 if(position===1&&!guaranteedProtection)warnings.push('Premiers coups : aucune garde ou réduction garantie détectée à ce moment.');
 if(position!==1&&postDefense>0)warnings.push('Les bonus après attaque ne protègent pas les coups reçus avant elle, même en position '+position+'.');
 if(!parts.length)parts.push(position===1?'Meilleur profil avant attaque du duo ; protection à vérifier.':position===3?'Flottant : vérifier les coups placés avant sa propre attaque.':'Partenaire du duo pour ses attaques et ses liens.');
 return {position,score,preDefense,postDefense,offense,guaranteedProtection,rows,details,summary:parts.slice(0,3),warnings:[...new Set(warnings)]};
}
function rotations(team,friend=null,context={}){context=battleContext(context);const cards=friend?[...team,friend]:team;if(cards.length<4)return[];const pairs=[],placementCache=new Map(),placement=(c,pos,rot)=>{const key=instance(c)+':'+pos+':'+rot.map(instance).sort().join('|');if(!placementCache.has(key))placementCache.set(key,placementProfile(c,pos,cards,context,rot));return placementCache.get(key);};
 for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
  let a=cards[i],b=cards[j],pa=passive(a,cards,context),pb=passive(b,cards,context),common=links(a,b);
  let first=a,second=b;
  let third=null,interactionScore=-Infinity;
  const supportOf=rot=>supportScore(rot.flatMap((c,k)=>supports(c,cards,{rotation:rot,position:k+1,context})));
  for(const floater of cards.filter((_,k)=>k!==i&&k!==j))for(const [x,y]of [[a,b],[b,a]]){const rot=[x,y,floater],placements=rot.map((c,k)=>placement(c,k+1,rot));const score=placements[0].score+placements[1].score+placements[2].score*.35+supportOf(rot)+rot.flatMap(c=>interactionRows(c,cards,rot)).reduce((n,x)=>n+(x.state==='available'?x.weight:x.state==='missing'?-x.weight*.2:0),0);if(score>interactionScore){interactionScore=score;third=floater;first=x;second=y;}}
  const rows=[a,b,...(third?[third]:[])].flatMap(c=>interactionRows(c,cards,[a,b,...(third?[third]:[])]));
  pairs.push({a:first,b:second,third,interactions:rows,indices:[i,j],links:common,score:(context.preferredDuo?.length===2&&context.preferredDuo.every(k=>[instance(a),instance(b)].includes(k))?50:0)+common.length*(context.boss?.pressure?7:10)+Math.min(pa.defense,pb.defense)*.2+interactionScore,uncertain:!placement(first,1,[first,second,third]).guaranteedProtection});
 }
 let best=[],score=-Infinity;for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++){if(pairs[i].indices.some(x=>pairs[j].indices.includes(x)))continue;const n=pairs[i].score+pairs[j].score;if(n>score){score=n;best=[pairs[i],pairs[j]];}}const fixed=new Set(best.flatMap(r=>[instance(r.a),instance(r.b)]));
 // Assign consecutive turns together: one instance cannot float on both.
 const floaters=cards.filter(c=>!fixed.has(instance(c))),options=best.map(r=>{
  const choices=[];
  for(const c of floaters)for(const [a,b]of [[r.a,r.b],[r.b,r.a]]){const rotation=[a,b,c],rows=rotation.flatMap(x=>interactionRows(x,cards,rotation)),placements=rotation.map((x,i)=>placement(x,i+1,rotation)),value=placements[0].score+placements[1].score+placements[2].score*.35+rows.reduce((n,x)=>n+(x.state==='available'?x.weight:0),0)+supportScore(rotation.flatMap((x,k)=>supports(x,cards,{rotation,position:k+1,context})));choices.push({a,b,third:c,interactions:rows,placements,uncertain:!placements[0].guaranteedProtection,value});}
  if(floaters.length<2){const rotation=[r.a,r.b],placements=rotation.map((x,i)=>placement(x,i+1,rotation));choices.push({a:r.a,b:r.b,third:null,interactions:rotation.flatMap(x=>interactionRows(x,cards,rotation)),placements,uncertain:!placements[0].guaranteedProtection,value:placements.reduce((n,x)=>n+x.score,0)});}
  return choices;
 });
 let assignment=null,assignedCount=-1,assignmentScore=-Infinity;
 if(best.length===2)for(const a of options[0])for(const b of options[1]){if(a.third&&b.third&&instance(a.third)===instance(b.third))continue;const count=Number(!!a.third)+Number(!!b.third),value=a.value+b.value;if(count>assignedCount||count===assignedCount&&value>assignmentScore){assignment=[a,b];assignedCount=count;assignmentScore=value;}}
 if(assignment)assignment.forEach(({value,...choice},i)=>Object.assign(best[i],choice));
 return best;
}
function preparationScore(c,context={}){const p=context.realProfiles?.[identity(c)];if(!p||c._friend)return 0;const potential=Number.isFinite(p.potential)?Math.max(0,Math.min(100,p.potential))/100*4:0,sa=Number.isFinite(p.sa)&&c.maxSALevel?Math.min(1,p.sa/c.maxSALevel)*4:0,levels=(c.links||[]).map(l=>p.links?.[l]).filter(v=>Number.isInteger(v)&&v>=1&&v<=10);return potential+sa+(levels.length?levels.reduce((n,v)=>n+v,0)/Math.max(1,(c.links||[]).length)/10*4:0);}
function evaluate(team,leader,friend,mission,known,context={}){context=battleContext(context,mission);team=team.map(c=>combatCard(c,context));leader=combatCard(leader,context);friend=combatCard(friend,context);const check=constraints(team,mission,friend),profiles=team.map(c=>passive(c,friend?[...team,friend]:team,context)),cover=team.map(c=>coverage(leader,c,known)),friendCover=friend?team.map(c=>coverage(friend,c,known)):[];const defensiveWeight=context.combat==='survival'?1.7:context.combat==='short'?.7:1,offensiveWeight=context.combat==='short'?1.7:1;let score=cover.reduce((n,x)=>n+(x.covered?100+(x.hp+x.atk+x.def)/12:-300),0);score+=friendCover.reduce((n,x)=>n+(x.covered?20+(x.hp+x.atk+x.def)/12:-120),0);score+=profiles.reduce((n,x)=>n+x.defense*defensiveWeight+x.offense*offensiveWeight+x.utility-(x.complete?0:15),0);const rot=context.quick?[]:rotations(team,friend,context),syn=synergy(team,friend,context);const linkWeight=context.combat==='links'?7:context.combat==='synergy'?3:1.5;score+=syn.linkTotal*linkWeight+syn.score*(context.combat==='synergy'?1.6:1);score+=rot.reduce((n,p)=>n+p.score*.35,0);
 // A weak sixth unit remains a liability even when it shares seven links.
 const bossFits=team.map((c,i)=>bossFit(c,profiles[i],context));score+=bossFits.reduce((n,x)=>n+x.score,0);for(const r of context.boss?.categoryHazards||[])if((friend?[...team,friend]:team).some(c=>inCategory(c,r.category)))score-=Math.min(18,r.percent*.2);
 const strengths=profiles.map(p=>p.defense*defensiveWeight+p.offense*offensiveWeight+p.utility).sort((a,b)=>a-b);
 score+=(strengths[0]||0)*1.2+(strengths[1]||0)*.6;
 const anchors=profiles.filter(p=>p.slot1>=32).length;if(team.length===6&&anchors<2)score-=(2-anchors)*35;score+=team.reduce((n,c)=>n+preparationScore(c,context),0);score-=check.deficit*600;check.rows.filter(x=>x.r.kind==='excludeRarity'&&!x.ok).forEach(()=>score-=2000);return {score,check,profiles,cover,friendCover,rotations:rot,synergy:syn,bossFits};}
function mandatoryRules(mission={}){return (mission.requirements||[]).filter(r=>['category','class','type'].includes(r.kind)&&(r.includeFriend?r.count>=7:r.count>=6));}
function mandatoryMember(c,mission={}){return mandatoryRules(mission).every(r=>constraints([c],{requirements:[{...r,count:1,includeFriend:false}]}).rows[0]?.ok);}
// Index the selectors once. Avoid storing a coverage object for every pair in a full catalogue.
function leaderCandidates(pool,{known=[],context={},locked=[],mission={},friend=null,excluded=[]}={}){
 const blocked=new Set(excluded.map(String)),seen=new Set(),allowed=[];
 const index=new Map(),ratings=new Map(),required=mandatoryRules(mission);
 context=battleContext(context,mission);
 const fixedFriend=context.friend==='mirror'?null:combatCard(friend,context);
 for(const raw of pool){
  const c=combatCard(raw,context),id=identity(c);
  if(seen.has(id)||blocked.has(id)||blocked.has(instance(c))||!mandatoryMember(c,mission)||!inCategory(c,context.leadCategory)||
     (mission.requirements||[]).some(r=>r.kind==='excludeRarity'&&c.rarity===r.value)||fixedFriend&&!coverage(fixedFriend,c,known).covered)continue;
  seen.add(id);allowed.push(c);
  for(const k of [...cats(c)].map(k=>'c'+k).concat('t'+type(c.type),'s'+className(c.class))){
   if(!index.has(k))index.set(k,[]);index.get(k).push(c);
  }
  const p=passive(c,[c],context);
  ratings.set(c,p.defense*(context.combat==='survival'?1.7:1)+p.offense*(context.combat==='short'?1.7:1)+p.utility+bossFit(c,p,context).score+preparationScore(c,context));
 }
 const ids=new Set(locked.map(identity)),leaders=[];
 if(allowed.length<6||[...ids].some(id=>!seen.has(id)))return [];
 const partial=(mission.requirements||[]).filter(r=>!required.includes(r)&&['category','type','class','card','types'].includes(r.kind));
 const matchesQuota=partial.map(r=>new Set(allowed.filter(c=>constraints([c],{requirements:[{...r,count:1}]}).rows[0].ok)));
 for(const c of allowed){
  if(!c.leader||ids.size===6&&!ids.has(identity(c)))continue;
  const rules=leaderRules(c,known).clauses.filter(r=>r.known&&r.kind!=='bonus');
  const members=new Map();
  for(const r of rules){
   const group=r.categories.length?r.categories.map(k=>'c'+canonical(k)):r.types.length?r.types.map(k=>'t'+k):r.classes.length?r.classes.map(k=>'s'+k):null;
   const lists=group?group.map(k=>index.get(k)||[]):r.all?[allowed]:[];
   for(const list of lists)for(const card of list){
    if(!r.categories.length&&r.types.length&&r.classes.length&&!r.classes.includes(className(card.class)))continue;
    const value=(r.hp||0)+(r.atk||0)+(r.def||0);
    if(!members.has(card)||members.get(card)<value)members.set(card,value);
   }
  }
  if(!members.has(c)||members.size<6)continue;
  const f=context.friend==='mirror'?c:fixedFriend;
  if(partial.some((r,i)=>{
   const qualifying=[...matchesQuota[i]].filter(x=>members.has(x));
   if(r.includeFriend&&f&&constraints([f],{requirements:[{...r,count:1}]}).rows[0].ok)qualifying.push(f);
   return (r.kind==='types'?new Set(qualifying.map(x=>type(x.type))).size:qualifying.length)<(r.count||(r.kind==='types'?5:1));
  }))continue;
  const forced=[],rest=[],hasBonus=leaderRules(c,known).clauses.some(r=>r.known&&r.kind==='bonus');
  for(const [card,base] of members){
   const sum=x=>x.hp+x.atk+x.def;
   const bonus=hasBonus?sum(calculateCoverage(c,card,known)):base;
   const total=bonus+(f===c?bonus:f?sum(coverage(f,card,known)):0);
   (card===c||ids.has(identity(card))?forced:rest).push({card,total,strength:ratings.get(card)+total/12});
  }
  if(forced.length!==ids.size+Number(!ids.has(identity(c))))continue;
  rest.sort((a,b)=>b.strength-a.strength||b.total-a.total);
  const six=forced.concat(rest.slice(0,6-forced.length));
  const mean=six.reduce((n,x)=>n+x.total,0)/6;
  const quality=mean+six.reduce((n,x)=>n+ratings.get(x.card),0)*.55;
  leaders.push({c,kit:c,count:members.size,quality,bonusMean:mean});
 }
 return leaders.sort((a,b)=>b.quality-a.quality||b.bonusMean-a.bonusMean||b.count-a.count);
}
function build(pool,leader,{friend=null,mission={},known=[],context={},locked=[],excluded=[],seed=[]}={}){context=battleContext(context,mission);pool=pool.map(c=>combatCard(c,context));leader=combatCard(leader,context);friend=combatCard(friend,context);locked=locked.map(c=>combatCard(c,context));const owned=new Set(pool.map(identity));if(!leader||!owned.has(identity(leader))||locked.some(c=>!owned.has(identity(c))))return {team:[],error:context.pool==='catalog'?'Leader ou carte imposée indisponible dans le catalogue autorisé.':'Leader ou carte imposée non confirmé dans la Box.'};let start=[leader,...locked.filter(x=>identity(x)!==identity(leader))];start=start.filter((x,i,a)=>a.findIndex(y=>identity(y)===identity(x))===i);if(start.length>6)return {team:start,error:'Plus de six cartes imposées.'};if(start.some(c=>!coverage(leader,c,known).covered||(friend&&!coverage(friend,c,known).covered)))return {team:start,error:'Une carte imposée est hors aptitude de ton leader ou du leader ami, ou sa couverture est inconnue.'};if(start.some(c=>!inCategory(c,context.leadCategory)))return {team:start,error:"Le leader ou une carte gardée n’appartient pas à la catégorie choisie. Change de catégorie ou retire le verrou de cette carte."};if(start.some(c=>!mandatoryMember(c,mission)))return {team:start,error:'Le leader ou une carte gardée ne remplit pas toutes les catégories imposées aux six membres. Change de leader ou enlève ce verrou pour combiner ces missions.'};const excludedIds=new Set(excluded.map(String));const eligible=pool.filter(c=>mandatoryMember(c,mission)&&inCategory(c,context.leadCategory)&&!excludedIds.has(identity(c))&&!start.some(x=>identity(x)===identity(c))&&coverage(leader,c,known).covered&&(!friend||coverage(friend,c,known).covered)&&!(mission.requirements||[]).some(r=>r.kind==='excludeRarity'&&c.rarity===r.value));const compact=context.compactSearch,searchContext={...context,quick:true};
 // Screen cards cheaply. The final six still receive the complete passive, boss, and rotation evaluation.
 const individual=c=>{
  const p=passive(c,[...start,c],context),v=coverage(leader,c,known),f=friend?coverage(friend,c,known):null;
  return p.defense*(context.combat==='survival'?1.7:1)+p.offense*(context.combat==='short'?1.7:1)+p.utility+
   bossFit(c,p,context).score+preparationScore(c,context)+(v.hp+v.atk+v.def+(f?f.hp+f.atk+f.def:0))/12+
   start.reduce((n,a)=>n+links(a,c).length*(context.combat==='links'?7:3),0);
 };
 const scoreCache=new Map(),teamKey=t=>t.map(identity).sort().join('|'),scoreTeam=t=>{const k=teamKey(t);if(!scoreCache.has(k))scoreCache.set(k,evaluate(t,leader,friend,mission,known,searchContext).score);return scoreCache.get(k);};const rankCache=new Map(),rank=c=>{if(!rankCache.has(c))rankCache.set(c,compact?individual(c):scoreTeam([...start,c]));return rankCache.get(c);};let candidates=eligible.map(c=>({c,s:rank(c)})).sort((a,b)=>b.s-a.s).slice(0,compact?12:context.searchMode==='fast'?20:36).map(x=>x.c);
 // Retain multi-category members even when their individual kit ranks lower.
 const quotaRules=(mission.requirements||[]).filter(r=>r.kind==='category'),overlap=c=>quotaRules.filter(r=>inCategory(c,r.value)).length;
 if(quotaRules.length>1)for(const c of eligible.filter(c=>overlap(c)>1).sort((a,b)=>overlap(b)-overlap(a)||rank(b)-rank(a)).slice(0,18))if(!candidates.includes(c))candidates.push(c);
 // Link partners and condition enablers must survive individual power ranking.
 if(!compact)for(const anchor of start){for(const c of eligible.slice().sort((a,b)=>links(anchor,b).length-links(anchor,a).length).slice(0,10))if(!candidates.includes(c))candidates.push(c);}
 if(!compact)for(const anchor of [...start,...candidates.slice(0,8)])for(const c of eligible){if(candidates.includes(c))continue;const before=interactionRows(anchor,start),after=interactionRows(anchor,[...start,c]);if(after.some((x,i)=>x.count>before[i].count)){candidates.push(c);if(candidates.length>=56)break;}}
 // Retain candidates that satisfy every quota, even when their kit ranks lower.
 if(compact&&(mission.requirements||[]).some(r=>r.kind==='cost'))for(const c of eligible.filter(c=>Number(c.cost)>0).sort((a,b)=>a.cost-b.cost).slice(0,6))if(!candidates.includes(c))candidates.push(c);
 for(const r of mission.requirements||[]){if(r.kind==='types'){for(const t of TYPES){const c=eligible.filter(c=>type(c.type)===t).sort((a,b)=>rank(b)-rank(a))[0];if(c&&!candidates.includes(c))candidates.push(c);}}else{const matchesR=eligible.filter(c=>constraints([c],{requirements:[{...r,count:1}]}).rows[0]?.ok).sort((a,b)=>rank(b)-rank(a)).slice(0,r.count||1);for(const c of matchesR)if(!candidates.includes(c))candidates.push(c);}}
 const pairValues=new Map();
 function screenScore(t){
  let score=-constraints(t,mission,friend).deficit*10000;
  for(let i=0;i<t.length;i++){
   const c=t[i];
   if(!start.includes(c))score+=rank(c);
   for(let j=0;j<i;j++){
    const key=teamKey([c,t[j]]);
    if(!pairValues.has(key))pairValues.set(key,links(c,t[j]).length*(context.combat==='links'?7:2));
    score+=pairValues.get(key);
   }
  }
  return score;
 }
 const seedCards=seed.map(c=>pool.find(x=>identity(x)===identity(c))).filter(c=>c&&eligible.includes(c));const initial=[...start,...seedCards.filter((c,i,a)=>a.indexOf(c)===i)].slice(0,6);let beam=[initial];while(beam[0]?.length<6){const next=new Map();for(const team of beam)for(const c of candidates){if(team.some(x=>identity(x)===identity(c)))continue;const t=[...team,c],key=t.map(identity).sort().join('|');if(!next.has(key))next.set(key,{team:t,score:compact?screenScore(t):scoreTeam(t)});}if(!next.size)break;beam=[...next.values()].sort((a,b)=>b.score-a.score).slice(0,compact?4:context.searchMode==='fast'?6:24).map(x=>x.team);}// Rerank the complete beam with actual disjoint rotations, then refine one member at a time.
 if(compact){
  const team=beam[0]||start;
  return {team,...evaluate(team,leader,friend,mission,known,context),alternatives:[team],approximate:true};
 }
 const fullCache=new Map(),fullScore=t=>{const k=teamKey(t);if(!fullCache.has(k))fullCache.set(k,evaluate(t,leader,friend,mission,known,context).score);return fullCache.get(k);};
 let finalists=beam.slice(0,context.searchMode==='fast'?3:8).map(team=>({team,score:fullScore(team)})).sort((a,b)=>b.score-a.score),team=finalists[0]?.team||start;
 const fixed=new Set(start.map(identity));for(let round=0;round<(context.searchMode==='fast'?0:2);round++){const proposals=new Map();for(let i=0;i<team.length;i++){if(fixed.has(identity(team[i])))continue;for(const c of candidates){if(team.some(x=>identity(x)===identity(c)))continue;const t=team.map((x,j)=>j===i?c:x);proposals.set(teamKey(t),{team:t,score:scoreTeam(t)});}}let best=fullScore(team),replacement=null;for(const p of [...proposals.values()].sort((a,b)=>b.score-a.score).slice(0,8)){const score=fullScore(p.team);if(score>best+.01){best=score;replacement=p.team;}}if(!replacement)break;team=replacement;}
 finalists=[{team,score:fullScore(team)},...finalists].sort((a,b)=>b.score-a.score);
 const alternatives=[];for(const {team:candidate} of finalists){if(candidate.length!==team.length)continue;if(alternatives.length&&alternatives.some(t=>candidate.filter(c=>!t.some(x=>identity(x)===identity(c))).length<2))continue;alternatives.push(candidate);if(alternatives.length===3)break;}
 return {team,...evaluate(team,leader,friend,mission,known,context),alternatives,approximate:true};}

// A replacement only changes the selected slot, never the other five cards.
function replace(pool,team,target,leader,{friend=null,mission={},known=[],context={},locked=[],excluded=[]}={}){
 context=battleContext(context,mission);
 const index=team.findIndex(c=>instance(c)===String(target)),fail=error=>({team,error});
 if(team.length!==6||index<0||new Set(team.map(identity)).size!==6)return fail('Compose une équipe complète de six cartes avant de remplacer une carte.');
 if(!leader||identity(team[index])===identity(leader))return fail('Le leader ne peut pas être remplacé avec cette action.');
 if(locked.some(c=>identity(c)===identity(team[index])))return fail('Déverrouille cette carte avant de la remplacer.');
 team=team.map(c=>combatCard(c,context));leader=combatCard(leader,context);friend=combatCard(friend,context);
 const original=new Set(team.map(identity)),blocked=new Set(excluded.map(String)),available=new Set(pool.map(identity)),fixed=team.filter((c,i)=>i!==index);
 if(!fixed.some(c=>identity(c)===identity(leader))||fixed.some(c=>!available.has(identity(c))||blocked.has(identity(c))||blocked.has(instance(c))||!coverage(leader,c,known).covered||(friend&&!coverage(friend,c,known).covered)||!inCategory(c,context.leadCategory)||!mandatoryMember(c,mission)))return fail('Une carte conservée est incompatible avec les contraintes. Aucun remplacement effectué.');
 const proposals=[],seen=new Set();
 for(const raw of pool){
  const c=combatCard(raw,context),id=identity(c);
  if(seen.has(id)||original.has(id)||blocked.has(id)||blocked.has(instance(c)))continue;
  seen.add(id);
  if(!mandatoryMember(c,mission)||!inCategory(c,context.leadCategory)||!coverage(leader,c,known).covered||(friend&&!coverage(friend,c,known).covered))continue;
  const next=team.map((x,i)=>i===index?c:x);
  if(!constraints(next,mission,friend).ok)continue;
  proposals.push({team:next,score:evaluate(next,leader,friend,mission,known,{...context,quick:true}).score});
 }
 if(!proposals.length)return fail('Aucune autre carte compatible trouvée avec les cinq cartes conservées et les contraintes actuelles.');
 let best;const choices=[];
 for(const p of proposals.sort((a,b)=>b.score-a.score).slice(0,context.searchMode==='deep'?24:12)){
  const result={team:p.team,...evaluate(p.team,leader,friend,mission,known,{...context,quick:false})};
  if(result.check.ok)choices.push({card:p.team[index],score:result.score});
  if(result.check.ok&&(!best||result.score>best.score))best=result;
 }
 return best?{...best,choices:choices.sort((a,b)=>b.score-a.score).slice(0,5),approximate:true,replacementTarget:String(target),candidatesConsidered:proposals.length}:fail('Aucun remplacement valide trouvé.');
}
const API={preparationScore,supportScore,supportMatches,positionSlots,placementProfile,combatProfile,temporalKit,encounterFit,mandatoryMember,leaderCandidates,bossTips,bossAnalysis,bossFit,battleContext,combatCard,norm,canonical,type,identity,interactionRows,supports,synergy,links,leaderRules,leaderCategories,inCategory,coverage,passive,constraints,rotations,evaluate,build,replace};if(typeof module!=='undefined')module.exports=API;root.DokkanTeamEngine=API;
})(typeof window!=='undefined'?window:globalThis);
