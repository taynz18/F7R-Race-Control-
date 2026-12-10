import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {openClassPost,openClassVote,openClassRosterKey,refreshOpenClassRoster} from '../supabase/functions/_shared/open-class.js';
const guild='111111111111111111',channels=['222222222222222222','333333333333333333'],ids=['444444444444444444','555555555555555555'],driver='666666666666666666';
const env={SUPABASE_URL:'https://db.test',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',F7R_DISCORD_BOT_TOKEN:'bot',F7R_DISCORD_SERVER_ID:guild};
let handler;
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handler=fn};
await import('../supabase/functions/f7r-discord-attendance/index.js');
const input={game:'Open Class',action:'post',channelId:channels[0],channelIds:channels,startsAt:Date.now()+86400000,track:'Linked race',notes:'Welcome',nonce:'b'.repeat(24)};
const ctx={guild,token:'bot',service:'service',base:'https://db.test',reply:(body,status=200)=>Response.json(body,{status})};
function setup(){
 const configs=new Map(),rows=new Map(),messages=new Map(),calls=[];
 const state={configs,rows,messages,calls,failChannel:null,wrongGuild:null,failPatch:null};
 state.send=async(u,o={})=>{
  u=String(u);calls.push({u,o});const url=new URL(u);
  if(u.includes('/auth/'))return Response.json({id:'admin'});
  if(u.includes('/flag_admins'))return Response.json([{user_id:'admin'}]);
  if(u.includes('f7r_discord_post_config')){
   if(o.method==='POST'){const r=JSON.parse(o.body);if(!configs.has(r.post_key))configs.set(r.post_key,r.config);return Response.json({});}
   assert.equal(url.searchParams.get('guild_id'),'eq.'+guild);
   const key=url.searchParams.get('post_key');
   return Response.json(key.startsWith('in.')?key.slice(4,-1).split(',').filter(k=>configs.has(k)).map(k=>({config:configs.get(k)})):configs.has(key.slice(3))?[{config:configs.get(key.slice(3))}]:[]);
  }
  if(u.includes('/rpc/f7r_record_discord_check_in')){
   const r=JSON.parse(o.body),key=r.p_message+':'+r.p_driver;
   rows.set(key,{driver_id:r.p_driver,driver_name:r.p_name,placement:'Reserve',checked_out_at:r.p_out?'2099-01-01':null});return Response.json(r.p_out?'Not participating':'Reserve');
  }
  if(u.includes('/f7r_discord_check_ins?')){
   assert.equal(url.searchParams.get('guild_id'),'eq.'+guild);
   const key=url.searchParams.get('message_id').slice(3);return Response.json([...rows].filter(([k])=>k.startsWith(key+':')).map(([,v])=>v));
  }
  if(u.includes('/f7r_discord_reminders?'))return Response.json([]);
  if(u.includes('/webhooks/'))return Response.json({});
  const match=/\/channels\/(\d+)(?:\/messages(?:\/(\d+))?)?$/.exec(url.pathname);
  if(match){const [,channel,message]=match,index=channels.indexOf(channel);
   if(message){if(o.method==='PATCH'){if(state.failPatch===channel)return Response.json({}, {status:403});messages.get(message).embeds=JSON.parse(o.body).embeds;return Response.json({});}return Response.json(messages.get(message));}
   if(o.method==='POST'){
    if(state.failChannel===channel)return Response.json({}, {status:403});
    const payload=typeof o.body==='string'?JSON.parse(o.body):JSON.parse(o.body.get('payload_json'));
    const existing=messages.get(ids[index]);if(existing)return Response.json(existing);
    const post={...payload,id:ids[index],author:{id:'1004676760815796334'}};
    if(post.embeds[0].image?.url.startsWith('attachment:'))post.embeds[0].image={url:'https://cdn.test/'+ids[index]+'.png'};
    messages.set(post.id,post);return Response.json(post);
   }
   return Response.json({guild_id:state.wrongGuild===channel?'elsewhere':guild,type:0});
  }
  throw Error('Unexpected request '+u);
 };
 return state;
}
const interaction=(index=0)=>({channel_id:channels[index],token:'mock',member:{nick:'Driver',user:{id:driver}},message:{id:ids[index],embeds:[]}});
async function vote(state,index,out){const tasks=[],config=state.configs.get(input.nonce);const response=openClassVote(interaction(index),guild,'service',out,p=>tasks.push(p),state.send,config);assert.equal((await response.json()).type,5);await Promise.all(tasks);}

test('two posts share one vote record and artwork stays specific to each message',async()=>{
 const s=setup(),r=await openClassPost({...input,artworkFile:{type:'image/png',data:'aGk='}},ctx,s.send);const data=await r.json();assert.equal(data.linkedChannels,2);assert.equal(data.urls.length,2);
 assert.equal(s.messages.size,2);const nonces=[...s.messages.values()].map(m=>m.nonce);assert.notEqual(nonces[0],nonces[1]);
 assert.equal(s.configs.get(ids[0]).attendanceKey,s.configs.get(ids[1]).attendanceKey);
 await vote(s,0,false);await vote(s,1,true);assert.equal(s.rows.size,1);assert.equal([...s.rows.values()][0].checked_out_at,'2099-01-01');await vote(s,1,false);
 for(let i=0;i<2;i++){const embed=s.messages.get(ids[i]).embeds[0];assert.match(embed.description,/Participating · 1/);assert.match(embed.description,/Not participating · 0/);assert.equal(embed.image.url,'https://cdn.test/'+ids[i]+'.png');}
 const writes=s.calls.filter(c=>c.u.includes('/rpc/')).map(c=>JSON.parse(c.o.body));assert.ok(writes.every(w=>w.p_message===input.nonce&&w.p_driver===driver));
});

