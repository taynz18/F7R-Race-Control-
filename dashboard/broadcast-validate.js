 const BROADCAST_LABELS={tower:"Timing tower",driver:"Driver identity",story:"Race story",compare:"Head to head",battle:"Battle forecast",telemetry:"Telemetry",tyres:"Tyres",qualifying:"Lap timing",racecontrol:"Demo race control",results:"Classification",map:"Detailed map",map_simple:"Simple map",energy:"Virtual energy / ERS"};
 function validateBroadcastProgram(raw,tracks){
   const labels=BROADCAST_LABELS;
 const isObj=x=>x&&typeof x==="object"&&!Array.isArray(x);
 const num=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<1e8;
 const text=(x,max=100)=>typeof x==="string"&&x.length<=max;
 const colour=x=>typeof x==="string"&&/^#[0-9a-fA-F]{6}$/.test(x);
 const allowedClass=x=>["F1","HYPERCAR","LMGT3"].includes(x);
 const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 const statuses=["purple","green","yellow","pending"];

   if(!isObj(raw)||raw.mode!=="DEMO"||!["F1","LMU"].includes(raw.game)||!colour(raw.accent)||!num(raw.elapsed)||typeof raw.paused!=="boolean"||!num(raw.lap)||!num(raw.remaining)||!isObj(raw.profile)||!Array.isArray(raw.drivers)||raw.drivers.length!==22)return null;
   const p=raw.profile;
   if(!text(p.event,70)||!text(p.series,40)||!integer(p.selected,0,21)||!integer(p.opponent,0,21)||!["All","HYPERCAR","LMGT3"].includes(p.classFilter)||![8,12,16,22].includes(p.rows)||!["Interval","Leader"].includes(p.gapMode)||!["All","HYPERCAR","LMGT3"].includes(p.mapClass)||!["Logo + number","Number","Driver","Dots"].includes(p.mapLabels)||!["GREEN","YELLOW FLAG","SAFETY CAR","RED FLAG"].includes(p.flag)||!Array.isArray(p.visible)||p.visible.some(g=>!Object.hasOwn(labels,g))||!isObj(p.positions)||!Object.hasOwn(tracks,raw.trackId))return null;
   for(const g of Object.keys(labels)){
     const v=p.positions[g];if(!Array.isArray(v)||v.length!==3||!v.every(num)||v[0]<0||v[0]>1900||v[1]<0||v[1]>1060||v[2]<.25||v[2]>2.5)return null;
   }
   const numeric=["id","number","pos","classPos","gap","interval","start","speed","gear","throttle","brake","energy","tyreAge","last","best","classGap","classInterval","mapProgress","mapSector","currentLap","demoLap"];
   for(const [i,d] of raw.drivers.entries()){
     if(!isObj(d)||d.id!==i||!numeric.every(k=>num(d[k]))||!colour(d.color)||!colour(d.identityColor)||!text(d.name,70)||!text(d.team,70)||!text(d.brand,70)||!text(d.badge,8)||!allowedClass(d.class)||!["M","H","S","I","W"].includes(d.compound)||(d.virtualEnergy!==null&&!num(d.virtualEnergy))||d.mapProgress<0||d.mapProgress>=1||typeof d.defaultLogo!=="string"||!/^\/brands\/[a-z0-9-]+\.png$/.test(d.defaultLogo)||!Array.isArray(d.tyres)||d.tyres.length!==4||!d.tyres.every(t=>isObj(t)&&["wear","surface","inner","brake"].every(k=>num(t[k])))||!Array.isArray(d.sectorStatus)||d.sectorStatus.length!==3||d.sectorStatus.some(s=>!statuses.includes(s))||!Array.isArray(d.sectorTimes)||d.sectorTimes.length!==3||d.sectorTimes.some(t=>t!==null&&!num(t)))return null;
     if(raw.game==="F1"?d.class!=="F1":d.class==="F1")return null;
   }
   if(!isObj(raw.sectorBests))return null;
   for(const c of raw.game==="F1"?["F1"]:["HYPERCAR","LMGT3"]){
     const b=raw.sectorBests[c];
     if(!Array.isArray(b)||b.length!==3||!b.every(v=>isObj(v)&&num(v.time)&&text(v.driver,70)&&integer(v.id,0,21)&&num(v.number)))return null;
   }
   return {...raw,profile:{...p,logos:{}},track:tracks[raw.trackId],trackOptions:Object.entries(tracks).map(([k,v])=>[k,v.name]).sort((a,b)=>a[1].localeCompare(b[1])),labels,actions:Object.keys(labels)};
 }
