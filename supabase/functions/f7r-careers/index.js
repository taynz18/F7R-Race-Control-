import {saveProfilePhoto,profilePhotoUrl} from '../_shared/career-avatar.js';
import {indexCareerSeason,careerDirectory,careerProfile,careerSessionDetail,nameKey,countsForCareer} from '../_shared/career-model.js';
const origins=new Set(['https://racecontrol.f7r.co.uk','https://taynz18.github.io']);
export async function handleCareers(request,env=Deno.env.get.bind(Deno.env),send=fetch){
 const origin=request.headers.get('origin'),headers={'Cache-Control':'no-store',Vary:'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
 const reply=(data,status=200)=>Response.json(data,{status,headers});
 if(origin&&!origins.has(origin))return reply({error:'Origin not allowed.'},403);if(request.method==='OPTIONS')return new Response(null,{status:204,headers});if(request.method!=='POST')return reply({error:'Use POST.'},405);
 try{
  const base=env('SUPABASE_URL'),token=request.headers.get('authorization');if(!token?.startsWith('Bearer '))return reply({error:'Sign in to view driver profiles.'},401);
  const auth=await send(base+'/auth/v1/user',{headers:{Authorization:token,apikey:env('SUPABASE_ANON_KEY')}});if(!auth.ok)return reply({error:'Sign in again.'},401);const user=await auth.json();if(user.is_anonymous||!user.email_confirmed_at)return reply({error:'Confirm your email before using driver profiles.'},403);
  const db=async(path,method='GET',body)=>{const r=await send(base+'/rest/v1/'+path,{method,headers:{apikey:env('SUPABASE_SERVICE_ROLE_KEY'),Authorization:'Bearer '+env('SUPABASE_SERVICE_ROLE_KEY'),'Content-Type':'application/json',Prefer:method==='POST'?'resolution=merge-duplicates,return=representation':'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(e.code==='23505'?'This driver or account is already linked. Refresh and check the request.':e.message||'Driver profiles are temporarily unavailable.');}return r.json();};
  const input=await request.json();
  const isOwner=(await db('f7r_career_owner?user_id=eq.'+user.id+'&select=user_id')).length===1;
  if(input.action==='avatar_upload')return reply(await saveProfilePhoto({user,db,send,base,service:env('SUPABASE_SERVICE_ROLE_KEY'),image:input.image}));
  if(input.action==='account')return reply({isOwner,links:await db('f7r_career_links?user_id=eq.'+user.id+'&order=created_at.desc&limit=20')});
  if(input.action==='review_list'){if(!isOwner)return reply({error:'Only the profile owner can review links.'},403);return reply({requests:await db('f7r_career_links?order=created_at.desc&limit=500')});}
  if(['request','cancel','approve','reject','revoke'].includes(input.action)){
   if(['approve','reject','revoke'].includes(input.action)&&!isOwner)return reply({error:'Only the profile owner can review links.'},403);
   if(input.driverKey!==undefined&&(typeof input.driverKey!=='string'||!/^rlt:\d+$/.test(input.driverKey)))throw Error('Choose a current RLT driver.');
   if(input.requestId!==undefined&&!/^[a-f\d-]{36}$/i.test(input.requestId))throw Error('Invalid request.');
   if(typeof (input.note??'')!=='string'||(input.note||'').length>500)throw Error('Keep the note under 500 characters.');
   return reply({link:await db('rpc/f7r_career_link_action','POST',{actor:user.id,action:input.action,driver:input.driverKey||null,request_id:input.requestId||null,email:user.email,message:input.note||''})});
  }
  if(!['refresh','directory','profile','session'].includes(input.action))return reply({error:'Unknown profile action.'},400);
  const [archiveManifest,index]=await Promise.all([db('f7r_league_archive?select=source_id,name,archived,imported_at&order=source_id&limit=300'),db('f7r_career_seasons?select=source_id,imported_at,version:payload->>version&limit=300')]);
  const manifest=archiveManifest.filter(countsForCareer);
  const stale=manifest.filter(m=>!index.some(i=>i.source_id===m.source_id&&Date.parse(i.imported_at)===Date.parse(m.imported_at)&&i.version==='3'));
  if(input.action==='refresh'){
   for(const meta of stale.slice(0,2)){
    const payload=(await db('f7r_league_archive?source_id=eq.'+meta.source_id+'&select=payload_gzip_base64'))[0]?.payload_gzip_base64;if(!payload||payload.length>15000000)throw Error('This season could not be read.');
    const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0)),snapshot=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    await db('f7r_career_seasons?on_conflict=source_id','POST',{source_id:meta.source_id,imported_at:meta.imported_at,payload:indexCareerSeason(snapshot,meta),updated_at:new Date().toISOString()});
   }return reply({remaining:Math.max(0,stale.length-2),total:manifest.length});
  }
  const compact=await db('f7r_career_seasons?select=source_id,drivers:payload->directory&limit=300');
  const seasons=compact.filter(i=>manifest.some(m=>m.source_id===i.source_id)).map(i=>({...manifest.find(m=>m.source_id===i.source_id),drivers:i.drivers||[]}));
  // Current status always follows the archive manifest, including newly archived seasons.
  for(const s of seasons)if(s.archived)for(const d of s.drivers)d.active=false;
  const directory=careerDirectory(seasons);
  if(input.action==='directory')return reply({drivers:directory,seasons:manifest.map(({source_id,name,archived})=>({id:source_id,name,archived})),stale:stale.length,indexed:seasons.length,total:manifest.length});
  if(typeof input.driverKey!=='string'||input.driverKey.length>180)throw Error('Choose a driver.');
  const selected=directory.find(d=>d.key===input.driverKey);if(!selected)return reply({error:'Driver not found.'},404);
  const records=(await db('rpc/f7r_career_records','POST',{keys:selected.aliasKeys})).filter(countsForCareer);
  for(const s of records)for(const d of s.drivers)d.key=input.driverKey;
  if(input.action==='session'){
   if(typeof input.resultId!=='string'||input.resultId.length>500)throw Error('Choose a session result.');
   const record=records.flatMap(s=>s.drivers.map(driver=>({s,driver,result:driver.results.find(r=>r.id===input.resultId)}))).find(r=>r.result);
   if(!record)throw Error('Session result not found.');
   const meta=manifest.find(s=>s.source_id===record.s.source_id),encoded=(await db('f7r_league_archive?source_id=eq.'+meta.source_id+'&select=payload_gzip_base64'))[0]?.payload_gzip_base64;
   if(!encoded||encoded.length>15000000)throw Error('Session data is unavailable.');
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),snapshot=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
   const event=snapshot.events?.find(e=>e.eventId===record.result.eventId),session=event?.sessions?.find(s=>s.sessionInfo.sessionId===record.result.sessionId),matches=session?.drivers?.filter(d=>nameKey(d.driverName)===nameKey(record.driver.name)&&(d.classInfo?.uniqueName||d.classInfo?.name||d.car?.className||'Overall')===record.result.class)||[];
   if(matches.length!==1)throw Error('This session cannot be matched safely to the driver.');
   return reply({detail:careerSessionDetail(matches[0])});
  }
  const profile=careerProfile(records,input.driverKey,input.seasonId);if(!profile)return reply({error:'No records found for this driver.'},404);profile.avatarUrl=await profilePhotoUrl({driverKey:input.driverKey,db,send,base,service:env('SUPABASE_SERVICE_ROLE_KEY')}).catch(()=>null);return reply({profile,stale:stale.length});
 }catch(e){return reply({error:e.message||'Driver profiles are temporarily unavailable.'},400);}
}
Deno.serve(request=>handleCareers(request));