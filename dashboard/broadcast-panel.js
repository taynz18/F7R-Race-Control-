/* Public read-only OBS-layout preview and admin command producer.
   Database RLS is the authorization boundary; hiding controls is presentation only. */
(() => {
 const $=id=>document.getElementById(id);
 const labels=BROADCAST_LABELS;
 const flags={CLEAR:"#a0aabd",YELLOW:"#f8cc60","SAFETY CAR":"#f8cc60",FCY:"#f8cc60","PREPARE TO RACE":"#f8cc60",RED:"#ff697c",GREEN:"#65e1a4",BLUE:"#75afff",WHITE:"#fff",BLACK:"#a7aebd",CHEQUERED:"#dce1e7"};
 let client,tracks,program=null,frame=null,admin=false,busy=false,sending=false,pending=null,seen=null,layoutDirty=false;
 const canvas=$("program-canvas"),stage=$("stage"),graphics=$("graphics");
 function fit(){const scale=stage.clientWidth/1920;canvas.style.transform="scale("+scale+")"}
 new ResizeObserver(fit).observe(stage);fit();
 const fresh=r=>r?.engine_id&&Number.isFinite(Date.parse(r.updated_at))&&Date.now()-Date.parse(r.updated_at)<12000&&Date.now()-Date.parse(r.updated_at)>-30000;
 const msg=t=>{$("command-feedback").textContent=t};
 // Validate every field that can reach the shared HTML renderer. No arbitrary
 // cloud markup, custom logo URLs, style strings or remote code are accepted.
 function enableControls(){
   const enabled=admin&&!!frame&&fresh(program)&&!pending&&!sending;
   document.querySelectorAll("[data-remote]").forEach(el=>el.disabled=!enabled);
 }
 function resetPreview(message){
   frame=null;seen=null;canvas.replaceChildren();$("offline-message").hidden=false;
   $("offline-message").querySelector("strong").textContent=message;
   $("connection").dataset.state="offline";$("connection").textContent="OFFLINE";
   $("program-meta").textContent="Waiting for the broadcast engine";
   enableControls();
 }
 function options(el,items,value){
   const key=JSON.stringify(items);
   if(el.dataset.options!==key){el.replaceChildren(...items.map(([id,name])=>{const o=document.createElement("option");o.value=id;o.textContent=name;return o}));el.dataset.options=key;}
   if(document.activeElement!==el)el.value=String(value);
 }
 function layoutFields(force=false){
   if(!frame||layoutDirty&&!force)return;
   const pos=frame.profile.positions[$("layout-graphic").value];if(!pos)return;
   for(const [id,value] of [["position-x",pos[0]],["position-y",pos[1]],["position-scale",pos[2]]]){
     if(document.activeElement!==$(id)||force)$(id).value=value;
   }
 }
 function renderControls(s){
   const p=s.profile;
   if(document.activeElement!==$("game"))$("game").value=s.game;
   const drivers=s.drivers.map(d=>[d.id,"P"+d.pos+" · "+d.name+(s.game==="LMU"?" / "+d.class:"")]);
   options($("selected"),drivers,p.selected);options($("opponent"),drivers,p.opponent);
   options($("track"),s.trackOptions,p.track);options($("layout-graphic"),Object.entries(labels),$("layout-graphic").value||"tower");
   if(document.activeElement!==$("event"))$("event").value=p.event;
   $("pause").textContent=s.paused?"Resume demo":"Pause demo";
   for(const button of graphics.children){
     const on=p.visible.includes(button.dataset.graphic);button.setAttribute("aria-pressed",String(on));button.lastElementChild.textContent=on?"ON":"OFF";
   }
   layoutFields();
 }
 function setProgram(row){
   const previous=program;program=row;
   if(!fresh(row)){if(pending){pending=null;msg("Studio disconnected; the command may not have been applied.")}resetPreview("Broadcast engine offline");return}
   if(previous?.engine_id!==row.engine_id){seen=null;layoutDirty=false;if(pending){pending=null;msg("A different engine connected. Verify the preview before issuing another command.")}}
   const s=validateBroadcastProgram(row.payload,tracks);
   if(!s){resetPreview("Studio data unavailable");return}
   frame=s;$("offline-message").hidden=true;
   $("connection").dataset.state="online";$("connection").textContent="DEMO ENGINE CONNECTED";
   $("program-meta").textContent=(s.game==="F1"?"Formula 1":"Le Mans Ultimate")+" · "+s.profile.event+" · "+s.profile.visible.length+" active graphics";
   if(seen!==row.updated_at){renderGraphics(canvas,s);seen=row.updated_at}
   if(pending){
     if(Number(row.last_command_id)>=pending.id){
       msg(Number(row.last_command_id)===pending.id&&row.last_command_status==="applied"?"Command applied on the streaming computer.":"Command processed; check the actual preview. It may have been rejected or expired.");
       pending=null;layoutDirty=false;
     }else if(Date.now()-pending.at>12000){msg("No acknowledgement received. Check the preview before retrying.");pending=null}
   }
   if(admin)renderControls(s);
   enableControls();
 }
 async function poll(){
   if(busy||!client)return;busy=true;
   try{
     const [a,b]=await Promise.all([client.from("f7r_broadcast_program").select("id,engine_id,updated_at,payload,last_command_id,last_command_status").eq("id",1).maybeSingle(),
       client.from("flag_state").select("*").eq("id",1).maybeSingle()]);
     if(a.error){resetPreview("Broadcast setup is not installed or feed unavailable");}else setProgram(a.data);
     if(!b.error&&b.data){const f=b.data;$("flag-name").textContent=f.flag==="CLEAR"?"No active flag":(Object.hasOwn(flags,f.flag)?f.flag:"Signal unknown");$("flag-message").textContent=f.custom_message||"";$("flag").style.setProperty("--flag",flags[f.flag]||"#a7aebd")}
     else{$("flag-name").textContent="Flag feed unavailable";$("flag-message").textContent="Use the existing Race Flags page to check."; $("flag").style.setProperty("--flag","#a7aebd")}
   }catch{resetPreview("Broadcast feed unavailable")}
   finally{busy=false}
 }
 async function checkAdmin(){
   let permitted=false;
   try{const {data}=await client.auth.getUser();if(data?.user){
     const result=await client.from("flag_admins").select("user_id").eq("user_id",data.user.id).maybeSingle();
     permitted=!result.error&&!!result.data;
   }}catch{}
   admin=permitted;
   $("admin-controls").hidden=!admin;$("viewer-note").hidden=admin;
   $("access").textContent=admin?"Approved Race Control admin":"Public · view only";
   if(admin&&frame)renderControls(frame);enableControls();
 }
 async function command(payload){
   if(!admin||!frame||!fresh(program)||pending||sending)return;
   sending=true;enableControls();msg("Sending command…");
   try{
     const engine=program.engine_id;
     if(payload.op!=="game")payload.expected_game=frame.game;
     const {data,error}=await client.from("f7r_broadcast_commands").insert({engine_id:engine,payload}).select("id").single();
     if(error||!data)throw Error("rejected");
     if(program?.engine_id!==engine){msg("Engine changed while sending. Check the preview.");return}
     pending={id:Number(data.id),at:Date.now()};msg("Sent. Waiting for the streaming computer…");
   }catch{msg("Command was not accepted. Check your admin login and studio connection.")}
   finally{sending=false;enableControls()}
 }
 for(const [g,label] of Object.entries(labels)){
   const b=document.createElement("button");b.type="button";b.dataset.remote="";b.dataset.graphic=g;
   b.append(document.createTextNode(label),document.createElement("span"));b.lastElementChild.textContent="OFF";
   b.addEventListener("click",()=>command({op:"visibility",graphic:g,visible:!frame.profile.visible.includes(g)}));
   graphics.append(b);
 }
 $("game").onchange=()=>command({op:"game",game:$("game").value});
 for(const key of ["selected","opponent","track","event"])$(key).onchange=()=>command({op:"set",key,value:["selected","opponent"].includes(key)?Number($(key).value):$(key).value});
 for(const a of ["next","previous","hide"])$(a).onclick=()=>command({op:"action",action:a});
 $("pause").onclick=()=>command({op:"paused",paused:!frame.paused});
 $("layout-graphic").onchange=()=>{layoutDirty=false;layoutFields(true)};
 for(const id of ["position-x","position-y","position-scale"])$(id).oninput=()=>{layoutDirty=true};
 $("apply-position").onclick=()=>{
   const fields=["position-x","position-y","position-scale"].map(id=>$(id));
   if(fields.some(x=>x.value.trim()===""||!x.checkValidity())){msg("Enter an X/Y within the canvas and a scale from .25 to 2.5.");return}
   command({op:"position",graphic:$("layout-graphic").value,position:fields.map(x=>Number(x.value))});
 };
 async function boot(){
   try{
     const [configResponse,trackResponse]=await Promise.all([fetch("../config.json",{cache:"no-store"}),fetch("./broadcast-circuits.json")]);
     if(!configResponse.ok||!trackResponse.ok)throw Error("Load failed");
     const config=await configResponse.json();tracks=await trackResponse.json();
     if(!window.supabase||!config.supabase_url||!config.supabase_publishable_key)throw Error("Missing connection");
     client=window.supabase.createClient(config.supabase_url,config.supabase_publishable_key,{auth:window.F7RAuth?.options()||{persistSession:true}});
     // Do not execute auth/network work inside the auth callback lock.
     client.auth.onAuthStateChange(()=>setTimeout(checkAdmin,0));
     await poll();checkAdmin();setInterval(poll,1500);setInterval(checkAdmin,15000);
   }catch{resetPreview("Unable to connect to Race Control")}
 }
 enableControls();boot();
})();
