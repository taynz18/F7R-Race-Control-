import fontBase64 from './attendance-font.js';
import {teamCardsSvg,cardBrand,responseEmbed} from './attendance-cards.js';
let enginePromise;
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
export async function renderAttendanceCards(rows,config){
 // Node tests use the text fallback; production renders inside the Edge runtime.
 if(!globalThis.Deno?.version?.deno)return null;
 try{
  const [mod,images]=await Promise.all([engine(),logos(config)]),font=Uint8Array.from(atob(fontBase64),c=>c.charCodeAt(0));
  const renderer=new mod.Resvg(teamCardsSvg(rows,config,images),{font:{fontBuffers:[font],defaultFontFamily:'Racing Sans One',loadSystemFonts:false}});
  try{const rendered=renderer.render();try{return rendered.asPng();}finally{rendered.free();}}finally{renderer.free();}
 }catch(e){console.error('Attendance card rendering failed',e.message);return null;}
}
export function cardEmbeds(rows,config,artworkUrl){
 return [...(artworkUrl?[{title:'Race artwork',color:0x27c9ad,image:{url:artworkUrl}}]:[]),{title:'Live check-in lineup',color:0x27c9ad,image:{url:'attachment://attendance-cards.png'}},responseEmbed(rows)];
}
export async function cardPreview(config){
 const png=await renderAttendanceCards([],config);return png?'data:image/png;base64,'+binary64(png):null;
}
export function discordCardBody(payload,png,attachments=[]){
 const form=new FormData();payload.attachments=[...attachments,{id:0,filename:'attendance-cards.png',description:'Live team seats. Driver names and seat counts update after each vote.'}];
 form.append('payload_json',JSON.stringify(payload));form.append('files[0]',new Blob([png],{type:'image/png'}),'attendance-cards.png');return form;
}

