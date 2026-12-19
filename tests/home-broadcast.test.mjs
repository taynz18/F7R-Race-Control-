import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../dashboard/home-broadcast.js',import.meta.url),'utf8');
function mount(width=900){const parts={},events={},callbacks={},scripts=[];let options;
 for(const key of ['status','copy','frame','show'])parts[key]={hidden:true,textContent:'',addEventListener:(event,fn)=>callbacks[key+event]=fn,querySelector:()=>null};
 const card={clientWidth:width,hidden:false,dataset:{},querySelector:s=>parts[/data-broadcast-(\w+)/.exec(s)[1]]};
 function Player(id,config){options=config;this.addEventListener=(event,fn)=>events[event]=fn;}
 Object.assign(Player,{ONLINE:'online',OFFLINE:'offline',READY:'ready'});
 const context={document:{getElementById:()=>card,createElement:()=>({}),head:{append:s=>scripts.push(s)}},location:{hostname:'racecontrol.f7r.co.uk',hash:''},addEventListener:()=>{},getComputedStyle:()=>({paddingLeft:'22',paddingRight:'22'}),ResizeObserver:class{observe(){}},Twitch:{Player}};
 vm.runInNewContext(code,context);return {parts,card,events,scripts,get options(){return options;}};
}
test('broadcast uses the real channel and hostname without autoplay, responds to live/offline',()=>{const view=mount();assert.equal(view.scripts.length,1);view.scripts[0].onload();assert.equal(view.options.channel,'f7racing');assert.equal(view.options.parent[0],'racecontrol.f7r.co.uk');assert.equal(view.options.autoplay,false);assert.equal(view.options.muted,true);view.events.online();assert.equal(view.parts.status.textContent,'LIVE NOW');assert.equal(view.parts.frame.hidden,false);view.events.offline();assert.equal(view.parts.status.textContent,'OFFLINE');assert.equal(view.parts.frame.hidden,true);});
test('narrow phones keep a Twitch link without an undersized embedded player',()=>{assert.equal(mount(390).scripts.length,0);});
test('blocked Twitch script leaves a usable fallback rather than a blank player',()=>{const view=mount();view.scripts[0].onerror();assert.equal(view.parts.frame.hidden,true);assert.equal(view.parts.status.textContent,'WATCH ON TWITCH');});
