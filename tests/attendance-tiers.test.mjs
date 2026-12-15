import {messageActionRows} from '../supabase/functions/_shared/discord-message.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {buildTierPolicy,tierRestriction,fullTimeEligible,lmuTierRoles,targetTier,TIER_POLICY_KEY} from '../supabase/functions/_shared/attendance-tiers.js';
import {readPostConfig} from '../supabase/functions/_shared/discord-roster.js';
import {deliverReminder} from '../supabase/functions/_shared/attendance-reminders.js';
import {wecRoleTeams} from '../supabase/functions/_shared/wec-teams.js';
const guild='111111111111111111',channel='222222222222222222',message='333333333333333333',driver='444444444444444444';
let seq=500000000000000000n;const roles=[];function role(name){const r={id:String(seq++),name};roles.push(r);return r.id;}
const f1=[1,2,3,4].map(n=>role('Tier '+n)),full=[1,2,3,4].map(n=>role('T'+n+' Full Time'));
const hyper=[1,2].map(n=>role('LMU Hypercar Tier '+n)),gt3=[1,2].map(n=>role('LMU GT3 Tier '+n)),wec=role('WEC Full Time Driver'),elms=role('ELMS Full Time Driver'),car=role('Alpine HyperCar WEC'),gtCar=role('Mercedes GT3 WEC'),generic=role('Mercedes LMU');role('Ferrari');
const policy=buildTierPolicy(roles),lmu=tier=>({game:'Le Mans Ultimate',tierRank:tier,tierPolicy:policy,fullTimeByClass:lmuTierRoles(policy,tier),fields:[{name:'Hypercar · Alpine',value:'<@&'+car+'>'},{name:'LMGT3 · Mercedes',value:'<@&'+gtCar+'>'}],twoSeats:true});

test('F1 permits own/higher-tier participation and blocks every lower-tier combination using the strongest role',()=>{
 for(let source=1;source<=4;source++)for(let target=1;target<=4;target++)for(const id of [f1[source-1],full[source-1]]){const c={game:'F1',tierRank:target,tierPolicy:policy};assert.equal(Boolean(tierRestriction(c,[id])),source<target,source+' -> '+target);}
 assert.equal(tierRestriction({game:'F1',tierRank:4,tierPolicy:policy},[]),null);assert.ok(tierRestriction({game:'F1',tierRank:3,tierPolicy:policy},[f1[0],f1[3]]));
 assert.equal(targetTier({game:'F1',fullTimeId:full[2],tierPolicy:policy}),3);
});
test('LMU class tier roles determine full-time eligibility and reserve-up restrictions independently',()=>{
 for(const [cls,ids] of [['Hypercar',hyper],['LMGT3',gt3]])for(let source=1;source<=2;source++)for(let target=1;target<=2;target++){assert.equal(Boolean(tierRestriction(lmu(target),[ids[source-1]],cls)),source<target);assert.equal(fullTimeEligible(lmu(target),[ids[source-1]],cls),source===target);}
 assert.equal(fullTimeEligible(lmu(1),[hyper[0]],'LMGT3'),false);assert.equal(tierRestriction(lmu(2),[hyper[0]],'LMGT3'),null);
 for(const c of [{game:'Le Mans Ultimate',fullTimeId:wec},{game:'Le Mans Ultimate',fullTimeId:elms},{...lmu(2),openEntry:true},{...lmu(2),simpleVote:true}])assert.equal(tierRestriction(c,[hyper[0]],'Hypercar'),null);
 assert.throws(()=>lmuTierRoles({...policy,Hypercar:[...policy.Hypercar,policy.Hypercar[0]]},1),/Expected one/);
});

