import test from 'node:test';import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {indexCareerSeason,careerDirectory,careerProfile,careerSessionDetail} from '../supabase/functions/_shared/career-model.js';
const meta={source_id:1,name:'LMU Tier 1 Season 2',archived:false,imported_at:'2026-12-18T00:00:00Z'};
const driver=(driverName,extra={})=>({driverName,status:'Finished',classInfo:{uniqueName:'hypercar',classPosition:1},classificationPosition:4,fastestLapTimeMs:90000,lapsCompleted:30,driverPoints:'25',...extra});
const snapshot=(drivers,seats=[{driverName:'Răzvan 🇷🇴',driverId:7}])=>({lineups:{seats},events:[{eventId:2,event:{round:1,eventDate:'2026-12-18',track:{trackName:'Fuji',uniqueName:'fuji.gp'}},sessions:[{sessionInfo:{sessionId:'race',sessionType:'Race',completedStatus:'Completed'},drivers}]}]});
test('career identity uses exact RLT IDs and keeps ambiguous driver names apart',()=>{
 const first=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')]),meta);assert.equal(first.drivers[0].key,'rlt:7');
 const rename=indexCareerSeason(snapshot([driver('New Name')],[{driverName:'New Name',driverId:7}]),{...meta,source_id:2});assert.equal(careerDirectory([first,rename]).length,1);
 const fallback=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')],[]),{...meta,source_id:3});assert.equal(careerDirectory([first,fallback]).length,1);
 const conflict=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')],[{driverName:'Răzvan 🇷🇴',driverId:8}]),{...meta,source_id:4});assert.equal(careerDirectory([first,conflict,fallback]).length,3);
});
test('completed class classifications count, duplicate sessions and unfinished results do not invent wins',()=>{
 const s=snapshot([driver('Răzvan 🇷🇴')]);s.events[0].sessions.push(s.events[0].sessions[0],{sessionInfo:{sessionId:'incomplete',sessionType:'Race',completedStatus:'InProgress'},drivers:[driver('Răzvan 🇷🇴')]});
 const indexed=indexCareerSeason(s,meta),p=careerProfile([indexed],'rlt:7');assert.equal(p.stats.wins,1);assert.equal(p.results.length,1);assert.equal(p.stats.fastestLaps,null);assert.equal(p.results[0].position,1);assert.equal(p.results[0].overallPosition,4);
 const dnf=careerProfile([indexCareerSeason(snapshot([driver('Răzvan 🇷🇴',{status:'Dnf'})]),meta)],'rlt:7');assert.equal(dnf.stats.wins,0);assert.equal(dnf.stats.finished,0);
});
test('RLT official season totals take priority and sector records ignore invalid laps',()=>{
 const s=snapshot([driver('Răzvan 🇷🇴',{laps:[{isValid:false,lapTimeMs:70000,sector1TimeMs:100},{isValid:true,lapTimeMs:90000,sector1TimeMs:30000}]})]);
 s.standings={seasonStatistics:{driverStandings:[{driverName:'Răzvan 🇷🇴',positions:{wins:3,podiums:5,fastestLaps:2},participation:{racesParticipated:8,racesFinished:7},points:{formatted:'134.5',raw:1345}}]}};
 const indexed=indexCareerSeason(s,meta),p=careerProfile([indexed],'rlt:7');assert.equal(p.stats.wins,3);assert.equal(p.stats.starts,8);assert.equal(p.stats.fastestLaps,2);assert.equal(p.stats.points,134.5);assert.equal(p.tracks[0].sectors[0],30000);assert.ok(!JSON.stringify(indexed).includes('discord'));
});
test('unclassified positions never display as P-1 and game records remain separate',()=>{
 const s=snapshot([driver('Răzvan 🇷🇴',{classInfo:null,classificationPosition:-1,status:'DNF'})]);const first=indexCareerSeason(s,meta);assert.equal(careerProfile([first],'rlt:7').results[0].position,null);
 const f1=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')]),{...meta,name:'TIER 1 SEASON 13'}),f2=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')]),{...meta,source_id:2,name:'FORMULA 2 SEASON 9'});assert.equal(careerProfile([f1,f2],'rlt:7').tracks.length,2);
});
test('in-game and steward penalties stay separate and never change championship points',()=>{
 const raw=driver('Răzvan 🇷🇴',{penalties:{inGamePenaltySeconds:5,stewardPenaltySeconds:10,inGamePenaltyPositions:1,stewardPenaltyPositions:2,totalPenaltyPoints:3,inGamePenalties:[{offense:'Track limits',action:'Time',penaltySeconds:5,lapNumber:4}],stewardPenalties:[{offense:'Collision',penaltySeconds:10}]}});
 const p=careerProfile([indexCareerSeason(snapshot([raw]),meta)],'rlt:7');assert.equal(p.stats.inGamePenaltySeconds,5);assert.equal(p.stats.stewardPenaltySeconds,10);assert.equal(p.stats.totalPenaltyPositions,3);assert.equal(p.stats.penaltyPoints,3);assert.equal(p.stats.points,25);assert.equal(p.results[0].penalties.inGame[0].lapNumber,4);
 const detail=careerSessionDetail({...raw,driverInfo:{discord:'private-contact'},laps:[{lapNumber:1,lapTimeMs:90000}],stints:[{stintNumber:1,tyreCompound:'Hard'}]});assert.equal(detail.laps.length,1);assert.equal(detail.stints.length,1);assert.ok(!JSON.stringify(detail).includes('private-contact'));
});
globalThis.Deno={serve:()=>{},env:{get:()=>undefined}};
test('friendly social seasons never affect career totals, records, history or directory',()=>{
 const competitive=indexCareerSeason(snapshot([driver('Răzvan 🇷🇴')]),meta);
 const raw=snapshot([driver('Răzvan 🇷🇴',{fastestLapTimeMs:1000,penalties:{inGamePenaltySeconds:99}})]);
 raw.standings={seasonStatistics:{driverStandings:[{driverName:'Răzvan 🇷🇴',positions:{wins:50,podiums:50,polePositions:50,fastestLaps:50},participation:{racesParticipated:50},points:10000}]}};
 for(const socialMeta of [{...meta,source_id:57,name:'Friendly season renamed'},{...meta,source_id:999,name:' F7 SOCIAL RACES '}]){
  const social=indexCareerSeason(raw,socialMeta);
  assert.deepEqual(careerProfile([competitive,social],'rlt:7'),careerProfile([competitive],'rlt:7'));
  assert.deepEqual(careerDirectory([competitive,social]),careerDirectory([competitive]));
  assert.equal(careerProfile([social],'rlt:7'),null);
  assert.equal(careerProfile([competitive,social],'rlt:7',socialMeta.source_id),null);
 }
});
const {handleCareers}=await import('../supabase/functions/f7r-careers/index.js');
const env=k=>({SUPABASE_URL:'https://test.db',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'private'})[k];
const req=action=>new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer token',Origin:'https://racecontrol.f7r.co.uk','Content-Type':'application/json'},body:JSON.stringify({action,actor:'owner',isOwner:true})});
test('ordinary admins and forged request metadata cannot approve or list private link requests',async()=>{
 const calls=[],send=async(url,o)=>{calls.push(url);return Response.json(url.endsWith('/auth/v1/user')?{id:'ordinary-admin',email_confirmed_at:'today'}:[]);};
 for(const action of ['approve','reject','revoke','review_list']){calls.length=0;const r=await handleCareers(req(action),env,send);assert.equal(r.status,403);assert.equal(calls.length,2);assert.ok(!calls.some(c=>c.includes('career_links')||c.includes('/rpc/')));}
});
test('anonymous and unconfirmed accounts cannot access careers; account queries are scoped to the real user',async()=>{
 for(const user of [{id:'x',is_anonymous:true},{id:'x'}])assert.equal((await handleCareers(req('directory'),env,async()=>Response.json(user))).status,403);
 const calls=[],r=await handleCareers(req('account'),env,async url=>{calls.push(url);return Response.json(url.endsWith('/auth/v1/user')?{id:'real-account',email_confirmed_at:'yes'}:[]);});assert.equal(r.status,200);assert.ok(calls.at(-1).includes('user_id=eq.real-account'));
});
test('session inspector matches the selected RLT driver and excludes private contact fields',async()=>{
 const raw=snapshot([driver('Răzvan 🇷🇴',{driverInfo:{discord:'DO_NOT_EXPOSE'},laps:[{lapNumber:1,lapTimeMs:90000,isValid:true}]})]),indexed=indexCareerSeason(raw,meta),resultId=indexed.drivers[0].results[0].id;
 const send=async url=>{if(url.endsWith('/auth/v1/user'))return Response.json({id:'viewer',email_confirmed_at:'yes'});if(url.includes('f7r_career_owner'))return Response.json([]);if(url.includes('payload_gzip_base64'))return Response.json([{payload_gzip_base64:gzipSync(JSON.stringify(raw)).toString('base64')}]);if(url.includes('f7r_league_archive'))return Response.json([meta]);if(url.includes('rpc/f7r_career_records'))return Response.json([structuredClone(indexed)]);if(url.includes('version:payload'))return Response.json([{...meta,version:'3'}]);if(url.includes('drivers:payload'))return Response.json([{source_id:1,drivers:indexed.directory}]);throw Error('Unexpected data access');};
 const request=id=>new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer token','Content-Type':'application/json'},body:JSON.stringify({action:'session',driverKey:'rlt:7',resultId:id})});
 const r=await handleCareers(request(resultId),env,send);assert.equal(r.status,200);const body=await r.json();assert.equal(body.detail.laps[0].lapNumber,1);assert.ok(!JSON.stringify(body).includes('DO_NOT_EXPOSE'));
 assert.equal((await handleCareers(request('another-drivers-result'),env,send)).status,400);
});