test('a partial post retries the missing channel and preserves votes without duplicating the first',async()=>{
 const s=setup();s.failChannel=channels[1];let r=await openClassPost(input,ctx,s.send);assert.equal(r.status,502);assert.match((await r.json()).error,/Posted 1 of 2/);assert.equal(s.messages.size,1);
 await vote(s,0,false);s.failChannel=null;r=await openClassPost(input,ctx,s.send);assert.equal(r.status,200);assert.equal(s.messages.size,2);
 assert.equal(s.calls.filter(c=>c.u.endsWith('/channels/'+channels[0]+'/messages')&&c.o.method==='POST').length,1);
 assert.match(s.messages.get(ids[1]).embeds[0].description,/Participating · 1/);
 r=await openClassPost(input,ctx,s.send);assert.equal(r.status,200);assert.equal(s.calls.filter(c=>c.u.endsWith('/channels/'+channels[1]+'/messages')&&c.o.method==='POST').length,2);
 assert.equal((await openClassPost({...input,track:'Changed preview'},ctx,s.send)).status,409);
});

test('validates both channels before posting and rejects duplicate or outside-server targets',async()=>{
 for(const channelIds of [[channels[0],channels[0]],[...channels,'777777777777777777'],[channels[1]]]){const s=setup();assert.equal((await openClassPost({...input,channelIds},ctx,s.send)).status,400);assert.equal(s.messages.size,0);}
 const s=setup();s.wrongGuild=channels[1];assert.equal((await openClassPost(input,ctx,s.send)).status,400);assert.equal(s.messages.size,0);assert.equal(s.configs.size,0);
});

test('a failed mirror refresh does not lose the vote or prevent the other mirror updating',async()=>{
 const s=setup();await openClassPost(input,ctx,s.send);s.failPatch=channels[0];await vote(s,1,true);assert.equal(s.rows.size,1);assert.match(s.messages.get(ids[1]).embeds[0].description,/Not participating · 1/);
 const reply=JSON.parse(s.calls.filter(c=>c.u.includes('/webhooks/')).at(-1).o.body);assert.match(reply.content,/response is saved/);
 s.failPatch=null;assert.equal(await refreshOpenClassRoster(interaction(1),guild,'service',s.send,s.configs.get(input.nonce)),true);assert.match(s.messages.get(ids[0]).embeds[0].description,/Not participating · 1/);
});

test('legacy single posts remain isolated and unlinked channels cannot write to a shared vote',async()=>{
 assert.equal(openClassRosterKey({simpleVote:true},ids[0]),ids[0]);assert.equal(openClassRosterKey({attendanceKey:input.nonce},ids[0]),ids[0]);
 const s=setup();await openClassPost(input,ctx,s.send);const tasks=[],i=interaction();i.channel_id='777777777777777777';openClassVote(i,guild,'service',false,p=>tasks.push(p),s.send,s.configs.get(input.nonce));await Promise.all(tasks);assert.equal(s.rows.size,0);
});

test('website roster loads the same combined votes from either link or message ID',async()=>{
 const s=setup();await openClassPost(input,ctx,s.send);await vote(s,1,false);const old=globalThis.fetch;globalThis.fetch=s.send;
 try{for(const messageId of ids)for(const channelId of [undefined,channels[ids.indexOf(messageId)]]){
  const r=await handler(new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer admin','Content-Type':'application/json'},body:JSON.stringify({action:'roster',messageId,channelId})}));assert.equal(r.status,200);const data=await r.json();assert.equal(data.simpleVote,true);assert.equal(data.drivers.length,1);assert.equal(data.drivers[0].driver_id,driver);
 }}finally{globalThis.fetch=old;}
});

class Element{constructor(){this.value='';this.children=[];this.selectedOptions=[{text:'Channel'}];this.style={setProperty(){}};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}add(c){this.children.push(c);}setAttribute(){}}
test('second channel is optional and only submitted for Open Class; duplicate selections block preview',()=>{
 const js=fs.readFileSync(new URL('../dashboard/discord-admin.js',import.meta.url),'utf8'),els=new Map(),get=id=>{if(!els.has(id))els.set(id,new Element());return els.get(id);},calls=[];
 const context={$:get,verified:true,discordBusy:false,attendanceDraft:null,Date,crypto,discordAction:(action,details)=>calls.push({action,details})};vm.createContext(context);
 vm.runInContext(js.slice(js.indexOf("$('attendance-form').oninput ="),js.indexOf("$('attendance-send').onclick")),context);
 get('attendance-game').value='Open Class';get('attendance-time').value='2099-01-01T12:00';get('attendance-event-name').value='Race';get('attendance-channel').value=channels[0];get('attendance-second-channel').value=channels[1];get('attendance-reminders-enabled').checked=false;
 get('attendance-form').oninput();assert.equal(get('attendance-second-channel-field').hidden,false);get('attendance-form').onsubmit({preventDefault(){}});assert.deepEqual([...calls.at(-1).details.channelIds],channels);
 get('attendance-second-channel').value=channels[0];get('attendance-form').oninput();get('attendance-form').onsubmit({preventDefault(){}});assert.equal(calls.length,1);
 get('attendance-game').value='F1';get('attendance-track').value='Spa';get('attendance-form').oninput();assert.equal(get('attendance-second-channel').disabled,true);get('attendance-form').onsubmit({preventDefault(){}});assert.equal(calls.at(-1).details.channelIds,undefined);
});

