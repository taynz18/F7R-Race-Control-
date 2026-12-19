import maps from './career-circuit-data.js?v=1';
import {resolveTeam,styleTeamLogo} from './wec-logos.js?v=1';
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

export function careerTrackMap(track,layout=''){
 const source=layout||track;
 const map=circuitForAttendance(source)||(!/nordschleife|24h|historic|classic|endurance|\b(indy|national|short)\b/i.test(source)?circuitForAttendance(track):null);
 if(!map)return null;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 500 500');svg.setAttribute('class','career-track-map');svg.setAttribute('role','img');svg.setAttribute('aria-label',track+' circuit outline');
 const title=document.createElementNS(ns,'title');title.textContent=map.name+' · outline by ROY Jules · CC BY 4.0';svg.append(title);
 for(const shape of map.shapes||map.paths.map(d=>({d,style:'fill:none;stroke:#fff;stroke-width:6'}))){
  const path=document.createElementNS(ns,'path');path.setAttribute('d',shape.d);
  path.setAttribute('style',String(shape.style||'fill:none;stroke:#fff;stroke-width:6').replaceAll('#fff','currentColor').replace(/stroke-width:\s*([\d.]+)/g,(_,n)=>'stroke-width:'+Math.min(Number(n),6)));
  if(shape.transform)path.setAttribute('transform',shape.transform);svg.append(path);
 }return svg;
}
export function careerTeamLogo(name){
 const label=String(name||'').trim();
 const alias=/^red\s*bull(?: racing)?$/i.test(label)?'Red Bull Racing':/^(?:rb|vcarb|rb f1 team)$/i.test(label)?'Racing Bulls':label;
 const team=resolveTeam(alias);if(!team?.logo)return null;
 const img=document.createElement('img');img.src='assets/teams/'+team.logo;img.alt=label+' logo';img.className='career-team-logo';img.width=26;img.height=22;img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});styleTeamLogo(img,team);return img;
}
