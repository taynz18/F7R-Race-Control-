// Circuit plotting from normalized open centreline geometry.
// Canvas separates real outline data from simulated progress and timing.
const SECTOR_COLORS={purple:"#c36bff",green:"#48da9a",yellow:"#f3c74d",pending:"#778392"};
const SECTOR_LABELS={purple:"SESSION BEST",green:"PERSONAL BEST",yellow:"OFF BEST",pending:"PENDING"};
const mapImages=new Map(),mapGeomCache=new Map(),mapBackgroundCache=new Map(),mapLabelMemory=new WeakMap();
function logoImage(src){
 if(!src||!(src.startsWith("data:image/png;base64,")||/^\.\/broadcast-assets\/brands\/[a-z0-9-]+\.png$/.test(src)))return null;
 if(!mapImages.has(src)){const i=new Image();i.src=src;if(mapImages.size>=64)mapImages.delete(mapImages.keys().next().value);mapImages.set(src,i)}
 const i=mapImages.get(src);return i.complete&&i.naturalWidth>0?i:null;
}
function fitTrack(track,w,h,simple=false){
 const key=track.id+":"+w+":"+h+":"+simple;
 if(mapGeomCache.has(key))return mapGeomCache.get(key);
 const mx=Math.max(...track.points.map(p=>p[0])),my=Math.max(...track.points.map(p=>p[1]));
 const scale=Math.min((w-(simple?36:100))/Math.max(mx,.05),(h-(simple?36:56))/Math.max(my,.05));
 const points=track.points.map(([x,y])=>({x:x*scale+(w-mx*scale)/2,y:y*scale+(h-my*scale)/2}));
 let lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
 const total=lengths[lengths.length-1],g={points,lengths,total};mapGeomCache.set(key,g);return g;
}
function atDistance(g,f){
 let dist=Math.max(0,Math.min(1,f))*g.total;
 let low=1,high=g.lengths.length-1;while(low<high){const mid=(low+high)>>1;if(g.lengths[mid]<dist)low=mid+1;else high=mid}const j=low;
 let a=g.points[j-1],b=g.points[j],span=g.lengths[j]-g.lengths[j-1];
 const t=span?Math.max(0,Math.min(1,(dist-g.lengths[j-1])/span)):0;
 return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,dx:b.x-a.x,dy:b.y-a.y};
}
function strokeSection(ctx,g,start,end,color,width){
 const a=atDistance(g,start),b=atDistance(g,end);ctx.beginPath();ctx.moveTo(a.x,a.y);
 for(let j=1;j<g.points.length;j++)if(g.lengths[j]>start*g.total&&g.lengths[j]<end*g.total)ctx.lineTo(g.points[j].x,g.points[j].y);
 ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke();
}
function rounded(ctx,x,y,w,h,r){
 ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
}
function mapFocus(s){
 const d=s.drivers[s.profile.selected];
 return s.game==="LMU"&&s.profile.mapClass!=="All"&&d.class!==s.profile.mapClass?s.drivers.find(x=>x.class===s.profile.mapClass)||d:d;
}
function drawDetailBackground(ctx,g,breaks,featured,w,h){
 strokeSection(ctx,g,0,1,"#0a0b0d",15);
 strokeSection(ctx,g,0,1,"#3a414d",10);
 for(let j=0;j<3;j++){
   const status=featured.sectorStatus[j]||"pending",color=SECTOR_COLORS[status];
   strokeSection(ctx,g,breaks[j]+.003,breaks[j+1]-.003,color,6);
 }
 // Sector boundaries and start/finish are marked separately; these are demo splits.
 breaks.slice(0,3).forEach((f,i)=>{
   const q=atDistance(g,f);const norm=Math.hypot(q.dx,q.dy)||1,nx=-q.dy/norm,ny=q.dx/norm;
   ctx.strokeStyle="#fafbff";ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(q.x-nx*8,q.y-ny*8);ctx.lineTo(q.x+nx*8,q.y+ny*8);ctx.stroke();
   const tx=Math.max(15,Math.min(w-15,q.x+nx*18)),ty=Math.max(11,Math.min(h-11,q.y+ny*18));
   rounded(ctx,tx-13,ty-8,26,16,4);ctx.fillStyle="#111620";ctx.fill();ctx.fillStyle="#e7ebf5";ctx.font="bold 10px Segoe UI, Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(i===0?"S/F":"S"+(i+1),tx,ty);
 });
 // Pips at sector midpoints: clear distinction even when colours are neutral.
 for(let j=0;j<3;j++){
   const q=atDistance(g,(breaks[j]+breaks[j+1])/2);
   ctx.fillStyle="#11151d";ctx.beginPath();ctx.arc(q.x,q.y,8,0,Math.PI*2);ctx.fill();ctx.strokeStyle=SECTOR_COLORS[featured.sectorStatus[j]||"pending"];ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle="#f7f9fe";ctx.font="bold 9px Segoe UI, Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(j+1),q.x,q.y+.5);
 }
 }
