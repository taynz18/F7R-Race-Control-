export function validSubscription(value){
 if(!value||typeof value.endpoint!=='string'||value.endpoint.length>2048)throw Error('Invalid notification subscription.');
 const url=new URL(value.endpoint),host=url.hostname;
 const allowed=host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host==='web.push.apple.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com');
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||!allowed)throw Error('Unsupported notification service.');
 const decode=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))return 0;try{return atob(s.replaceAll('-','+').replaceAll('_','/')).length;}catch{return 0;}};
 if(decode(value.keys?.p256dh)!==65||decode(value.keys?.auth)!==16)throw Error('Invalid notification keys.');
 return {endpoint:value.endpoint,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}
export function announcement(input){
 const title=typeof input.title==='string'?input.title.trim():'',body=typeof input.body==='string'?input.body.trim():'';
 if(!title||title.length>80||!body||body.length>500)throw Error('Use a title up to 80 characters and a message up to 500 characters.');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.id||''))throw Error('Invalid message reference.');
 return {title,body,id:input.id};
}
export function notificationPayload(message){return JSON.stringify({title:message.title,body:message.body,id:message.id,url:'/'});}
