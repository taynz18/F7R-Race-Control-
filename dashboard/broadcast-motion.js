// Interpolate the demo snapshot stream on the browser's animation clock.
// The server remains the authority; animation never advances indefinitely
// if data stops, or continues after pause. No synthetic data represents a real race.
const MOTION_DELAY=1.5, MOTION_MAX_PREDICTION=.18;
const motionStates=new WeakMap();
const unitProgress=n=>((n%1)+1)%1;
function unwrappedProgress(d){return (Math.max(1,d.demoLap||1)-1)+(d.mapProgress||0)}
function newMotionState(){return {prev:null,latest:null,received:0,frameTime:null,running:false}}
function acceptMotionSample(m,s,now){
 if(m.latest===s)return;
 const previous=m.latest;
 const continuous=previous&&previous.game===s.game&&previous.track.id===s.track.id&&!previous.paused&&!s.paused&&s.elapsed>=previous.elapsed&&s.elapsed-previous.elapsed<4;
 m.prev=continuous?previous:null;
 m.latest=s;m.received=now;
 if(!continuous)m.frameTime=s.elapsed;
}
function frameFor(m,now){
 const s=m.latest;if(!s)return null;
 const old=m.prev;
 let time=s.elapsed;
 if(!s.paused&&old){
    const since=Math.max(0,(now-m.received)/1000);
    const estimate=Math.min(s.elapsed+MOTION_MAX_PREDICTION,s.elapsed+since-MOTION_DELAY);
    time=Math.max(old.elapsed,estimate,m.frameTime??old.elapsed);
    time=Math.min(time,s.elapsed+MOTION_MAX_PREDICTION);
 }
 if(s.paused)time=s.elapsed;
 m.frameTime=time;
 const sampleGap=old?s.elapsed-old.elapsed:0,oldDrivers=new Map((old?.drivers||[]).map(d=>[d.id,d]));
 const progress=new Map(),lapTime=new Map();
 for(const d of s.drivers){
   const previous=oldDrivers.get(d.id),curr=unwrappedProgress(d);
   let position=curr,clock=d.currentLap;
   if(previous&&sampleGap>.00001&&!s.paused){
     // Interpolate lap + progress together so S/F wrap never sweeps backwards.
     const start=unwrappedProgress(previous),diff=curr-start;
     const f=Math.max(0,(time-old.elapsed)/sampleGap);
     if(diff>=0&&diff<.3)position=start+diff*f;
     // Keep lap timer tied to the authoritative lap start, including a wrap.
     if(previous.demoLap===d.demoLap){
       const change=d.currentLap-previous.currentLap;
       clock=Math.max(0,previous.currentLap+Math.max(0,change)*f);
     }else{
       const boundary=s.elapsed-d.currentLap;
       clock=time<boundary?Math.max(0,previous.currentLap+(time-old.elapsed)):Math.max(0,time-boundary);
     }
   }
   progress.set(d.id,unitProgress(position));lapTime.set(d.id,Math.max(0,clock));
 }
 return {time,progress,lapTime};
}
function updateMotion(canvas,s){
 let m=motionStates.get(canvas);
 if(!m){m=newMotionState();motionStates.set(canvas,m)}
 acceptMotionSample(m,s,performance.now());
 if(m.running)return;
 m.running=true;
 function tick(now){
   if(!canvas.isConnected){m.running=false;return}
   const snapshot=m.latest;
   if(snapshot&&canvas.getClientRects().length){
     const frame=frameFor(m,now);
     // Only draw canvases and change the one clock text on animation frames.
     // All structure & data labels are updated in place by the snapshot renderer.
     const detail=canvas.querySelector('[data-graphic="map"] canvas');
     const simple=canvas.querySelector('[data-graphic="map_simple"] canvas');
     if(detail)drawTrackMap(detail,snapshot,{progress:frame.progress});
     if(simple)drawTrackMap(simple,snapshot,{progress:frame.progress,simple:true});
     for(const clock of canvas.querySelectorAll("[data-live-clock]")){
       const value=frame.lapTime.get(Number(clock.dataset.liveClock));
       if(Number.isFinite(value)){const text=timeFmt(value);if(clock.textContent!==text)clock.textContent=text}
     }
   }
   requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
}
