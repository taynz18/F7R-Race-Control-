import test from 'node:test';
import assert from 'node:assert/strict';
import {deletePaceTicket,installPaceDeleteControls,reconcilePaceDeletions} from '../supabase/functions/_shared/pace-delete.js';
import {paceInteraction} from '../supabase/functions/_shared/pace-interactions.js';
import {paceControls} from '../supabase/functions/_shared/pace.js';
import {APP_ID} from '../supabase/functions/_shared/stewards.js';
const guild='111111111111111111',channel='222222222222222222',staff='333333333333333333',driver='444444444444444444',role='555555555555555555',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const base={id,panel_id:'f1-pace',number:1016,guild_id:guild,driver_id:driver,channel_id:channel,status:'approved',revision:2,snapshot:{tracks:[{id:'track-0',name:'Track',benchmark_ms:60000}],tiers:[{name:'Tier 1',max_gap:1,role_id:role},{name:'Tier 2',max_gap:null,role_id:'666666666666666666'}]},entries:{'track-0':{ms:60000,proof:{message_id:'proof'}}},decision:{tier:{name:'Tier 1',role_id:role},completed_at:'2026-12-01',actor:staff}};
function scenario(patch={}){const state={ticket:structuredClone({...base,...patch}),calls:[],removed:false,fail:false,wrongChannel:false,failAudit:false};state.s={guild,member:async user=>({roles:user===staff?[role]:[]}),db:async(path,method,body)=>{
 if(path.startsWith('f7r_pace_panels'))return [{config:{reviewer_roles:[role]}}];
 if(method==='PATCH'){if(!path.endsWith('revision=eq.'+state.ticket.revision))return [];if(state.failAudit&&body.decision.ticket_deletion.stage==='deleted'){state.failAudit=false;throw Error('Audit unavailable');}state.ticket={...state.ticket,...body};return [structuredClone(state.ticket)];}return [structuredClone(state.ticket)];
 },discord:async(path,method,body)=>{state.calls.push({path,method,body});assert.ok(!path.includes('/roles/'));if(method==='DELETE'){if(state.fail)throw Error('Permission denied');state.removed=true;return {};}
 if(path.endsWith('/messages?limit=100'))return [];
 if(method==='POST')return {id:'control'};
 if(state.removed){const e=Error('Not found');e.status=404;throw e;}
 return {id:channel,guild_id:state.wrongChannel?'elsewhere':guild,type:0,topic:'F7R pace submission '+id};}};return state;}

