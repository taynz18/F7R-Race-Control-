import {validSubscription,announcement,notificationPayload} from '../_shared/push-model.js';
const origins=new Set(['https://racecontrol.f7r.co.uk','https://taynz18.github.io']);
export async function handlePush(request,{env=Deno.env.get.bind(Deno.env),send=fetch,push}={}){
 const origin=request.headers.get('origin'),headers={'Cache-Control':'no-store',Vary:'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
 const reply=(data,status=200)=>Response.json(data,{status,headers});
 if(origin&&!origins.has(origin))return reply({error:'Origin not allowed.'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return reply({error:'Use POST.'},405);
 try{
 const base=env('SUPABASE_URL'),token=request.headers.get('authorization');
 if(!token?.startsWith('Bearer '))return reply({error:'Sign in first.'},401);
 const auth=await send(base+'/auth/v1/user',{headers:{Authorization:token,apikey:env('SUPABASE_ANON_KEY')}});
 if(!auth.ok)return reply({error:'Sign in again.'},401);
 const user=await auth.json();if(user.is_anonymous||!user.email_confirmed_at)return reply({error:'Confirm your email first.'},403);
 if(Number(request.headers.get('content-length'))>15000)return reply({error:'Request too large.'},413);
 const input=await request.json();
 const db=async(path,method='GET',body,prefer)=>{const response=await send(base+'/rest/v1/'+path,{method,headers:{apikey:env('SUPABASE_SERVICE_ROLE_KEY'),Authorization:'Bearer '+env('SUPABASE_SERVICE_ROLE_KEY'),'Content-Type':'application/json',Prefer:prefer||'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.message?.includes('Wait one minute')?'Wait one minute before sending another announcement.':'Notification service is temporarily unavailable.');}return response.status===204?[]:response.json();};
 const isOwner=(await db('f7r_career_owner?select=user_id&user_id=eq.'+user.id)).length===1;
 if(['admin','send','dispatch'].includes(input.action)&&!isOwner)return reply({error:'Only the F7R owner can send notifications.'},403);
 const linked=(await db('f7r_career_links?select=driver_key&status=eq.approved&user_id=eq.'+user.id+'&limit=1'))[0];
 if(input.action==='unsubscribe'){if(typeof input.endpoint!=='string'||input.endpoint.length>2048)throw Error('Invalid device.');await db('f7r_push_subscriptions?user_id=eq.'+user.id+'&endpoint=eq.'+encodeURIComponent(input.endpoint),'DELETE');return reply({ok:true});}
 const config=async()=>{
  let keys=(await db('f7r_push_config?id=eq.true'))[0];
  if(!keys){const generated=push.generateVAPIDKeys();await db('f7r_push_config?on_conflict=id','POST',{id:true,public_key:generated.publicKey,private_key:generated.privateKey},'resolution=ignore-duplicates,return=representation');keys=(await db('f7r_push_config?id=eq.true'))[0];}
  return keys;
 };
 const summary=async id=>{const rows=await db('f7r_push_deliveries?message_id=eq.'+id+'&select=status&limit=10000');return {id,total:rows.length,accepted:rows.filter(x=>x.status==='accepted').length,failed:rows.filter(x=>x.status==='failed').length,pending:rows.filter(x=>['pending','sending'].includes(x.status)).length};};
 if(input.action==='status'){const keys=await config();const own=typeof input.endpoint==='string'?(await db('f7r_push_subscriptions?select=id&user_id=eq.'+user.id+'&endpoint=eq.'+encodeURIComponent(input.endpoint))):[];return reply({isOwner,driverKey:linked?.driver_key||null,publicKey:keys.public_key,subscribed:own.length>0});}
 if(input.action==='subscribe'){
  if(!linked)return reply({error:'Link your driver profile before enabling phone notifications.'},403);
  const subscription=validSubscription(input.subscription),own=await db('f7r_push_subscriptions?select=id,endpoint&user_id=eq.'+user.id);
  if(own.length>=8&&!own.some(x=>x.endpoint===subscription.endpoint))throw Error('You have enabled eight devices. Turn notifications off on an old device first.');
  await db('f7r_push_subscriptions?on_conflict=endpoint','POST',{user_id:user.id,endpoint:subscription.endpoint,subscription,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=representation');
  return reply({ok:true});
 }
 if(input.action==='admin'){
  const subscriptions=await db('f7r_push_subscriptions?select=user_id&limit=10000'),links=await db('f7r_career_links?select=user_id&status=eq.approved&limit=5000'),allowed=new Set(links.map(x=>x.user_id)),eligible=subscriptions.filter(x=>allowed.has(x.user_id));
  const messages=await db('f7r_push_messages?select=id,title,created_at&order=created_at.desc&limit=5');
  return reply({drivers:new Set(eligible.map(x=>x.user_id)).size,devices:eligible.length,messages:await Promise.all(messages.map(async x=>({...x,...await summary(x.id)})))});
 }
 const deliver=async(subscription,message,keys)=>{validSubscription(subscription);await push.sendNotification(subscription,notificationPayload(message),{TTL:3600,timeout:8000,urgency:'normal',vapidDetails:{subject:'mailto:formula7racing@gmail.com',publicKey:keys.public_key,privateKey:keys.private_key}});};
 if(input.action==='test'){
  if(!linked)return reply({error:'Link your driver profile first.'},403);
  const subscription=(await db('f7r_push_subscriptions?user_id=eq.'+user.id+'&endpoint=eq.'+encodeURIComponent(String(input.endpoint||''))))[0];
  if(!subscription)throw Error('Enable notifications on this device first.');
  if(Date.parse(subscription.last_test_at||'')>Date.now()-10000)throw Error('Wait ten seconds between test notifications.');
  await db('f7r_push_subscriptions?id=eq.'+subscription.id,'PATCH',{last_test_at:new Date().toISOString()});
  try{await deliver(subscription.subscription,{title:'F7R Race Control',body:'Your phone notifications are ready. See you on the grid!',id:crypto.randomUUID()},await config());}
  catch(error){if([404,410].includes(error.statusCode))await db('f7r_push_subscriptions?id=eq.'+subscription.id,'DELETE');throw Error('The push service did not accept the test. Enable notifications again and retry.');}
  return reply({accepted:true});
 }
 if(input.action==='send'){
  const message=announcement(input);
  await db('rpc/f7r_push_create','POST',{actor:user.id,message_id:message.id,message_title:message.title,message_body:message.body});
  return reply(await summary(message.id));
 }
 if(input.action==='dispatch'){
  if(!/^[a-f0-9-]{36}$/i.test(input.id||''))throw Error('Invalid message reference.');
  const message=(await db('f7r_push_messages?id=eq.'+input.id))[0];if(!message)throw Error('Message not found.');
  const keys=await config(),rows=await db('rpc/f7r_push_claim','POST',{job:input.id});
  for(let start=0;start<rows.length;start+=5)await Promise.all(rows.slice(start,start+5).map(async row=>{
   const subscription=(await db('f7r_push_subscriptions?id=eq.'+row.subscription_id))[0];let status='failed';
   if(subscription){
    const active=await db('f7r_career_links?select=user_id&status=eq.approved&user_id=eq.'+subscription.user_id+'&limit=1');
    if(active.length)try{await deliver(subscription.subscription,message,keys);status='accepted';}catch(error){if([404,410].includes(error.statusCode)){await db('f7r_push_subscriptions?id=eq.'+subscription.id,'DELETE');return;}}
   }
   await db('f7r_push_deliveries?id=eq.'+row.id,'PATCH',{status});
  }));
  return reply(await summary(input.id));
 }
 return reply({error:'Unknown notification action.'},400);
 }catch(error){return reply({error:error.message||'Notifications are temporarily unavailable.'},400);}
}
