import {idOK,button,rowButtons,APP_ID} from './stewards.js';
import {pacePanel,paceUpdate} from './pace.js';
export const paceDeleteControls=t=>rowButtons([button('Delete ticket · staff only','f7r-pace-delete:'+t.id,4)]);
export async function paceDeleteStaff(s,t,user){
 const panel=await pacePanel(s,t.panel_id),member=await s.member(user);
 if(!panel.config.reviewer_roles.some(id=>member.roles.includes(id)))throw Error('Only the configured pace staff can delete this ticket.');
 if(t.status==='assigning'||t.status==='approved'&&!t.decision?.completed_at)throw Error('Finish the approved role assignment and delivery before deleting this ticket.');
 if(!idOK(t.channel_id))throw Error('This ticket does not have a Discord channel ready to delete.');
}
async function verifiedChannel(s,t){
 let channel;try{channel=await s.discord('/channels/'+t.channel_id);}catch(e){if(e.status===404)return null;throw e;}
 if(channel.id!==t.channel_id||channel.guild_id!==s.guild||channel.type!==0||channel.topic!=='F7R pace submission '+t.id)throw Error('This channel could not be verified as the selected pace ticket. Nothing was deleted.');
 return channel;
}
export async function deletePaceTicket(s,t,user,expected){
 await paceDeleteStaff(s,t,user);
 if(t.decision?.ticket_deletion?.stage==='deleted')return t;
 if(Number(expected)!==t.revision)throw Error('This ticket changed. Reopen Delete ticket and confirm again.');
 const channel=await verifiedChannel(s,t);
 t=await paceUpdate(s,t,{decision:{...t.decision,ticket_deletion:{actor:user,requested_at:new Date().toISOString(),stage:'pending'}}});
 if(channel){try{await s.discord('/channels/'+t.channel_id,'DELETE');}catch(e){if(e.status!==404)throw Error('The channel could not be deleted. Use Delete ticket again to retry. Approved times and roles are unchanged.');}}
 return paceUpdate(s,t,{status:t.status==='approved'?'approved':'cancelled',decision:{...t.decision,ticket_deletion:{...t.decision.ticket_deletion,stage:'deleted',deleted_at:new Date().toISOString()}}});
}
// If Discord succeeded but the final audit write failed, a website refresh can
// finish the audit. This read/recovery path never sends a Discord DELETE.
export async function reconcilePaceDeletions(s,tickets){
 for(let i=0;i<tickets.length;i++){
   const t=tickets[i];if(t.decision?.ticket_deletion?.stage!=='pending')continue;
   try{if(!await verifiedChannel(s,t))tickets[i]=await paceUpdate(s,t,{status:t.status==='approved'?'approved':'cancelled',decision:{...t.decision,ticket_deletion:{...t.decision.ticket_deletion,stage:'deleted',deleted_at:new Date().toISOString()}}});}catch(e){console.error('Pace deletion audit recovery',t.id,e.message);}
 }
 return tickets;
}
// Adds a control card to old tickets; never deletes a channel or changes a submission.
export async function installPaceDeleteControls(s){
 const tickets=await s.db('f7r_pace_tickets?guild_id=eq.'+s.guild+'&order=created_at.desc&limit=1000');
 const result={added:0,already:0,missing:0,failed:[]};
 for(const t of tickets){
   if(!idOK(t.channel_id)||t.decision?.ticket_deletion?.stage==='deleted'){result.missing++;continue;}
   try{
     if(!await verifiedChannel(s,t)){result.missing++;continue;}
     const messages=await s.discord('/channels/'+t.channel_id+'/messages?limit=100');
     if(messages.some(m=>m.author?.id===APP_ID&&(m.components||[]).some(r=>(r.components||[]).some(b=>b.custom_id==='f7r-pace-delete:'+t.id)))){result.already++;continue;}
     await s.discord('/channels/'+t.channel_id+'/messages','POST',{content:'**Pace ticket management · #'+t.number+'**\nPace staff can delete this Discord ticket when finished or no longer needed. Confirmation is required. Deleting removes the channel, messages and screenshots. Approved times stay on the website pace chart; assigned roles are unchanged.',components:paceDeleteControls(t),allowed_mentions:{parse:[]},nonce:t.id.replaceAll('-','').slice(0,20)+'d',enforce_nonce:true});result.added++;
   }catch(e){result.failed.push({number:t.number,error:e.message});}
 }
 return result;
}

