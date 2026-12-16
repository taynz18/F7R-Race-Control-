import test from 'node:test';import assert from 'node:assert/strict';
import {openSeatTicket,seatProfile} from '../supabase/functions/_shared/seats.js';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',guild='111111111111111111',driver='222222222222222222',category='333333333333333333';
test('full categories give a retryable explanation and an existing channel is reconnected without duplicates',async()=>{
 for(const recovered of [false,true]){
  let t={id,guild_id:guild,driver_id:driver,series:'ACC',number:1004,status:'opening',revision:2,channel_id:null,updated_at:'2026-12-12T00:00:00Z',created_at:'2026-12-12T00:00:00Z',snapshot:{category_id:category,staff_roles:[]},profile:seatProfile('ACC',{online:'Driver',gamertag:'Driver',country:'GB'}),decision:{}},calls=[];
  const channels=Array.from({length:50},(_,i)=>({id:String(i),type:0,parent_id:category,...(i===0&&recovered?{topic:'F7R seat request '+id}:{})}));
  const s={guild,member:async()=>({nick:t.profile.nickname}),db:async(p,m,b)=>{if(p.startsWith('f7r_seat_settings'))return [{config:{enabled:true}}];t={...t,...b};return [t];},discord:async(p,m,b)=>{calls.push({p,m});if(!m)return channels;return {id:'summary'};}};
  if(recovered){const r=await openSeatTicket(s,t,driver);assert.equal(r.status,'waiting');assert.equal(r.channel_id,'0');}else await assert.rejects(()=>openSeatTicket(s,t,driver),/category is full.*request is saved/);
  assert.ok(!calls.some(c=>c.p==='/guilds/'+guild+'/channels'&&c.m==='POST'));
 }
});