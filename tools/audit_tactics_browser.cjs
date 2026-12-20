/* Against the 3.2 GLOBAL fixture, in an isolated browser. No personal save required. */
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'Europe/Paris',serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const click=s=>page.locator(s).first().click(),wait=s=>page.locator(s).first().waitFor();
  const ready=async()=>{
   await wait('.tactics[open]');
   await page.waitForFunction(()=>!document.querySelector('.tactics [role=status]'));
   assert(await page.locator('.tactics').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'));
  await page.goto(process.env.DOKKAN_TEST_URL||'http://127.0.0.1:8733/',{waitUntil:'domcontentloaded'});
  await wait('[data-loot=stones]');
  const saved=()=>page.evaluate(()=>JSON.stringify([inventory,eventProgress,teamSaved()]));
  const before=await saved();
  await click('[data-arrange]');await click('[data-hide=loot]');await click('[data-dismiss]');
  assert.equal(await page.locator('#home [data-loot=stones]').count(),0);
  await click('[data-arrange]');await click('[data-default]');await click('[data-dismiss]');
  await click('[data-loot=stones]');await click('[data-filter=max]');await click('[data-filter=owned]');
  assert(await page.locator('.dash-sheet[open] .dash-line').count());
  await click('.dash-sheet[open] [data-dismiss]');
  for(const k of ['news','box']){
   await click('[data-tac-gains='+k+']');await ready();
   assert(await page.locator('.tactics [data-c-card]').count());
   await click('[data-tac-close]');
  }
  await page.evaluate(async()=>{
   await teamBossReady;
   Object.assign(eventSettings,{selected:'quest-1785',stage:'17850045',missions:[],status:'available',query:''});
   switchView('events');renderEvents();
  });
  await click('[data-ux-event-tab=missions]');await wait('#wbMissionBatch [data-tac-plan]');
  assert(await page.locator('#eventDetail .tac-status').count());
  await click('#wbMissionBatch [data-tac-plan]');await ready();
  assert(!((await page.locator('.tactics').textContent()).includes('toutes les missions désignées')));
  assert.match(await page.locator('.tactics').textContent(),/17 DS/);
  await click('[data-tac-apply]');await wait('#lockerPlan');
  const check=()=>page.evaluate(()=>{
   const cards=teamCards(),friend=teamFriend(resolveCard(teamLeader));
   return cards.length===6&&teamMissionIds().length>1&&teamMission().stage.id==='17850045'&&
    teamMission().missions.every(m=>TE.constraints(cards,m,friend).ok);
  });
  assert(await check());
  await click('[data-tac-variants]');await ready();
  assert.equal(await page.locator('.tactics [data-tac-apply]').count(),3);
  await click('[data-tac-apply]');
  await click('[data-strategy]');
  assert.equal(await page.locator('.dash-sheet[open] .tac-turn').count(),6);
  await click('.dash-sheet[open] [data-dismiss]');
  await click('.locker-unit:nth-child(2) summary');await click('.locker-unit:nth-child(2) [data-tac-swap]');await ready();
  const initial=await page.evaluate(()=>[...selectedTeam]);await click('[data-tac-apply]');
  const after=await page.evaluate(()=>[...selectedTeam]);
  assert.notEqual(initial[1],after[1]);assert.equal(initial.filter((id,i)=>after[i]===id).length,5);
  assert(await check());
  await page.evaluate(()=>{Object.assign(teamSettings,{pool:'catalog',leaderMode:'auto'});renderTeam();});
  const start=Date.now();await click('#autoTeam');await page.waitForFunction(()=>!teamBusy);
  assert(await check());console.log('Full catalogue, ms',Date.now()-start,await page.evaluate(()=>teamStatusText));
  await page.evaluate(()=>window.DokkanCopilot.open('combat'));
  await click('[data-fight-sp="normal"][data-slot="0"][data-delta="1"]');await click('.tac-live summary');
  assert.equal(await page.locator('[data-tac-total="0"]').textContent(),'1');
  assert.equal(await page.locator('[data-tac-sp="0-normal"]').textContent(),'1');
  await click('[data-fight-sp="ultimate"][data-slot="0"][data-delta="1"]');
  assert.equal(await page.locator('[data-tac-total="0"]').textContent(),'2');
  assert.equal(await page.locator('[data-tac-sp="0-normal"]').textContent(),'1');
  assert(await page.locator('.tac-live[open]').evaluate(el=>el.clientWidth>document.querySelector('.fight-sp-grid').clientWidth*.8));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);assert.equal(await saved(),before);
  // A partial load must not add a fictitious drop in mission counts.
  const history=await page.evaluate(()=>JSON.stringify(DokkanProgress.state.dataHistory));
  assert.notEqual(history,'[]');
  await page.route('**/events.json',route=>route.abort());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>teamEvents.coverage?.error&&CATALOG.cards.length>100);
  assert.equal(await page.evaluate(()=>JSON.stringify(DokkanProgress.state.dataHistory)),history);
  assert.deepEqual(errors,[]);
  console.log('Mobile 3.2 · preferences, DS, Box, missions, styles, rotations, replacement, SP and untouched progress OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
