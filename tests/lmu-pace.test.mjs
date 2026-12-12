import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {LMU_PACE_PROFILES,paceDeskPayload,setupLmuPace,paceSeries} from '../supabase/functions/_shared/lmu-pace.js';
import {validatePace,paceAssessment,assignPaceTier,validatePaceRoles} from '../supabase/functions/_shared/pace.js';
import {paceInteraction} from '../supabase/functions/_shared/pace-interactions.js';
import {assessmentKey,chartDrivers} from '../dashboard/pace-chart.js';
import {APP_ID} from '../supabase/functions/_shared/stewards.js';
const guild='111111111111111111',driver='222222222222222222',review='333333333333333333',channel='444444444444444444',category='555555555555555555',f1Roles=['666666666666666666','777777777777777777'];
const base={id:'f1-pace',revision:2,config:{name:'F1',tracks:[{id:'track-0',name:'Austria',benchmark_ms:64160}],tiers:f1Roles.map((role_id,i)=>({role_id,name:'Tier '+(i+1),max_gap:i?null:1.2})),reviewer_roles:[review],driver_roles:[driver],remove_roles:[],channel_id:channel,category_id:category,enabled:true}};
const profile=(cls='GT3')=>LMU_PACE_PROFILES.find(p=>p.car_class===cls);
const snapshot=(cls='GT3')=>validatePace({...profile(cls),tiers:[{name:'Tier 1',max_gap:profile(cls).cutoff,role_id:'888888888888888888'},{name:'Tier 2',max_gap:null,role_id:'999999999999999999'}],reviewer_roles:[review],driver_roles:[],remove_roles:[],channel_id:channel,category_id:category,enabled:true});
const entries=(s,factor=1)=>Object.fromEntries(s.tracks.map(t=>[t.id,{ms:Math.floor(t.benchmark_ms*factor),proof:{message_id:'proof-'+t.id}}]));

test('LMU qualifying benchmarks exactly match the six screenshots and classes never share a benchmark',()=>{
 assert.deepEqual(snapshot().tracks.map(t=>t.benchmark_ms),[138543,236396,119514]);assert.deepEqual(snapshot('Hypercar').tracks.map(t=>t.benchmark_ms),[120696,204027,105976]);
 for(const cls of ['GT3','Hypercar']){const s=snapshot(cls);assert.equal(s.game,'LMU');assert.equal(s.car_class,cls);assert.equal(s.tiers.length,2);assert.equal(s.tiers[0].max_gap,cls==='GT3'?1.5:1);assert.equal(s.tiers[1].max_gap,null);}
 assert.throws(()=>snapshot('invalid'));
 assert.throws(()=>validatePace({...profile(),game:'ACC'}),/Choose/);
 assert.throws(()=>validatePace({...profile(),car_class:'LMP2'}),/Choose/);
});

test('LMU uses equal percentage weights and the T1/T2 cutoffs, with all three screenshots required',()=>{
 for(const cls of ['GT3','Hypercar']){const s=snapshot(cls);assert.equal(paceAssessment(s,entries(s)).tier.name,'Tier 1');assert.equal(paceAssessment(s,entries(s,1+s.tiers[0].max_gap/100)).tier.name,'Tier 1');assert.equal(paceAssessment(s,entries(s,1+(s.tiers[0].max_gap+0.01)/100)).tier.name,'Tier 2');assert.throws(()=>paceAssessment(s,{}));const e=entries(s);delete e['track-2'].proof;assert.throws(()=>paceAssessment(s,e));}
 const s=snapshot(),e=entries(s);e['track-2'].ms=Math.floor(s.tracks[2].benchmark_ms*1.06);const a=paceAssessment(s,e);assert.ok(a.gap>1.99&&a.gap<2.01);assert.equal(a.tier.name,'Tier 2');
});

test('existing button asks F1 or LMU without creating a ticket, and LMU class choice reads only enabled LMU profiles',async()=>{
 const writes=[],tasks=[],old=fetch;let response;
 globalThis.fetch=async(u,o)=>{response=JSON.parse(o.body);return Response.json({});};
 const s={guild,db:async(path,method)=>{if(method)writes.push(method);return [{id:'f1-pace',config:base.config},{id:'lmu-gt3',config:snapshot()},{id:'lmu-hypercar',config:snapshot('Hypercar')},{id:'off',config:{...snapshot(),enabled:false}}];}};
 const i={type:3,guild_id:guild,member:{user:{id:driver}},token:'test',data:{custom_id:'f7r-pace-open:f1-pace'}};
 try{const menu=await(await paceInteraction(i,s,p=>tasks.push(p))).json();assert.equal(menu.type,4);assert.deepEqual(menu.data.components[0].components.map(b=>b.label),['F1','LMU']);assert.equal(tasks.length,0);
 i.data.custom_id='f7r-pace-lmu:f1-pace';assert.equal((await(await paceInteraction(i,s,p=>tasks.push(p))).json()).type,5);await Promise.all(tasks);assert.deepEqual(response.components[0].components.map(b=>b.label),['GT3','Hypercar']);assert.equal(writes.length,0);
 }finally{globalThis.fetch=old;}
});

