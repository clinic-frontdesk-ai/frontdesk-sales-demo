const AuraPanel=(()=>{
function page(){
 if(state.clinicId!=='pearl-dental')return '';
 queueMicrotask(bind);
 return `<section class="panel aura" id="aura"><div class="a-top"><div><small>SOLAR MINI &nbsp; / &nbsp; FREE CLOUD AI</small><h2>Talk to Ava</h2></div><div id="a-tone"><button aria-pressed="true">Warm</button><button aria-pressed="false">Curious</button></div></div>
 <p>Ava is an AI assistant. Ask about a $75 consultation at Pearl Dental. Try your own objection, then ask about Tuesday afternoon.</p>
 <div class="a-controls"><button id="a-start" class="btn lime">Start demo call</button><button id="a-stop" class="btn" hidden>End call</button><span role="status" id="a-status">Ready · English (US)</span></div>
 <div id="a-chat" hidden><div id="a-log" role="log"></div>
 <form id="a-entry"><button type="button" id="a-mic" class="btn">Mic</button><input aria-label="Your reply" placeholder="Speak or type your reply" maxlength="240" required><button class="btn lime">Send</button></form>
 <div class="a-controls" id="a-suggest"></div></div>
 <p class="a-note">Fictional details only. Your messages and recent conversation go to Kilo AI for live replies. Your browser reads the replies aloud. Your browser may send microphone audio to its speech service. Confirmed test visits stay in this browser. No phone call or charge.</p></section>`
}
function bind(){
 const root=document.getElementById('aura');if(!root)return;
 const q=id=>root.querySelector('#a-'+id),tones=q('tone').querySelectorAll('button'),input=q('entry').querySelector('input');
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 let request=null;let tone='Warm',call,mic,busy=false,epoch=0;

 const status=s=>q('status').textContent=s;
 const halt=()=>{request?.abort();request=null;window.speechSynthesis?.cancel();epoch++;if(mic){mic.onend=mic.onerror=mic.onresult=null;mic.abort();mic=null}};
 const add=(text,who)=>{const p=document.createElement('p');p.className=who;p.textContent=text;q('log').append(p);q('log').scrollTop=q('log').scrollHeight};
 function buttons(active){
  tones.forEach(b=>b.disabled=active);q('start').hidden=active;q('stop').hidden=!active;q('entry').hidden=!active;
  q('mic').disabled=!Speech;q('suggest').replaceChildren()
 }
 function choices(k){
  let list=({chat:["That's too expensive","I'm scared of needles","Tuesday afternoon"],budget:["What's included?","I need to think"],price:["I'm scared of needles","Tuesday afternoon"],fear:["Can someone call me first?","Tuesday afternoon"],ask:['Yes please','No'],offer:['Yes, book it','No thanks'],time:['Yes please','No thanks']})[k]||['Tuesday afternoon','How much?','No thanks'];
  q('suggest').replaceChildren(...list.map(t=>{let b=document.createElement('button');b.textContent=t;b.onclick=()=>turn(t);return b}))
 }
 function speak(text,id){
  if(id!==epoch||!root.isConnected)return;
  if(!window.speechSynthesis){status('Text only · voice unavailable');return}
  const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=tone==='Warm'?.96:1.02;
  const voices=speechSynthesis.getVoices().filter(v=>v.lang==='en-US');
  const chosen=voices.find(v=>/Samantha|Ava|Natural|Google US English/i.test(v.name))||voices[0];
  if(chosen)u.voice=chosen;
  u.onstart=()=>{if(id===epoch)status('Speaking · '+tone)};
  u.onend=()=>{if(id===epoch&&!speechSynthesis.pending)status(call?'Your turn':'Call ended')};
  u.onerror=()=>{if(id===epoch)status('Text only · voice unavailable')};
  speechSynthesis.speak(u)
 }
 function show(k,c){
  if(k==='offer')add(c.slot.label+' ET · '+c.slot.provider_name+' · Taylor Demo','slot');
  if(c.closed){
   call=null;buttons(false);q('start').textContent='New demo call';
   if(c.saved){state.selectedDay=localDay(c.saved.start);add('Confirmed · '+c.slot.label+' ET · Taylor Demo','slot')}
   const b=document.createElement('button');b.textContent=c.saved?'View in Schedule':'View Calls & inbox';b.dataset.page=c.saved?'schedule':'calls';q('suggest').append(b)
  }else choices(k);

 }
 async function turn(text){
  if(!call||busy)return;
  const c=call;busy=true;halt();const id=epoch;
  if(text){input.value='';add(text,'caller')}
  request=new AbortController();
  const current=request;const timer=setTimeout(()=>current.abort(),18000);
  q('suggest').replaceChildren();input.disabled=true;q('entry').querySelectorAll('button').forEach(b=>b.disabled=true);
  status('Thinking…');
  try{
   const {key}=await Dialog.respond(c,text,api,request.signal,s=>{
    if(id!==epoch||!root.isConnected)return;
    add(s,'agent');speak(s,id)
   });
   if(id!==epoch||!root.isConnected)return;
   if(c.closed)state.data=await api('/clinics/'+c.clinic+'/dashboard');
   show(key,c)
  }catch(e){
   if(!root.isConnected||id!==epoch)return;
   halt();c.slot=null;c.last='chat';
   status('Reply unavailable');
   add(c.saved?'CRM saved the appointment. Check Schedule.':(e.name==='AbortError'?'Cloud timeout.':e.message),'slot');
   if(c.closed||!text){call=null;buttons(false);if(c.closed)state.data=await api('/clinics/'+c.clinic+'/dashboard')}
  }finally{
   clearTimeout(timer);busy=false;input.disabled=false;q('entry').querySelectorAll('button').forEach(b=>b.disabled=false);q('mic').disabled=!Speech;
   if(call&&root.isConnected)input.focus()
  }
 }
 for(const b of tones)b.onclick=()=>{halt();tone=b.textContent;tones.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));status(tone==='Warm'?'Warm · supportive and reassuring':'Curious · asks what matters to you')};
 q('start').onclick=async()=>{
  if(busy||call)return;
  if(typeof Neural!=='undefined')Neural.stop();
  buttons(true);call=Dialog.begin(tone,state.clinicId);q('chat').hidden=false;q('log').replaceChildren();
  await turn('')
 };
 q('entry').onsubmit=e=>{e.preventDefault();if(input.value.trim())turn(input.value.trim())};
 q('stop').onclick=async()=>{
  const c=call;if(!c)return;
  halt();call=null;buttons(false);status('Call ended');
  try{if(!c.closed)await Aura.respond(c,'Goodbye',api);state.data=await api('/clinics/'+c.clinic+'/dashboard')}catch{status('Check Calls & inbox for status')}
 };
 q('mic').onclick=()=>{
  if(!call||busy||!Speech)return;
  halt();const r=mic=new Speech();r.lang='en-US';status('Listening…');
  r.onresult=e=>{if(mic===r)turn(e.results[0][0].transcript)};
  r.onerror=()=>{if(mic===r){mic=null;status('Mic unavailable · type your reply')}};
  r.onend=()=>{if(mic===r){mic=null;status('Your turn')}};
  try{r.start()}catch{status('Use the text box instead')}
 };
 const obs=new MutationObserver(()=>{if(!root.isConnected){obs.disconnect();halt();}});obs.observe(document.getElementById('app'),{childList:true});
}
return {page}
})();
