import {caseAccess,collectEvidence,reviewChannel,button,rowButtons} from './stewards.js';
export async function submitDefenceForDriver(s,c,actor,channel,revision) {
 const access=await caseAccess(s,c,actor);
 if(!access.leader)throw Error('Only the configured Head Steward / CEO or equivalent leadership role can submit for a driver.');
 if(channel!==c.data.defence_ticket||c.status!=='awaiting_defence_evidence'||c.data.kind==='penalty_appeal'||c.data.deletion||!c.data.report?.locked||c.data.defence?.locked||!c.data.defence?.statement?.trim())throw Error('The driver must save their own defence first. Use the second submission button in their defence ticket.');
 if(revision!==undefined&&Number(revision)!==c.revision)throw Error('The case changed. Press Submit defence for review again and check the latest confirmation.');
 if(revision===undefined)return {content:'Submit <@'+c.accused_id+'>’s saved defence for review on their behalf? This keeps their statement and evidence, locks their submission and closes their ticket access. Your name will be recorded in the staff audit. Video evidence is still required.',components:rowButtons([button('Confirm submit for driver','f7r-stew-defencereview:'+c.id+':'+c.revision,1)])};
 const evidence=await collectEvidence(s,c,'defence',c.accused_id);
 if(evidence.no_video||!evidence.links.length)throw Error('The driver must supply video evidence before you can submit their saved defence for review.');
 let updated=await s.db('rpc/f7r_submit_saved_defence','POST',{p_id:c.id,p_actor:actor,p_leader:true,p_value:evidence,p_revision:c.revision});if(Array.isArray(updated))updated=updated[0];
 let locked=true;try{await s.discord('/channels/'+channel+'/permissions/'+c.accused_id,'PUT',{type:1,allow:'0',deny:'1024'});}catch{locked=false;}
 try{await reviewChannel(s,updated,access.route);}catch{ /* Saved defence remains available for the normal review recovery. */ }
 await s.dm(c.accused_id,{content:'**F7R defence submitted for review · Case #'+c.number+'**\nA Head Steward / CEO submitted your saved defence and evidence on your behalf. Your submission is now locked. You will receive the final decision by DM.'});
 return {content:'The driver’s saved defence for case #'+c.number+' is submitted for review. Your staff submission is recorded.'+(locked?'':' The statement is locked, but Discord could not close the driver’s ticket access. Please check permissions.'),components:[]};
}
