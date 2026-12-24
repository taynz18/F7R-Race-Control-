import test from 'node:test';import assert from 'node:assert/strict';
import {handlePush} from '../supabase/functions/f7r-push/handler.js';
import {validSubscription,announcement} from '../supabase/functions/_shared/push-model.js';
const env=k=>({SUPABASE_URL:'https://test.db',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'secret'})[k];
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/device',keys:{p256dh:btoa('x'.repeat(65)).replaceAll('=',''),auth:btoa('a'.repeat(16)).replaceAll('=','')}};
const request=(action,extra={})=>new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer token',Origin:'https://racecontrol.f7r.co.uk','Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
const user={id:'real-user',email_confirmed_at:'yes'};
test('owner enforcement rejects ordinary admins and forged body identity before any write',async()=>{
 for(const action of ['admin','send','dispatch']){const calls=[];const send=async(url,options)=>{calls.push({url,options});return Response.json(url.endsWith('/auth/v1/user')?user:[]);};const response=await handlePush(request(action,{isOwner:true,actor:'owner'}),{env,send});assert.equal(response.status,403);assert.ok(calls.every(x=>!x.options.method||x.options.method==='GET'));}
});
test('unconfirmed and anonymous accounts cannot subscribe',async()=>{for(const auth of [{id:'x'},{...user,is_anonymous:true}]){assert.equal((await handlePush(request('subscribe',{subscription}),{env,send:async()=>Response.json(auth)})).status,403);}});
test('unknown origins cannot use notifications',async()=>{const response=await handlePush(new Request('https://api.test',{method:'POST',headers:{Origin:'https://evil.test'}}),{env,send:()=>{throw Error('should not call');}});assert.equal(response.status,403);});
test('subscriptions require real push-service HTTPS endpoints and valid browser keys',()=>{
 assert.deepEqual(validSubscription(subscription),subscription);
 for(const endpoint of ['https://127.0.0.1/private','https://fcm.googleapis.com.evil.test/x','https://fcm.googleapis.com@evil.test/x','http://fcm.googleapis.com/x','https://fcm.googleapis.com:444/x'])assert.throws(()=>validSubscription({...subscription,endpoint}));
 assert.throws(()=>validSubscription({...subscription,keys:{auth:'bad',p256dh:'bad'}}));
});
test('a driver must have an approved profile link before subscribing',async()=>{const writes=[];const response=await handlePush(request('subscribe',{subscription}),{env,send:async(url,options)=>{if(options.method&&options.method!=='GET')writes.push(url);return Response.json(url.endsWith('/auth/v1/user')?user:[]);}});assert.equal(response.status,403);assert.equal(writes.length,0);});
test('status exposes only the public key and own profile, never private push keys',async()=>{
 const response=await handlePush(request('status'),{env,send:async url=>Response.json(url.endsWith('/auth/v1/user')?user:url.includes('f7r_career_owner')?[]:url.includes('f7r_career_links')?[{driver_key:'rlt:35'}]:url.includes('f7r_push_config')?[{public_key:'public-key',private_key:'NEVER-EXPOSE'}]:[])});
 const data=await response.json();assert.equal(data.driverKey,'rlt:35');assert.equal(data.publicKey,'public-key');assert.equal(data.isOwner,false);assert.ok(!JSON.stringify(data).includes('NEVER-EXPOSE'));
});
test('self-test is scoped to the authenticated user even when another actor is supplied',async()=>{let looked=false;const response=await handlePush(request('test',{endpoint:subscription.endpoint,actor:'someone-else'}),{env,send:async url=>{if(url.includes('f7r_push_subscriptions')){looked=true;assert.ok(url.includes('user_id=eq.real-user'));}return Response.json(url.endsWith('/auth/v1/user')?user:url.includes('f7r_career_links')?[{driver_key:'rlt:35'}]:[]);}});assert.equal(response.status,400);assert.equal(looked,true);});
test('announcements validate limits and identifiers',()=>{assert.throws(()=>announcement({id:'wrong',title:'Title',body:'Message'}));assert.throws(()=>announcement({id:crypto.randomUUID(),title:'x'.repeat(81),body:'Message'}));assert.equal(announcement({id:crypto.randomUUID(),title:' Title ',body:' Message '}).title,'Title');});
test('owner dispatch sends only to a still-approved driver and reports provider acceptance',async()=>{
 const updates=[],sent=[];const id=crypto.randomUUID();
 const send=async(url,options={})=>{
 if(url.endsWith('/auth/v1/user'))return Response.json(user);
 if(url.includes('f7r_career_owner'))return Response.json([{user_id:user.id}]);
 if(url.includes('f7r_push_config'))return Response.json([{public_key:'public',private_key:'private'}]);
 if(url.includes('f7r_push_messages'))return Response.json([{id,title:'Race tonight',body:'Check in please'}]);
 if(url.includes('rpc/f7r_push_claim'))return Response.json([{id:1,subscription_id:'sub-1'},{id:2,subscription_id:'sub-2'}]);
 if(url.includes('f7r_push_subscriptions?id=eq.sub-'))return Response.json([{id:'sub',user_id:url.includes('sub-1')?'active':'revoked',subscription}]);
 if(url.includes('f7r_career_links'))return Response.json(url.includes('user_id=eq.active')?[{driver_key:'rlt:1'}]:[]);
 if(options.method==='PATCH'){updates.push(JSON.parse(options.body));return Response.json([]);}
 if(url.includes('f7r_push_deliveries'))return Response.json([{status:'accepted'},{status:'failed'}]);
 throw Error('Unexpected query '+url);
 };
 const response=await handlePush(request('dispatch',{id}),{env,send,push:{sendNotification:async(...args)=>sent.push(args)}});
 assert.equal(response.status,200);assert.equal(sent.length,1);assert.equal(JSON.parse(sent[0][1]).body,'Check in please');assert.equal(sent[0][2].TTL,3600);assert.deepEqual(updates.map(x=>x.status).sort(),['accepted','failed']);assert.equal((await response.json()).pending,0);
});
