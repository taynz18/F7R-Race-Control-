import test from 'node:test';
import assert from 'node:assert/strict';
import {lapMillis,formatLap,validatePace,paceAssessment,paceUpdate,paceReviewer,validatePaceRoles,assignPaceTier,findPaceProof,paceControls} from '../supabase/functions/_shared/pace.js';
import {paceInteraction} from '../supabase/functions/_shared/pace-interactions.js';
import {chartDrivers,assessmentKey} from '../dashboard/pace-chart.js';
import {APP_ID} from '../supabase/functions/_shared/stewards.js';
const driver='123456789012345678',admin='223456789012345678',guild='323456789012345678',role1='423456789012345678',role2='523456789012345678',review='623456789012345678',trial='723456789012345678',channel='823456789012345678',category='923456789012345678',id='11111111-1111-4111-8111-111111111111';
const form={name:'F1',tracks:[{name:'Short',benchmark:'1:00.000'},{name:'Long',benchmark:'2:00.000'}],tiers:[{name:'Tier 1',max_gap:2,role_id:role1},{name:'Tier 2',role_id:role2}],reviewer_roles:[review],driver_roles:[],remove_roles:[trial],channel_id:channel,category_id:category,enabled:true};
const snapshot={...validatePace(form),driver_name:'Test driver'},proof={message_id:'message',attachment_id:'one'},entries={'track-0':{ms:61200,proof},'track-1':{ms:122400,proof:{...proof,attachment_id:'two'}}};
const ticket={id,number:1001,guild_id:guild,panel_id:'f1',driver_id:driver,snapshot,entries,status:'review',channel_id:channel,revision:0,created_at:'2026-11-22T12:00:00Z'};
test('lap times preserve milliseconds and reject bad formats and placeholder times',()=>{assert.equal(lapMillis('1:34.700'),94700);assert.equal(formatLap(94700),'1:34.700');for(const s of ['1:60.000','0:00.000','NaN','16666666:40.000','1:35.1','-1:20.000'])assert.throws(()=>lapMillis(s));});
test('tracks have equal weight regardless of length',()=>{const a=paceAssessment(snapshot,{'track-0':{ms:60600,proof},'track-1':{ms:126000,proof}});assert.ok(Math.abs(a.gap-3)<1e-8);assert.equal(a.tier.name,'Tier 2');});
test('tier boundaries include exact benchmark percentage',()=>{const a=paceAssessment(snapshot,entries);assert.equal(a.tier.role_id,role1);});
test('no tier suggestion without every screenshot and valid lap',()=>{assert.throws(()=>paceAssessment(snapshot,{}));assert.throws(()=>paceAssessment(snapshot,{...entries,'track-1':{ms:123000}}));});
test('settings reject missing benchmarks, duplicate tracks, unsafe role overlap and unordered tiers',()=>{assert.throws(()=>validatePace({...form,tracks:[{name:'Track',benchmark:''}]}));assert.throws(()=>validatePace({...form,tracks:[form.tracks[0],form.tracks[0]]}));assert.throws(()=>validatePace({...form,tiers:[{...form.tiers[0],role_id:review},form.tiers[1]]}));assert.throws(()=>validatePace({...form,tiers:[{...form.tiers[0],max_gap:null},form.tiers[1]]}));});
test('ticket updates require the reviewed revision',async()=>{await assert.rejects(()=>paceUpdate({guild,db:async()=>[]},ticket,{status:'approved'}),/changed/);});
test('drivers cannot approve themselves or impersonate a reviewer',async()=>{await assert.rejects(()=>paceReviewer({},ticket,driver),/Another admin/);await assert.rejects(()=>paceReviewer({guild,db:async()=>[{config:snapshot}],member:async()=>({roles:[]})},ticket,admin),/configured pace admins/);});
test('private proof lookup ignores chat and screenshots belonging to another driver',async()=>{const s={discord:async path=>path==='/applications/@me'?{flags:1<<19}:[{id:'chat',author:{id:driver},content:'Hello'},{id:'other',author:{id:admin},attachments:[{id:'other',filename:'other.png'}]},{id:'proof',author:{id:driver},attachments:[{id:'photo',filename:'lap.png',content_type:'image/png'}]}]};const p=await findPaceProof(s,{...ticket,entries:{}},driver,'track-0');assert.equal(p.message_id,'proof');assert.equal(p.attachment_id,'photo');});
test('one screenshot cannot prove two different tracks',async()=>{const s={discord:async path=>path==='/applications/@me'?{flags:1<<19}:[{id:'proof',author:{id:driver},attachments:[{id:'one',filename:'lap.png'}]}]};await assert.rejects(()=>findPaceProof(s,ticket,driver,'track-1'),/different screenshot/);});
test('role validation rejects privileged, managed and above-bot tier roles',async()=>{for(const bad of [{permissions:'8'},{managed:true},{position:11}]){const roles=[{id:APP_ID,position:10,permissions:'268435456'},{id:role1,position:1,permissions:'0',...bad},{id:role2,position:2,permissions:'0'},{id:review,position:3,permissions:'0'},{id:trial,position:4,permissions:'0'}];await assert.rejects(()=>validatePaceRoles({guild,discord:async()=>roles,member:async()=>({roles:[APP_ID]})},snapshot),/ordinary tier/);}});
test('role assignment touches only configured tier and trial roles after approval',async()=>{const calls=[],roles=[{id:APP_ID,position:10,permissions:'268435456'},...[role1,role2,review,trial].map(id=>({id,position:1,permissions:'0'}))];let assigned=false;const s={guild,member:async id=>id===APP_ID?{roles:[APP_ID]}:{roles:assigned?[role1,'unrelated']:[role2,trial,'unrelated']},discord:async(path,method,body)=>{if(!method)return roles;calls.push({path,method,body});if(path.endsWith('/roles/'+role1))assigned=true;return {id:'msg'};},db:async(path,method,body)=>[{...approved,...body}],dm:async()=> 'sent'};const approved={...ticket,status:'assigning',decision:{tier:snapshot.tiers[0],reason:'All screenshots checked'}};await assignPaceTier(s,approved);const roleCalls=calls.filter(x=>x.path.includes('/roles/'));assert.deepEqual(roleCalls.map(x=>[x.method,x.path.split('/').at(-1)]),[['PUT',role1],['DELETE',role2],['DELETE',trial]]);assert.ok(!calls.some(x=>x.path.endsWith('/roles/unrelated')));});
test('draft and unverified submissions cannot assign roles',async()=>{await assert.rejects(()=>assignPaceTier({},ticket),/Approve/);});

