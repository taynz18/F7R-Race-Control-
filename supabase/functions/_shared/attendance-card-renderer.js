import fontBase64 from './attendance-font.js';
import {teamCardsSvg,cardBrand,responseEmbed} from './attendance-cards.js';
import {attendanceTextResources,inlineAttendanceText} from './attendance-text.js';
let enginePromise,sportFontPromise;
async function sportFont(){if(!sportFontPromise)sportFontPromise=fetch('https://raw.githubusercontent.com/google/fonts/9d1ce2fc3c335cca32b6db00c19f55d57b0a68fe/ofl/rajdhani/Rajdhani-SemiBold.ttf',{signal:AbortSignal.timeout(6000)}).then(async r=>{if(!r.ok)throw Error('Sport font unavailable');return new Uint8Array(await r.arrayBuffer());}).catch(e=>{sportFontPromise=null;throw e;});return sportFontPromise;}
const cache=new Map();
const binary64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);};
async function engine(){
 if(!enginePromise)enginePromise=(async()=>{const mod=await import('npm:@resvg/resvg-wasm@2.6.2');const r=await fetch('https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Card renderer unavailable');await mod.initWasm(await r.arrayBuffer());return mod;})().catch(e=>{enginePromise=null;throw e;});
 return enginePromise;
}
async function logos(config){
 const names=[...new Set((config.fields||[]).map(f=>cardBrand(f.name).logo).filter(Boolean))];
 await Promise.all(names.map(async name=>{if(cache.has(name))return;try{const r=await fetch('https://racecontrol.f7r.co.uk/assets/teams/'+name,{signal:AbortSignal.timeout(2000)});if(r.ok){const b=new Uint8Array(await r.arrayBuffer());if(b.length<400000)cache.set(name,'data:image/png;base64,'+binary64(b));}}catch{} }));
 return Object.fromEntries(cache);
}
export function attendancePages(config,rows=[]){
 const pages=[];if(config.track)pages.push({...config,circuitOnly:true});
 if(config.individualDrivers&&config.game==='Le Mans Ultimate'&&!config.openEntry){
  const active=rows.filter(r=>!r.checked_out_at&&(r.placement==='Full-time'||r.confirmed_at));
  for(const raceClass of ['Hypercar','LMGT3']){
   const entries=active.filter(r=>r.team?.startsWith(raceClass+' · ')).sort((a,b)=>String(a.driver_name).localeCompare(String(b.driver_name)));
   const size=2*Math.ceil(Math.max(8,Math.ceil(entries.length/3))/2);
   if(!entries.length)pages.push({...config,driverEntries:[],driverClass:raceClass,hideCircuit:true,compactFormula:true});
   for(let i=0;i<entries.length;i+=size)pages.push({...config,driverEntries:entries.slice(i,i+size),driverClass:raceClass,classTotal:entries.length,hideCircuit:true,compactFormula:true,continued:i>0});
  }
  pages.push({...config,responseOnly:true});return pages;
 }
 const fields=config.fields||[];if(config.wideCards){const size=2*Math.ceil(Math.max(4,Math.ceil(fields.length/6))/2);for(let i=0;i<fields.length;i+=size)pages.push({...config,fields:fields.slice(i,i+size),hideCircuit:true,compactFormula:true,continued:i>0});if(!fields.length)pages.push({...config,hideCircuit:true,compactFormula:true});pages.push({...config,responseOnly:true});return pages;}if(config.game==='F1'){pages.push({...config,hideCircuit:true,compactFormula:true});pages.push({...config,responseOnly:true});return pages;}const size=Math.max(4,Math.ceil(fields.length/6));
 for(let i=0;i<fields.length;i+=size)pages.push({...config,fields:fields.slice(i,i+size),hideCircuit:true,compactFormula:true});
 if(!pages.length)pages.push({...config,hideCircuit:true});pages.push({...config,responseOnly:true});return pages;
}
export async function renderAttendanceCards(rows,config){
 if(!globalThis.Deno?.version?.deno)return null;
 try{
  const [mod,images,sport]=await Promise.all([engine(),logos(config),sportFont()]),font=Uint8Array.from(atob(fontBase64),c=>c.charCodeAt(0));
  const pages=attendancePages(config,rows),svgs=pages.map(page=>teamCardsSvg(rows,page,images)),text=await attendanceTextResources(svgs,font,sport);
  return pages.map((page,i)=>{const renderer=new mod.Resvg(inlineAttendanceText(svgs[i],text.faces,text.emojiImages),{fitTo:{mode:'width',value:page.compactFormula?1920:1440},font:{fontBuffers:text.buffers,defaultFontFamily:'Rajdhani',loadSystemFonts:false}});try{const rendered=renderer.render();try{return rendered.asPng();}finally{rendered.free();}}finally{renderer.free();}});
 }catch(e){console.error('Attendance card rendering failed',e.message);return null;}
}
export function cardEmbeds(rows,config,artworkUrl,count=1){
 return [...(artworkUrl?[{title:'Race artwork',color:0x27c9ad,image:{url:artworkUrl}}]:[]),...Array.from({length:count>1?count-1:count},(_,i)=>({title:i===0?'Live check-in lineup':config.track&&i===1?'Teams & seats':'Teams · continued',color:0x27c9ad,...(config.track&&i===0?{description:'[Circuit map source · ROY Jules · CC BY 4.0](https://github.com/f1db/f1-circuits-svg)'}:{}),image:{url:'attachment://attendance-cards-'+i+'.png'}})),{...responseEmbed(rows),...(count>1?{image:{url:'attachment://attendance-cards-'+(count-1)+'.png'}}:{})}];
}
export async function cardPreview(config){
 const png=await renderAttendanceCards([],config);return png?png.map(p=>'data:image/png;base64,'+binary64(p)):null;
}
export function discordCardBody(payload,png,attachments=[],artwork){
 const images=Array.isArray(png)?png:[png],offset=artwork?1:0,form=new FormData();
 payload.attachments=[...attachments,...(artwork?[{id:0,filename:artwork.name}]:[]),...images.map((_,i)=>({id:i+offset,filename:'attendance-cards-'+i+'.png'}))];
 form.append('payload_json',JSON.stringify(payload));if(artwork)form.append('files[0]',artwork.file,artwork.name);
 images.forEach((bytes,i)=>form.append('files['+(i+offset)+']',new Blob([bytes],{type:'image/png'}),'attendance-cards-'+i+'.png'));return form;
}