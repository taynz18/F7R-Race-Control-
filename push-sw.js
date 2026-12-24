self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let message={};try{message=event.data?.json()||{};}catch{}
 const title=typeof message.title==='string'?message.title.slice(0,80):'F7R Race Control';
 const body=typeof message.body==='string'?message.body.slice(0,500):'You have a new F7R announcement.';
 event.waitUntil(self.registration.showNotification(title,{body,icon:new URL('assets/f7r-home-192.png',self.registration.scope).href,badge:new URL('assets/f7r-favicon.png',self.registration.scope).href,tag:'f7r-'+String(message.id||'announcement').slice(0,50),data:{url:self.registration.scope}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{const url=self.registration.scope;const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows)if(client.url.startsWith(url)&&'focus' in client){await client.focus();return;}await self.clients.openWindow(url);})());
});