test('approved pace summaries never contain an empty Discord button row',()=>{
 for(const status of ['approved','cancelled']){const controls=paceControls({...ticket,status});assert.equal(controls.length,1);assert.equal(controls[0].components[0].label,'Delete ticket · staff only');}
 for(const status of ['draft','review','assigning'])assert.ok(paceControls({...ticket,status}).every(r=>r.components.length>=1&&r.components.length<=5));
});

test('a saved approval can finish after a summary failure without changing roles or sending duplicate DMs',async()=>{
 let current={...ticket,status:'approved',revision:8,decision:{tier:snapshot.tiers[0],actor:admin,reason:'Screenshots checked'}},fail=true,sent=0;const originalEntries=structuredClone(current.entries),calls=[];
 const s={guild,db:async(path,method,body)=>{assert.equal(method,'PATCH');assert.ok(path.endsWith('revision=eq.'+current.revision));current={...current,...body};return [current];},discord:async(path,method,body)=>{calls.push({path,method,body});assert.ok(!path.includes('/roles/'),'Recovery must not change approved roles');if(path.endsWith('/messages')){assert.equal(body.components[0].components[0].label,'Delete ticket · staff only');if(fail)throw Error('Discord rejected summary');return {id:'summary-message'};}return {};},dm:async()=>{sent++;return 'sent';}};
 await assert.rejects(()=>assignPaceTier(s,current),/rejected summary/);assert.equal(current.status,'approved');assert.equal(sent,0);
 fail=false;let result=await assignPaceTier(s,current);assert.equal(result.delivery,'sent');assert.equal(current.decision.summary_message_id,'summary-message');assert.ok(current.decision.completed_at);assert.deepEqual(current.entries,originalEntries);
 const before=calls.length;result=await assignPaceTier(s,current);assert.equal(result.delivery,'sent');assert.equal(sent,1);assert.equal(calls.length,before);
});

test('a DM already claimed as sending is not sent again during approval recovery',async()=>{
 const approved={...ticket,status:'approved',decision:{tier:snapshot.tiers[0],summary_message_id:'posted',delivery:'sending'}};
 const s={discord:async()=>({}),dm:async()=>{throw Error('Duplicate DM');},db:async()=>{throw Error('Should not change ambiguous delivery');}};
 assert.equal((await assignPaceTier(s,approved)).delivery,'sending');
});

