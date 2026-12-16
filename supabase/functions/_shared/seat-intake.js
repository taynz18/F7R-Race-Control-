import {SERIES,searchSeatCountries,seatIntake,seatProfile,seatSettings,seatRequest,seatUpdate,seatURL} from './seats.js';
import {button,rowButtons} from './stewards.js';
const label=(name,component)=>({type:18,label:name,component});
const input=(id,max,value)=>({type:4,custom_id:id,style:1,required:true,max_length:max,...(value?{value}: {})});
const fields=i=>Object.fromEntries((i.data.components||[]).flatMap(r=>[r.component,...r.components||[]].filter(Boolean)).map(c=>[c.custom_id,c.value]));
function preview(t){
 const saved=t.profile,p={...saved,discord_name:saved.discord_name||saved.online_name,gamertag:saved.gamertag||saved.racing_name,real_name:saved.real_name||saved.racing_name,race_number:saved.race_number||'Not provided',lmu_class:saved.lmu_class||'Not specified (existing request)'};
 return {content:'**Confirm your '+t.series+' seat request**\nDiscord name: '+p.discord_name+'\nGamertag: '+p.gamertag+'\nReal name: '+p.real_name+'\nRace number: '+p.race_number+'\n'+(t.series==='LMU'?'Class: '+p.lmu_class+'\n':'')+'Country: '+p.country+' '+p.flag+'\nProposed server nickname: **'+p.nickname+'**\n'+(p.nickname_shortened?'The nickname is shortened to fit Discord; your full supplied name stays in the request.\n':'')+'This changes your nickname across the whole F7R server. Your private application keeps your supplied details. If Discord prevents the nickname change, staff will be notified and your ticket will still open.',components:rowButtons([button('Confirm and open ticket','f7r-seat-confirm:'+t.id+':'+t.revision,3),button('Cancel this draft','f7r-seat-cancel:'+t.id,4)])};
}
async function next(s,t){
 const p=t.profile;
 if(p.intake.country&&(t.series!=='LMU'||p.intake.class)){
   const profile={...seatProfile(t.series,p.intake),original_nickname:p.original_nickname};
   t=await seatUpdate(s,t,{profile});return preview(t);
 }
 const components=[];
 if(!p.intake.country)components.push({type:1,components:[{type:3,custom_id:'f7r-seat-choice:'+t.id+':'+t.revision,placeholder:'Choose your matching country',min_values:1,max_values:1,options:p.country_matches.map(c=>({label:c.name,value:'country:'+c.code}))}]});
 if(t.series==='LMU'&&!p.intake.class)components.push({type:1,components:[{type:3,custom_id:'f7r-seat-choice:'+t.id+':'+t.revision,placeholder:'LMU · Hypercar or GT3?',min_values:1,max_values:1,options:['Hypercar','GT3'].map(value=>({label:value,value:'class:'+value}))}]});
 // Distinct custom IDs per select; revision still protects stale menus.
 if(components.length===2)components[1].components[0].custom_id='f7r-seat-class:'+t.id+':'+t.revision;
 components.push(...rowButtons([button('Cancel this draft','f7r-seat-cancel:'+t.id,4)]));
 return {content:'Your details are saved privately. '+(!p.intake.country?'Choose the country matching your search. ':'Country: '+p.country_matches.find(c=>c.code===p.intake.country)?.name+'. ')+(t.series==='LMU'&&!p.intake.class?'Choose Hypercar or GT3. ':'')+'Then check your nickname preview before opening the ticket.',components};
}
export async function seatIntakeInteraction(i,s,defer){
 const [kind,id,revision]=String(i.data?.custom_id||'').split(':'),user=i.member?.user||i.user;
 if(!['f7r-seat-apply','f7r-seat-profile','f7r-seat-choice','f7r-seat-class'].includes(kind))return null;
 if(kind==='f7r-seat-apply'){
   if(!SERIES[id])throw Error('Choose F1, ACC or LMU.');
   return Response.json({type:9,data:{custom_id:'f7r-seat-profile:'+id,title:id+' · Full-time seat request',components:[
     label('Discord name',input('discord_name',60,(user.global_name||user.username||'').slice(0,60))),
     label('Gamertag',input('gamertag',60)),label('Real name (first and last name)',input('real_name',60)),
     label('Race number (0–999)',input('race_number',3)),
     label('Find country · type name or code',{...input('country_search',80),placeholder:'e.g. United States, USA, Netherlands, England'})
   ]}});
 }
 if(kind==='f7r-seat-profile'&&i.type===5)return defer(async()=>{
   const config=(await seatSettings(s))?.config;if(!config?.enabled)throw Error('The seat-request desk is currently closed.');
   const v=fields(i),intake=seatIntake(v,id),matches=searchSeatCountries(v.country_search),member=await s.member(user.id);
   if(matches.length===1)intake.country=matches[0].code;
   const profile={incomplete:true,intake,country_matches:matches,original_nickname:member.nick||null,online_name:intake.discord_name,racing_name:id==='LMU'?intake.real_name:intake.gamertag};
   let t=await s.db('rpc/f7r_seat_draft','POST',{p_guild:s.guild,p_driver:user.id,p_series:id,p_profile:profile,p_snapshot:config});if(Array.isArray(t))t=t[0];
   if(t.channel_id)return {content:'You already have an open '+id+' request: '+seatURL(s,t),components:[]};
   if(t.status==='opening'&&!t.profile.incomplete&&t.profile.nickname){
     const retry=preview(t);retry.content='Your saved '+t.series+' request #'+t.number+' has not opened yet. Your original details are kept below. Confirm again to retry opening it.\n\n'+retry.content;return retry;
   }
   if(t.status!=='draft')throw Error('Your existing request is being processed. Please wait before trying again.');
   return next(s,t);
 });
 if(['f7r-seat-choice','f7r-seat-class'].includes(kind))return defer(async()=>{
   let t=await seatRequest(s,id);
   if(t.driver_id!==user.id||t.status!=='draft'||!t.profile.incomplete||t.revision!==Number(revision))throw Error('This country/class choice is outdated or belongs to another driver. Use the latest private menu or start the form again.');
   if(!(await seatSettings(s))?.config.enabled)throw Error('The seat-request desk is currently closed.');
   const [type,value]=String(i.data.values?.[0]||'').split(':'),p=t.profile;
   if(type==='country'&&p.country_matches.some(c=>c.code===value))p.intake.country=value;
   else if(type==='class'&&t.series==='LMU'&&['Hypercar','GT3'].includes(value))p.intake.class=value;
   else throw Error('Choose one of the options shown.');
   t=await seatUpdate(s,t,{profile:p});return next(s,t);
 });
 throw Error('Open the seat-request form again.');
}