const env={SUPABASE_URL:'https://db.test',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',F7R_DISCORD_BOT_TOKEN:'bot',F7R_DISCORD_SERVER_ID:guild};
let apiHandler;globalThis.Deno={env:{get:k=>env[k]},serve:h=>apiHandler=h};await import('../supabase/functions/f7r-discord-attendance/index.js');
async function apiScenario(patch={}){
 const old=fetch,calls=[],saved=new Map();
 globalThis.fetch=async(u,o={})=>{calls.push({u,o});if(u.includes('/auth/'))return Response.json({id:'admin'});if(u.includes('/flag_admins'))return Response.json([{user_id:'admin'}]);if(u.endsWith('/guilds/'+guild+'/channels'))return Response.json([{id:channel,type:0,name:'attendance'}]);if(u.endsWith('/roles'))return Response.json(roles);if(u.endsWith('/emojis'))return Response.json([]);if(u.includes('f7r_discord_team_emojis'))return Response.json([]);if(u.includes('f7r_discord_game_settings'))return Response.json([{settings:{circuits:['Spa'],lineups:[],cars:[]}}]);if(u.includes('f7r_discord_post_config')){if(o.method==='POST'){const b=JSON.parse(o.body);saved.set(b.post_key,b.config);return Response.json({});}return Response.json([]);}if(u.endsWith('/channels/'+channel+'/messages'))return Response.json({id:message});if(u.includes('f7r_discord_reminders'))return Response.json({});throw Error('Unexpected '+u);};
 const body={action:'post',game:'Le Mans Ultimate',series:'T1',track:'Spa',startsAt:Date.now()+86400000,notes:'',nonce:'a'.repeat(24),channelId:channel,...patch};
 try{const r=await apiHandler(new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer admin','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json(),calls,saved};}finally{globalThis.fetch=old;}
}
test('LMU tier posts keep both car-class buttons, automatic individual entries, and mention both matching full-time roles',async()=>{
 for(const tier of [1,2]){const r=await apiScenario({series:'T'+tier});assert.equal(r.status,200,JSON.stringify(r.data));const c=r.saved.get('a'.repeat(24));assert.equal(c.tierRank,tier);assert.deepEqual(c.fullTimeByClass,{Hypercar:hyper[tier-1],LMGT3:gt3[tier-1]});assert.equal(c.fullTimeId,wec);assert.equal(c.twoSeats,false);assert.equal(c.individualDrivers,true);assert.deepEqual(c.fields.map(f=>f.name),['Hypercar · Alpine','LMGT3 · Mercedes']);const post=JSON.parse(r.calls.find(c=>c.u.endsWith('/channels/'+channel+'/messages')).o.body);assert.deepEqual(messageActionRows(post)[0].components.map(b=>b.label),['Check in · Hypercar','Check in · LMGT3','Not participating']);assert.deepEqual(new Set(post.allowed_mentions.roles),new Set([hyper[tier-1],gt3[tier-1]]));assert.ok(r.saved.has(TIER_POLICY_KEY));}
});
test('new LMU attendance accepts only tiers while preview remains read-only',async()=>{
 for(const series of ['WEC','ELMS']){const r=await apiScenario({series});assert.equal(r.status,400);assert.ok(!r.calls.some(c=>c.u.endsWith('/messages')));}
 const r=await apiScenario({action:'preview'});assert.equal(r.status,200);assert.equal(r.data.individualDrivers,true);assert.match(r.data.fullTimeRole,/WEC Full Time Driver/);assert.match(r.data.fullTimeRole,/LMU Hypercar Tier 1/);assert.ok(!r.calls.some(c=>c.u.endsWith('/messages')));
});

test('existing F1 posts load the new global policy without rewriting the old post configuration',async()=>{
 const old=fetch,original={game:'F1',fields:[],fullTimeId:full[2]};globalThis.fetch=async u=>{assert.match(u,/guild_id=eq/);return Response.json([{post_key:TIER_POLICY_KEY,config:policy},{post_key:message,config:original}]);};try{const c=await readPostConfig({id:message},guild,'service');assert.equal(targetTier(c),3);assert.ok(tierRestriction(c,[f1[0]]));assert.equal(tierRestriction(c,[f1[3]]),null);}finally{globalThis.fetch=old;}
});

async function interactionScenario(config,memberRoles,{out=false,picker=false,selectedClass}={}){
 const calls=[],pending=[];let handler;
 let source=fs.readFileSync(new URL('../supabase/functions/f7r-discord-interactions/index.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/const key = await crypto.subtle.importKey\([^\n]+\);/,'const key={};');
 const context={console,Response,URLSearchParams,AbortSignal,TextEncoder,Date,Uint8Array,crypto:{subtle:{verify:async()=>true}},Deno:{env:{get:k=>env[k]},serve:h=>handler=h},readPostConfig:async()=>config,tierRestriction,fullTimeEligible,refreshDiscordRoster:async()=>true,fetch:async(u,o)=>{calls.push({u,o});return Response.json('Reserve');}};
 vm.createContext(context);vm.runInContext(source,context);context.EdgeRuntime={waitUntil:p=>pending.push(p)};
 const deadline=Math.floor(Date.now()/1000)+3600,cls=selectedClass||(config.game==='F1'?'rsvp':'hyper');const custom=picker?'f7r-'+(config.game==='F1'?'f1':'hyper')+'-car:'+deadline:'f7r-team-'+(out?'out':cls)+':'+deadline;
 const i={type:picker?5:3,application_id:'1004676760815796334',guild_id:guild,channel_id:channel,member:{roles:memberRoles,user:{id:driver,username:'Driver'}},message:{id:message,author:{id:'1004676760815796334'}},data:{custom_id:custom,components:[{component:{custom_id:'car-0',values:['0']}}]},token:'mock'};
 const r=await handler(new Request('https://api.test',{method:'POST',headers:{'x-signature-ed25519':'0'.repeat(128),'x-signature-timestamp':String(Math.floor(Date.now()/1000))},body:JSON.stringify(i)}));await Promise.all(pending);return {body:await r.json(),calls};
}
test('live interaction path blocks down-tier buttons and stale car modals before any check-in write; out remains available',async()=>{
 for(const config of [lmu(2),{game:'F1',tierRank:4,tierPolicy:policy,fullTimeId:full[3],fields:[]}])for(const picker of [false,true]){const r=await interactionScenario(config,config.game==='F1'?[f1[2]]:[hyper[0]],{picker});assert.equal(r.body.type,4);assert.match(r.body.data.content,/cannot reserve down/);assert.equal(r.calls.length,0);}
 const r=await interactionScenario(lmu(2),[hyper[0]],{out:true});assert.equal(r.body.type,5);assert.ok(r.calls.some(c=>c.u.includes('/rpc/')));
 const up=await interactionScenario(lmu(1),[hyper[1]]);assert.equal(up.body.type,5);const rpc=JSON.parse(up.calls.find(c=>c.u.includes('/rpc/')).o.body);assert.equal(rpc.p_full_time,false);
 const own=await interactionScenario(lmu(1),[hyper[0],car]);assert.equal(JSON.parse(own.calls.find(c=>c.u.includes('/rpc/')).o.body).p_full_time,true);
});
test('tiered LMU reminders ping only the two full-time roles shown on the original bot attendance',async()=>{
 const row={guild_id:guild,channel_id:channel,message_id:message,role_id:hyper[0],starts_at:'2099-01-01',sent_count:0,total_count:2};let sent;
 const r=await deliverReminder(row,{token:'bot',fetch:async(u,o)=>{if(o.method==='POST'){sent=JSON.parse(o.body);return Response.json({id:'sent'});}return Response.json({author:{id:'1004676760815796334'},content:'**Full-time drivers:** <@&'+hyper[0]+'> <@&'+gt3[0]+'>\nNotes: <@&'+f1[0]+'>'});}});assert.equal(r.status,'sent');assert.deepEqual(sent.allowed_mentions.roles,[hyper[0],gt3[0]]);assert.ok(!sent.content.includes(f1[0]));
});
test('tiered LMU accepts explicit LMU or WEC class car roles without adding generic shared car roles',()=>{
 const roles=[{id:'a',name:'Alpine Hypercar LMU'},{id:'m',name:'Mercedes GT3 LMU'},{id:'b',name:'BMW LMU'},{id:'w',name:'Ferrari GT3 WEC'}];
 assert.deepEqual(wecRoleTeams(roles).map(t=>t.ids).flat(),['w']);const teams=wecRoleTeams(roles,[],{},[],true);assert.equal(teams.length,3);assert.ok(!teams.some(t=>t.ids.includes('b')));
});
test('staff reserve confirmation cannot bypass the down-tier rule on an existing attendance',async()=>{
 const old=fetch,calls=[];globalThis.fetch=async(u,o={})=>{calls.push({u,o});if(u.includes('/auth/'))return Response.json({id:'admin'});if(u.includes('/flag_admins'))return Response.json([{user_id:'admin'}]);if(u.endsWith('/channels/'+channel))return Response.json({guild_id:guild});if(u.endsWith('/messages/'+message))return Response.json({id:message,author:{id:'1004676760815796334'}});if(u.includes('/f7r_discord_post_config?'))return Response.json([{post_key:message,config:lmu(2)},{post_key:TIER_POLICY_KEY,config:policy}]);if(u.endsWith('/members/'+driver))return Response.json({roles:[hyper[0]]});throw Error('Unexpected '+u);};
 try{const r=await apiHandler(new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer admin','Content-Type':'application/json'},body:JSON.stringify({action:'confirm_reserve',channelId:channel,messageId:message,driverId:driver,team:'Hypercar · Alpine'})}));assert.equal(r.status,403);assert.match((await r.json()).error,/cannot reserve down/);assert.ok(!calls.some(c=>c.u.includes('/rpc/')));}finally{globalThis.fetch=old;}
});

test('individual LMU requires full-time status, matching class tier and car without a manufacturer seat limit',async()=>{
 const config={...lmu(1),individualDrivers:true,twoSeats:false,fullTimeId:wec};
 for(const [selectedClass,tierRole,carRole]of [['hyper',hyper[0],car],['gt3',gt3[0],gtCar]]){
  for(const memberRoles of [[tierRole,carRole],[wec,carRole],[wec,tierRole],[wec,tierRole,carRole]]){
   const r=await interactionScenario(config,memberRoles,{selectedClass});assert.equal(r.body.type,5);
   const rpc=JSON.parse(r.calls.find(c=>c.u.includes('/rpc/')).o.body);assert.equal(rpc.p_full_time,memberRoles.length===3);assert.equal(rpc.p_f1,false);
  }
 }
 const up=await interactionScenario(config,[wec,hyper[1],car]);assert.equal(JSON.parse(up.calls.find(c=>c.u.includes('/rpc/')).o.body).p_full_time,false);
 const down=await interactionScenario({...config,...lmu(2),individualDrivers:true},[wec,hyper[0],gtCar],{selectedClass:'gt3'});assert.match(down.body.data.content,/cannot reserve down/);assert.equal(down.calls.length,0);
});
test('individual LMU rejects ambiguous car roles and old car pickers without writing votes',async()=>{
 const config={...lmu(1),individualDrivers:true,twoSeats:false,fullTimeId:wec};
 config.fields.push({name:'Hypercar · Ferrari',value:'<@&'+gtCar+'>'});
 const ambiguous=await interactionScenario(config,[wec,hyper[0],car,gtCar]);assert.match(ambiguous.body.data.content,/more than one car role/);assert.equal(ambiguous.calls.length,0);
 const picker=await interactionScenario(config,[wec,hyper[0],car],{picker:true});assert.match(picker.body.data.content,/assigned automatically/);assert.equal(picker.calls.length,0);
});