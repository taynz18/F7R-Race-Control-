import {circuitPanelSvg} from './attendance-circuit.js';
import {wrapCardLines,graphemes} from './attendance-text.js';
const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const brands=[
 [/mercedes/i,'Mercedes','#2dd4bf','mercedes.png'],[/red\s?bull(?!s)/i,'Red Bull Racing','#4778ff','red-bull.png'],[/ferrari/i,'Ferrari','#f04452','ferrari.png'],[/mclaren/i,'McLaren','#ff9a3b','mclaren.png'],[/aston/i,'Aston Martin','#25b69b','aston-martin.png'],[/alpine/i,'Alpine','#49b9ff','alpine.png'],[/racing\s?bulls/i,'Racing Bulls','#829bff','racing-bulls.png'],[/williams/i,'Williams','#70c7ff','williams.png'],[/haas/i,'Haas','#cfd4df','haas.png'],[/audi/i,'Audi','#f34d57','audi.png'],[/cadillac/i,'Cadillac','#d3bf88','cadillac.png'],[/porsche/i,'Porsche','#d5b469','porsche.png'],[/toyota/i,'Toyota','#ee4750','factory/toyota.png'],[/peugeot/i,'Peugeot','#9eafe3','factory/peugeot.png'],[/genesis/i,'Genesis','#ab98d8','factory/genesis.png'],[/lexus/i,'Lexus','#73c8b8','wec/lexus.lmu.gt3.2026.png'],[/bmw/i,'BMW','#73baff','bmw.png'],[/chevrolet|corvette/i,'Chevrolet','#e8be53','wec/corvette.gt3.lmu.2026.png'],[/ford/i,'Ford','#639eff','wec/ford.gt3.lmu.2026.png'],[/honda/i,'Honda','#ef6571','honda.png']];
