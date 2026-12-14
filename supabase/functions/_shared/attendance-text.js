// Keep driver names intact, including flags, joined emoji and styled Unicode letters.
const segmenter=new Intl.Segmenter('en',{granularity:'grapheme'});
export const graphemes=value=>Array.from(segmenter.segment(String(value??'')),s=>s.segment);
const isEmoji=s=>/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(s);
export const emojiCode=value=>Array.from(value).filter(c=>c!=='\ufe0f').map(c=>c.codePointAt(0).toString(16).padStart(4,'0')).join('_');
export function emojiAssetPath(code){
 const points=code.split('_').map(c=>parseInt(c,16));
 if(points.length===2&&points.every(c=>c>=0x1f1e6&&c<=0x1f1ff))return 'third_party/region-flags/png/'+points.map(c=>String.fromCharCode(c-0x1f1e6+65)).join('')+'.png';
 if(points[0]===0x1f3f4&&points.at(-1)===0xe007f){const tag=points.slice(1,-1).map(c=>String.fromCharCode(c-0xe0000)).join('').toUpperCase();if(/^GB(ENG|SCT|WLS)$/.test(tag))return 'third_party/region-flags/png/GB-'+tag.slice(2)+'.png';}
 return 'png/128/emoji_u'+code+'.png';
}
export function wrapCardLines(value,max=24){
 const words=String(value||'Driver').replace(/[\r\n\u0000-\u001f]/g,' ').split(/\s+/),out=[];let line='';
 for(const word of words){if(graphemes((line+' '+word).trim()).length>max&&line){out.push(line);line='';}line+=(line?' ':'')+word;}
 if(line)out.push(line);return out.map(l=>graphemes(l).length>max?graphemes(l).slice(0,max-1).join('')+'…':l).slice(0,3);
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const decode=s=>s.replace(/&(amp|lt|gt|quot|apos);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k]));
const textNodes=svg=>Array.from(svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g));
const binary64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);};
let fontsPromise;const emojiCache=new Map();
const fontRoot='https://raw.githubusercontent.com/notofonts/noto-fonts/ffebf8c1ee449e544955a7e813c54f9b73848eac/hinted/ttf/';
async function fallbackFonts(){
 if(!fontsPromise)fontsPromise=Promise.all(['NotoSans/NotoSans-Regular.ttf','NotoSansMath/NotoSansMath-Regular.ttf'].map(async path=>{const r=await fetch(fontRoot+path,{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Name font unavailable');return new Uint8Array(await r.arrayBuffer());})).catch(e=>{fontsPromise=null;throw e;});return fontsPromise;
}
let parserPromise;const parsedFaces=new Map();
export async function attendanceTextResources(svgs,base,sport){
 const codes=[...new Set(svgs.flatMap(svg=>textNodes(svg).flatMap(m=>graphemes(decode(m[2])).filter(isEmoji).map(emojiCode))))];
 if(codes.length>128)throw Error('Too many distinct emoji for one card');
 const [fallbacks,parser]=await Promise.all([fallbackFonts(),parserPromise||=import('npm:opentype.js@1.3.4').catch(e=>{parserPromise=null;throw e;}),Promise.all(codes.map(async code=>{
  if(emojiCache.has(code))return;
  const r=await fetch('https://raw.githubusercontent.com/googlefonts/noto-emoji/22e564626297b4df0a40570ad81d6c05cc7c38bd/'+emojiAssetPath(code),{signal:AbortSignal.timeout(4000)});
  if(!r.ok)throw Error('Emoji artwork unavailable');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>200000)throw Error('Emoji artwork too large');
  if(emojiCache.size>=256)emojiCache.delete(emojiCache.keys().next().value);emojiCache.set(code,'data:image/png;base64,'+binary64(bytes));
 }))]);
 const buffers=[base,sport,...fallbacks],names=['Racing Sans One','Rajdhani','Noto Sans','Noto Sans Math'],parse=parser.default?.parse||parser.parse;
 const faces=buffers.map((bytes,i)=>{if(!parsedFaces.has(names[i]))parsedFaces.set(names[i],{name:names[i],font:parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))});return parsedFaces.get(names[i]);});
 return {buffers,faces,emojiImages:Object.fromEntries(codes.map(c=>[c,emojiCache.get(c)]))};
}
export function inlineAttendanceText(svg,faces,emojiImages){
 return svg.replace(/<text\b([^>]*)>([^<]*)<\/text>/g,(_,attributes,encoded)=>{
  const attr=name=>new RegExp('(?:^|\\s)'+name+'="([^"]*)"').exec(attributes)?.[1];
  const size=Number(attr('font-size')||24),x=Number(attr('x')||0),y=Number(attr('y')||0),primary=attr('font-family'),fill=attr('fill')||'#ffffff',limit=Number(attr('data-max-width')||0);
  const ordered=[...faces.filter(f=>f.name===primary),...faces.filter(f=>f.name!==primary)];let cursor=0,parts=[],run='',face;
  const flush=()=>{if(!run)return;parts.push('<text x="'+cursor+'" y="0" font-family="'+escape(face.name)+'" font-size="'+size+'" fill="'+escape(fill)+'">'+escape(run)+'</text>');cursor+=face.font.getAdvanceWidth(run,size,{kerning:true});run='';};
  for(const cluster of graphemes(decode(encoded))){
   if(isEmoji(cluster)){flush();const src=emojiImages[emojiCode(cluster)];if(!src)throw Error('Emoji unavailable');parts.push('<image href="'+src+'" x="'+cursor+'" y="'+(-size*.84)+'" width="'+size+'" height="'+size+'"/>');cursor+=size;continue;}
   const next=ordered.find(f=>Array.from(cluster).every(c=>/[\u200c\u200d\ufe0e\ufe0f]/u.test(c)||f.font.charToGlyphIndex(c)!==0));
   if(!next)throw Error('Name glyph unavailable');if(face!==next)flush();face=next;run+=cluster;
  }
  flush();const scale=limit&&cursor>limit?limit/cursor:1;
  return '<g transform="translate('+x+' '+y+') scale('+scale+' 1)">'+parts.join('')+'</g>';
 });
}