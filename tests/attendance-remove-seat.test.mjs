import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../supabase/functions/f7r-discord-attendance/index.js',import.meta.url),'utf8');
const guild='111111111111111111',channel='222222222222222222',message='333333333333333333',driver='444444444444444444';
let handler;
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://db.test',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',F7R_DISCORD_BOT_TOKEN:'bot',F7R_DISCORD_SERVER_ID:guild})[k]},serve:fn=>{handler=fn;}};
await import('../supabase/functions/f7r-discord-attendance/index.js');
const request=()=>new Request('https://api.test',{method:'POST',headers:{Authorization:'Bearer admin','Content-Type':'application/json'},body:JSON.stringify({action:'remove_seat',channelId:channel,messageId:message,driverId:driver,team:'Williams'})});
async function scenario(options={}){
 const old=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,init={})=>{calls.push({url,init});
  if(url.includes('/auth/'))return Response.json({id:'admin'});
  if(url.includes('/flag_admins'))return Response.json(options.noAdmin?[]:[{user_id:'admin'}]);
  if(url.endsWith('/channels/'+channel))return Response.json({guild_id:options.wrongGuild?'outside':guild});
  if(url.endsWith('/messages/'+message)&&!init.method)return Response.json({id:message,author:{id:options.wrongAuthor?'other':'1004676760815796334'},embeds:[],components:[]});
  if(url.includes('/f7r_discord_post_config?'))return Response.json([{config:{game:'F1',fields:[{name:'Williams',value:'team'}],classIcons:{}}}]);
  if(url.includes('/rpc/f7r_remove_discord_seat'))return Response.json(options.outcome||'Removed');
  if(url.includes('/emojis'))return Response.json([]);
  if(url.includes('/f7r_discord_check_ins?'))return Response.json([{driver_name:'Returned driver',placement:'Reserve',team:null,seat:null,confirmed_at:null}]);
  if(init.method==='PATCH'&&url.includes('/messages/'))return Response.json({}, {status:options.refreshFails?500:200});
  throw Error('Unexpected request '+url);
 };
 try{return {response:await handler(request()),calls};}finally{globalThis.fetch=old;}
}
test('seat removal is restricted to approved admins and the verified server and bot message',async()=>{
 for(const options of [{noAdmin:true},{wrongGuild:true},{wrongAuthor:true}]){const {response,calls}=await scenario(options);assert.ok(response.status>=400);assert.ok(!calls.some(c=>c.url.includes('/rpc/')));}
});
test('seat removal scopes the database change and refreshes Discord with the driver as a reserve',async()=>{
 const {response,calls}=await scenario();assert.deepEqual(await response.json(),{removed:true,refreshed:true});const rpc=calls.find(c=>c.url.includes('/rpc/'));assert.deepEqual(JSON.parse(rpc.init.body),{p_guild:guild,p_message:message,p_driver:driver,p_team:'Williams'});const update=calls.find(c=>c.init.method==='PATCH');assert.match(JSON.stringify(JSON.parse(update.init.body).embeds),/Returned driver/);assert.ok(!calls.some(c=>c.url.includes('/members/')||c.url.endsWith('/users/@me/channels')));
});
test('stale teams are rejected and Discord delivery failures retain the saved removal',async()=>{
 const stale=await scenario({outcome:'This driver changed teams.'});assert.equal(stale.response.status,409);assert.ok(!stale.calls.some(c=>c.init.method==='PATCH'));const failed=await scenario({refreshFails:true});assert.deepEqual(await failed.response.json(),{removed:true,refreshed:false});
});
class Element{constructor(){this.children=[];this.textContent='';this.style={setProperty(){}};this.value='';}append(...children){this.children.push(...children);}replaceChildren(...c){this.children=c;}setAttribute(k,v){this[k]=v;}add(c){this.children.push(c);}}
test('roster exposes removal only on occupied seats, asks for confirmation and reloads the reserve list',async()=>{
 const js=fs.readFileSync(new URL('../dashboard/discord-admin.js',import.meta.url),'utf8');const els=new Map(),get=id=>{if(!els.has(id))els.set(id,new Element());return els.get(id);};let allow=false;
 const data={f1:true,teams:[{name:'Williams'}],drivers:[{driver_id:driver,driver_name:'Full',placement:'Full-time',team:'Williams',seat:1},{driver_id:'reserve',driver_name:'Confirmed',placement:'Reserve',confirmed_at:'2026-11-01',team:'Williams',seat:2},{driver_id:'waiting',driver_name:'Waiting',placement:'Reserve'},{driver_id:'out',driver_name:'Out',placement:'Full-time',team:'Williams',checked_out_at:'2026-11-01'}]},calls=[];
 const context={console,Date,Intl,verified:true,discordBusy:false,checkGeneration:0,activeRoster:null,$:get,attendanceColour:()=>null,attendanceLogo:()=>null,Option:function(text,value){return {text,value};},window:{confirm:()=>allow},document:{createElement:()=>new Element(),activeElement:{blur(){}}},requestDiscordAttendance:async(action,details)=>{calls.push({action,details});if(action==='remove_seat'){const d=data.drivers.find(d=>d.driver_id===details.driverId);Object.assign(d,{placement:'Reserve',team:null,seat:null,confirmed_at:null});return {refreshed:true};}return data;}};
 vm.createContext(context);vm.runInContext(js.slice(js.indexOf('async function discordAction'),js.indexOf("$('discord-check').onclick")),context);await context.discordAction('roster',{channelId:channel,messageId:message});
 const walk=e=>[e,...(e.children||[]).filter(c=>c&&typeof c==='object').flatMap(walk)];let buttons=walk(get('attendance-drivers')).filter(e=>e.textContent==='Remove from seat');assert.equal(buttons.length,3);assert.ok(buttons.every(b=>!b["aria-label"].includes("Waiting")&&!b["aria-label"].includes("Out")));buttons[0].onclick();assert.equal(calls.filter(c=>c.action==='remove_seat').length,0);allow=true;buttons[0].onclick();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(calls.filter(c=>c.action==='remove_seat').length,1);assert.equal(calls.at(-1).action,'roster');assert.equal(data.drivers[0].placement,'Reserve');assert.equal(data.drivers[0].team,null);assert.match(get('discord-status').textContent,/returned to reserves/);
});
