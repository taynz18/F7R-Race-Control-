export async function initAccountTools(client,config){
 if(document.getElementById('f7r-account-tools'))return;
 const host=document.querySelector('#race-surface>header')||document.querySelector('.topbar nav');if(!host)return;
 const wrap=document.createElement('div');wrap.id='f7r-account-tools';wrap.className='account-tools';
 const symbols={info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',admin:'<path d="M12 2 3 6v6c0 6 9 10 9 10s9-4 9-10V6z"/><path d="M9 12h6m-3-3v6"/>'};
 const icon=(name,label,tag='button')=>{const el=document.createElement(tag);el.className='account-icon';el.title=label;el.setAttribute('aria-label',label);if(tag==='button')el.type='button';el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[name]+'</svg>';return el;};
 const info=icon('info','Install Race Control and phone notifications'),profile=icon('profile','My driver profile','a'),admin=icon('admin','Owner notification panel');profile.href='careers.html#me';admin.hidden=true;wrap.append(info,profile,admin);host.append(wrap);
 const dialog=document.createElement('dialog');dialog.className='account-dialog';dialog.setAttribute('aria-labelledby','phone-guide-title');
 dialog.innerHTML='<div class="account-dialog-heading"><h2 id="phone-guide-title">Race Control on your phone</h2><button type="button" data-close aria-label="Close phone guide">×</button></div><p class="account-lead">Keep the pitwall one tap away.</p><h3>iPhone · Add to Home Screen</h3><ol><li>Open <strong>Race Control in Safari</strong>. If you opened it inside Discord or another app, open it in Safari first.</li><li>Tap <strong>Share</strong> (the square with an upward arrow). On some versions, open the page menu first.</li><li>Choose <strong>Add to Home Screen</strong>, leave <strong>Open as Web App</strong> on if shown, then tap <strong>Add</strong>.</li><li>Open the <strong>F7R</strong> icon from your Home Screen and sign in.</li><li>Return to this ⓘ button, tap <strong>Enable phone notifications</strong>, then <strong>Allow</strong>.</li></ol><p class="account-note">iPhone notifications require iOS 16.4 or later and the Home Screen app.</p><details><summary>Android or computer</summary><p>On Android, use Chrome’s menu → <strong>Add to Home screen</strong> or <strong>Install app</strong>. On a computer, use your browser’s install icon if available. You can also enable supported browser notifications here.</p></details><h3>Phone notifications</h3><p>Opt in to F7R announcements sent by the league owner. Settings apply to this device. You can turn them off at any time.</p><p data-phone-state role="status" aria-live="polite">Checking this device…</p><div class="account-button-row"><button type="button" data-enable>Enable phone notifications</button><button type="button" data-test hidden>Send me a test notification</button><button type="button" data-disable hidden>Turn off on this device</button></div><p class="account-note">Link your driver profile before enabling alerts. Your browser or phone may delay delivery depending on its settings.</p>';
 document.body.append(dialog);
 const owner=document.createElement('dialog');owner.className='account-dialog';owner.setAttribute('aria-labelledby','owner-alert-title');
 owner.innerHTML='<div class="account-dialog-heading"><h2 id="owner-alert-title">Owner · Driver notifications</h2><button type="button" data-close aria-label="Close notification panel">×</button></div><p>Send an announcement to linked drivers who have enabled notifications on their devices.</p><p data-audience role="status">Loading recipients…</p><form data-announcement><label>Title<input name="title" maxlength="80" required placeholder="F7R announcement"></label><label>Your message<textarea name="body" maxlength="500" rows="5" required placeholder="For example: Please check in for Sunday’s race."></textarea></label><p class="account-note">Up to 500 characters. Only you can send these announcements.</p><button type="submit">Preview notification</button></form><section data-preview hidden><h3>Ready to send</h3><strong data-preview-title></strong><p data-preview-body></p><div class="account-button-row"><button type="button" data-send>Send to opted-in drivers</button><button type="button" data-edit>Edit message</button></div></section><p data-send-state role="status" aria-live="polite"></p><div data-recent></div>';
 document.body.append(owner);
 for(const d of [dialog,owner]){d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});}
 const $=s=>dialog.querySelector(s),o=s=>owner.querySelector(s);let generation=0,current=null,registration=null,local=null,data=null,draft=null,busy=false;
 const api=async(action,values={})=>{const session=(await client.auth.getSession()).data.session;if(!session)throw Error('Sign in to Race Control first.');const response=await fetch(config.supabase_url+'/functions/v1/f7r-push',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:config.supabase_publishable_key,'Content-Type':'application/json'},body:JSON.stringify({action,...values})});const result=await response.json();if(!response.ok||result.error)throw Error(result.error||'Notifications are temporarily unavailable.');return result;};
 const supports=()=>('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window);
 const iphone=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const state=text=>{$('[data-phone-state]').textContent=text;};
 const refresh=async()=>{
  const g=++generation;current=(await client.auth.getSession()).data.session?.user;data=null;admin.hidden=true;profile.href='careers.html#me';
  $('[data-enable]').hidden=false;$('[data-enable]').disabled=true;$('[data-test]').hidden=true;$('[data-disable]').hidden=true;
  if(supports()){registration=await navigator.serviceWorker.register(new URL('../push-sw.js',import.meta.url),{scope:new URL('../',import.meta.url).pathname});await navigator.serviceWorker.ready;local=await registration.pushManager.getSubscription();}
  if(!current){if(local){await local.unsubscribe();local=null;}state('Sign in to enable notifications and open your linked driver profile.');return;}
  try{const result=await api('status',{endpoint:local?.endpoint});if(g!==generation)return;data=result;admin.hidden=!result.isOwner;if(result.driverKey)profile.href='careers.html#driver='+encodeURIComponent(result.driverKey);
   if(!supports()){state('Phone notifications are not supported in this browser. On iPhone, use the Home Screen app.');return;}
   if(iphone()&&!standalone()){state('Add Race Control to your Home Screen, open its icon and return here to enable notifications.');return;}
   if(Notification.permission==='denied'){state('Notifications are blocked. Allow them in your phone or browser settings, then reopen this panel.');return;}
   if(local&&result.subscribed){state('Notifications are enabled on this device.');$('[data-enable]').hidden=true;$('[data-test]').hidden=false;$('[data-disable]').hidden=false;}
   else{state(result.driverKey?'Not enabled on this device.':'Link your driver profile first using the player icon.');$('[data-enable]').disabled=!result.driverKey;}
  }catch(error){state(error.message);}
 };
 info.onclick=()=>{dialog.showModal();refresh().catch(e=>state(e.message));};
 const run=async(button,work)=>{button.disabled=true;try{await work();}catch(error){state(error.message);}finally{button.disabled=false;}};
 $('[data-enable]').onclick=()=>run($('[data-enable]'),async()=>{
  if(!data?.driverKey)throw Error('Link your driver profile first.');
  const permission=await Notification.requestPermission();if(permission!=='granted'){state('Notifications were not enabled. You can choose again in browser settings.');return;}
  const key=data.publicKey.replaceAll('-','+').replaceAll('_','/');const bytes=Uint8Array.from(atob(key+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
  local=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  try{await api('subscribe',{subscription:local.toJSON()});}catch(error){await local.unsubscribe();throw error;}
  await refresh();
 });
 $('[data-disable]').onclick=()=>run($('[data-disable]'),async()=>{if(local){await api('unsubscribe',{endpoint:local.endpoint});await local.unsubscribe();local=null;}await refresh();});
 $('[data-test]').onclick=()=>run($('[data-test]'),async()=>{if(!local)throw Error('Enable notifications first.');await api('test',{endpoint:local.endpoint});state('Test accepted by the push service. Check this device’s notifications.');});
 const sendState=text=>o('[data-send-state]').textContent=text;
 const progress=r=>r.accepted+' accepted by push services · '+r.failed+' unsuccessful · '+r.pending+' remaining';
 const dispatch=async id=>{
  if(busy)return;busy=true;o('[data-send]').disabled=true;try{
   for(let i=0;i<100;i++){const result=await api('dispatch',{id});sendState(progress(result));if(!result.pending){await loadAdmin();return;}await new Promise(resolve=>setTimeout(resolve,500));}
   sendState('Sending is paused. Use Continue sending below to finish this announcement.');
  }catch(error){sendState(error.message+' Reopen this panel to continue the existing announcement.');}
  finally{busy=false;o('[data-send]').disabled=false;}
 };
 const loadAdmin=async()=>{const result=await api('admin');o('[data-audience]').textContent=result.drivers+' opted-in drivers · '+result.devices+' devices';o('[data-recent]').replaceChildren();
  for(const message of result.messages){const row=document.createElement('div');row.className='account-recent';const title=document.createElement('strong');title.textContent=message.title;const note=document.createElement('p');note.textContent=progress(message);row.append(title,note);if(message.pending){const resume=document.createElement('button');resume.type='button';resume.textContent='Continue sending';resume.onclick=()=>dispatch(message.id);row.append(resume);}o('[data-recent]').append(row);}
 };
 admin.onclick=()=>{owner.showModal();loadAdmin().catch(error=>sendState(error.message));};
 o('[data-announcement]').onsubmit=e=>{e.preventDefault();const form=o('[data-announcement]');draft={id:crypto.randomUUID(),title:form.elements.title.value.trim(),body:form.elements.body.value.trim()};if(!draft.title||!draft.body)return;o('[data-preview-title]').textContent=draft.title;o('[data-preview-body]').textContent=draft.body;o('[data-preview]').hidden=false;form.hidden=true;sendState('Review your message before sending.');};
 o('[data-edit]').onclick=()=>{o('[data-preview]').hidden=true;o('[data-announcement]').hidden=false;draft=null;};
 o('[data-send]').onclick=async()=>{if(!draft||busy)return;o('[data-send]').disabled=true;try{const result=await api('send',draft);const id=draft.id;draft=null;o('[data-preview]').hidden=true;o('[data-announcement]').hidden=false;o('[data-announcement]').reset();sendState(progress(result));await dispatch(id);}catch(error){sendState(error.message);}finally{o('[data-send]').disabled=false;}};
 client.auth.onAuthStateChange(()=>{setTimeout(()=>refresh().catch(e=>state(e.message)),0);});
 refresh().catch(e=>state(e.message));
}
