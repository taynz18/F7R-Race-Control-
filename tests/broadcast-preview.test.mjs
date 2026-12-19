import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const load=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixtures=JSON.parse(load('tests/fixtures/broadcast-demo.json'));
const tracks=JSON.parse(load('dashboard/broadcast-circuits.json'));
const ctx=vm.createContext({assert,fixtures,tracks,console,Image:class{constructor(){this.complete=true;this.naturalWidth=96;this.naturalHeight=96}}});
for(const name of ['validate','graphics','trackmap','motion'])vm.runInContext(load('dashboard/broadcast-'+name+'.js'),ctx);
test('public F1 and LMU snapshot validation and all graphics',()=>{
 vm.runInContext(`
 for(const raw of fixtures){
  const s=validateBroadcastProgram(raw,tracks);
  assert(s,'invalid '+raw.game+' fixture');
  for(const d of s.drivers){
   s.profile.selected=d.id;s.profile.opponent=(d.id+1)%22;
   assert(brandLogoSource(d,s.profile)==='./broadcast-assets'+d.defaultLogo);
   for(const g of GRAPHICS){
    const html=renderOne(g,s);
    assert(html.length>100,g);assert(!/undefined|NaN/.test(html),g);
   }
  }
  const basic=renderOne('map_simple',s);assert(!basic.includes('map-legend')&&!basic.includes('g-cap'));
  const calls=[];
  const ctx=new Proxy({arc:(...a)=>calls.push(a),fillText:()=>{throw Error('Simple map drew text')},drawImage:()=>{throw Error('Simple map drew logo')},measureText:t=>({width:t.length*6})},{get:(t,k)=>k in t?t[k]:(...args)=>{},set:(t,k,v)=>(t[k]=v,true)});
  drawTrackMap({width:1036,height:520,getContext:()=>ctx},s,{simple:true});assert.equal(calls.length,s.drivers.length);
 }
 `,ctx);
});
test('reject invalid or unsafe snapshots',()=>vm.runInContext(`
 for(const mutate of [s=>s.mode='LIVE',s=>s.drivers[0].color='red; background:url(evil)',s=>s.drivers[0].defaultLogo='https://bad.example/logo.png',s=>s.profile.visible.push('script'),s=>s.drivers[0].number='<img onerror=alert(1)>',s=>s.trackId='__proto__']){
  const s=JSON.parse(JSON.stringify(fixtures[0]));mutate(s);assert.equal(validateBroadcastProgram(s,tracks),null);
 }
 const raw=JSON.parse(JSON.stringify(fixtures[0]));raw.drivers[0].name='<img onerror=alert(1)>';raw.profile.logos={'Red Bull':'https://bad.example/logo.png'};
 const s=validateBroadcastProgram(raw,tracks);s.profile.selected=0;
 assert(s);assert(!renderOne('driver',s).includes('<img onerror=alert(1)>'));assert.equal(Object.keys(s.profile.logos).length,0);
`,ctx));
