const assert=require('node:assert/strict'),D=require('../dashboard-model.js');
const now=Date.parse('2026-12-19T12:00:00Z');
const stone={name:'Pierre Dragon',kind:'stones',amount:3};
const m=(id,other={})=>({id,rewards:[stone],...other});
const e=(id,missions,other={})=>({id,status:'active',missions,...other});
const events=[
 e('a',[m('a'),m('b'),m('expired',{end:new Date(now).toISOString()}),m('future',{start:'2027-01-01'})],{end:'2026-12-20'}),
 e('b',[m('a'),m('c'),m('d',{rewards:[{name:'Ticket Red Zone',amount:4},{name:'Vieux Kaïo Shin',amount:1},{name:'Médaille d’éveil',amount:2},{name:'Objet',amount:4}]})]),
 e('c',[m('hidden')],{hidden:true}),e('d',[m('closed')],{status:'closed'}),e('unknown',[m('unknown')],{status:'unknown'})
];
const state={b:{done:true,claimed:true},c:{done:true,claimed:false}};
const ledger=D.ledger(events,state,now);
assert.deepEqual(ledger.totals,{stones:6,tickets:4,kais:1,medals:2});
assert.equal(ledger.groups.stones[0].m.id,'c');
assert.deepEqual(D.priorities(ledger,[],[],now).map(r=>r.m.id),['c','a']);
assert.deepEqual(D.order(['loot','loot','bad',null,'constructor']),['loot','spotlight','resume','today','newCards','shortcuts']);
assert.deepEqual(D.order('wrong'),Object.keys(D.sections));
const app=require('../companion-model.js');
const data={format:'DokkanOS',version:1,createdAt:new Date(now).toISOString(),entries:{'dokkanos-dashboard-v1':JSON.stringify({order:['loot'],album:'grid'})}};
assert.deepEqual(app.parseBackup(JSON.stringify(data)).entries,data.entries);
console.log('Dashboard: availability, unique mission rewards, claimed vs completed, priorities, layout, backup OK');