function drawTrackMap(canvas,s,{progress=null,simple=false}={}){
 if(!canvas||!s.track)return;
 const w=518,h=260,ctx=canvas.getContext("2d");if(!ctx)return;
 if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=w*2;canvas.height=h*2}
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h);
 const p=s.profile,track=s.track,featured=simple?s.drivers[p.selected]:mapFocus(s),g=fitTrack(track,w,h,simple),breaks=[0,...track.sectorBreaks,1];
 // Detailed map geometry & sector graphics are cached, instead of rebuilding them 60 times/s.
 if(simple){ strokeSection(ctx,g,0,1,"#141821d1",10);strokeSection(ctx,g,0,1,"#f4f6fb",5.5); }
 if(!simple){
   const key=track.id+":"+featured.sectorStatus.join(",");
   if(typeof document!=="undefined"){
      let bg=mapBackgroundCache.get(key);
      if(!bg){
        bg=document.createElement("canvas");bg.width=w*2;bg.height=h*2;const layer=bg.getContext("2d");
        layer.setTransform(2,0,0,2,0,0);drawDetailBackground(layer,g,breaks,featured,w,h);
        if(mapBackgroundCache.size>=12)mapBackgroundCache.delete(mapBackgroundCache.keys().next().value);
        mapBackgroundCache.set(key,bg);
      }
      ctx.drawImage(bg,0,0,w,h);
   }else drawDetailBackground(ctx,g,breaks,featured,w,h);
 }
 const cars=s.drivers.filter(d=>simple||s.game!=="LMU"||p.mapClass==="All"||d.class===p.mapClass).map(d=>({...d,...atDistance(g,progress?.get(d.id)??d.mapProgress)}));
 // Put selected and compare cars on top when close together.
 cars.sort((a,b)=>(a.id===featured.id?2:a.id===p.opponent?1:0)-(b.id===featured.id?2:b.id===p.opponent?1:0));
 for(const d of cars){
   const isFeatured=d.id===featured.id,compared=d.id===p.opponent;
   if(!simple&&(isFeatured||compared)){ctx.beginPath();ctx.arc(d.x,d.y,isFeatured?10:8.5,0,Math.PI*2);ctx.strokeStyle=isFeatured?"#fff":"#dce3f0";ctx.lineWidth=1.8;ctx.stroke()}
   ctx.beginPath();ctx.arc(d.x,d.y,simple?4.8:isFeatured?6.7:5.3,0,Math.PI*2);ctx.fillStyle=d.color;ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle="#0d1016";ctx.stroke();
 }
 if(simple||p.mapLabels==="Dots")return;
 // Collision-aware callouts. Prioritise selected and compared cars, then leaders.
 let remembered=mapLabelMemory.get(canvas);if(!remembered||remembered.track!==track.id||remembered.mode!==p.mapLabels){remembered={track:track.id,mode:p.mapLabels,offset:new Map()};mapLabelMemory.set(canvas,remembered)}
 const occupied=[],priority=[...cars].sort((a,b)=>(a.id===featured.id?-2:a.id===p.opponent?-1:a.pos)-(b.id===featured.id?-2:b.id===p.opponent?-1:b.pos));
 const collide=(a,b)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y;
 for(const d of priority){
   const highlight=d.id===featured.id,withLogo=p.mapLabels==="Logo + number",src=brandLogoSource(d,p),img=withLogo?logoImage(src):null;
   const text=p.mapLabels==="Driver"?d.name.slice(0,3):String(d.number),badge=withLogo?(img?"":d.badge):"";
   ctx.font="bold 11px Segoe UI, Arial";const badgeW=withLogo?(img?18:Math.max(21,ctx.measureText(badge).width+7)):0;
   const mw=ctx.measureText(text).width+13+badgeW,mh=18;
   const candidates=[[10,-mh/2],[-mw-10,-mh/2],[-mw/2,-mh-12],[-mw/2,12],[11,-mh-8],[-mw-11,-mh-8],[11,8],[-mw-11,8],[20,-mh/2],[-mw-20,-mh/2]];
   let rect;
   if(remembered.offset.has(d.id))candidates.unshift(remembered.offset.get(d.id));
   for(const [dx,dy] of candidates){
     const x=d.x+dx,y=d.y+dy,a={x,y,w:mw,h:mh};
     if(x<2||y<2||x+mw>w-2||y+mh>h-2||occupied.some(b=>collide(a,b)))continue;
     if(cars.some(b=>b.id!==d.id&&b.x>=x-5&&b.x<=x+mw+5&&b.y>=y-5&&b.y<=y+mh+5))continue;
     rect=a;remembered.offset.set(d.id,[dx,dy]);break;
   }
   if(!rect)continue; // retain coloured positional dot if a label cannot fit
   occupied.push(rect);const {x,y}=rect;
   ctx.strokeStyle=d.color;ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(Math.max(x,Math.min(x+mw,d.x)),Math.max(y,Math.min(y+mh,d.y)));ctx.stroke();
   // The PNG logo sits directly on the map; only the timing number has a backing.
   const labelX=img?x+badgeW:x,labelW=img?mw-badgeW:mw;
   rounded(ctx,labelX,y,labelW,mh,3);ctx.fillStyle="#11151ef5";ctx.fill();ctx.strokeStyle=highlight?"#ffffff":d.color;ctx.lineWidth=highlight?1.7:1;ctx.stroke();
   let offset=x+4;
   if(withLogo){
      if(img){
        const scale=Math.min(16/img.naturalWidth,16/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
        ctx.drawImage(img,x+(badgeW-iw)/2,y+(mh-ih)/2,iw,ih);offset=labelX+4;
      }
      else {ctx.fillStyle=d.color;ctx.font="bold 9px Segoe UI, Arial";ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillText(badge,offset,y+mh/2);offset+=badgeW}
   }
   ctx.font="bold 11px Segoe UI, Arial";ctx.fillStyle="#f9fbff";ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillText(text,offset,y+mh/2+.2);
 }
}
function sectorSeconds(v){return v===null||!Number.isFinite(v)?"—":v.toFixed(3)+"s"}
function mapMarkup(s){
 const p=s.profile,d=mapFocus(s),scope=s.game==="LMU"?d.class:"F1",bests=s.sectorBests[scope];
 const statuses=d.sectorStatus;
 return '<div class="g-panel map-panel">'+cap("TRACK MAP","DEMO")+
 '<div class="map-title"><b>'+ESC(s.track.name)+'</b><span>SCHEMATIC SECTORS · '+ESC(s.game==="LMU"?p.mapClass==="All"?"MULTICLASS":p.mapClass:"TEAM COLOURS")+'</span>'+(s.track.attribution?'<small class="map-attribution">'+ESC(s.track.attribution)+'</small>':'')+'</div>'+
 '<canvas class="circuit-plot" width="1036" height="520" aria-label="Circuit with moving car markers and demo sector splits"></canvas>'+
 '<div class="map-focus">'+brandBadge(d,p)+'<strong>'+ESC(d.name)+'</strong><span>'+ESC(s.game==="LMU"?scope+" BEST":"SESSION BEST")+'</span></div>'+
 '<div class="map-sector-grid">'+statuses.map((status,j)=>'<div class="map-sector '+status+'" style="--sector:'+SECTOR_COLORS[status]+'"><div class="map-sector-head">S'+(j+1)+' <span>'+SECTOR_LABELS[status]+'</span></div><b>'+sectorSeconds(d.sectorTimes[j])+'</b><small>BEST '+sectorSeconds(bests[j].time)+' · '+ESC(bests[j].driver.slice(0,8))+'</small></div>').join("")+'</div>'+
 '<div class="map-legend">'+(s.game==="LMU"?'<span><i style="background:#ec3e4e"></i> HYPERCAR</span><span><i style="background:#4dc78d"></i> LMGT3</span>':'<span>MARKERS = TEAM COLOURS</span>')+'<span><i style="background:#c36bff"></i> FASTEST</span><span><i style="background:#48da9a"></i> PB</span><span><i style="background:#f3c74d"></i> SLOWER</span></div></div>';
}

function simpleMapMarkup(s){
 return '<div class="simple-map" aria-label="Simple race map"><canvas width="1036" height="520" aria-label="Car positions on transparent track"></canvas></div>';
}