test('F1 resumes its original panel and LMU opens a separate snapshot through the same private-ticket flow',async()=>{
 const old=fetch;globalThis.fetch=async()=>Response.json({});
 try{for(const cls of ['F1','GT3','Hypercar']){const c=cls==='F1'?base.config:snapshot(cls),panelId=cls==='F1'?'f1-pace':profile(cls).id,created=[],posts=[],tasks=[];let t;
 const s={guild,member:async()=>({roles:[driver],nick:'Racer'}),db:async(path,method,body)=>{
  if(path.startsWith('f7r_pace_panels'))return [{id:panelId,config:c,revision:2}];
  if(method==='POST'){created.push(body);t={...body,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',number:1005,revision:0,status:'draft'};return [t];}
  if(method==='PATCH'){t={...t,...body};return [t];}return t?[t]:[];
 },discord:async(path,method,body)=>{posts.push({path,method,body});return path.endsWith('/channels')?{id:channel}:{id:'posted'};}};
 const r=await paceInteraction({type:3,guild_id:guild,member:{user:{id:driver}},data:{custom_id:'f7r-pace-open:'+panelId+':'+(cls==='F1'?'f1':'direct')},token:'mock'},s,p=>tasks.push(p));assert.equal((await r.json()).type,5);await Promise.all(tasks);
 assert.equal(created.length,1);assert.equal(created[0].panel_id,panelId);assert.deepEqual(created[0].snapshot.tracks,c.tracks);assert.deepEqual(created[0].snapshot.tiers,c.tiers);assert.equal(created[0].snapshot.car_class,cls==='F1'?undefined:cls);assert.ok(posts.some(p=>p.body?.components?.[0]?.components.some(b=>b.label==='Add / update qualifying time')));
 }}finally{globalThis.fetch=old;}
});

test('LMU setup is repeatable, uses separate ordinary roles, and never changes F1 settings or tickets',async()=>{
 const original=structuredClone(base),panels=[structuredClone(base)],roles=[],created=[],writes=[];let next=800000000000000000n;
 const s={guild,discord:async(path,method,body)=>{if(!method)return roles;assert.ok(path.endsWith('/roles'));assert.equal(body.permissions,'0');assert.equal(body.mentionable,false);const role={id:String(next++),...body,position:1};roles.push(role);created.push(role);return role;},db:async(path,method,body)=>{if(!method)return structuredClone(panels);assert.equal(path,'f7r_pace_panels');assert.equal(method,'POST');panels.push({...body});writes.push(body);return [body];}};
 await setupLmuPace(s,base,validatePace,async()=>{});await setupLmuPace(s,base,validatePace,async()=>{});assert.equal(created.length,4);assert.equal(writes.length,2);assert.deepEqual(base,original);assert.deepEqual(panels[0],original);assert.equal(new Set(writes.flatMap(p=>p.config.tiers.map(t=>t.role_id))).size,4);assert.ok(writes.every(p=>p.config.channel_id===channel&&p.config.category_id===category&&p.config.remove_roles.length===0));
});

test('LMU approval removes only that class tier roles, leaving F1 and the other LMU class intact',async()=>{
 const s1=snapshot(),[t1,t2]=s1.tiers.map(t=>t.role_id),unrelated=[...f1Roles,'101010101010101010'],calls=[];let assigned=false;
 const ticket={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',number:1001,guild_id:guild,panel_id:'lmu-gt3',driver_id:driver,channel_id:channel,status:'assigning',revision:0,snapshot:s1,entries:entries(s1),decision:{tier:s1.tiers[0],reason:'Verified'}};
 const roles=[{id:APP_ID,position:10,permissions:'268435456'},...[t1,t2,review].map(id=>({id,position:1,permissions:'0'}))];let current=ticket;
 const s={guild,member:async id=>id===APP_ID?{roles:[APP_ID]}:{roles:assigned?[t1,...unrelated]:[t2,...unrelated]},db:async(p,m,b)=>{current={...current,...b};return [current];},discord:async(p,m,b)=>{if(!m)return roles;calls.push({p,m});if(p.endsWith('/roles/'+t1))assigned=true;return {id:'summary'};},dm:async()=> 'sent'};
 await assignPaceTier(s,ticket);assert.deepEqual(calls.filter(c=>c.p.includes('/roles/')).map(c=>[c.m,c.p.split('/').at(-1)]),[['PUT',t1],['DELETE',t2]]);assert.ok(unrelated.every(id=>!calls.some(c=>c.p.endsWith('/roles/'+id))));
});

test('charts separate F1, GT3 and Hypercar even with identical names, tracks and roles',()=>{
 const gt3=snapshot(),hyper={...gt3,car_class:'Hypercar'},f1={...gt3};delete f1.game;delete f1.car_class;
 const common={status:'approved',driver_id:driver,name:'Driver',created_at:'2099-01-01',entries:entries(gt3),decision:{tier:gt3.tiers[0]}};
 const tickets=[gt3,hyper,f1].map(snapshot=>({...common,snapshot}));assert.equal(new Set(tickets.map(t=>assessmentKey(t.snapshot))).size,3);for(const t of tickets)assert.equal(chartDrivers(tickets,assessmentKey(t.snapshot)).length,1);
 assert.equal(paceSeries(gt3),'LMU · GT3');assert.equal(paceSeries(f1),'F1');
});

test('shared desk explains game/class selection and class-specific desks stay labelled',()=>{
 const desk=paceDeskPayload(base);assert.match(desk.embeds[0].description,/F1.*LMU/);assert.match(desk.embeds[0].description,/GT3.*Hypercar/);assert.equal(desk.components[0].components[0].custom_id,'f7r-pace-open:f1-pace');
 const gt=paceDeskPayload({id:'lmu-gt3',config:snapshot()});assert.match(gt.embeds[0].description,/LMU GT3/);assert.equal(gt.components[0].components[0].custom_id,'f7r-pace-open:lmu-gt3:direct');
});

class Element{constructor(){this.children=[];this.value='';this.textContent='';}append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';}add(child){this.children.push(child);if(this.children.length===1)this.value=child.value;}get options(){return this.children;}}
test('website shows LMU benchmarks before approvals and separates assessment and queue filters',()=>{
 const js=fs.readFileSync(new URL('../dashboard/pace.js',import.meta.url),'utf8'),els=new Map(),get=id=>{if(!els.has(id))els.set(id,new Element());return els.get(id);};
 const gt3=snapshot(),hyper=snapshot('Hypercar'),data={panels:[base,{id:'lmu-gt3',config:gt3},{id:'lmu-hypercar',config:hyper}],tickets:[{status:'draft',snapshot:gt3,name:'GT3 driver',number:1001,channel_id:channel},{status:'review',snapshot:hyper,name:'Hypercar driver',number:1002,channel_id:channel}]};
 const c={$:get,data,el:(tag,text)=>{const e=new Element();e.textContent=text||'';return e;},Option:function(text,value){return {text,value};},assessmentKey,paceSeries,formatLap:v=>String(v),renderGraph:()=>{},discordURL:id=>'https://discord.com/channels/'+guild+'/'+id};
 c.options=(s,items)=>{s.replaceChildren(new c.Option('Choose',''));for(const i of items)s.add(new c.Option(i.name,i.id));};vm.createContext(c);
 vm.runInContext(js.slice(js.indexOf('function renderAssessments()'),js.indexOf('function renderGraph()')),c);
 vm.runInContext(js.slice(js.indexOf('function queue()'),js.indexOf('async function load()')),c);
 get('chart-series').value='LMU · GT3';c.renderAssessments();assert.equal(get('assessment').children.length,1);assert.match(get('assessment').children[0].text,/LMU GT3/);assert.equal(get('benchmark-guide').children[0].textContent,'LMU · GT3 qualifying benchmarks');assert.match(get('benchmark-guide').children[1].textContent,/up to 1.5%/);assert.equal(get('queue').children.length,1);assert.match(get('queue').children[0].children[0].textContent,/GT3 driver/);
 get('chart-series').value='LMU · Hypercar';c.renderAssessments();assert.match(get('assessment').children[0].text,/LMU Hypercar/);assert.match(get('benchmark-guide').children[1].textContent,/up to 1%/);assert.match(get('queue').children[0].children[0].textContent,/Hypercar driver/);
 get('chart-series').value='F1';c.renderAssessments();assert.equal(get('assessment').children[0].text.startsWith('F1'),true);assert.equal(get('queue').children.length,0);
});

