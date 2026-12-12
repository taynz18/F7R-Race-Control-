import {paceControls,paceUpdate,formatLap} from './pace.js';
import {paceDeskPayload} from './lmu-pace.js';
const marker='lmu-fuji-2026-12-12';
export function fujiConfig(config){
 if(config.game!=='LMU'||!['GT3','Hypercar'].includes(config.car_class))return null;
 const replaced=config.tracks.filter(t=>/^Le Mans(?: Qualifying)?$/i.test(t.name));
 if(!replaced.length)return null;
 return {config:{...config,tracks:config.tracks.map(t=>replaced.includes(t)?{...t,name:'Fuji Qualifying',benchmark_ms:config.car_class==='GT3'?100933:89159}:t),instructions:config.instructions.replaceAll('Le Mans (with chicanes)','Fuji Grand Prix').replaceAll('Le Mans','Fuji')},replaced};
}
export async function replaceLmuLeMans(s){
 const result={panels:0,tickets:0,notified:0,failed:[]};
 const panels=await s.db('f7r_pace_panels?guild_id=eq.'+s.guild);
 for(const p of panels){const change=fujiConfig(p.config);if(!change)continue;
   const rows=await s.db('f7r_pace_panels?guild_id=eq.'+s.guild+'&id=eq.'+p.id+'&revision=eq.'+p.revision,'PATCH',{config:change.config,revision:p.revision+1});
   if(!rows?.length)throw Error('Panel settings changed. Reload and retry.');p.config=change.config;result.panels++;
 }
 const tickets=await s.db('f7r_pace_tickets?guild_id=eq.'+s.guild+'&status=in.(draft,review)&order=created_at.asc');
 for(let t of tickets){
   if(t.decision?.ticket_deletion)continue;
   try{
     const change=fujiConfig(t.snapshot);
     if(change){const entries={...t.entries},archived={};for(const track of change.replaced){if(entries[track.id])archived[track.id]={track,entry:entries[track.id]};delete entries[track.id];}
       t=await paceUpdate(s,t,{snapshot:change.config,entries,status:'draft',decision:{...t.decision,track_change:{id:marker,at:new Date().toISOString(),previous_status:t.status,archived}}});result.tickets++;
     }
     if(t.decision?.track_change?.id!==marker||t.decision.track_change.message_id||!t.channel_id)continue;
     const track=t.snapshot.tracks.find(x=>x.name==='Fuji Qualifying');
     const post=await s.discord('/channels/'+t.channel_id+'/messages','POST',{content:'<@'+t.driver_id+'> **LMU pace chart update: Fuji replaces Le Mans.**\nYour required tracks are now **Spa-Francorchamps, Fuji and Bahrain**.\n**'+t.snapshot.car_class+' Fuji benchmark: '+formatLap(track.benchmark_ms)+'** (dry qualifying, Grand Prix layout).\nAny Spa and Bahrain times already saved are kept. Le Mans is no longer required; please upload your Fuji qualifying screenshot and use **Add / update qualifying time** to save it. Then submit all three times for review. Tier margins and the approval process are unchanged.',components:paceControls(t),allowed_mentions:{parse:[],users:[t.driver_id]},nonce:t.id.replaceAll('-','').slice(0,20)+'fj',enforce_nonce:true});
     await paceUpdate(s,t,{decision:{...t.decision,track_change:{...t.decision.track_change,message_id:post.id}}});result.notified++;
   }catch(e){result.failed.push({number:t.number,error:e.message});}
 }
 for(const p of panels){if(!p.config.panel_message_id)continue;try{await s.discord('/channels/'+p.config.channel_id+'/messages/'+p.config.panel_message_id,'PATCH',paceDeskPayload(p));}catch(e){result.failed.push({panel:p.id,error:e.message});}}
 return result;
}