test('pace review, corrections and track forms comply with Discord modal limits without changing submissions',async()=>{
 const writes=[];const s={guild,db:async(path,method)=>{if(method)writes.push({path,method});return path.startsWith('f7r_pace_panels')?[{config:snapshot}]:[{...ticket,status:currentStatus}];},member:async()=>({roles:[review]})};
 let currentStatus='review';
 for(const kind of ['review','return','track']){
   currentStatus=kind==='track'?'draft':'review';
   const i={type:3,guild_id:guild,channel_id:channel,user:{id:kind==='track'?driver:admin},data:{custom_id:'f7r-pace-'+kind+':'+id}};
   const r=await(await paceInteraction(i,s,()=>{})).json();assert.equal(r.type,9,kind+' should open a modal');
   assert.ok(r.data.title.length<=45);assert.ok(r.data.custom_id.length<=100);assert.ok(r.data.components.length<=5);
   for(const field of r.data.components){assert.ok(field.label.length>0&&field.label.length<=45,'Invalid Discord field label: '+field.label);assert.ok(field.component.custom_id.length<=100);}
   if(kind==='review'){assert.equal(r.data.components[0].component.options.find(x=>x.default).value,role1);assert.ok(r.data.components.some(x=>x.component.custom_id==='verified'));}
 }
 assert.deepEqual(writes,[]);assert.equal(ticket.status,'review');
});
test('Discord denies another driver access to track forms and admin review',async()=>{const s={guild,db:async p=>p.startsWith('f7r_pace_panels')?[{config:snapshot}]:[{...ticket,status:'draft'}],member:async()=>({roles:[]})};const i={type:3,guild_id:guild,channel_id:channel,user:{id:admin},data:{custom_id:'f7r-pace-track:'+id}};let r=await(await paceInteraction(i,s,()=>{})).json();assert.match(r.data.content,/Only this driver/);i.data.custom_id='f7r-pace-review:'+id;r=await(await paceInteraction(i,s,()=>{})).json();assert.match(r.data.content,/configured pace admins/);});
test('chart separates assessment snapshots, uses latest approval and excludes incomplete drivers',()=>{const approved={...ticket,status:'approved',decision:{tier:snapshot.tiers[0]}};const different={...approved,id:'different',driver_id:admin,snapshot:{...snapshot,tracks:[{...snapshot.tracks[0],benchmark_ms:50000},snapshot.tracks[1]]}};const rows=chartDrivers([approved,{...approved,created_at:'2026-11-22T13:00:00Z',entries:{...entries,'track-0':{ms:60000,proof}}},different,{...approved,driver_id:'bad',entries:{}}],assessmentKey(snapshot));assert.equal(rows.length,1);assert.equal(rows[0].entries['track-0'].ms,60000);});
test('chart ranks complete drivers by gap or selected lap, without fake giant averages',()=>{const a={...ticket,status:'approved',decision:{tier:snapshot.tiers[0]}},b={...a,driver_id:admin,entries:{'track-0':{ms:61000,proof},'track-1':{ms:120000,proof}}};const rows=chartDrivers([a,b],assessmentKey(snapshot),'track:track-0');assert.equal(rows[0].driver_id,admin);assert.equal(rows[0].value,61000);});

test('driver track save defers safely and snapshots a chat-friendly screenshot submission',async()=>{
 const original=fetch,pending=[],updates=[];globalThis.fetch=async()=>Response.json({});
 const draft={...ticket,status:'draft',entries:{}};const s={guild,db:async(path,method,body)=>{if(method==='PATCH'){updates.push(body);return [{...draft,...body}];}return [draft];},discord:async(path,method)=>path==='/applications/@me'?{flags:1<<19}:method?{id:'posted'}:[{id:'chat',author:{id:driver},content:'Hello'},{id:'image',author:{id:driver},attachments:[{id:'picture',filename:'screenshot.png',content_type:'image/png'}]}]};
 try{const i={type:5,guild_id:guild,channel_id:channel,user:{id:driver},token:'test',data:{custom_id:'f7r-pace-track:'+id+':0',components:[{component:{custom_id:'track',values:['track-0']}},{component:{custom_id:'time',value:'1:01.200'}}]}};const result=await(await paceInteraction(i,s,p=>pending.push(p))).json();assert.equal(result.type,5);await Promise.all(pending);assert.equal(updates[0].entries['track-0'].ms,61200);assert.equal(updates[0].entries['track-0'].proof.message_id,'image');assert.equal(updates[0].revision,1);}finally{globalThis.fetch=original;}
});

