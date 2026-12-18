'use strict';
let receive;
const engine={
  async postMessage({messages,id,cancel}){
    this.controller?.abort();
    if(cancel)return;
    const controller=this.controller=new AbortController();
    try{
      const response=await fetch('https://ai-gateway.kilo.ai/api/v1/chat/completions',{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({model:'upstage/solar-mini-4-5-free',messages,stream:true,max_tokens:64,temperature:0.3})
      });
      if(!response.ok)throw Error(response.status===429?'Cloud limit reached':'Cloud unavailable');
      let buffer='';
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      while(true){
        const {done,value}=await reader.read();
        if(controller.signal.aborted)return;
        buffer+=value||'';
        const lines=buffer.split('\n');buffer=done?'':lines.pop();
        for(const line of lines){
          if(!line.startsWith('data:'))continue;
          const data=line.slice(5).trim();
          if(data==='[DONE]'){receive?.({id,end:true});return;}
          if(data){
            const event=JSON.parse(data);
            if(event.error)throw Error('Cloud error');
            const chunk=event.choices?.[0]?.delta?.content;
            if(chunk)receive?.({id,chunk,model:event.model});
          }
        }
        if(done)break;
      }
      receive?.({id,end:true});
    }catch(e){
      if(!controller.signal.aborted)receive?.({id,error:e.message});
    }
  }
};
function salesPage(){
  queueMicrotask(connectSales);
  return heading('Practice a sales call','Answer as Taylor Demo. Use fictional details only. No phone number is dialed.','')+
    `<div class="two-col"><section class="panel"><div class="panel-head"><h2>Ava · Dental follow-up</h2><span id="phase" role="status">Ready</span></div>
    <div class="panel-body" id="sales">
      <div id="talk" role="log"></div>
      <div class="sales-buttons"><button id="answer" class="btn primary">Answer demo call</button>
      <button id="mic" class="btn">Enable mic</button>
      <button id="interrupt" class="btn">Interrupt</button><button id="hang" class="btn ghost">End call</button></div>
      <label class="field">Your reply<input disabled id="utterance" maxlength="360" placeholder="I had a bad experience last time"></label>
      <button id="submitLine" class="btn primary" disabled>Send</button>
      <p class="small muted" id="latency"></p>
    </div></section>
    <section class="panel"><div class="panel-head"><h2>Conversation mode</h2></div><div class="panel-body">
      <p class="small muted">Recent dialogue goes to Kilo and Upstage. Browser voice recognition may use an external service. Use fictional details only.</p>
      <strong>Solar Mini · Cloud only</strong>
      <p id="mode" role="status">Ready for a demo</p>
      <h3>Try a reply</h3><div class="sales-buttons">${["That's expensive","Do you take insurance?","I need to think","Cleaning next Monday morning","Yes, book it","Call me back","Stop calling"].map(x=>`<button class="btn ghost" data-say="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <p id="result" aria-live="polite"></p>
      <button class="btn" data-page="calls">Calls & inbox</button> <button class="btn" data-page="schedule">Schedule</button>
    </div></section></div>`;
}

function connectSales(){
  const root=$('#sales');
  if(!root)return;
  const mode=$('#mode');
  const clinic=state.data.clinic, path='/clinics/'+clinic.id, log=$('#talk'), phase=$('#phase'), input=$('#utterance');
  const synth=window.speechSynthesis, Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  let call, slot, service, mic, generation=0, pending=0, busy=false, listening=false, turnStart, first, timer;
  const history=[], tags=new Set();
  function line(who,text){
    const p=document.createElement('p');
    p.textContent=text;p.className=who;log.append(p);log.scrollTop=log.scrollHeight;
    return p;
  }
  function resume(){
    if(!call||busy||pending||!root.isConnected)return;
    phase.textContent='Your turn';
    if(listening&&!mic){
      const r=mic=new Recognition();
      r.interimResults=true;r.lang='en-US';
      r.onresult=e=>{
        if(mic!==r)return;
        input.value=e.results[0][0].transcript;
        if(e.results[0].isFinal)send(input.value);
      };
      r.onend=()=>{if(mic===r){mic=null;setTimeout(resume,220);}};
      r.onerror=e=>{if(mic===r&&e.error!=='no-speech'){toggle(false);phase.textContent='Mic unavailable · type instead';}};
      try{r.start();phase.textContent='Listening…';}catch{toggle(false);}
    }
  }
  function pause(){
    const old=mic;mic=null;old?.abort();
  }
  function toggle(on){
    listening=on&&!!Recognition;
    $('#mic').textContent=listening?'Mute mic':'Enable mic';
    if(!listening)pause();else resume();
    if(on&&!Recognition)phase.textContent='Type instead';
  }
  function cut(){
    generation++;clearTimeout(timer);
    if(receive){engine?.postMessage({cancel:true});receive=null;}
    pause();pending=0;busy=false;synth?.cancel();
  }
  function speak(words){
    if(!synth||!root.isConnected||!words.trim())return;
    const token=generation, u=new SpeechSynthesisUtterance(words);
    u.lang='en-US';u.rate=1.04;pending++;
    u.onstart=()=>{
      if(token!==generation)return;
      phase.textContent='Ava speaking';
      if(!first&&turnStart){
        first=true;$('#latency').textContent=Math.round(performance.now()-turnStart)+' ms from submitted reply to speech start';
      }
    };
    u.onend=u.onerror=()=>{if(token===generation){pending--;if(!pending&&!call)phase.textContent='Ended';resume();}};
    synth.speak(u);
  }
  const post=(url,data)=>api(url,{method:'POST',body:JSON.stringify(data)});
  function save(status){
    if(!call)return;
    const item={...call,status,duration_seconds:Math.floor((Date.now()-Date.parse(call.started_at))/1000),
      outcome:[service.name,...tags,status].join(' · ')};
    state.data.calls=[item,...state.data.calls.filter(x=>x.id!==item.id)];
    return post('/sales-result',item).catch(()=>{phase.textContent='Storage unavailable';});
  }
  function finish(status){
    save(status);call=null;toggle(false);
    $('#answer').disabled=false;input.disabled=$('#submitLine').disabled=true;
    $('#result').textContent='Test CRM · '+status+' · '+[...tags].join(', ');
    phase.textContent='Ended';
  }
  function generate(task,status,offered){
    if(status)finish(status);
    const id=crypto.randomUUID(),token=generation,p=line('ava','…');
    let output='',buffer='';
    mode.textContent='Solar Mini · Connecting';
    const fail=reason=>{
      clearTimeout(timer);receive=null;engine.postMessage({cancel:true});
      p.remove();slot=null;busy=false;mode.textContent=reason+' · No fallback';
      resume();
    };
    timer=setTimeout(()=>fail('Cloud timeout'),15000);
    receive=data=>{
      if(token!==generation||data.id!==id)return;
      if(data.error)return fail(data.error);
      if(data.chunk){
        if(!output)mode.textContent='Solar Mini · First token '+Math.round(performance.now()-turnStart)+' ms';
        output+=data.chunk;buffer+=data.chunk;
        if(!offered)p.textContent=output;log.scrollTop=log.scrollHeight;
      }
      if((status||offered)&&!data.end)return;
      if(offered){
        output=output.replaceAll('VISIT_DETAILS',service.name+' on '+offered.label+' New York time');
        buffer=output;p.textContent=output;
        const [day,hour]=offered.label.split(' · ');
        const normalize=x=>x.toLowerCase().replace(/[.,]/g,'').replace(/\s+/g,'');
        if(!normalize(output).includes(normalize(day.slice(5)))||!normalize(output).includes(normalize(hour))||
           !output.includes('?')||!normalize(output).includes(normalize(service.name.split(' ').pop()))||
           /unavailable|not available|cannot|can.t|don.t|no slot|confirmed|booked/i.test(output))
          return fail('Time not clearly offered · Please repeat request');
      }
      if(status==='Booked'&&(!/booked|confirmed|scheduled/i.test(output)||/not |n’t|n't|provide|phone number/i.test(output)))return fail('CRM saved · Inconsistent AI message blocked');
      if(data.end||/[.!?]\s*$/.test(buffer)){
        if(buffer.trim())speak(buffer.trim());
        buffer='';
      }
      if(!data.end)return;
      if(!output.trim())return fail('Empty cloud answer');
      clearTimeout(timer);receive=null;
      history.push({role:'assistant',content:output});
      if(offered)slot=offered;
      if(!status)save('active');
      busy=false;resume();
    };
    const system='You are Ava, the AI scheduling assistant for a fictional dental practice. Speak naturally in English, under 30 words. Address the latest concern directly. No markdown, medical advice, promises, discounts or invented policies. Never request private information or insurance details. Never imply availability without a supplied slot. Do not claim a booking. Current service: '+service.name+', sample price '+service.price+'. Task: '+task;
    const messages=offered
      ? [{role:'user',content:'Write one friendly question asking a patient if they would like to book VISIT_DETAILS. Include the exact literal placeholder VISIT_DETAILS once. No other details. Output only the question.'}]
      : status
      ? [{role:'user',content:'Write one short spoken English line for a dental receptionist. '+task+(offered?' Service: '+service.name+'. Copy the exact date and time including minutes. End with a booking question.':'')}]
      : [{role:'system',content:system}, {role:'user',content:'Recent conversation: '+JSON.stringify(history.slice(-4))+'\nRespond to the latest customer only. '+task+' Reply in plain English as Ava, under 28 words.'}];
    engine.postMessage({id,messages});
  }
  async function send(raw){
    if(!call||!raw.trim())return;
    cut();busy=true;first=false;turnStart=performance.now();
    $('#latency').textContent='';phase.textContent='Thinking…';input.value='';
    const text=raw.trim().toLowerCase().replace(/[’'.,!?]/g,'');
    line('patient',raw);history.push({role:'user',content:raw});
    const offer=slot;slot=null;
    const person={name:'Taylor Demo',phone:'+12025550142',call_id:call.id};
    try{
      if(/\b(stop|dont call|do not call|never call|remove me|opt out|unsubscribe|no more calls)\b/.test(text))return finish('Opted out');
      if(/not interested|no more|leave me alone/.test(text)||/^(no|nope|no thanks|not interested|goodbye|end call|hang up)$/.test(text))return finish('Declined');
      if(/\b(call me back|request a callback|talk to a human|staff callback)\b/.test(text)){
        const saved=await post(path+'/callbacks',{...person,reason:'Sales demo · '+service.name+' · '+[...tags].join(', ')});
        state.data.callbacks.unshift(saved);
        return generate('CRM saved a simulated callback. Acknowledge it and end.','Callback');
      }
      if(offer&&/^(yes|yes please|yes book it|book it|confirm|i confirm|yes confirm)$/.test(text)){
        const saved=await post(path+'/appointments',{...person,patient_name:person.name,service_id:service.id,
          start:offer.start,provider_id:offer.provider_id,confirmed:true,idempotency_key:call.id});
        state.data.appointments.unshift(saved);state.selectedDay=localDay(saved.start);
        return generate('SUCCESS. Test appointment confirmed for Taylor Demo. Service: '+service.name+' on '+offer.label+'.  Include the word confirmed, service, date and time.','Booked');
      }
      if(/\b(leaning|gleaning|clean in)\b/.test(text))return generate('Service unclear. Ask if they meant a cleaning and request service and day again.');
      const intent=FrontdeskVoiceNLU.parse(raw,{...clinic,baseDay:localDay()});
      if(intent.serviceId)service=clinic.services.find(x=>x.id===intent.serviceId)||service;
      if(/price|cost|expensive|how much|afford|budget/.test(text))tags.add('Price');
      if(/insurance|coverage|covered/.test(text))tags.add('Insurance');
      if(/nervous|afraid|worried/.test(text))tags.add('Anxiety');
      const time=text.match(/\b(1[0-2]|[1-9])(?::(\d\d))?\s*(am|pm)\b/);
      if(intent.day||time||intent.timeOfDay||/^(yes|sure|okay|yes please|next available|another time|show times)$|\b(book|schedule|availability|available slots)\b/.test(text)){
        const slots=await api(path+'/slots?service_id='+encodeURIComponent(service.id)+(intent.day?'&day='+intent.day:''));
        slot=slots.find(s=>{
          const h=slotHourInClinic(s);
          return (!intent.day||localDay(s.start)===intent.day)&&(!time||((!time[2]||time[2]==='00')&&h===Number(time[1])%12+(time[3]==='pm'?12:0)))&&
            (intent.timeOfDay!=='morning'||h<12)&&(intent.timeOfDay!=='afternoon'||h>=12)&&(!offer||offer.start!==s.start);
        });
        const candidate=slot;slot=null;
        return generate(candidate?'Proposed test slot for '+service.name+': '+candidate.label+' New York time. State service, date and time and ask for booking confirmation.':'No matching time. Ask for a different day.',null,candidate);
      }
      const topic=/price|cost|expensive|afford|budget|how much/.test(text)
        ? 'Discuss cost only. Quote the sample price '+service.price.split(' demo')[0]+' and offer a staff callback about fees.'
        : /insurance|coverage|covered/.test(text)
        ? 'Only staff can check coverage. Offer a staff callback without requesting insurance details.'
        : 'Address this specific concern and ask one helpful question.';
      generate(topic);
    }catch(e){mode.textContent='CRM error · No action confirmed';busy=false;resume();}
  }
  $('#answer').onclick=()=>{
    cut();turnStart=null;tags.clear();history.length=0;log.replaceChildren();slot=null;
    service=clinic.services.find(s=>s.id==='consultation')||clinic.services[0];
    call={id:crypto.randomUUID(),clinic_id:clinic.id,caller:'Taylor Demo · outbound',started_at:new Date().toISOString()};
    $('#answer').disabled=true;input.disabled=$('#submitLine').disabled=false;
    $('#result').textContent=$('#latency').textContent='';
    busy=true;turnStart=performance.now();first=false;
    generate('Introduce yourself to Taylor as the AI assistant at Pearl Dental Studio following up on a consultation request. Ask if now works.');
  };
  $('#mic').onclick=()=>{toggle(!listening);};
  $('#interrupt').onclick=()=>{cut();resume();};
  $('#hang').onclick=()=>{cut();if(call)finish('Ended');};
  $('#submitLine').onclick=()=>send(input.value);
  input.onkeydown=e=>{if(e.key==='Enter')send(input.value);};
  document.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>call?send(b.dataset.say):toast('Answer the demo call first.'));
  const observer=new MutationObserver(()=>{
    if(root.isConnected)return;
    observer.disconnect();cut();if(call&&state.clinicId===clinic.id)save('Ended');
  });
  observer.observe($('#app'),{childList:true});
}
