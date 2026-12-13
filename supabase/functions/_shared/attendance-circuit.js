import {attendanceHeader} from './discord-message.js';
import maps from './attendance-circuit-data.js';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const aliases={
 portimao:'portimao',algarve:'portimao',melbourne:'melbourne',albertpark:'melbourne',bahrain:'bahrain',sakhir:'bahrain',shanghai:'shanghai',barcelona:'catalunya',catalunya:'catalunya',monaco:'monaco',montreal:'montreal',gillesvilleneuve:'montreal',silverstone:'silverstone',hungaroring:'hungaroring',spa:'spa-francorchamps',monza:'monza',singapore:'marina-bay',marinabay:'marina-bay',suzuka:'suzuka',yasmarina:'yas-marina',abudhabi:'yas-marina',austin:'austin',circuitoftheamericas:'austin',cota:'austin',interlagos:'interlagos',josecarlospace:'interlagos',redbullring:'spielberg',spielberg:'spielberg',mexico:'mexico-city',baku:'baku',zandvoort:'zandvoort',jeddah:'jeddah',miami:'miami',lasvegas:'las-vegas',lusail:'lusail',losail:'lusail',fuji:'fuji',imola:'imola',enzodinoferrari:'imola',paulricard:'paul-ricard',nurburgring:'nurburgring',brandshatch:'brands-hatch',donington:'donington',madrid:'madring',madring:'madring'
};
const key=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function circuitForAttendance(name){
 const n=key(name);
 // Do not substitute GP outlines for explicitly different or historic layouts.
 if(/nordschleife|24h|24hour|historic|classic|196[0-9]|197[0-9]|endurance/.test(n)||/\b(indy|national|short)\b/i.test(name))return null;
 const exact=Object.entries(aliases).find(([a])=>n===a);
 const match=exact||Object.entries(aliases).sort((a,b)=>b[0].length-a[0].length).find(([a])=>(a==='spa'?/^(spa|spafrancorchamps)(elms)?$/.test(n):n.includes(a)));
 return maps[match?.[1]]||null;
}
export function raceDetails(config,message={}){
 const content=attendanceHeader(message),race=/\*\*Race & round:\*\* ([^\n]+)/.exec(content)?.[1]?.split(' · ')||[];
 const stamp=/\*\*Date and time:\*\* <t:(\d+):/.exec(content)?.[1];
 return {...config,track:config.track||race[1]||'',round:config.round||race.slice(2).join(' · '),startsAt:config.startsAt||(stamp?Number(stamp)*1000:null)};
}
export function circuitLineStyle(style){
 return String(style||'fill:none;stroke:#fff;stroke-width:15').replaceAll('#fff','#c5fff7')
  .replace(/stroke-width:\s*([\d.]+)/g,(_,width)=>'stroke-width:'+Math.min(Number(width),6));
}
export function circuitPanelSvg(config){
 if(!config.track)return {height:0,svg:''};
 const map=circuitForAttendance(config.track);
 const text=(x,y,s,size=23,fill='#e9f1ff')=>'<text x="'+x+'" y="'+y+'" font-family="Racing Sans One" font-size="'+size+'" fill="'+fill+'">'+escape(s)+'</text>';
 const shorten=(s,n)=>String(s||'').length>n?String(s).slice(0,n-1)+'…':s;
 let date='Date shown in Discord';
 if(Number.isFinite(Number(config.startsAt))&&Number(config.startsAt)>0)date=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(Number(config.startsAt)))+' · London';
 const country=map?.country?.split('-').map(w=>w[0]?.toUpperCase()+w.slice(1)).join(' ')||'';
 const paths=map?'<svg x="587" y="35" width="320" height="260" viewBox="0 0 500 500">'+(map.shapes||map.paths.map(d=>({d,style:'fill:none;stroke:#c5fff7;stroke-width:15'}))).map(p=>'<path d="'+escape(p.d)+'" style="'+escape(circuitLineStyle(p.style))+'" transform="'+escape(p.transform||'')+'"/>').join('')+'</svg>':text(605,145,'Map not available',25,'#8ea1bb');
 return {height:330,svg:'<defs><pattern id="circuit-texture" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V14" stroke="#b1d5e8" stroke-width="1" opacity=".07"/></pattern></defs><rect x="28" y="20" width="904" height="292" rx="18" fill="#182735" stroke="#2dd4bf" stroke-opacity=".55"/><rect x="28" y="20" width="904" height="292" rx="18" fill="url(#circuit-texture)"/>'+text(52,55,'CIRCUIT BRIEFING',20,'#50dfc7')+text(52,96,shorten(config.track,37),30)+text(52,129,shorten(country||config.game,43),20,'#9aafc8')+text(52,173,shorten([config.game,config.lineup||config.round].filter(Boolean).join(' · '),43),22)+text(52,215,date,21)+text(52,251,'Check-in closes at race start',20,'#9aafc8')+text(52,289,map?'Outline: ROY Jules · CC BY 4.0':'Race details retained · no substitute layout',15,'#9aafc8')+paths};
}
