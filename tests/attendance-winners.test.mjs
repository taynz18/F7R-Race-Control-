import test from 'node:test';import assert from 'node:assert/strict';import {gzipSync} from 'node:zlib';
import {winnerScope,winnerSeasonMatches,winnerCircuit,seasonWinners,attendanceWinners} from '../supabase/functions/_shared/attendance-winners.js';
import {reserveSummarySvg} from '../supabase/functions/_shared/attendance-cards.js';
const f1=tier=>({game:'F1',tierRank:tier,track:'Melbourne',startsAt:Date.parse('2030-01-01')});
const driver=(name,extra={})=>({driverName:name,status:'Finished',classificationPosition:1,team:{name:'Mercedes'},...extra});
const session=(drivers,extra={})=>({sessionInfo:{sessionType:'Race',raceType:'Main',completedStatus:'Completed',sessionCaption:'Race',...extra},drivers});
const event=(sessions,extra={})=>({event:{eventDate:'2025-06-01',track:{trackName:'Melbourne'},...extra},sessions});
const snapshot=(events,name='TIER 3 SEASON 13')=>({index:{seasonName:name},events});
test('winner scope strictly separates F1 tiers and LMU tiers from WEC/ELMS history',()=>{
 for(let a=1;a<=4;a++)for(let b=1;b<=4;b++)assert.equal(winnerSeasonMatches('TIER '+a+' SEASON 13',winnerScope(f1(b))),a===b);
 for(const name of ['REALISTIC TIER 3','TIER 3 LMU','TIER 3 FORMULA 2'])assert.equal(winnerSeasonMatches(name,winnerScope(f1(3))),false);
 const t1=winnerScope({game:'Le Mans Ultimate',tierRank:1});assert.equal(winnerSeasonMatches('LMU GT3 TIER 1',t1),true);assert.equal(winnerSeasonMatches('LMU HYPERCAR TIER 2',t1),false);assert.equal(winnerSeasonMatches('SERIES 4 | LMU | HYPER/GT3',t1),false);
 const wec=winnerScope({game:'Le Mans Ultimate',lineup:'WEC'});assert.equal(winnerSeasonMatches('SERIES 4 | LMU | HYPER/GT3',wec),true);assert.equal(winnerSeasonMatches('SERIES 2 | LMU | ELMS/GT3',wec),false);
 assert.equal(winnerScope({...f1(3),openEntry:true}).tier,null);
});
test('completed main-race classification excludes poles, sprints, DNFs and ambiguous winners',()=>{
 const data=snapshot([event([session([driver('Main')]),session([driver('Pole')],{sessionType:'Qualification'}),session([driver('Sprint')],{sessionCaption:'Sprint'}),session([driver('Future')],{completedStatus:'InFuture'}),session([driver('Special')],{raceType:'Special',sessionCaption:'Special'}),session([driver('DNF',{status:'Retired'})]),session([driver('A'),driver('B')])])]);
 assert.deepEqual(seasonWinners(data,winnerScope(f1(3))).map(r=>r.name),['Main']);
 assert.equal(winnerCircuit('Melbourne'),winnerCircuit('Albert Park'));assert.notEqual(winnerCircuit('Nurburgring'),winnerCircuit('Nurburgring Nordschleife'));
});
test('LMU uses class winners even when GT3 is not first overall',()=>{
 const cls=(name,pos)=>({name,classPosition:pos});const data=snapshot([event([session([driver('Hyper winner',{classInfo:cls('HC',1)}),driver('GT winner',{classificationPosition:7,classInfo:cls('GT3',1)}),driver('GT second',{classificationPosition:8,classInfo:cls('GT3',2)})])])]);
 const found=seasonWinners(data,winnerScope({game:'Le Mans Ultimate',lineup:'WEC'}));assert.deepEqual(found.map(w=>[w.class,w.name]),[['Hypercar','Hyper winner'],['LMGT3','GT winner']]);
});
test('lookup searches the matching tier across seasons and ignores future results',async()=>{
 const old=fetch;globalThis.Deno={env:{get:()=> 'https://db.test'}};const calls=[];
 const metadata=[{source_id:1,name:'TIER 3 SEASON 14',imported_at:'2026-01-01'},{source_id:2,name:'TIER 3 SEASON 13',imported_at:'2026-01-01'},{source_id:3,name:'TIER 2 SEASON 13',imported_at:'2026-01-01'},{source_id:4,name:'SERIES 4 | LMU | HYPER/GT3',imported_at:'2026-01-01'}];
 const data={1:snapshot([]),2:snapshot([event([session([driver('T3 winner')])]),event([session([driver('Future winner')])],{eventDate:'2099-01-01'})]),3:snapshot([event([session([driver('T2 winner')])])])};
 globalThis.fetch=async(u,o)=>{calls.push(u);assert.equal(o.headers.Authorization,'Bearer service');const id=/source_id=eq\.(\d+)/.exec(u)?.[1];return id?Response.json([{payload_gzip_base64:gzipSync(JSON.stringify(data[id])).toString('base64')}]):Response.json(metadata);};
 try{
  assert.equal((await attendanceWinners(f1(3),'service')).winners[0].name,'T3 winner');assert.equal((await attendanceWinners(f1(2),'service')).winners[0].name,'T2 winner');
  const count=calls.length;assert.equal((await attendanceWinners(f1(3),'service')).winners[0].name,'T3 winner');assert.equal(calls.length,count);
  const none=await attendanceWinners({game:'Le Mans Ultimate',tierRank:1,track:'Melbourne'},'service');assert.equal(none.status,'none');assert.deepEqual(none.winners,[]);assert.ok(!calls.some(c=>c.includes('source_id=eq.4')));
 }finally{globalThis.fetch=old;}
});
test('gold winner box escapes names and keeps transparent surroundings and reserve counts',()=>{
 const summary={label:'F1 · Tier 3',track:'Melbourne',classes:['Overall'],status:'found',winners:[{class:'Overall',name:'Driver <unsafe>',team:'Mercedes',date:'2025-06-01',season:'Tier 3 Season 13'}]};
 const svg=reserveSummarySvg([{placement:'Reserve'}],summary);assert.match(svg,/LAST WINNER AT THIS CIRCUIT/);assert.match(svg,/Driver &lt;unsafe&gt;/);assert.match(svg,/F1 · Tier 3 · Melbourne/);assert.match(svg,/#e8bf58/);assert.match(svg,/CHECKED IN: 1/);assert.doesNotMatch(svg,/fill="#0b1421"/);
 const none=reserveSummarySvg([],{...summary,status:'none',winners:[]});assert.match(none,/No recorded winner yet/);assert.doesNotMatch(none,/Driver &lt;unsafe&gt;/);
});

test('history outages produce an unavailable label without throwing into attendance',async()=>{
 const {attendanceWinners:lookup}=await import('../supabase/functions/_shared/attendance-winners.js?outage');const old=fetch;globalThis.Deno={env:{get:()=> 'https://db.test'}};globalThis.fetch=async()=>{throw Error('offline');};
 try{const r=await lookup(f1(1),'service');assert.equal(r.status,'unavailable');assert.deepEqual(r.winners,[]);}finally{globalThis.fetch=old;}
});

test('winner panel sits after the reserve names and before the original voting controls',async()=>{
 const {attendanceLayout}=await import('../supabase/functions/_shared/attendance-layout.js');
 const actions=[{type:1,components:[{type:2,style:3,custom_id:'unchanged',label:'Participating'}]}];
 const winnerSummary={label:'F1 · Tier 3',track:'Melbourne',classes:['Overall'],status:'none',winners:[]};
 const r=attendanceLayout({header:'**F7R race check-in**',config:{track:'Melbourne',winnerSummary},imageCount:3,rows:[{placement:'Reserve',driver_name:'Waiting'}],actions});
 const bottom=r.components.at(-1).components;assert.equal(bottom[0].type,10);assert.match(bottom[0].content,/Waiting/);assert.equal(bottom[1].type,12);assert.deepEqual(bottom.at(-1),actions[0]);
 const fallback=attendanceLayout({header:'**F7R race check-in**',config:{winnerSummary},actions});assert.match(JSON.stringify(fallback),/Last winner at this circuit/);assert.match(JSON.stringify(fallback),/No recorded winner yet/);
});

test('circuit winner aliases keep alternate layouts separate',()=>{
 assert.equal(winnerCircuit('Circuit de la Sarthe'),winnerCircuit('Le Mans'));
 assert.equal(winnerCircuit('Daytona International Speedway'),winnerCircuit('Daytona Speedway'));
 for(const [full,alternate] of [['Bahrain','Bahrain International Outer Circuit'],['Le Mans','Circuit de la Sarthe Mulsanne No Chicanes'],['Silverstone','Silverstone International'],['Paul Ricard','Paul Ricard 1a'],['Fuji','Fuji Classic Layout (No Chicane)']])assert.notEqual(winnerCircuit(full),winnerCircuit(alternate));
});
