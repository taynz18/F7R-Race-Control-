const appId='1004676760815796334',api='https://discord.com/api/v10';
const headers=service=>({apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'});
export function openClassEmbed(rows=[]){
 const clean=s=>String(s||'Driver').replace(/[\r\n]/g,' ').replace(/[\\*_~`|<>\[\]@]/g,'\\$&').slice(0,90);
 const live=rows.filter(r=>!r.checked_out_at),out=rows.filter(r=>r.checked_out_at);
 const list=entries=>{let text=entries.map(r=>'• '+clean(r.driver_name)).join('\n')||'None yet';if(text.length>1750)text=text.slice(0,1700).split('\n').slice(0,-1).join('\n')+'\nMore responses in Race Control.';return text;};
 return {title:'Open Class attendance',color:0x27c9ad,description:'**Participating · '+live.length+'**\n'+list(live)+'\n\n**Not participating · '+out.length+'**\n'+list(out)};
}
export async function refreshOpenClassRoster(interaction,guild,service,send=fetch){
 const query=new URLSearchParams({select:'driver_name,checked_in_at,checked_out_at',guild_id:'eq.'+guild,message_id:'eq.'+interaction.message.id,order:'driver_name.asc'});
 const load=async()=>{const r=await send(Deno.env.get('SUPABASE_URL')+'/rest/v1/f7r_discord_check_ins?'+query,{headers:headers(service)});if(!r.ok)throw Error('Attendance read failed');return r.json();};
 let rows=await load();
 for(let attempt=0;attempt<3;attempt++){
   const embed=openClassEmbed(rows),image=interaction.message.embeds?.find(e=>e.image)?.image;
   if(image)embed.image=image;
   const r=await send(api+'/channels/'+interaction.channel_id+'/messages/'+interaction.message.id,{method:'PATCH',headers:{Authorization:'Bot '+Deno.env.get('F7R_DISCORD_BOT_TOKEN'),'Content-Type':'application/json'},body:JSON.stringify({embeds:[embed],allowed_mentions:{parse:[]}})});
   if(!r.ok)return false;const latest=await load();if(JSON.stringify(rows)===JSON.stringify(latest))return true;rows=latest;
 }return false;
}
export function openClassVote(interaction,guild,service,checkingOut,waitUntil,send=fetch){
 waitUntil((async()=>{let content='Your response could not be saved. Please try again.';try{
   const member=interaction.member,r=await send(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/f7r_record_discord_check_in',{method:'POST',headers:headers(service),body:JSON.stringify({p_guild:guild,p_message:interaction.message.id,p_driver:member.user.id,p_name:member.nick||member.user.global_name||member.user.username,p_team:null,p_full_time:false,p_f1:false,p_out:Boolean(checkingOut)})});
   if(r.ok){content=checkingOut?'You are marked **Not participating**.':'You are marked **Participating**.';if(!await refreshOpenClassRoster(interaction,guild,service,send).catch(()=>false))content+=' Your response is saved, but the Discord list could not refresh.';}
 }finally{await send(api+'/webhooks/'+appId+'/'+interaction.token+'/messages/@original',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,allowed_mentions:{parse:[]}})});}})().catch(()=>console.error('Open Class response delivery failed')));
 return Response.json({type:5,data:{flags:64}});
}
export async function openClassPost(input,{guild,token,service,base,reply},send=fetch){
 if(!['preview','post'].includes(input.action))return reply({error:'Open Class uses a simple attendance preview and post.'},400);
 const {channelId,startsAt,nonce,track,notes='',round='',artwork='',artworkFile}=input;
 if(typeof track!=='string'||!track.trim()||track.length>100||typeof startsAt!=='number'||!Number.isFinite(startsAt)||startsAt<=Date.now()||typeof notes!=='string'||notes.length>1500||typeof round!=='string'||round.length>40||!/^\d{17,20}$/.test(channelId||''))return reply({error:'Enter an event name, future date/time and Discord channel. Keep notes under 1500 characters.'},400);
 if(input.reminders)return reply({error:'Open Class does not use full-time driver reminder roles.'},400);
 const dh={Authorization:'Bot '+token,'Content-Type':'application/json'},ch=await send(api+'/channels/'+channelId,{headers:dh});
 if(!ch.ok)return reply({error:'Could not open the selected channel.'},400);const channel=await ch.json();if(channel.guild_id!==guild||![0,5].includes(channel.type))return reply({error:'Choose a text channel in the configured server.'},400);
 if(input.action==='preview')return reply({simpleVote:true,teams:[],openEntry:false,emojis:[],emojiAvailable:false,savedEmojis:{}});
 if(!/^[a-f0-9]{24}$/.test(nonce||''))return reply({error:'Preview this attendance again before posting.'},400);
 let upload,image;
 if(artworkFile){const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'}[artworkFile.type];if(!ext||typeof artworkFile.data!=='string'||artworkFile.data.length>2796204)return reply({error:'Use a PNG, JPG, WebP or GIF up to 2 MB.'},400);const bytes=Uint8Array.from(atob(artworkFile.data),c=>c.charCodeAt(0));if(!bytes.length||bytes.length>2097152)return reply({error:'Use an image up to 2 MB.'},400);upload={file:new Blob([bytes],{type:artworkFile.type}),name:'race-artwork.'+ext};image={url:'attachment://'+upload.name};}
 else if(artwork){const u=typeof artwork==='string'&&artwork.length<=1500?URL.parse(artwork):null;if(!u||u.protocol!=='https:'||u.username||u.password)return reply({error:'Use a direct HTTPS artwork link.'},400);image={url:u.href};}
 const config={game:'Open Class',simpleVote:true,fields:[],fullTimeId:null,twoSeats:false,openEntry:false};
 const save=key=>send(base+'/rest/v1/f7r_discord_post_config',{method:'POST',headers:{...headers(service),Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({guild_id:guild,post_key:key,config})});
 if(!(await save(nonce)).ok)return reply({error:'Could not save this attendance configuration.'},502);
 const time=Math.floor(startsAt/1000),embed=openClassEmbed();if(image)embed.image=image;
 const payload={content:'**F7R Open Class attendance**\n**Event:** '+track.trim()+(round.trim()?' · '+round.trim():'')+'\n**Date and time:** <t:'+time+':F>\nChoose Participating or Not participating.'+(notes.trim()?'\n'+notes.trim():''),allowed_mentions:{parse:[]},nonce,enforce_nonce:true,embeds:[embed],components:[{type:1,components:[{type:2,style:3,label:'Participating',custom_id:'f7r-team-rsvp:'+time+':'+nonce},{type:2,style:4,label:'Not participating',custom_id:'f7r-team-out:'+time+':'+nonce}]}]};
 let body=JSON.stringify(payload),postHeaders=dh;if(upload){payload.attachments=[{id:0,filename:upload.name}];body=new FormData();body.append('payload_json',JSON.stringify(payload));body.append('files[0]',upload.file,upload.name);postHeaders={Authorization:dh.Authorization};}
 const result=await send(api+'/channels/'+channelId+'/messages',{method:'POST',headers:postHeaders,body});if(!result.ok)return reply({error:'Could not post Open Class attendance. Check the bot’s channel permissions.'},502);
 const post=await result.json(),alias=await save(post.id);return reply({url:'https://discord.com/channels/'+guild+'/'+channelId+'/'+post.id,messageId:post.id,...(!alias.ok?{warning:'Posted. Use the full Discord message link when loading this roster.'}:{})});
}

