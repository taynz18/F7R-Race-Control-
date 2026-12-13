import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceLayout,ATTENDANCE_V2} from '../supabase/functions/_shared/attendance-layout.js';
import {messageComponents,messageActionRows,attendanceHeader,messageArtwork} from '../supabase/functions/_shared/discord-message.js';
import {attendancePages,discordCardBody} from '../supabase/functions/_shared/attendance-card-renderer.js';
import {raceDetails} from '../supabase/functions/_shared/attendance-circuit.js';
import {readPostConfig,refreshDiscordRoster} from '../supabase/functions/_shared/discord-roster.js';
import {deliverReminder} from '../supabase/functions/_shared/attendance-reminders.js';
const nonce='a'.repeat(24),role='111111111111111111',second='222222222222222222';
const header='**F7R race check-in**\n**Race & round:** F1 · Suzuka · Round 1\n**Date and time:** <t:1893456000:F>\n**Full-time drivers:** <@&'+role+'> <@&'+second+'>';
const actions=[{type:1,components:[{type:2,style:3,label:'Participating',custom_id:'f7r-team-rsvp:1893456000:'+nonce},{type:2,style:4,label:'Not participating',custom_id:'f7r-team-out:1893456000:'+nonce}]}];
const fields=Array.from({length:25},(_,i)=>({name:'Car '+i,value:'role'}));
const rows=[{driver_name:'Waiting',placement:'Reserve',checked_in_at:'2026-12-13T18:00:00Z'},{driver_name:'Confirmed',placement:'Reserve',confirmed_at:'2026-12-13',team:'Mercedes'},{driver_name:'Out',checked_out_at:'2026-12-13T18:00:00Z'}];
test('F1, ACC and LMU keep all cars in one wide panel between separate track and reserve panels',()=>{
 for(const game of ['F1','Assetto Corsa Competizione','Le Mans Ultimate']){
  const config={game,wideCards:true,track:'Suzuka',fields:game==='F1'?fields.slice(0,11):fields};
  const count=attendancePages(config).length,body=attendanceLayout({header,rows,config,imageCount:count,actions});
  assert.equal(body.flags,ATTENDANCE_V2);assert.equal(body.components.length,3);assert.equal(body.components[0].type,17);
  assert.equal('content' in body,false);assert.equal('embeds' in body,false);
  assert.deepEqual(messageActionRows(body),actions);assert.deepEqual(body.components.at(-1).components.at(-1),actions[0]);
  assert.ok(messageComponents(body.components).length<=40);
  const images=messageComponents(body.components).filter(c=>c.type===12);assert.equal(images.length,count);assert.ok(images.every(c=>c.items.length===1));
  if(game==='F1')assert.equal(count,5);
  assert.equal(body.components[1].components.length,count-2);assert.ok(body.components[1].components.every(c=>c.type===12));
  const names=messageComponents(body.components).filter(c=>c.type===10).map(c=>c.content).join('\n');
  for(const name of ['Waiting','Confirmed','Out'])assert.ok(names.includes(name));assert.match(names,/<t:\d+:f>/);
 }
});
test('event details, artwork and nested action rows survive Discord V2 serialization',()=>{
 const body=attendanceLayout({header,actions,config:{track:'Suzuka'},imageCount:3,artwork:'https://example.org/art.png'});
 assert.equal(attendanceHeader(body),header);assert.equal(messageArtwork(body),'https://example.org/art.png');
 assert.deepEqual(raceDetails({},body),{track:'Suzuka',round:'Round 1',startsAt:1893456000000});
 assert.equal(attendanceHeader({content:header}),header);
 const form=discordCardBody(body,[new Uint8Array([1]),new Uint8Array([2]),new Uint8Array([3])]);
 const sent=JSON.parse(form.get('payload_json'));assert.equal(sent.attachments.length,3);assert.equal(sent.flags,ATTENDANCE_V2);
 assert.equal(messageComponents(sent.components).filter(c=>c.type===12)[0].items[0].media.url,'attachment://attendance-cards-0.png');
});
test('renderer failure retains visible roster, response names and all voting controls',()=>{
 const body=attendanceLayout({header,actions,rows,fallback:{description:'Mercedes · Driver'},artwork:'attachment://race-artwork.png'});
 assert.match(JSON.stringify(body),/Mercedes · Driver/);assert.match(JSON.stringify(body),/Waiting/);assert.deepEqual(messageActionRows(body),actions);assert.equal(messageArtwork(body),'attachment://race-artwork.png');
});
test('nested attendance buttons still load their nonce-scoped role configuration',async()=>{
 const old=fetch;globalThis.Deno={env:{get:()=> 'https://db.test'}};
 globalThis.fetch=async u=>{assert.ok(decodeURIComponent(u).includes(nonce));return Response.json([{post_key:nonce,config:{game:'F1',fields:[]}}]);};
 try{assert.equal((await readPostConfig(attendanceLayout({header,actions}),role,'service')).game,'F1');}finally{globalThis.fetch=old;}
});
test('V2 refresh preserves artwork, live response lists and controls without converting legacy posts',async()=>{
 const old=fetch;globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'https://db.test':'bot'}};
 const patches=[];globalThis.fetch=async(u,o={})=>{if(u.includes('/emojis'))return Response.json([]);if(u.includes('/check_ins?')||u.includes('f7r_discord_check_ins?'))return Response.json(rows);if(o.method==='PATCH'){patches.push(JSON.parse(o.body));return Response.json({});}throw Error('Unexpected '+u);};
 try{
  const config={game:'F1',track:'Suzuka',fields:[{name:'Mercedes',value:'role'}],classIcons:{Reserve:'<:reserve:111111111111111111>'}};
  const message={...attendanceLayout({header,actions,imageCount:3,artwork:'https://example.org/art.png'}),id:second};
  assert.equal(await refreshDiscordRoster({channel_id:role,message},role,'service',config),true);
  assert.equal(patches[0].flags,ATTENDANCE_V2);assert.equal(patches[0].embeds,undefined);assert.deepEqual(messageActionRows(patches[0]),actions);assert.equal(messageArtwork(patches[0]),'https://example.org/art.png');assert.match(JSON.stringify(patches[0]),/Waiting/);assert.deepEqual(patches[0].allowed_mentions,{parse:[]});
  assert.equal(await refreshDiscordRoster({channel_id:role,message:{id:second,content:header,components:actions,embeds:[]}},role,'service',config),true);
  assert.ok(patches[1].embeds);assert.equal(patches[1].flags,undefined);
 }finally{globalThis.fetch=old;}
});
test('LMU reminders keep both full-time role pings when attendance uses V2',async()=>{
 let sent;const post={...attendanceLayout({header,actions}),author:{id:'1004676760815796334'}};
 const result=await deliverReminder({guild_id:role,channel_id:role,message_id:second,role_id:role,starts_at:'2099-01-01',sent_count:0,total_count:2},{token:'bot',fetch:async(u,o)=>{if(o.method==='POST'){sent=JSON.parse(o.body);return Response.json({});}return Response.json(post);}});
 assert.equal(result.status,'sent');assert.deepEqual(sent.allowed_mentions.roles,[role,second]);
});

test('busy grids stay within Discord text and component limits',()=>{
 const many=Array.from({length:200},(_,i)=>({driver_name:'Long driver name '+i,placement:'Reserve',checked_in_at:'2026-12-13T18:00:00Z'}));
 for(const imageCount of [0,8]){
  const body=attendanceLayout({header:header+'\n'+'Notes '.repeat(80),actions,rows:many,imageCount,config:{track:'Spa'},fallback:{description:('Mercedes · Driver\n').repeat(400)}});
  const content=messageComponents(body.components).filter(c=>c.type===10);assert.ok(content.reduce((sum,c)=>sum+c.content.length,0)<=4000);assert.ok(content.every(c=>c.content.length>0));assert.ok(messageComponents(body.components).length<=40);assert.deepEqual(messageActionRows(body),actions);
 }
});