export function cardBrand(name){const b=brands.find(b=>b[0].test(name));return {colour:b?.[2]||'#8ca7c9',logo:b?.[3]};}
export const displayCarName=name=>String(name??'').replace(/^((?:GT3 · )?)Porsche 911 GT3 R \(992\)$/,'$1Porsche 992 GT3 R');
const lines=wrapCardLines;
// Team colour rises smoothly from the bottom; no hard diagonal behind names.
function cardSurface(x,y,w,h,colour,rx=10){
 const id='card-rise-'+x+'-'+y;
 const tint=amount=>'#'+[20,33,48].map((base,i)=>Math.round(base+(parseInt(colour.slice(1+i*2,3+i*2),16)-base)*amount).toString(16).padStart(2,'0')).join('');
 return '<defs><linearGradient id="'+id+'" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="'+tint(.38)+'"/><stop offset=".5" stop-color="'+tint(.16)+'"/><stop offset="1" stop-color="'+tint(.02)+'"/></linearGradient></defs><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="url(#'+id+')" stroke="'+colour+'" stroke-opacity=".85" stroke-width="1.5"/>';
}
export function teamCardsSvg(rows,config,logos={}){
 if(config.responseOnly)return reserveSummarySvg(rows,config.winnerSummary);
 if(config.individualDrivers&&config.driverClass&&!config.circuitOnly&&!config.openEntry)return individualDriversSvg(config,logos);
 if(config.compactFormula&&!config.circuitOnly)return compactFormulaSvg(rows,config,logos);
 const active=rows.filter(r=>!r.checked_out_at&&(r.placement==='Full-time'||r.confirmed_at)),mapped=config.fields||[];
 const text=(x,y,value,size=24,fill='#f2f5fc',weight='normal')=>'<text x="'+x+'" y="'+y+'" font-family="Racing Sans One" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'">'+xml(value)+'</text>';
 const panel=config.hideCircuit?{height:0,svg:''}:circuitPanelSvg(config);if(config.circuitOnly)return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="330" viewBox="0 0 960 330"><rect width="960" height="330" rx="20" fill="#101723"/>'+panel.svg+'</svg>';let y=104+panel.height,parts=[];
 for(let i=0;i<mapped.length;i+=2){
  const pair=mapped.slice(i,i+2).map(f=>{const drivers=active.filter(r=>r.team===f.name).sort((a,b)=>(a.seat||99)-(b.seat||99)),capacity=config.openEntry?null:['F1','F2'].includes(config.game)||config.twoSeats?2:null;
   const driverLines=drivers.flatMap((r,j)=>lines((r.seat||j+1)+'. '+r.driver_name+(r.confirmed_at?' · Reserve':'')));
   if(!driverLines.length)driverLines.push(capacity?capacity+' seats available':'Awaiting check-ins');else if(capacity&&drivers.length<capacity)driverLines.push((capacity-drivers.length)+' seat available');
   return {f,drivers,capacity,driverLines,height:126+driverLines.length*38};
  });
  const h=Math.max(...pair.map(p=>p.height));
  pair.forEach((p,j)=>{const x=28+j*466,w=438,{colour,logo}=cardBrand(p.f.name);parts.push('<g>'+cardSurface(x,y,w,h,colour,15)+'<path d="M'+(x+5)+' '+(y+16)+'V'+(y+h-16)+'" stroke="'+colour+'" stroke-width="5" stroke-linecap="round"/>');
   if(logos[logo])parts.push('<image href="'+logos[logo]+'" x="'+(x+19)+'" y="'+(y+16)+'" width="68" height="54" preserveAspectRatio="xMidYMid meet"/>');
   const name=p.f.name.replace(/^(Hypercar|LMGT3|GT3) · /,'');parts.push(text(x+(logos[logo]?102:24),y+45,name.length>21?name.slice(0,20)+'…':name,32),'<path d="M'+(x+22)+' '+(y+65)+'H'+(x+w-22)+'" stroke="'+colour+'" opacity=".28"/>',text(x+24,y+100,(/^(Hypercar|LMGT3|GT3) · /.exec(p.f.name)?.[1]?/^(Hypercar|LMGT3|GT3) · /.exec(p.f.name)[1]+' · ':'')+(p.capacity?p.drivers.length+' / '+p.capacity+' seats':p.drivers.length+' checked in'),24,colour));
   p.driverLines.forEach((l,k)=>parts.push(text(x+24,y+142+k*38,l,30)));
   if(p.capacity&&p.drivers.length<p.capacity&&p.drivers.length)parts.push();
   parts.push('</g>');
  });y+=h+20;
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="960" height="'+(y+8)+'" viewBox="0 0 960 '+(y+8)+'"><rect width="6" height="'+(y+8)+'" rx="3" fill="#2dd4bf"/>'+panel.svg+text(28,48+panel.height,'TEAMS & SEATS',30)+text(28,78+panel.height,config.game+' · '+active.length+' drivers on the grid',20,'#a7b7cd')+parts.join('')+'</svg>';
}
export function compactFormulaSvg(rows,config,logos={}){
 const active=rows.filter(r=>!r.checked_out_at&&(r.placement==='Full-time'||r.confirmed_at)),fields=config.fields||[];
 const formula=['F1','F2'].includes(config.game),capacity=config.openEntry?null:formula||config.twoSeats?2:null;
 const text=(x,y,value,size=28,fill='#f5f8ff',maxWidth=0)=>'<text x="'+x+'" y="'+y+'" font-family="Rajdhani" font-weight="600" font-size="'+size+'" fill="'+fill+'"'+(maxWidth?' data-max-width="'+maxWidth+'"':'')+'>'+xml(value)+'</text>';
 const large=config.wideCards===true;let y=config.continued?14:82,parts=[];
 for(let i=0;i<fields.length;i+=2){
  const cards=fields.slice(i,i+2).map(f=>{const drivers=active.filter(r=>r.team===f.name).sort((a,b)=>(a.seat||99)-(b.seat||99)),raceClass=/^(Hypercar|LMGT3|GT3) · /.exec(f.name)?.[1];
   const name=displayCarName(f.name).replace(/^(Hypercar|LMGT3|GT3) · /,'').toUpperCase();
   const titles=formula?[name]:lines(name,large?21:24);
   const slots=capacity?[1,2].flatMap(seat=>{const d=drivers.find(r=>r.seat===seat)||drivers.filter(r=>r.seat==null)[seat-1];return lines(seat+' · '+(d?d.driver_name+(d.confirmed_at?' · Reserve':''):'Seat available'),large?26:30);}):drivers.length?drivers.flatMap(d=>lines(d.driver_name+(d.confirmed_at?' · Reserve':''),large?26:30)):['Awaiting check-ins'];
   return {f,drivers,slots,titles,raceClass};});
  const step=large?35:29,header=(large?52:46)+(Math.max(...cards.map(c=>c.titles.length))-1)*27+(formula?0:19),h=header+12+Math.max(...cards.map(c=>c.slots.length))*step;
  cards.forEach((c,j)=>{const x=24+j*468,w=444,{colour,logo}=cardBrand(c.f.name);parts.push(cardSurface(x,y,w,h,colour)+'<path d="M'+(x+3)+' '+(y+10)+'V'+(y+h-10)+'" stroke="'+colour+'" stroke-width="4"/>');
   if(logos[logo])parts.push('<image href="'+logos[logo]+'" x="'+(x+14)+'" y="'+(y+9)+'" width="48" height="36" preserveAspectRatio="xMidYMid meet"/>');
   c.titles.forEach((title,k)=>parts.push(text(x+(logos[logo]?76:18),y+34+k*27,title,large?(formula?34:30):formula?30:26)));
   parts.push(text(x+w-52,y+33,c.drivers.length+(capacity?'/'+capacity:''),23,colour));
   if(!formula)parts.push(text(x+18,y+header-8,c.raceClass||'OPEN GRID',18,colour));
   parts.push('<path d="M'+(x+16)+' '+(y+header)+'H'+(x+w-16)+'" stroke="'+colour+'" opacity=".3"/>');
   c.slots.forEach((name,k)=>parts.push(text(x+19,y+header+(large?32:27)+k*step,name,large?32:27,name.includes('Seat available')||name==='Awaiting check-ins'?'#9fb2c8':'#ffffff',w-38)));
  });y+=h+12;
 }
 const series=config.game==='Assetto Corsa Competizione'?'ACC':config.game==='Le Mans Ultimate'?'LMU':config.game;
 return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="'+(y+10)+'" viewBox="0 0 960 '+(y+10)+'">'+(config.continued?'':text(24,36,series+' · TEAMS & SEATS',32)+text(24,63,active.length+' drivers on the grid',20,'#9fb2c8'))+parts.join('')+'</svg>';
}

export function individualDriversSvg(config,logos={}){
 const text=(x,y,value,size=30,fill='#f5f8ff',maxWidth=0)=>'<text x="'+x+'" y="'+y+'" font-family="Rajdhani" font-weight="600" font-size="'+size+'" fill="'+fill+'"'+(maxWidth?' data-max-width="'+maxWidth+'"':'')+'>'+xml(value)+'</text>';
 const entries=config.driverEntries||[],className=config.driverClass,label=className==='LMGT3'?'LMGT3':'HYPERCAR';
 let y=88,parts=[text(24,36,'LMU · TIER '+config.tierRank+' · '+label,32),text(24,65,(config.classTotal??entries.length)+' drivers checked in'+(config.continued?' · continued':''),22,'#9fb2c8')];
 if(!entries.length){parts.push(cardSurface(24,y,912,112,className==='Hypercar'?'#ef63b5':'#25b69b',12),text(46,y+44,'Awaiting '+className+' check-ins',32),text(46,y+82,'Your assigned car appears automatically when you check in.',25,'#b6c8db'));y+=124;}
 for(let i=0;i<entries.length;i+=2){
  const pair=entries.slice(i,i+2).map(driver=>({driver,names:lines(driver.driver_name,26)}));
  const h=105+Math.max(...pair.map(p=>p.names.length))*37;
  pair.forEach(({driver,names},j)=>{const x=24+j*468,w=444,{colour,logo}=cardBrand(driver.team),car=driver.team.slice(className.length+3);
   parts.push(cardSurface(x,y,w,h,colour),'<path d="M'+(x+3)+' '+(y+10)+'V'+(y+h-10)+'" stroke="'+colour+'" stroke-width="4"/>');
   if(logos[logo])parts.push('<image href="'+logos[logo]+'" x="'+(x+14)+'" y="'+(y+10)+'" width="48" height="36" preserveAspectRatio="xMidYMid meet"/>');
   parts.push(text(x+(logos[logo]?76:18),y+37,car.toUpperCase(),30,'#f5f8ff',logos[logo]?350:408),'<path d="M'+(x+18)+' '+(y+52)+'H'+(x+w-18)+'" stroke="'+colour+'" opacity=".4"/>');
   names.forEach((name,k)=>parts.push(text(x+18,y+91+k*37,name,35,'#ffffff',408)));
   parts.push(text(x+18,y+h-17,(driver.confirmed_at?'Confirmed reserve':'Full-time')+' · Tier '+config.tierRank,24,'#c6d6e7',408));
  });y+=h+14;
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="'+(y+10)+'" viewBox="0 0 960 '+(y+10)+'">'+parts.join('')+'</svg>';
}

export function reserveSummarySvg(rows,winnerSummary){
 const live=rows.filter(r=>!r.checked_out_at),waiting=live.filter(r=>r.placement==='Reserve'&&!r.confirmed_at),out=rows.filter(r=>r.checked_out_at);
 const text=(x,y,s,size=28,colour='#f4f7ff')=>'<text x="'+x+'" y="'+y+'" font-family="Rajdhani" font-weight="600" font-size="'+size+'" fill="'+colour+'">'+xml(s)+'</text>';
 const winner=winnerSummary?winnerBox(winnerSummary,282):{height:0,svg:''};
 const box=(x,title,count,colour,note)=>cardSurface(x,78,444,132,colour,12)+'<path d="M'+(x+4)+' 91V197" stroke="'+colour+'" stroke-width="4"/>'+text(x+20,114,title,30)+text(x+20,153,count+' responded',26,colour)+text(x+20,188,note,23,'#aabbd0');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="'+(282+winner.height)+'" viewBox="0 0 960 '+(282+winner.height)+'">'+text(24,44,'RESERVES & ATTENDANCE',32)+box(24,'RESERVE DRIVERS',waiting.length,'#e8bf58',waiting.length?'Available for reserve seats':'Awaiting responses')+box(492,'NOT PARTICIPATING',out.length,'#f15b70',out.length?'Unable to race':'Awaiting responses')+text(24,252,'CHECKED IN: '+live.length,26,'#59e0a1')+text(492,252,'NOT PARTICIPATING: '+out.length,26,'#f15b70')+winner.svg+'</svg>';
}
export function responseEmbed(rows){
 const live=rows.filter(r=>!r.checked_out_at),reserve=live.filter(r=>r.placement==='Reserve'&&!r.confirmed_at),confirmed=live.filter(r=>r.confirmed_at),out=rows.filter(r=>r.checked_out_at);
 const clean=s=>String(s||'Driver').replace(/[\r\n]/g,' ').replace(/[\\*_~\x60|<>\[\]@]/g,'\\$&').slice(0,90);
 const when=s=>{const n=Math.floor(Date.parse(s)/1000);return Number.isFinite(n)?' · <t:'+n+':f>':'';};
 const list=items=>{let t=items.join('\n')||'Awaiting responses';if(t.length>1000)t=t.slice(0,950).split('\n').slice(0,-1).join('\n')+'\nMore in Race Control.';return t;};
 return {title:'Reserve drivers & attendance',color:0x27c9ad,description:'**Checked in: '+live.length+'**  ·  **Not participating: '+out.length+'**',fields:[{name:'Reserves · '+reserve.length,value:list(reserve.map(r=>'• '+clean(r.driver_name)+when(r.checked_in_at))),inline:true},{name:'Not participating · '+out.length,value:list(out.map(r=>'• '+clean(r.driver_name)+when(r.checked_out_at))),inline:true},...(confirmed.length?[{name:'Confirmed reserves · '+confirmed.length,value:list(confirmed.map(r=>'• '+clean(r.driver_name)+' → '+clean(r.team)))}]:[])]};
}


function winnerBox(summary,y){
 const classes=summary.classes||['Overall'],height=104+classes.length*106;
 const text=(x,dy,value,size=25,colour='#f3dfaa')=>'<text x="'+x+'" y="'+(y+dy)+'" font-family="Rajdhani" font-weight="600" font-size="'+size+'" fill="'+colour+'">'+xml(value)+'</text>';
 const short=(s,n=66)=>graphemes(s).length>n?graphemes(s).slice(0,n-1).join('')+'…':s;
 let svg='<defs><linearGradient id="winner-gold" x2="1" y2="1"><stop stop-color="#4b3c1c"/><stop offset="1" stop-color="#201d19"/></linearGradient></defs><rect x="24" y="'+(y+8)+'" width="912" height="'+(height-24)+'" rx="12" fill="url(#winner-gold)" stroke="#e8bf58" stroke-width="2"/>'+text(46,45,'LAST WINNER AT THIS CIRCUIT',31,'#f5ce68')+text(46,75,short(summary.label+' · '+summary.track),23);
 classes.forEach((cls,i)=>{
  const winner=summary.winners?.find(w=>w.class===cls),top=108+i*106,prefix=cls==='Overall'?'':cls.toUpperCase()+' · ';
  svg+=text(46,top,short(prefix+(winner?.name||(summary.status==='unavailable'?'Result history unavailable':'No recorded winner yet')),62),30,'#fff4d4');
  if(winner){const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}).format(new Date(winner.date));svg+=text(46,top+30,short([winner.team,date].filter(Boolean).join(' · ')),23)+text(46,top+56,short(winner.season),20,'#cbbd9e');}
 });
 return {height,svg};
}