const card=document.getElementById('home-broadcast');
if(card){
 const status=card.querySelector('[data-broadcast-status]'),copy=card.querySelector('[data-broadcast-copy]'),frame=card.querySelector('[data-broadcast-frame]'),show=card.querySelector('[data-broadcast-show]');
 let player,live=false,started=false;
 const room=()=>{const css=getComputedStyle(card);return card.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)>=400;};
 const visibility=()=>{card.hidden=location.hash==='#flags';};
 visibility();addEventListener('hashchange',visibility);
 const state=kind=>{
  live=kind==='live';card.dataset.state=kind;
  status.textContent=live?'LIVE NOW':kind==='offline'?'OFFLINE':'WATCH ON TWITCH';
  copy.textContent=live?'F7R is on air. Watch the racing here.':kind==='offline'?'The broadcast has finished. Join us for the next race.':'Catch F7R race broadcasts on Twitch.';
  frame.hidden=kind!=='live'||!room();show.hidden=kind!=='offline'||!room();
 };
 const start=()=>{
  if(started||card.hidden||!room())return;
  started=true;frame.hidden=false;
  const script=document.createElement('script');script.src='https://player.twitch.tv/js/embed/v1.js';script.async=true;
  script.onerror=()=>state('unavailable');
  script.onload=()=>{try{
   player=new Twitch.Player('f7r-twitch-player',{channel:'f7racing',parent:[location.hostname],width:'100%',height:'100%',autoplay:false,muted:true});
   player.addEventListener(Twitch.Player.ONLINE,()=>state('live'));
   player.addEventListener(Twitch.Player.OFFLINE,()=>state('offline'));
   player.addEventListener(Twitch.Player.READY,()=>{const iframe=frame.querySelector('iframe');if(iframe)iframe.title='F7R live race broadcast on Twitch';});
  }catch{state('unavailable');}};
  document.head.append(script);
 };
 show.addEventListener('click',()=>{frame.hidden=!frame.hidden;show.textContent=frame.hidden?'Show player':'Hide player';});
 new ResizeObserver(()=>{if(card.clientWidth<400){frame.hidden=true;show.hidden=true;}else if(!started)start();else if(live)frame.hidden=false;}).observe(card);
 addEventListener('hashchange',start);
 start();
}
