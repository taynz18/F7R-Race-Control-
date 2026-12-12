import {APP_ID,button,rowButtons} from './stewards.js';
import {SERIES,searchSeatCountries,seatProfile} from './seats.js';
const fields=i=>Object.fromEntries((i.data.components||[]).flatMap(r=>[r.component,...r.components||[]].filter(Boolean)).map(c=>[c.custom_id,c.value]));
const formInput=(name,id,max)=>({type:18,label:name,component:{type:4,custom_id:id,style:1,required:true,max_length:max}});
function names(v){const n=value=>{const text=String(value||'').normalize('NFC').trim().replace(/\s+/g,' ');if(!text||[...text].length>60||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/u.test(text))throw Error('Enter your gamertag and full name, up to 60 characters each.');return text;};return {gamertag:n(v.gamertag),full_name:n(v.full_name)};}
function state(i){
 if(i.message?.author?.id!==APP_ID)throw Error('Use your private Driver Profile message.');
 const e=i.message.embeds?.find(e=>e.title==='Driver Profile'),f=Object.fromEntries((e?.fields||[]).map(f=>[f.name,f.value]));
 return {...names({gamertag:f.Gamertag,full_name:f['Full name']}),country:/\(([A-Z]{2,3})\)$/.exec(f.Country||'')?.[1],series:f.Series};
}
function message(p,owner,matches){
 const components=[],code='f7r-seat-driver-';
 let countryText='Choose a country';
 if(p.country){const c=searchSeatCountries(p.country)[0];countryText=c.flag+' '+c.name+' ('+c.code+')';}
 const embed={title:'Driver Profile',description:'Update your server nickname. This does not open a seat request or put you on a waiting list.',color:0x27c9ad,fields:[{name:'Gamertag',value:p.gamertag},{name:'Full name',value:p.full_name},{name:'Country',value:countryText}]};
 if(!p.country)components.push({type:1,components:[{type:3,custom_id:code+'country:'+owner,placeholder:'Choose the country matching your search',min_values:1,max_values:1,options:matches.map(c=>({label:c.name,value:c.code}))}]});
 else if(!SERIES[p.series])components.push({type:1,components:[{type:3,custom_id:code+'series:'+owner,placeholder:'Which series do you race in?',min_values:1,max_values:1,options:Object.keys(SERIES).map(value=>({label:value,value}))}]});
 else{
   const profile=seatProfile(p.series,{online:p.full_name,gamertag:p.gamertag,country:p.country,class:'GT3'});
   embed.fields.push({name:'Series',value:p.series},{name:'Proposed nickname',value:profile.nickname});
   embed.description='Confirm your nickname update. F1 / ACC use your gamertag; LMU uses your full name. The country flag is added automatically. This nickname applies across the whole F7R server.'+(profile.nickname_shortened?' Your nickname has been shortened to fit Discord.':'');
   components.push(...rowButtons([button('Confirm nickname update',code+'confirm:'+owner,3)]));
 }
 components.push(...rowButtons([button('Cancel',code+'cancel:'+owner,4)]));
 return {content:'',embeds:[embed],components};
}
export async function driverProfileInteraction(i,s,defer){
 const [kind,owner]=String(i.data?.custom_id||'').split(':'),user=i.member?.user||i.user;
 if(!kind.startsWith('f7r-seat-driver-'))return null;
 if(kind==='f7r-seat-driver-open')return Response.json({type:9,data:{custom_id:'f7r-seat-driver-form',title:'Driver Profile · update nickname',components:[formInput('Gamertag','gamertag',60),formInput('Full name (first and last name)','full_name',60),{...formInput('Find country · type name or code','country_search',80),component:{...formInput('Country','country_search',80).component,placeholder:'e.g. United States, USA, Netherlands, England'}}]}});
 if(kind==='f7r-seat-driver-form'&&i.type===5)return defer(async()=>{const v=fields(i),p=names(v),matches=searchSeatCountries(v.country_search);if(matches.length===1)p.country=matches[0].code;return message(p,user.id,matches);});
 if(owner!==user.id)throw Error('This Driver Profile belongs to another driver.');
 if(kind==='f7r-seat-driver-cancel')return defer(async()=>({content:'Driver Profile cancelled. Your nickname was not changed.',embeds:[],components:[]}));
 return defer(async()=>{
   const p=state(i);
   if(kind==='f7r-seat-driver-country'){const selected=i.data.values?.[0];if(!i.message.components?.some(r=>r.components?.some(c=>c.custom_id===i.data.custom_id&&c.options?.some(o=>o.value===selected))))throw Error('Choose one of your matching countries.');p.country=searchSeatCountries(selected)[0].code;return message(p,user.id);}
   if(kind==='f7r-seat-driver-series'){p.series=i.data.values?.[0];if(!SERIES[p.series])throw Error('Choose F1, ACC or LMU.');return message(p,user.id);}
   if(kind!=='f7r-seat-driver-confirm'||!SERIES[p.series]||!p.country)throw Error('Complete your Driver Profile and check the nickname preview first.');
   const profile=seatProfile(p.series,{online:p.full_name,gamertag:p.gamertag,country:p.country,class:'GT3'}),member=await s.member(user.id);
   if(member.nick!==profile.nickname)await s.discord('/guilds/'+s.guild+'/members/'+user.id,'PATCH',{nick:profile.nickname});
   try{await s.db('rpc/f7r_save_driver_profile','POST',{p_guild:s.guild,p_driver:user.id,p_full_name:p.full_name,p_gamertag:p.gamertag,p_country:profile.country,p_country_code:profile.country_code,p_flag:profile.flag,p_series:p.series,p_nickname:profile.nickname});}catch(e){console.error('Driver profile storage failed',e.message);}
   return {content:'Your server nickname is now **'+profile.nickname+'**.',embeds:[],components:[]};
 });
}
