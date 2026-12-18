'use strict';
let receive;
const engine={
  async postMessage({messages,id,cancel}){
    this.controller?.abort();
    if(cancel)return;
    const controller=this.controller=new AbortController();
    try{
      const response=await fetch('https://api.llm7.io/v1/chat/completions',{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({model:'default',messages,stream:true,max_tokens:64,temperature:0.3})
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
      <p class="small muted">Open questions and recent dialogue go to LLM7. Browser voice recognition may use an external service. Use fictional details only.</p>
      <label><input id="brain" type="checkbox" checked> Free cloud AI · no download</label>
      <p id="mode" role="status">Ready for a demo</p>
      <h3>Try a reply</h3><div class="sales-buttons">${["That's expensive","Do you take insurance?","I need to think","Cleaning next Monday morning","Yes, book it","Call me back","Stop calling"].map(x=>`<button class="btn ghost" data-say="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <p id="result" aria-live="polite"></p>
      <button class="btn" data-page="calls">Calls & inbox</button> <button class="btn" data-page="schedule">Schedule</button>
    </div></section></div>`;
}

function connectSales(){
  const root=$('#sales');
  if(!root)return;
  $('#brain').onchange=()=>{if(receive){cut();resume();}mode.textContent=$('#brain').checked?'Cloud AI enabled':'Quick replies only';};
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
  function respond(message,status){
    line('ava',message);history.push({role:'assistant',content:message});
    if(status)finish(status);else save('active');
    speak(message);busy=false;resume();
  }
  function generate(){
    const fallback='Could you tell me more, or would you prefer a staff callback?';
    if(!$('#brain').checked){
      if(/anxious|nervous|terrible|bad experience|scared|afraid|painful/.test(history.at(-1).content.toLowerCase())){
        tags.add('Anxiety');
        return respond('That sounds stressful. Would you like to talk through your concerns with the team before booking? Say call me back.');
      }
      $('#latency').textContent='Quick replies only · Enable AI for open questions';
      return respond(fallback);
    }
    const id=crypto.randomUUID(),token=generation,p=line('ava','…');
    let buffer='',output='';
    const complete=()=>{
      clearTimeout(timer);receive=null;
      if(!output){
        if(!mode.textContent.includes('Quick reply'))mode.textContent='Quick reply · No usable cloud answer';
        p.remove();
        if(/anxious|nervous|terrible|bad experience|scared|afraid|painful/.test(history.at(-1).content.toLowerCase()))
          return respond('I understand why you might hesitate. Would you like to speak with the team before booking?');
        return respond(fallback);
      }
      history.push({role:'assistant',content:output});save('active');busy=false;resume();
    };
    mode.textContent='Waiting for cloud AI…';
    timer=setTimeout(()=>{engine.postMessage({cancel:true});if(!output)mode.textContent='Cloud timeout · Quick reply';complete();},5500);
    receive=data=>{
      if(generation!==token||data.id!==id)return;
      if(data.error){mode.textContent=data.error+' · Quick reply';return complete();}
      if(data.chunk)mode.textContent='Cloud AI · '+(data.model||'LLM7');
      buffer+=data.chunk||'';
      if(data.end||/[.!?]\s*$/.test(buffer)){
        const sentence=buffer.trim();buffer='';
        if(sentence){
          if(/\d|\$|guarantee|booked|confirmed|prescri|diagnos|discount|we offer|we accept|we provide|our policy/i.test(sentence)){
            engine?.postMessage({cancel:true});return complete();
          }
          output+=(output?' ':'')+sentence;p.textContent=output;log.scrollTop=log.scrollHeight;
          speak(sentence);
        }
      }
      if(data.end)complete();
    };
    engine.postMessage({id,messages:[{role:'system',content:'You are Ava, an AI dental scheduling assistant in a fictional sales rehearsal. Address the specific concern with empathy. Use two short English sentences, ask one relevant follow-up. Never invent facts, give medical advice, promise services or book appointments. Offer a staff callback when unsure.'}, ...history.slice(-3)]});
  }
  async function send(raw){
    if(!call||!raw.trim())return;
    cut();busy=true;first=false;turnStart=performance.now();
    mode.textContent='Quick reply';$('#latency').textContent='';phase.textContent='Thinking…';input.value='';
    const text=raw.trim().toLowerCase().replace(/[’'.,!?]/g,'');
    line('patient',raw);history.push({role:'user',content:raw});
    const offer=slot;slot=null;
    const person={name:'Taylor Demo',phone:'+12025550142',call_id:call.id};
    try{
      if(/\b(stop|dont call|do not call|never call|remove me|opt out|unsubscribe|no more calls)\b/.test(text))return respond('Understood. I’ll end this demo call now.','Opted out');
      if(/not interested|no more|leave me alone/.test(text)||/^(no|nope|no thanks|not interested|goodbye|end call|hang up)$/.test(text))return respond('Thanks for your time. Goodbye.','Declined');
      if(/\b(call me back|request a callback|talk to a human|staff callback)\b/.test(text)){
        const saved=await post(path+'/callbacks',{...person,reason:'Sales demo · '+service.name+' · '+[...tags].join(', ')});
        state.data.callbacks.unshift(saved);
        return respond('I saved a callback request in the test inbox.','Callback');
      }
      if(offer&&/^(yes|yes please|yes book it|book it|confirm|i confirm|yes confirm)$/.test(text)){
        const saved=await post(path+'/appointments',{...person,patient_name:person.name,service_id:service.id,
          start:offer.start,provider_id:offer.provider_id,confirmed:true,idempotency_key:call.id});
        state.data.appointments.unshift(saved);state.selectedDay=localDay(saved.start);
        return respond('Your test '+service.name+' is booked for '+offer.label+'.','Booked');
      }
      if(/\b(leaning|gleaning|clean in)\b/.test(text))return respond('Did you mean a dental cleaning? Please repeat the service and day.');
      const intent=FrontdeskVoiceNLU.parse(raw,{...clinic,baseDay:localDay()});
      if(intent.serviceId)service=clinic.services.find(x=>x.id===intent.serviceId)||service;
      if(/price|cost|expensive|how much|afford|budget/.test(text)){
        tags.add('Price');return respond('I hear you. For '+service.name+', the sample price is '+service.price.split(' demo')[0]+'. Would you like to discuss costs with the team? Say call me back.');
      }
      if(/insurance|coverage|covered/.test(text)){
        tags.add('Insurance');return respond('The team would need to check your coverage. Say call me back to request a test callback.');
      }
      if(/\b(busy|not now|think about|need to think|later)\b/.test(text)){
        tags.add('Timing');return respond('Of course. Would another day work, or would you prefer to end here?');
      }
      const time=text.match(/\b(1[0-2]|[1-9])(?::(\d\d))?\s*(am|pm)\b/);
      if(intent.day||time||intent.timeOfDay||/^(yes|sure|okay|yes please|next available|another time|show times)$|\b(book|schedule|availability|available slots)\b/.test(text)){
        const slots=await api(path+'/slots?service_id='+encodeURIComponent(service.id)+(intent.day?'&day='+intent.day:''));
        slot=slots.find(s=>{
          const h=slotHourInClinic(s);
          return (!intent.day||localDay(s.start)===intent.day)&&(!time||((!time[2]||time[2]==='00')&&h===Number(time[1])%12+(time[3]==='pm'?12:0)))&&
            (intent.timeOfDay!=='morning'||h<12)&&(intent.timeOfDay!=='afternoon'||h>=12)&&(!offer||offer.start!==s.start);
        });
        return respond(slot?service.name+' on '+slot.label+' in '+clinic.timezone.split('/').pop().replaceAll('_',' ')+'. Should I book this test visit?':'I couldn’t find that time. Would you like the next available slot?');
      }
      tags.add('Open question');generate();
    }catch(e){respond('I couldn’t complete that request. Please try another time.');}
  }
  $('#answer').onclick=()=>{
    cut();turnStart=null;tags.clear();history.length=0;log.replaceChildren();slot=null;
    service=clinic.services.find(s=>s.id==='consultation')||clinic.services[0];
    call={id:crypto.randomUUID(),clinic_id:clinic.id,caller:'Taylor Demo · outbound',started_at:new Date().toISOString()};
    $('#answer').disabled=true;input.disabled=$('#submitLine').disabled=false;
    $('#result').textContent=$('#latency').textContent='';
    respond('Hi Taylor, I’m Ava, the AI assistant at '+clinic.name+'. I’m following up on your consultation request. Is now a good time?');
  };
  $('#mic').onclick=()=>{if(!listening&&call)cut();toggle(!listening);};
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
