const AuraPanel=(()=>{
function page(){
 if(state.clinicId!=='pearl-dental')return '';
 queueMicrotask(bind);
 return `<section class="panel aura" id="aura"><div class="a-top"><div><small>DEEPGRAM AURA-2 &nbsp; / &nbsp; THALIA</small><h2>Try a dental call</h2></div><div id="a-tone"><button aria-pressed="true">Warm</button><button aria-pressed="false">Curious</button></div></div>
 <p>Talk to Ava about a $75 consultation at Pearl Dental. Try a price objection, then ask for Tuesday afternoon.</p>
 <div class="a-controls"><button id="a-start" class="btn lime">Start demo call</button><button id="a-stop" class="btn" hidden>End call</button><span role="status" id="a-status">Ready · English (US)</span></div>
 <div id="a-chat" hidden><div id="a-log" role="log"></div>
 <form id="a-entry"><button type="button" id="a-mic" class="btn">Mic</button><input aria-label="Your reply" placeholder="Speak or type your reply" maxlength="240" required><button class="btn lime">Send</button></form>
 <div class="a-controls" id="a-suggest"></div></div>
 <p class="a-note">Fictional details only. Pre-generated Aura-2 replies, browser speech recognition. Your browser may send microphone audio to its speech service. Confirmed test visits stay in this browser. No phone call or charge.</p></section>`
}
function bind(){
 const root=document.getElementById('aura');if(!root)return;
 const q=id=>root.querySelector('#a-'+id),tones=q('tone').querySelectorAll('button'),input=q('entry').querySelector('input');
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 let tone='Warm',call,ctx,source,mic,busy=false,epoch=0;
 const audio=new Map();
 const status=s=>q('status').textContent=s;
 const halt=()=>{epoch++;if(source){source.onended=null;source.stop();source=null}if(mic){mic.onend=mic.onerror=mic.onresult=null;mic.abort();mic=null}};
 const add=(text,who)=>{const p=document.createElement('p');p.className=who;p.textContent=text;q('log').append(p);q('log').scrollTop=q('log').scrollHeight};
 function buttons(active){
  tones.forEach(b=>b.disabled=active);q('start').hidden=active;q('stop').hidden=!active;q('entry').hidden=!active;
  q('mic').disabled=!Speech;q('suggest').replaceChildren()
 }
 function choices(k){
  let list=({hello:["That's too expensive","I'm scared of needles","Tuesday afternoon"],budget:["What's included?","I need to think"],price:["I'm scared of needles","Tuesday afternoon"],fear:["Can someone call me first?","Tuesday afternoon"],ask:['Yes please','No'],offer:['Yes, book it','No thanks'],time:['Yes please','No thanks']})[k]||['Tuesday afternoon','How much?','No thanks'];
  q('suggest').replaceChildren(...list.map(t=>{let b=document.createElement('button');b.textContent=t;b.onclick=()=>turn(t);return b}))
 }
 function play(k){
  const id=++epoch;
  const b=audio.get(k);
  if(!b||ctx.state!=='running'){status('Audio paused · use text or restart');return}
  source=ctx.createBufferSource();source.buffer=b;source.connect(ctx.destination);
  source.onended=()=>{if(id===epoch){source=null;status(call?'Your turn · Mic or type':'Call ended')}};
  source.start();status('Ava speaking · '+tone)
 }
 function show(k,c){
  add(Aura.words(c.tone,k),'agent');
  if(k==='offer')add(c.slot.label+' ET · '+c.slot.provider_name+' · Taylor Demo','slot');
  if(c.closed){
   call=null;buttons(false);q('start').textContent='New demo call';
   if(c.saved){state.selectedDay=localDay(c.saved.start);add('Confirmed · '+c.slot.label+' ET · Taylor Demo','slot')}
   const b=document.createElement('button');b.textContent=c.saved?'View in Schedule':'View Calls & inbox';b.dataset.page=c.saved?'schedule':'calls';q('suggest').append(b)
  }else choices(k);
  play(k)
 }
 async function turn(text){
  if(!call||busy||!text.trim())return;
  const c=call;busy=true;halt();input.value='';add(text,'caller');
  try{
   const k=await Aura.respond(c,text,api);
   if(!root.isConnected)return;
   if(c.closed)state.data=await api('/clinics/'+c.clinic+'/dashboard');
   show(k,c)
  }catch(e){call=null;buttons(false);status('Check Schedule and Calls before retrying.');add(e.message,'slot')}
  finally{busy=false}
 }
 for(const b of tones)b.onclick=()=>{halt();tone=b.textContent;tones.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));status(tone==='Warm'?'Warm · supportive and reassuring':'Curious · asks what matters to you')};
 q('start').onclick=async()=>{
  if(busy||call)return;busy=true;halt();buttons(true);status('Preparing voice…');
  try{
   if(typeof Neural!=='undefined')Neural.stop();
   ctx??=new AudioContext();await ctx.resume();
   await Promise.all(Object.keys({...Aura.copy[tone],...Aura.common}).map(async k=>{
    const path=Aura.common[k]?k:tone+'-'+k;
    const r=await fetch('./aura/'+path+'.wav');if(!r.ok)throw Error('Audio unavailable');
    audio.set(k,await ctx.decodeAudioData(await r.arrayBuffer()))
   }));
   if(!root.isConnected)return;
   call=Aura.begin(tone,state.clinicId);q('chat').hidden=false;q('log').replaceChildren();show('hello',call);
  }catch(e){buttons(false);status('Voice unavailable. Please reload and try again.')}finally{busy=false}
 };
 q('entry').onsubmit=e=>{e.preventDefault();turn(input.value)};
 q('stop').onclick=()=>{if(!busy)turn('Goodbye')};
 q('mic').onclick=()=>{
  if(!call||busy||!Speech)return;
  halt();const r=mic=new Speech();r.lang='en-US';status('Listening…');
  r.onresult=e=>{if(mic===r)turn(e.results[0][0].transcript)};
  r.onerror=()=>{if(mic===r){mic=null;status('Mic unavailable · type your reply')}};
  r.onend=()=>{if(mic===r){mic=null;status('Your turn')}};
  try{r.start()}catch{status('Use the text box instead')}
 };
 const obs=new MutationObserver(()=>{if(!root.isConnected){obs.disconnect();halt();ctx?.close()}});obs.observe(document.getElementById('app'),{childList:true});
}
return {page}
})();
