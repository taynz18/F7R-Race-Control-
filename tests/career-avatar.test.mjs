import test from 'node:test';import assert from 'node:assert/strict';
import {profilePhotoBytes,saveProfilePhoto,profilePhotoUrl} from '../supabase/functions/_shared/career-avatar.js';
import {countryFlag} from '../dashboard/career-country.js';
const jpeg=(width=512,height=512)=>Buffer.from([255,216,255,192,0,17,8,height>>8,height&255,width>>8,width&255,3,1,17,0,2,17,0,3,17,0,255,217]).toString('base64');
test('photo validation restricts upload types, dimensions and size',()=>{assert.equal(profilePhotoBytes(jpeg()).length,23);for(const image of ['<svg>script</svg>',Buffer.from('GIF89a').toString('base64'),jpeg(4000,4000),'A'.repeat(600000)])assert.throws(()=>profilePhotoBytes(image));});
test('only an approved linked account can upload and the object path always uses the authenticated user',async()=>{
 let storageCalls=0;await assert.rejects(()=>saveProfilePhoto({user:{id:'viewer'},db:async()=>[],send:async()=>{storageCalls++;},image:jpeg()}),/wait for approval/);assert.equal(storageCalls,0);
 const writes=[],calls=[];const db=async(p,m,b)=>{calls.push(p);if(m==='POST'){writes.push(b);return [];}return [{driver_key:'rlt:7'}];};
 const result=await saveProfilePhoto({user:{id:'verified-user'},base:'https://storage.test',service:'secret',db,send:async(url,options)=>{storageCalls++;assert.ok(url.endsWith('/verified-user/avatar.jpg'));assert.equal(options.headers['Content-Type'],'image/jpeg');return Response.json({Key:'saved'});},image:jpeg()});assert.equal(result.driverKey,'rlt:7');assert.equal(writes[0].user_id,'verified-user');assert.equal(writes[0].object_path,'verified-user/avatar.jpg');assert.match(calls[0],/user_id=eq.verified-user.*status=eq.approved/);
});
test('revoked links and unexpected photo paths never produce a viewing URL',async()=>{
 const params={base:'https://storage.test',service:'secret',driverKey:'rlt:7',send:async()=>{throw Error('Must not sign');}};
 assert.equal(await profilePhotoUrl({...params,db:async()=>[]}),null);
 let i=0;assert.equal(await profilePhotoUrl({...params,db:async()=>++i===1?[{user_id:'owner'}]:[{object_path:'another-user/avatar.jpg'}]}),null);
 i=0;const url=await profilePhotoUrl({...params,db:async()=>++i===1?[{user_id:'owner'}]:[{object_path:'owner/avatar.jpg'}],send:async()=>Response.json({signedURL:'/object/sign/f7r-driver-avatars/owner/avatar.jpg?token=valid'})});assert.equal(url,'https://storage.test/storage/v1/object/sign/f7r-driver-avatars/owner/avatar.jpg?token=valid');
});
test('RLT nationalities map to cross-platform country flags including home nations',()=>{
 for(const [name,code]of [['England','gb-eng'],['Scotland','gb-sct'],['Wales','gb-wls'],['Northern Ireland','GB'],['United States Of America','US'],['Romania','RO'],['India','IN'],['Poland','PL'],['European Union','EU']]){const flag=countryFlag(name);assert.equal(flag.code,code);assert.ok(flag.src.endsWith('.svg'));}
 assert.equal(countryFlag('Unknown'),null);assert.equal(countryFlag(null),null);
});