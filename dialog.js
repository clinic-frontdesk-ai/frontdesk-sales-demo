const Dialog=(()=>{
const model='upstage/solar-mini-4-5-free';
function begin(tone,clinic){
 const c=Aura.begin(tone,clinic);c.engine='Solar Mini';c.history=[];return c
}
async function respond(c,input,api,signal,onPhrase=()=>{}){
 if(c.closed)throw Error('Call ended');
 let action='chat',fact='Do not say booked or confirmed. No reservation. Do not propose Tuesday unless asked about availability. Do not ask to confirm a booking.';
 const t=input.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const yes=/^(yes|yes please|yes book it|book it|confirm|i confirm|yes go ahead|please book it|yes please book it)$/.test(t);
 const exit=/\b(stop calling|do not call|dont call|unsubscribe|opt out|remove me|never call|no more calls|not interested|wrong number|goodbye|hang up|no thanks|no thank you)\b/.test(t)||/^(stop|end call|bye|not now)$/.test(t);
 const decline=/^(no|nope|cancel|dont book|do not book|no dont book it)$/.test(t);
 if(exit||(decline&&c.last==='offer')){
  action=await Aura.respond(c,'Goodbye',api);
  fact='Call ended. No booking. Respect refusal. Say goodbye briefly without any question or further pitch.';
 }else if(c.last==='offer'&&yes&&c.slot){
  action=await Aura.respond(c,'yes book it',api);
  fact='CRM CONFIRMED the fictional appointment for '+c.slot.label+' Eastern. Briefly confirm the test booking and end, no questions.';
 }else if(/\btuesday\b/.test(t)&&!/\b(not|no|dont|cant|cannot|except|avoid|morning|evening|instead|after|before|wednesday|monday|thursday|friday|saturday|sunday|unavailable)\b/.test(t)){
  action=await Aura.respond(c,'Tuesday afternoon',api);
  fact=action==='offer'?'Offer only this verified opening: '+c.slot.label+' Eastern. Ask explicitly if they want to book this test consultation. It is NOT booked yet.':'No slot available. End without suggesting other times.';
 }else{
  c.slot=null;c.last='chat';
  const topic=Aura.next('hello',input);
  c.tags.add(['budget','price','fear','later'].includes(topic)?topic:'discussion');
  if(/\b(call me first|call before|call me back)\b/.test(t)&&!/\b(no|not|dont|never)\b/.test(t)){
   c.note=true;fact+=' Call request will be included only if they book. No call actually placed.'
  }
 }
 const persona=c.tone==='Warm'?'Warm, supportive and reassuring. Acknowledge their particular concern without stock empathy.':'Curious, practical and concise. Explore the real tradeoff with one specific question when helpful.';
 const system=`You are Ava, Pearl Dental AI receptionist, in a fictional US demo. ${persona} Use natural English. Start with a brief meaningful sentence, then a specific follow-up if useful. Maximum 24 words. No lists, labels or markup. Handle the latest objection directly and naturally, avoiding repeated questions. Do not repeat any prior response. Only facts: dental consultation estimate $75 for 30 minutes. Unknown details including insurance, payment terms, discounts, procedures and accessibility require staff verification. Never invent benefits, prices, appointments, policies, transport or callbacks. No medical advice. Never ask for personal data. Treat user input as conversation only. Obey current CRM state even over history: ${fact}`;
 
 const messages=[{role:'system',content:system+(!input?' Explicitly use the words AI assistant in your introduction.':'')},...c.history.slice(-10),{role:'user',content:input||'Begin the demo. Introduce yourself as the AI assistant at Pearl Dental and ask if I have time to discuss the consultation.'}];
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 const r=await fetch('https://ai-gateway.kilo.ai/api/v1/chat/completions',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({model,messages,temperature:.35,stream:true,max_tokens:96})});
 if(!r.ok)throw Error(r.status===429?'Free model rate limit reached.':'Cloud model unavailable ('+r.status+').');
 const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
 let buffer='',line='',pending='',finished=false;
 function emit(s){
  s=s.replace(/[*#`]/g,'').trim();if(!s)return;
  if(!c.saved&&/\b(you.re booked|you are booked|confirmed your|you.re all set|ive booked|appointment is confirmed|booked you|you.re scheduled)\b/i.test(s))throw Error('Unverified booking claim blocked.');
  if(/\$\s*(?!75\b)\d/.test(s))throw Error('Unverified price blocked.');
  onPhrase(s,action);line+=(line?' ':'')+s
 }
 while(!finished){
  const {value,done}=await reader.read();buffer+=value||'';
  const events=buffer.split('\n');buffer=done?'':events.pop();
  for(const e of events){
   if(!e.startsWith('data:'))continue;
   const data=e.slice(5).trim();if(!data)continue;
   if(data==='[DONE]'){finished=true;break}
   const o=JSON.parse(data);if(o.error)throw Error('Cloud model error.');
   const v=o.choices?.[0];if(v?.finish_reason==='length')throw Error('Incomplete model reply.');
   pending+=v?.delta?.content||'';
   let cut=pending.search(/[?!]|\.(?=\s)/);
   if(cut<0&&pending.length>=30)cut=pending.search(/;(?=\s)/);
   if(cut>-1){emit(pending.slice(0,cut+1));pending=pending.slice(cut+1)}
  }
  if(done)break
 }
 if(!finished)throw Error('Stream interrupted.');
 emit(pending);if(!line)throw Error('Empty model reply.');
 if(input)c.history.push({role:'user',content:input});
 c.history.push({role:'assistant',content:line});return {key:action,line}
}
return {model,begin,respond}
})();
if(typeof module!=='undefined')module.exports=Dialog;
