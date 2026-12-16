import test from 'node:test';import assert from 'node:assert/strict';
import {seatCategory,moveSeatTicket,validateSeatSettings} from '../supabase/functions/_shared/seats.js';
const target='333333333333333333',fallback='444444444444444444';
test('game routing retains the legacy fallback and validates game categories',()=>{
 const config={desk_channel_id:fallback,category_id:fallback,staff_roles:[target],series:{LMU:{category_id:target}}};
 assert.equal(seatCategory(validateSeatSettings(config),'LMU'),target);
 assert.equal(seatCategory(validateSeatSettings(config),'F1'),fallback);
 assert.throws(()=>validateSeatSettings({...config,series:{LMU:{category_id:'invalid'}}}),/valid game/);
});
test('moving an open ticket changes only its parent and is idempotent',async()=>{
 const t={id:'ticket',series:'LMU',number:1001,status:'waiting',channel_id:'channel'},ch={id:'channel',type:0,name:'lmu-1001-driver',topic:'F7R seat request ticket',parent_id:fallback,permission_overwrites:[{id:'driver',allow:'117760'}]},calls=[];
 const s={guild:'guild',db:async()=>[{config:{series:{LMU:{category_id:target}}}}],discord:async(p,m,b)=>{if(!m)return [{id:target,type:4},ch];calls.push(b);ch.parent_id=b.parent_id;return ch;}};
 assert.equal((await moveSeatTicket(s,t)).moved,true);assert.deepEqual(calls,[{parent_id:target}]);
 assert.equal((await moveSeatTicket(s,t)).moved,false);assert.equal(calls.length,1);
 ch.topic='unrelated';await assert.rejects(()=>moveSeatTicket(s,t),/verified/);
 await assert.rejects(()=>moveSeatTicket(s,{...t,status:'closed'}),/Only open/);
});
test('moving refuses a full game category without changing the ticket',async()=>{
 const t={id:'ticket',series:'F1',number:1001,status:'waiting',channel_id:'channel'};
 const s={guild:'guild',db:async()=>[{config:{category_id:target}}],discord:async(p,m)=>{assert.equal(m,undefined);return [{id:target,type:4},{id:'channel',type:0,name:'f1-1001-driver',topic:'F7R seat request ticket'},...Array.from({length:50},()=>({parent_id:target}))];}};
 await assert.rejects(()=>moveSeatTicket(s,t),/category is full/);
});