test('approved ticket deletion preserves assessment, roles and chart status, and records the staff audit',async()=>{
 const s=scenario(),before=structuredClone(s.ticket);const t=await deletePaceTicket(s.s,s.ticket,staff,2);assert.equal(s.removed,true);assert.equal(t.status,'approved');assert.deepEqual(t.entries,before.entries);assert.deepEqual(t.snapshot,before.snapshot);assert.deepEqual(t.decision.tier,before.decision.tier);assert.equal(t.decision.ticket_deletion.actor,staff);assert.equal(t.decision.ticket_deletion.stage,'deleted');assert.deepEqual(paceControls(t),[]);
});
test('unfinished tickets are cancelled only when channel deletion succeeds, releasing the open submission',async()=>{
 for(const status of ['draft','review','cancelled']){const s=scenario({status,decision:null});const t=await deletePaceTicket(s.s,s.ticket,staff,2);assert.equal(t.status,'cancelled');assert.equal(s.removed,true);assert.deepEqual(t.entries,base.entries);}
});
test('nonstaff, wrong channels, stale forms and in-progress role assignments cannot delete channels',async()=>{
 for(const option of ['nonstaff','wrongChannel','stale','assigning','unfinishedApproval']){const s=scenario(option==='assigning'?{status:'assigning'}:option==='unfinishedApproval'?{decision:{tier:base.decision.tier}}:{});s.wrongChannel=option==='wrongChannel';await assert.rejects(()=>deletePaceTicket(s.s,s.ticket,option==='nonstaff'?driver:staff,option==='stale'?0:2));assert.equal(s.removed,false);assert.ok(!s.calls.some(c=>c.method==='DELETE'));}
});
test('Discord failure is retryable and an audit failure after deletion recovers from the missing channel',async()=>{
 const s=scenario({status:'draft',decision:null});s.fail=true;await assert.rejects(()=>deletePaceTicket(s.s,s.ticket,staff,2),/retry/);assert.equal(s.ticket.status,'draft');assert.equal(s.ticket.decision.ticket_deletion.stage,'pending');s.fail=false;s.failAudit=true;await assert.rejects(()=>deletePaceTicket(s.s,s.ticket,staff,s.ticket.revision),/Audit/);assert.equal(s.removed,true);
 const final=await deletePaceTicket(s.s,s.ticket,staff,s.ticket.revision);assert.equal(final.status,'cancelled');assert.equal(final.decision.ticket_deletion.stage,'deleted');
});
test('Discord delete button opens a confirmation modal; incorrect confirmation never deletes',async()=>{
 const s=scenario(),old=fetch,tasks=[],responses=[];globalThis.fetch=async(u,o)=>{responses.push(JSON.parse(o.body));return Response.json({});};
 const i={type:3,guild_id:guild,channel_id:channel,member:{user:{id:staff}},token:'test',data:{custom_id:'f7r-pace-delete:'+id}};
 try{const modal=await(await paceInteraction(i,s.s,p=>tasks.push(p))).json();assert.equal(modal.type,9);assert.match(modal.data.title,/Permanently/);assert.match(modal.data.components[0].label,/messages\/screenshots/);assert.equal(s.removed,false);
 i.type=5;i.data={custom_id:modal.data.custom_id,components:[{component:{custom_id:'confirm',value:'NO'}}]};await paceInteraction(i,s.s,p=>tasks.push(p));await Promise.all(tasks);assert.equal(s.removed,false);assert.match(responses.at(-1).content,/Nothing was deleted/);
 i.data.components[0].component.value='DELETE';await paceInteraction(i,s.s,p=>tasks.push(p));await Promise.all(tasks);assert.equal(s.removed,true);
 }finally{globalThis.fetch=old;}
});
test('retrofitting adds only missing staff control cards and never deletes tickets or changes records',async()=>{
 const s=scenario();const r=await installPaceDeleteControls(s.s);assert.equal(r.added,1);assert.equal(s.removed,false);assert.equal(s.ticket.revision,2);const post=s.calls.find(c=>c.method==='POST');assert.equal(post.body.components[0].components[0].label,'Delete ticket · staff only');assert.deepEqual(post.body.allowed_mentions,{parse:[]});
 s.s.discord=async(path,method)=>{assert.ok(!method);return path.includes('/messages?')?[{author:{id:APP_ID},components:post.body.components}]:{id:channel,guild_id:guild,type:0,topic:'F7R pace submission '+id};};assert.equal((await installPaceDeleteControls(s.s)).already,1);
});
test('website refresh recovers a saved deletion audit without sending a DELETE request',async()=>{
 const s=scenario({status:'draft',decision:{ticket_deletion:{stage:'pending',actor:staff}}});s.removed=true;const rows=await reconcilePaceDeletions(s.s,[s.ticket]);assert.equal(rows[0].decision.ticket_deletion.stage,'deleted');assert.equal(rows[0].status,'cancelled');assert.ok(s.calls.every(c=>c.method!=='DELETE'));
 const live=scenario({status:'draft',decision:{ticket_deletion:{stage:'pending',actor:staff}}});const unchanged=await reconcilePaceDeletions(live.s,[live.ticket]);assert.equal(unchanged[0].status,'draft');assert.equal(unchanged[0].decision.ticket_deletion.stage,'pending');
});

