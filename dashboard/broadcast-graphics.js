const GRAPHICS=["tower","driver","story","compare","battle","telemetry","tyres","qualifying","racecontrol","results","map","map_simple","energy"];
const ESC=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const timeFmt=v=>{let ms=Math.round(v*1000),m=Math.floor(ms/60000);return m+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")+"."+String(ms%1000).padStart(3,"0")};
const duration=v=>[Math.floor(v/3600),Math.floor(v%3600/60),Math.floor(v%60)].map(x=>String(x).padStart(2,"0")).join(":");
const signed=v=>(v>=0?"+":"")+v.toFixed(3);
const tyre=c=>'<b class="compound '+ESC(c)+'" title="Tyre compound">'+ESC(c)+'</b>';
const logo='<img class="broadcast-logo" src="../assets/f7r-logo.png" alt="F7R">';
function cap(text,tail=""){return '<div class="g-cap">'+logo+'<span>'+ESC(text)+'</span>'+(tail?'<b>'+ESC(tail)+'</b>':'')+'</div>'}
function brandLogoSource(d,p){
 const override=p?.logos?.[d.brand];
 if(typeof override==="string"&&override.startsWith("data:image/png;base64,"))return override;
 return /^\/brands\/[a-z0-9-]+\.png$/.test(d.defaultLogo||"")?"./broadcast-assets"+d.defaultLogo:"";
}
function brandBadge(d,p){let src=brandLogoSource(d,p);return src?'<span class="team-badge" title="'+ESC(d.brand)+'"><img src="'+ESC(src)+'" alt="'+ESC(d.brand)+'"></span>':'<span class="team-badge text-badge" title="'+ESC(d.brand)+'" style="--team:'+d.color+'">'+ESC(d.badge)+'</span>'}
function classPill(d){return d.class==="F1"?"":'<span class="class-pill" style="--class:'+d.color+'">'+ESC(d.class==="HYPERCAR"?"Hypercar":d.class)+'</span>'}
function identityStyle(d){return '--team:'+d.color+';--identity:'+(d.identityColor||d.color)}
function driverMark(d,p){return '<div class="driver-mark" style="'+identityStyle(d)+'"><span class="pos">'+d.pos+'</span><span class="driver-logo">'+brandBadge(d,p)+'</span><div class="driver-copy"><strong>'+ESC(d.name)+'</strong><small><span>'+ESC(d.brand)+'</span>'+classPill(d)+'</small></div><em>#'+d.number+'</em></div>'}
function compactIdentity(d,p){return '<div class="telemetry-name" style="'+identityStyle(d)+'">'+brandBadge(d,p)+'<div><strong>'+ESC(d.name)+'</strong><small>'+ESC(d.brand)+' '+classPill(d)+'</small></div><em>#'+d.number+'</em></div>'}
function moveOverlayGeometry(position,w,h,dx,dy){
 const [x,y,scale]=position;
 return [Math.max(0,Math.min(Math.max(0,1920-w*scale),x+dx)),Math.max(0,Math.min(Math.max(0,1080-h*scale),y+dy)),scale];
}
function resizeOverlayGeometry(position,w,h,dx,dy,corner){
 const [x,y,scale]=position,sx=corner.endsWith("w")?-1:1,sy=corner.startsWith("n")?-1:1;
 w=Math.max(1,w);h=Math.max(1,h);
 const ax=x+(sx<0?w*scale:0),ay=y+(sy<0?h*scale:0);
 const wanted=scale+(sx*w*dx+sy*h*dy)/(w*w+h*h);
 const limit=Math.min(2.5,(sx>0?1920-ax:ax)/w,(sy>0?1080-ay:ay)/h);
 const next=Math.round(Math.max(.25,Math.min(Math.max(.25,Math.floor(limit*100)/100),wanted))*100)/100;
 return moveOverlayGeometry([ax-(sx<0?w*next:0),ay-(sy<0?h*next:0),next],w,h,0,0);
}
function setResizeHandles(el,canvas,scale,editMode){
 const existing=el.querySelectorAll(".resize-handle");
 if(!editMode){existing.forEach(h=>h.remove());return}
 el.style.setProperty("--handle-size",Math.max(22,Math.min(180,17/Math.max(.05,canvas.parentElement.clientWidth/1920*scale)))+"px");
 if(existing.length===4)return;
 for(const [corner,arrow] of [["nw","↖"],["ne","↗"],["sw","↙"],["se","↘"]]){
  const h=document.createElement("span");h.className="resize-handle "+corner;h.dataset.resize=corner;h.textContent=arrow;h.title="Drag to resize";el.append(h);
 }
}
function energyLabel(s){return s.game==="LMU"?"VIRTUAL ENERGY":"ERS"}
function wearColour(value){return value>=60?"#ff4d62":value>=30?"#f6c65b":"#5bdba0"}
function carDiagram(d){
 const type=d.class==="F1"?"f1":d.class==="HYPERCAR"?"hypercar":"lmgt3";
 return '<div class="car-diagram" aria-label="Top-down '+type+' car condition"><img src="./broadcast-assets/cars/'+type+'.png" alt=""><div class="car-axle-label">FRONT ↑</div>'+["fl","fr","rl","rr"].map((k,i)=>'<span class="diagram-wheel '+k+'" style="--wear:'+wearColour(d.tyres[i].wear)+'" title="'+k.toUpperCase()+': '+d.tyres[i].wear+'% wear"></span>').join("")+'</div>';
}
function meter(label,val,color){return '<div class="meter"><span>'+label+'</span><div><i style="width:'+Math.max(0,Math.min(100,val))+'%;background:'+color+'"></i></div><b>'+Math.round(val)+'%</b></div>'}
function renderOne(g,s){
 const p=s.profile,d=s.drivers[p.selected],o=s.drivers[p.opponent],isLM=s.game==="LMU",series=p.series,elapsed=s.elapsed;
 if(g==="map")return mapMarkup(s);
 if(g==="map_simple")return simpleMapMarkup(s);
 if(g==="energy")return '<div class="g-panel energy-panel" style="'+identityStyle(d)+'">'+cap(energyLabel(s),"DEMO")+compactIdentity(d,p)+meter(energyLabel(s),d.energy,"var(--identity)")+'</div>';
 if(g==="tower"){
   let ds=s.drivers.filter(x=>!isLM||p.classFilter==="All"||x.class===p.classFilter).slice(0,p.rows);
   if(isLM&&p.classFilter==="All"){
      const hc=s.drivers.filter(x=>x.class==="HYPERCAR"),gt=s.drivers.filter(x=>x.class==="LMGT3");
      const gtCount=Math.min(gt.length,Math.floor(p.rows/2)),hcCount=Math.min(hc.length,p.rows-gtCount);
      ds=[...hc.slice(0,hcCount),...gt.slice(0,p.rows-hcCount)];
   }
   let groups="";
   let previous="";
   for(const x of ds){
      if(isLM&&x.class!==previous){groups+='<div class="class-label" style="--class:'+x.color+'">'+x.class+'</div>';previous=x.class}
      groups+='<div class="timing-row '+(x.id===p.selected?'featured':'')+'" style="'+identityStyle(x)+'"><span class="timing-pos">'+(isLM?x.classPos:x.pos)+'</span><i></i>'+brandBadge(x,p)+'<b>'+ESC(x.name.slice(0,11))+'</b>'+(isLM?'<span class="car-num">'+x.number+'</span>':tyre(x.compound))+'<span class="timing-gap">'+((isLM?x.classPos:x.pos)===1?"LEADER":signed(p.gapMode==="Leader"?(isLM?x.classGap:x.gap):(isLM?x.classInterval:x.interval)))+'</span></div>';
   }
   return '<div class="g-panel tower-panel">'+cap(isLM?"ENDURANCE":"FORMULA 1","DEMO")+'<div class="tower-event"><b>'+ESC(p.event)+'</b><small>'+ESC(series)+' · RACE</small><div><strong>'+ (isLM?duration(s.remaining):"LAP "+s.lap+" / 26")+'</strong><span>'+ESC(p.gapMode.toUpperCase())+'</span></div></div>'+groups+'</div>';
 }
 if(g==="driver")return '<div class="g-panel lower-panel" style="'+identityStyle(d)+'">'+cap("FEATURED DRIVER",isLM?d.class:series.toUpperCase())+'<div class="lower-inner">'+driverMark(d,p)+'<div class="stat"><span>LAST LAP</span><b>'+timeFmt(d.last)+'</b></div><div class="stat last-stat"><span>BEST LAP</span><b>'+timeFmt(d.best)+'</b></div></div></div>';
 if(g==="story"){const gained=d.start-d.pos;return '<div class="g-panel lower-panel" style="'+identityStyle(d)+'">'+cap("RACE STORY",series.toUpperCase())+'<div class="lower-inner">'+driverMark(d,p)+'<div class="stat"><span>STARTED</span><b>P'+d.start+'</b></div><div class="stat"><span>NOW</span><b>P'+d.pos+'</b></div><div class="stat"><span>GAINED</span><b class="'+(gained>=0?'positive':'negative')+'">'+(gained>0?"+"+gained:gained)+'</b></div></div></div>'}
 if(g==="compare"){return '<div class="g-panel comparison">'+cap("HEAD TO HEAD",isLM?"ENERGY / SPEED":"ERS / SPEED")+'<div class="comparison-grid">'+driverMark(d,p)+'<div class="stat middle"><span>GAP</span><b>'+Math.abs(d.gap-o.gap).toFixed(3)+'s</b></div>'+driverMark(o,p)+'</div><div class="compare-meters"><div>'+meter(energyLabel(s),d.energy,d.identityColor)+'</div><b>'+d.speed+' <small>KM/H</small> / '+o.speed+' <small>KM/H</small></b><div>'+meter(energyLabel(s),o.energy,o.identityColor)+'</div></div></div>'}
 if(g==="battle"){
   let a=d.pos<o.pos?d:o,b=d.pos<o.pos?o:d,gap=b.gap-a.gap,closing=a.last-b.last,laps=closing>0?Math.ceil(Math.max(0,gap-1)/closing):null;
   let estimate=gap<=1?"ON TRACK":(laps!==null&&laps<=25?laps+" LAP"+(laps===1?"":"S"):"NOT CLOSING");
   if(isLM&&a.class!==b.class)estimate="CROSS CLASS";
   return '<div class="g-panel comparison battle-panel">'+cap("BATTLE FORECAST · ESTIMATE",isLM?a.class:"POSITION "+a.pos)+'<div class="comparison-grid">'+driverMark(a,p)+'<div class="battle-stat"><span>ESTIMATED TO 1.0s</span><b>'+estimate+'</b><small>GAP '+gap.toFixed(3)+'s</small></div>'+driverMark(b,p)+'</div></div>';
 }
 if(g==="telemetry")return '<div class="g-panel telemetry-panel" style="'+identityStyle(d)+'">'+cap("LIVE TELEMETRY","DEMO")+compactIdentity(d,p)+'<div class="speed-line"><div><strong>'+d.speed+'</strong><span> KM/H</span></div><div class="gear"><small>GEAR</small><b>'+d.gear+'</b></div></div>'+meter("THROTTLE",d.throttle,"#52dc9c")+meter("BRAKE",d.brake,"#ff4454")+meter(energyLabel(s),d.energy,d.identityColor)+'</div>';
 if(g==="tyres"){
 let tile=(j,label)=>{let t=d.tyres[j];return '<div class="tyre-tile '+label.toLowerCase()+'" style="--wear:'+wearColour(t.wear)+'"><span>'+label+' '+tyre(d.compound)+'</span><strong>'+t.wear+'<small>% WEAR</small></strong><div>Surface <b>'+t.surface+'°C</b></div><div>Inner <b>'+t.inner+'°C</b></div><div>Brake <b>'+t.brake+'°C</b></div></div>'};
 return '<div class="g-panel tyre-panel" style="'+identityStyle(d)+'">'+cap("TYRE CONDITION","DEMO")+compactIdentity(d,p)+'<div class="tyre-sub">COMPOUND '+tyre(d.compound)+' <span>'+d.tyreAge+' LAPS</span></div><div class="tyre-grid">'+tile(0,"FL")+carDiagram(d)+tile(1,"FR")+tile(2,"RL")+tile(3,"RR")+'</div>'+(isLM?'<div class="tyre-energy">'+meter("VIRTUAL ENERGY",d.energy,d.identityColor)+'</div>':'')+'<div class="wear-legend"><span style="--wear:#5bdba0">0–29%</span><span style="--wear:#f6c65b">30–59%</span><span style="--wear:#ff4d62">60%+</span></div></div>';
 }
 if(g==="qualifying"){
    let run=d.currentLap,sectors=d.sectorStatus;
    return '<div class="g-panel lower-panel" style="'+identityStyle(d)+'">'+cap("LAP TIMING","DEMO")+'<div class="lower-inner">'+driverMark(d,p)+'<div class="stat"><span>CURRENT LAP</span><b data-live-clock="'+d.id+'">'+timeFmt(run)+'</b></div><div class="stat"><span>PERSONAL BEST</span><b>'+timeFmt(d.best)+'</b></div></div><div class="sector-row">'+sectors.map((v,i)=>'<span class="sector-'+v+'">S'+(i+1)+' · '+sectorSeconds(d.sectorTimes[i])+'</span>').join("")+'</div>'+(isLM?'<div class="lap-energy" style="'+identityStyle(d)+'">'+meter("VIRTUAL ENERGY",d.energy,d.identityColor)+'</div>':"")+'</div>';
 }
 if(g==="racecontrol"){let color={"GREEN":"#42d393","YELLOW FLAG":"#ffd14a","SAFETY CAR":"#ffd14a","RED FLAG":"#ff3b4f"}[p.flag];return '<div class="g-panel flag-panel" style="--flag:'+color+'"><div class="flag-icon">⚑</div><div><small>F7R RACE CONTROL</small><b>'+ESC(p.flag)+'</b></div><div class="flag-demo">DEMO</div></div>'}
 if(g==="results")return '<div class="g-panel results-panel '+(isLM?"multi-results":"")+'">'+cap("DEMO CLASSIFICATION",series.toUpperCase())+'<div class="result-event">'+ESC(p.event)+'</div><div class="result-head"><span>POS / DRIVER</span><span>BEST LAP</span><span>GAP</span>'+(isLM?'<span>V. ENERGY</span>':'')+'</div>'+s.drivers.filter(x=>!isLM||p.classFilter==="All"||x.class===p.classFilter).slice(0,10).map(x=>'<div class="result-row" style="'+identityStyle(x)+'"><strong><i>'+x.pos+'</i> '+brandBadge(x,p)+' '+ESC(x.name)+' <small>'+ESC(x.brand)+' '+classPill(x)+'</small></strong><span>'+timeFmt(x.best)+'</span><span>'+(x.pos===1?"LEADER":signed(x.gap))+'</span>'+(isLM?'<span class="energy-cell"><i style="--charge:'+Math.max(0,Math.min(100,x.energy))+'%"></i><b>'+Math.round(x.energy)+'%</b></span>':'')+'</div>').join("")+'</div>';
 return "";
}
function patchElement(oldNode,newNode){
 if(oldNode.nodeType!==newNode.nodeType||oldNode.nodeName!==newNode.nodeName){
   oldNode.replaceWith(newNode.cloneNode(true));return;
 }
 if(oldNode.nodeType===3){if(oldNode.nodeValue!==newNode.nodeValue)oldNode.nodeValue=newNode.nodeValue;return}
 if(oldNode.nodeType!==1)return;
 // A canvas is an animation surface. Only update its accessibility text.
 if(oldNode.tagName==="CANVAS"){
   if(oldNode.getAttribute("aria-label")!==newNode.getAttribute("aria-label"))oldNode.setAttribute("aria-label",newNode.getAttribute("aria-label")||"");
   return;
 }
 for(const attr of Array.from(oldNode.attributes))if(!newNode.hasAttribute(attr.name))oldNode.removeAttribute(attr.name);
 for(const attr of Array.from(newNode.attributes))if(oldNode.getAttribute(attr.name)!==attr.value)oldNode.setAttribute(attr.name,attr.value);
 if(oldNode.hasAttribute("data-live-clock"))return;
 const oldChildren=Array.from(oldNode.childNodes),newChildren=Array.from(newNode.childNodes);
 for(let i=0;i<Math.max(oldChildren.length,newChildren.length);i++){
   if(!newChildren[i])oldChildren[i].remove();
   else if(!oldChildren[i])oldNode.appendChild(newChildren[i].cloneNode(true));
   else patchElement(oldChildren[i],newChildren[i]);
 }
}
function patchGraphic(el,html){
 const template=document.createElement("template");template.innerHTML=html;
 const next=template.content.firstElementChild;
 if(!next)return;
 const old=el.firstElementChild;
 if(old&&!old.classList.contains("resize-handle"))patchElement(old,next);
 else el.prepend(next);
}
function renderGraphics(canvas,s,{dragId=null,editMode=false}={}){
 canvas.style.setProperty("--accent",s.accent);
 for(const g of GRAPHICS){
   let el=canvas.querySelector('[data-graphic="'+g+'"]'),visible=s.profile.visible.includes(g);
   if(!visible){if(el)el.remove();continue}
   if(!el){el=document.createElement("div");el.className="graphic";el.dataset.graphic=g;canvas.append(el)}
   const pos=s.profile.positions[g];
   if(dragId!==g){el.style.left=pos[0]+"px";el.style.top=pos[1]+"px";el.style.transform="scale("+pos[2]+")"}
   const html=renderOne(g,s);
   if(el._last!==html){patchGraphic(el,html);el._last=html}
   
   setResizeHandles(el,canvas,dragId===g?(Number(el.dataset.dragScale)||pos[2]):pos[2],editMode)
 }
 // Persistent demo watermark prevents sample values being mistaken for live timing.
 let mark=canvas.querySelector(".demo-watermark");
 if(s.profile.visible.length&&!mark){mark=document.createElement("div");mark.className="demo-watermark";canvas.append(mark)}
 if(mark){const credit=s.profile.visible.includes("map_simple")&&s.track.attribution?" · "+s.track.attribution:"";mark.textContent="F7R  /  SIMULATION"+credit}
 if(!s.profile.visible.length&&mark)mark.remove();
 updateMotion(canvas,s);
}
