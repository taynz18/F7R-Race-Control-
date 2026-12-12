import {button,rowButtons} from './stewards.js';
export const LMU_PACE_PROFILES=[
 {id:'lmu-gt3',name:'LMU GT3 Pace Submission',game:'LMU',car_class:'GT3',cutoff:1.5,tracks:[{name:'Spa-Francorchamps Qualifying',benchmark:'2:18.543'},{name:'Le Mans Qualifying',benchmark:'3:56.396'},{name:'Bahrain Qualifying',benchmark:'1:59.514'}]},
 {id:'lmu-hypercar',name:'LMU Hypercar Pace Submission',game:'LMU',car_class:'Hypercar',cutoff:1,tracks:[{name:'Spa-Francorchamps Qualifying',benchmark:'2:00.696'},{name:'Le Mans Qualifying',benchmark:'3:24.027'},{name:'Bahrain Qualifying',benchmark:'1:45.976'}]}
];
export const paceSeries=c=>c?.game==='LMU'?'LMU · '+c.car_class:'F1';
export const lmuInstructions='Use valid dry qualifying laps in the selected LMU class on the standard Spa-Francorchamps, Le Mans (with chicanes) and Bahrain Grand Prix layouts. Use the current class Balance of Performance and comparable session conditions. No Time Trial laps. Upload one qualifying-results screenshot per track showing your driver name, class, track and lap time. Use only your chosen class throughout this submission. An admin verifies every screenshot; the suggested tier is provisional.';
export function paceDeskPayload(panel){
 const c=panel.config,lmu=c.game==='LMU';
 return {embeds:[{title:lmu?'F7R · '+c.name:'F7R · Pace submissions · F1 / LMU',description:(lmu?'Submit **LMU '+c.car_class+'** qualifying times.':'Choose **F1** or **LMU**. For LMU, choose **GT3** or **Hypercar**. Each has its own benchmarks and tier roles.')+'\n\nSubmit qualifying lap times and screenshot proof in a private ticket. **Qualifying laps only: Time Trial laps are not accepted.** A pace admin checks every screenshot before assigning your tier.\n\n**'+(lmu?'Required tracks':'F1 required tracks')+'**\n'+c.tracks.map((t,i)=>(i+1)+'. '+t.name).join('\n')+(lmu?'':'\n\n**LMU required tracks:** Spa-Francorchamps, Le Mans, Bahrain. GT3 and Hypercar are assessed separately.')+'\n\n'+(lmu?c.instructions:'F1 instructions: '+c.instructions)+'\n\nTier suggestion uses the average percentage gap from the track benchmarks. Your admin makes the final decision.',color:lmu?(c.car_class==='GT3'?0x3da58e:0xff204a):0x27c9ad}],components:rowButtons([button('Submit qualifying times','f7r-pace-open:'+panel.id+(lmu?':direct':''),3)]),allowed_mentions:{parse:[]}};
}
export async function setupLmuPace(s,base,validate,validateRoles){
 if(base.config.game==='LMU')throw Error('Select the existing F1 pace panel as the shared desk first.');
 await validateRoles(s,base.config);
 const roles=await s.discord('/guilds/'+s.guild+'/roles'),existing=await s.db('f7r_pace_panels?guild_id=eq.'+s.guild);
 const directors=roles.filter(r=>r.name==='Le Mans Ultimate Director').map(r=>r.id);
 const result=[];
 for(const profile of LMU_PACE_PROFILES){
   if(existing.some(p=>p.id===profile.id)){result.push({id:profile.id,existing:true});continue;}
   const tiers=[];
   for(let tier=1;tier<=2;tier++){
     const name='LMU '+profile.car_class+' Tier '+tier,matches=roles.filter(r=>r.name===name);
     if(matches.length>1)throw Error('More than one '+name+' role exists. Select the correct role in website settings.');
     const role=matches[0]||await s.discord('/guilds/'+s.guild+'/roles','POST',{name,permissions:'0',hoist:false,mentionable:false,color:profile.car_class==='GT3'?0x3da58e:0xff204a});
     if(!matches.length)roles.push(role);
     tiers.push({name:'Tier '+tier,max_gap:tier===1?profile.cutoff:null,role_id:role.id});
   }
   const config=validate({...profile,tiers,enabled:true,channel_id:base.config.channel_id,category_id:base.config.category_id,reviewer_roles:[...new Set([...base.config.reviewer_roles,...directors])],driver_roles:[],remove_roles:[],instructions:lmuInstructions});
   await validateRoles(s,config);
   // Class roles never overlap another assessment's tier/trial roles.
   if(existing.some(p=>[...p.config.tiers,...(p.config.remove_roles||[]).map(role_id=>({role_id}))].some(t=>tiers.some(x=>x.role_id===t.role_id))))throw Error('LMU tier roles must be separate from existing pace assessments.');
   const saved=await s.db('f7r_pace_panels','POST',{guild_id:s.guild,id:profile.id,config});
   existing.push(saved[0]||{id:profile.id,config});result.push({id:profile.id,existing:false});
 }
 return result;
}

