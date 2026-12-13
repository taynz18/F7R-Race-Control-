import {circuitForAttendance} from './attendance-circuit.js';
import {targetTier} from './attendance-tiers.js';
const clean=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function winnerCircuit(name){
 const n=clean(name);
 if(/\b(short|national|indy|outer|paddock|classic|historic|oval|endurance|1a|1av2|3a)\b|no chicanes|curva grande|silverstone international/i.test(String(name||'')))return n;
 if(['circuitdelasarthe','lemans'].includes(n))return 'lemans';
 if(n.includes('daytona'))return 'daytona';
 if(n.includes('sebring'))return 'sebring';
 if(n.includes('lagunaseca'))return 'lagunaseca';
 return clean(circuitForAttendance(name)?.name||name);
}
export function winnerScope(config){
 const tier=targetTier(config),game=config.game;
 if(game==='F1')return {game:'F1',tier,label:tier?'F1 · Tier '+tier:'F1 · Unclassified lineup',classes:['Overall']};
 if(game==='Le Mans Ultimate'){
  const series=/^ELMS$/i.test(config.lineup||'')?'ELMS':/^WEC$/i.test(config.lineup||'')?'WEC':null;
  return {game:'LMU',tier,series,label:'LMU · '+(tier?'Tier '+tier:series||'Unclassified lineup'),classes:series==='ELMS'?['LMP2','LMP3','LMGT3']:['Hypercar','LMGT3']};
 }
 if(game==='Assetto Corsa Competizione')return {game:'ACC',label:'ACC',classes:['GT3']};
 return {game,label:game||'Race',classes:['Overall']};
}
export function winnerSeasonMatches(name,scope){
 const n=String(name||'').toUpperCase(),tier=/(?:\bTIER\s*|\bT)([1-4])\b/.exec(n)?.[1];
 if(scope.game==='F1')return Boolean(scope.tier&&Number(tier)===scope.tier&&/^\s*(?:TIER\s*|T)[1-4]\b/.test(n)&&!/(LMU|ACC|F2|FORMULA\s*2|REALISTIC)/.test(n));
 if(scope.game==='LMU')return /\bLMU\b/.test(n)&&(scope.tier?Number(tier)===scope.tier:!tier&&Boolean(scope.series)&&(scope.series==='ELMS'?/ELMS/.test(n):/HYPER|WEC/.test(n)&&!/ELMS/.test(n)));
 return scope.game==='ACC'&&/\bACC\b/.test(n)&&!tier;
}
function raceClass(driver,scope){
 if(scope.game==='F1')return 'Overall';if(scope.game==='ACC')return 'GT3';
 const c=[driver.classInfo?.name,driver.classInfo?.abbreviation,driver.classInfo?.uniqueName,driver.car?.className].filter(Boolean).join(' ').toLowerCase();
 if(/hyper|\bhc\b|\bhyc\b/.test(c))return 'Hypercar';if(/lm?gt3|\bgt3\b/.test(c))return 'LMGT3';if(/lmp2/.test(c))return 'LMP2';if(/lmp3/.test(c))return 'LMP3';return null;
}
// Only completed main-race classifications count; pole positions and sprint wins do not.
export function seasonWinners(snapshot,scope){
 const records=[];
 for(const event of snapshot.events||[])for(const session of event.sessions||[]){
  const info=session.sessionInfo||{};
  if(info.sessionType!=='Race'||info.completedStatus!=='Completed'||!['Main','Regular','Feature'].includes(info.raceType)||/sprint|shootout|heat|reverse/i.test([info.raceType,info.sessionCaption].join(' ')))continue;
  const date=info.sessionDate||event.event?.eventDateTime||event.event?.eventDate,at=Date.parse(date);
  if(!Number.isFinite(at))continue;
  const drivers=session.drivers||[];
  for(const cls of scope.classes){
   const winners=drivers.filter(d=>raceClass(d,scope)===cls&&(d.classInfo?d.classInfo.classPosition:d.classificationPosition)===1&&d.status==='Finished'&&d.driverName?.trim());
   if(winners.length!==1)continue;
   const d=winners[0],track=event.event?.track?.trackName||event.event?.track?.circuitOrigin;
   if(!track)continue;
   records.push({circuit:winnerCircuit(track),class:cls,name:d.driverName.trim().slice(0,100),team:(d.team?.name||d.car?.carName||'').slice(0,100),date,at,sequence:Number(info.sessionPosition)||0,season:snapshot.index?.seasonName||'',round:event.event?.round});
  }
 }
 return records;
}
let manifest;const seasonCache=new Map(),answerCache=new Map();
export async function attendanceWinners(config,service){
 const scope=winnerScope(config),base={label:scope.label,track:config.track||'',classes:scope.classes,winners:[],status:'none',checkedAt:Date.now()};
 if(!config.track||!['F1','LMU','ACC'].includes(scope.game)||scope.game==='F1'&&!scope.tier||scope.game==='LMU'&&!scope.tier&&!scope.series)return base;
 const cutoff=Math.min(Number(config.startsAt)||Date.now(),Date.now()),cacheKey=JSON.stringify([scope,winnerCircuit(config.track),Math.floor(cutoff/60000)]),cached=answerCache.get(cacheKey);
 if(cached&&Date.now()-cached.at<120000)return cached.value;
 const started=Date.now(),headers={apikey:service,Authorization:'Bearer '+service},url=Deno.env.get('SUPABASE_URL')+'/rest/v1/f7r_league_archive';
 try{
  if(!manifest||Date.now()-manifest.at>120000){const r=await fetch(url+'?select=source_id,name,imported_at&limit=300',{headers,signal:AbortSignal.timeout(2200)});if(!r.ok)throw Error('History unavailable');manifest={at:Date.now(),rows:await r.json()};}
  const seasons=manifest.rows.filter(s=>winnerSeasonMatches(s.name,scope)).sort((a,b)=>{const rank=s=>Number(/\bSEASON\s*(\d+)/i.exec(s.name)?.[1]||/\bSERIES\s*(\d+)/i.exec(s.name)?.[1]||0);return rank(b)-rank(a)||b.source_id-a.source_id;});
  const found=new Map();
  for(const season of seasons){
   if(Date.now()-started>7000)throw Error('History lookup timed out');
   const key=season.source_id+':'+season.imported_at+':'+scope.classes.join(','),hit=seasonCache.get(key);let records=hit;
   if(!records){
    const r=await fetch(url+'?select=payload_gzip_base64&source_id=eq.'+season.source_id,{headers,signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('History unavailable');
    const payload=(await r.json())[0]?.payload_gzip_base64;if(typeof payload!=='string'||payload.length>5000000)throw Error('Invalid history');
    const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
    const snapshot=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    records=seasonWinners(snapshot,scope);seasonCache.set(key,records);if(seasonCache.size>16)seasonCache.delete(seasonCache.keys().next().value);
   }
   for(const r of records)if(r.circuit===winnerCircuit(config.track)&&r.at<cutoff&&(!found.has(r.class)||found.get(r.class).at<r.at||found.get(r.class).at===r.at&&found.get(r.class).sequence<r.sequence))found.set(r.class,r);
   if(scope.classes.every(cls=>found.has(cls)))break;
  }
  const value={...base,winners:scope.classes.map(c=>found.get(c)).filter(Boolean),status:found.size?'found':'none'};
  answerCache.set(cacheKey,{at:Date.now(),value});if(answerCache.size>64)answerCache.delete(answerCache.keys().next().value);return value;
 }catch{return {...base,status:'unavailable'};}
}
