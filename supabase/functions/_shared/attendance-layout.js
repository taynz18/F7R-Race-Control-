import {responseEmbed} from './attendance-cards.js';
export const ATTENDANCE_V2=32768;
const text=content=>({type:10,content});
const gallery=(url,description)=>({type:12,items:[{media:{url},description}]});
// One image per gallery keeps the panels full width instead of thumbnail tiles.
export function attendanceLayout({header,rows=[],config={},imageCount=0,artwork,actions=[],fallback}){
 const parts=[text(header||'**F7R race check-in**')];
 if(artwork&&(!imageCount||!config.track))parts.push(gallery(artwork,'Race artwork'));
 if(imageCount){
  for(let i=0;i<imageCount;i++){
   const description=i===imageCount-1?'Reserves and attendance':config.track&&i===0?'Circuit briefing':'Teams and seats';
   parts.push(gallery('attachment://attendance-cards-'+i+'.png',description));
   if(config.track&&i===0){
    parts.push(text('-# [Circuit map source · ROY Jules · CC BY 4.0](https://github.com/f1db/f1-circuits-svg)'));
    if(artwork)parts.push(gallery(artwork,'Race artwork'));
   }
  }
 }else{
  const sections=[fallback?.description,...(fallback?.fields||[]).map(field=>'**'+field.name+'**\n'+field.value)].filter(Boolean).join('\n\n');
  // Keep voting available even if the image renderer is temporarily unavailable.
  for(let i=0;i<sections.length;i+=3900)parts.push(text(sections.slice(i,i+3900)));
 }
 const response=responseEmbed(rows);
 const lists=response.fields.filter(field=>field.value!=='Awaiting responses');
 if(!imageCount)parts.push(text(response.description));
 if(lists.length)parts.push(text(lists.map(field=>'**'+field.name+'**\n'+field.value).join('\n\n')));
 // Reserve room for Discord's text limits, including busy grids and long notes.
 let budget=4000;
 for(const part of parts.filter(part=>part.type===10)){
  const max=Math.min(budget,!imageCount&&part!==parts[0]?2200:4000);
  if(part.content.length>max)part.content=max<30?'':part.content.slice(0,max-30).split('\n').slice(0,-1).join('\n')+'\nMore in Race Control.';
  budget-=part.content.length;
 }
 const visible=parts.filter(part=>part.type!==10||part.content.trim());
 visible.push(...actions.map(row=>({type:1,components:row.components.map(({id,...button})=>button)})));
 return {flags:ATTENDANCE_V2,components:[{type:17,accent_color:0x27c9ad,components:visible}]};
}
