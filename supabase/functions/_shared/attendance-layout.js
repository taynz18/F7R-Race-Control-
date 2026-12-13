import {responseEmbed} from './attendance-cards.js';
export const ATTENDANCE_V2=32768;
const text=content=>({type:10,content});
const gallery=(url,description)=>({type:12,items:[{media:{url},description}]});
// One image per gallery keeps the panels full width instead of thumbnail tiles.
export function attendanceLayout({header,rows=[],config={},imageCount=0,artwork,actions=[],fallback}){
 const briefing=[text(header||'**F7R race check-in**')],teams=[],attendance=[];
 if(artwork&&(!imageCount||!config.track))briefing.push(gallery(artwork,'Race artwork'));
 if(imageCount){
  for(let i=0;i<imageCount;i++){
   const description=i===imageCount-1?'Reserves and attendance':config.track&&i===0?'Circuit briefing':'Teams and seats';
   const group=i===imageCount-1?attendance:config.track&&i===0?briefing:teams;
   group.push(gallery('attachment://attendance-cards-'+i+'.png',description));
   if(config.track&&i===0){
    briefing.push(text('-# [Circuit map source · ROY Jules · CC BY 4.0](https://github.com/f1db/f1-circuits-svg)'));
    if(artwork)briefing.push(gallery(artwork,'Race artwork'));
   }
  }
 }else{
  const sections=[fallback?.description,...(fallback?.fields||[]).map(field=>'**'+field.name+'**\n'+field.value)].filter(Boolean).join('\n\n');
  // Keep voting available even if the image renderer is temporarily unavailable.
  for(let i=0;i<sections.length;i+=3900)teams.push(text(sections.slice(i,i+3900)));
 }
 const response=responseEmbed(rows);
 const lists=response.fields.filter(field=>field.value!=='Awaiting responses');
 if(!imageCount)attendance.push(text(response.description));
 if(lists.length)attendance.push(text(lists.map(field=>'**'+field.name+'**\n'+field.value).join('\n\n')));
 if(!imageCount&&config.winnerSummary){const w=config.winnerSummary;const safe=s=>String(s||'').replace(/[\r\n]/g,' ').replace(/[\\*_~\x60|<>\[\]@]/g,c=>'\\'+c);attendance.push(text('**Last winner at this circuit**\n'+safe(w.label)+' · '+safe(w.track)+'\n'+w.classes.map(cls=>{const r=w.winners.find(r=>r.class===cls);return (cls==='Overall'?'':cls+' · ')+(r?safe(r.name):w.status==='unavailable'?'Result history unavailable':'No recorded winner yet');}).join('\n')));}
 if(imageCount&&config.winnerSummary&&attendance.length>1)attendance.push(attendance.shift());
 // Reserve room for Discord's text limits, including busy grids and long notes.
 let budget=4000;
 for(const part of [...briefing,...teams,...attendance].filter(part=>part.type===10)){
  const max=Math.min(budget,!imageCount&&part!==briefing[0]?2200:4000);
  if(part.content.length>max)part.content=max<30?'':part.content.slice(0,max-30).split('\n').slice(0,-1).join('\n')+'\nMore in Race Control.';
  budget-=part.content.length;
 }
 attendance.push(...actions.map(row=>({type:1,components:row.components.map(({id,...button})=>button)})));
 return {flags:ATTENDANCE_V2,components:[briefing,teams,attendance].map(group=>group.filter(part=>part.type!==10||part.content.trim())).filter(group=>group.length).map(components=>({type:17,accent_color:0x27c9ad,components}))};
}
