const normal=s=>String(s||'').normalize('NFKC').replace(/\p{Cf}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const TIER_POLICY_KEY='attendance-tier-policy';
export function buildTierPolicy(roles){
 const policy={F1:[],Hypercar:[],LMGT3:[]};
 for(const role of roles){
   const name=normal(role.name),f1=/^(?:tier|t) ?([1-4])(?: full time(?: driver)?)?$/.exec(name),lmu=/^lmu (gt3|lmgt3|hypercar) (?:tier|t) ?([12])$/.exec(name);
   if(f1)policy.F1.push({id:role.id,tier:Number(f1[1])});
   if(lmu)policy[lmu[1]==='hypercar'?'Hypercar':'LMGT3'].push({id:role.id,tier:Number(lmu[2])});
 }
 return policy;
}
export function targetTier(config){
 if(config.simpleVote||config.openEntry)return null;
 if(Number.isInteger(config.tierRank))return config.tierRank;
 if(config.game==='F1')return config.tierPolicy?.F1?.find(r=>r.id===config.fullTimeId)?.tier??null;
 return null;
}
export function tierRestriction(config,roles,raceClass=''){
 const target=targetTier(config);if(!target)return null;
 const group=config.game==='F1'?'F1':config.game==='Le Mans Ultimate'?raceClass:null;
 if(!group)return null;
 const policy=config.individualDrivers&&config.game==='Le Mans Ultimate'?[...(config.tierPolicy?.Hypercar||[]),...(config.tierPolicy?.LMGT3||[])]:config.tierPolicy?.[group]||[];
 const ranks=policy.filter(r=>roles.includes(r.id)).map(r=>r.tier);
 if(!ranks.length)return null;
 const fastest=Math.min(...ranks);
 return fastest<target?'Your '+(group==='F1'?'F1':group==='LMGT3'?'LMU GT3':'LMU Hypercar')+' Tier '+fastest+' role cannot reserve down into Tier '+target+'. You can reserve in your own tier or a faster tier.':null;
}
export function fullTimeEligible(config,roles,raceClass=''){
 if(config.openEntry)return true;
 if(config.individualDrivers&&(!config.fullTimeId||!roles.includes(config.fullTimeId)))return false;
 if(config.fullTimeByClass){const ids=raceClass?[config.fullTimeByClass[raceClass]]:Object.values(config.fullTimeByClass);return ids.some(id=>id&&roles.includes(id));}
 return !config.fullTimeId||roles.includes(config.fullTimeId);
}
export function lmuTierRoles(policy,tier){
 const result={};for(const cls of ['Hypercar','LMGT3']){const matches=policy[cls].filter(r=>r.tier===tier);if(matches.length!==1)throw Error('Expected one LMU '+(cls==='LMGT3'?'GT3':cls)+' Tier '+tier+' role. Check Discord roles.');result[cls]=matches[0].id;}return result;
}