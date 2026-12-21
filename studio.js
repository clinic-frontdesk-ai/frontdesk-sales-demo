const Studio=(()=>{
const styles={
"Warm":["I get it. Would it help to go over what's included?","Thanks for telling me. Would you like to talk it through first?","Tuesday afternoon? Sure, let me check for you."],
"Calm":["Take your time. Would you like a breakdown of the cost?","We can go slowly. What would help you feel more comfortable?","Tuesday afternoon. Let me check what's open."],
"Direct":["Is it the total price, or what's included?","Would you like to speak with the team before booking?","I'll check Tuesday afternoon. Any time after two?"],
"Upbeat":["Let's start with what's included. Would that help?","I'm glad you told me. Want to talk it through first?","Great! Let's see what's open Tuesday afternoon."],
"Curious":["What matters most to you when you're comparing prices?","What helped you feel more at ease on your last visit?","Tuesday afternoon sounds good. Earlier or later?"]
}
;
const key='frontdesk.studio.1', presets=[
 {name:'Juniper Home',agent:'Ava',catalog:'Home cleaning,119,service,90 minutes including floors and one bathroom\nWindow cleaning,59,service,Interior glass only',facts:'pets|dogs|cats => Pets can stay in another room during the visit.\nsupplies => Our team brings the cleaning supplies.',rules:'expensive|budget => Is it the total cost or what’s included that concerns you?'},
 {name:'Lumen Desk',agent:'Mia',catalog:'Arc desk lamp,49,product,Three brightness levels and USB-C power',facts:'delivery|shipping => Standard US delivery takes three to five business days.\nreturn|refund => Unused lamps can be returned within 30 days.',rules:'battery|cordless => It needs USB-C power. Is going cordless essential for you?'},
 {name:'Pearl Dental',agent:'Ava',catalog:'Consultation,75,service,30 minutes\nCleaning,120,service,45 minutes',facts:'insurance => Only staff can confirm your benefits.',rules:'scared|afraid|nervous => That sounds stressful. Would talking through each step help?'}
];
const defaults={voice:'af_heart',speed:'1',tone:'Warm',opening:'Hi, I’m {agent}, the AI assistant at {business}. I’m calling about {item}. Is now a good time?',discount:'',leads:'',...presets[0]};
const load=()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(key))}}catch{return {...defaults}}};
const voices={af_heart:'Heart · US',af_bella:'Bella · US',af_nicole:'Nicole · US',am_michael:'Michael · US',am_fenrir:'Fenrir · US',bf_emma:'Emma · UK',bm_george:'George · UK'};
function voice(){const {voice,speed}=load();return {voice,speed}}
function csv(text){
 let rows=[],row=[],field='',q=false;
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 for(let i=0;i<=text.length;i++){
  let c=text[i]??'\n';
  if(c==='"'){if(q&&text[i+1]==='"'){field+='"';i++}else q=!q}
  else if(!q&&(c===','||c==='\n')){row.push(field.trim());field='';if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}}
  else field+=c;
 }
 if(q)throw Error('Unclosed quote in CSV');
 return rows;
}
function parse(p){
 if(!p.name.trim()||!p.agent.trim()||!p.opening.trim())throw Error('Enter a business, agent name and greeting.');
 if(!Object.hasOwn(voices,p.voice)||!Object.keys(styles).includes(p.tone)||!(+p.speed>=.75&&+p.speed<=1.25))throw Error('Choose a voice, style and speed.');
 const products=csv(p.catalog).filter(r=>r.join(',').toLowerCase()!=='name,price,type,description').map(([name,price,type,desc='',...extra],i)=>{
  if(!name||!/^\d+(\.\d{1,2})?$/.test(price)||!['service','product'].includes(type)||extra.length)throw Error('Check catalog row '+(i+1)+'. Use a numeric price and quote descriptions with commas.');
  return {name,price,type,desc}
 });
 if(!products.length||products.length>500)throw Error('Add between 1 and 500 offers.');
 const seen=new Set(),contacts=[];
 for(const r of csv(p.leads)){
  if(r.join(',').toLowerCase()==='name,phone,consent')continue;
  const phone=r[1]?.replace(/[ ()+-]/g,'').replace(/^1(?=\d{10}$)/,'');
  if(!r[0]||r.length!==3||!/^\d{10}$/.test(phone)||!/^(yes|no)$/i.test(r[2]))throw Error('Use name, US phone and yes or no in the contact list.');
  if(seen.has(phone))throw Error('Duplicate phone in contacts. Keep one consent record per number.');
  seen.add(phone);if(/^yes$/i.test(r[2]))contacts.push({name:r[0],phone});
 }
 const rules=[p.rules,p.facts].flatMap(x=>x.split(/\n/)).filter(x=>x.trim()).map(line=>{
  const [keys,...body]=line.split('=>'),words=keys.toLowerCase().split('|').map(x=>x.trim()).filter(Boolean),answer=body.join('=>').trim();
  if(!words.length||!answer||answer.length>400)throw Error('Use keyword|alternative => answer, one per line, up to 400 characters.');
  return {words,answer};
 });
 return {products,contacts,rules}
}
const options=(obj,v)=>Object.entries(obj).map(([k,l])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(l)}</option>`).join('');
function page(){
 queueMicrotask(bind);
 const p=load(),field=(k,l,m=80)=>`<label class="field">${l}<input name="${k}" maxlength="${m}" value="${esc(p[k])}"></label>`,
 area=(k,l)=>`<label class="field">${l}<textarea name="${k}" maxlength="100000">${esc(p[k])}</textarea></label>`,
 file=(k,header)=>`<div class="hint"><a href="data:text/plain;charset=utf-8,${encodeURIComponent(header)}" download="${k}.${header.includes('=>')?'txt':'csv'}">Download template</a> · Replace from file<input type="file" data-file="${k}" accept=".txt,.csv"></div>`;
 return heading('Build your sales agent','Browser rehearsal · English · Use fictional data only. No numbers are dialed.','')+`
 ${AuraPanel.page()}<form id="studio" class="studio"><div><section class="panel"><div class="panel-head"><h2>Business profile</h2></div><div class="panel-body">
 <div class="row"><select class="flex" id="example" aria-label="Example"><option value="">Start with an example</option>${presets.map((p,i)=>`<option value="${i}">${p.name}</option>`).join('')}</select><button type="button" class="btn" id="import">Import JSON</button><input id="json" type="file" hidden accept=".json"></div>
 <div class="row">${field('name','Company')}${field('agent','Agent name',30)}</div>
 ${area('opening','Opening line')}<p class="hint">Use {agent}, {business} and {item}. AI disclosure stays on.</p>
 <details open><summary>01 &nbsp; Offers &amp; pricing</summary>${area('catalog','Name, price in USD, product or service, description')}${file('catalog','name,price,type,description\n'+defaults.catalog)}${field('discount','Discounts & payment terms',240)}</details>
 <details><summary>02 &nbsp; Knowledge &amp; objection handling</summary><p class="hint">One rule per line. Separate keywords with | and add the answer after =&gt;. Sales rules have priority.</p>${area('rules','Sales rules')}${file('rules',defaults.rules)}${area('facts','Business facts')}${file('facts',defaults.facts)}</details>
 <details><summary>03 &nbsp; Test contacts &amp; consent</summary><p class="hint">Only rows marked yes are selectable. Contacts stay on this device and are excluded from exported profiles.</p>${area('leads','Name, US phone, consent (yes / no)')}${file('leads','name,phone,consent\nTaylor Demo,+12025550142,yes\nSam Demo,+12025550143,no')}</details>
 <p id="note" class="hint" role="status"></p><div class="row"><button type="button" class="btn primary" id="saveAgent">Save profile</button><button type="button" class="btn" id="export">Export JSON</button><button type="button" class="btn ghost" id="clearAgent">Reset</button></div>
 <p class="hint">One active profile per browser. Export before switching. A saved profile replaces the previous one.</p></div></section></div>
 <div><section class="deck panel"><small>NEURAL VOICE &nbsp; / &nbsp; KOKORO</small><h2>How should I sound?</h2>
 <div class="row"><label class="field">Voice<select name="voice">${options(voices,p.voice)}</select></label><label class="field">Personality<select name="tone">${options(Object.fromEntries(Object.keys(styles).map(x=>[x,x])),p.tone)}</select></label></div>
 <p class="hint" id="styleLine"></p><label class="field">Pace <output id="pace">${p.speed}×</output><input name="speed" type="range" min=".75" max="1.25" step=".05" value="${esc(p.speed)}"></label>
 <div class="row"><button type="button" id="preview" class="btn lime">▶ Preview voice</button><button class="btn" type="button" id="previewStyle">Hear price reply</button><button class="btn" id="silence" type="button">Stop audio</button></div>
 <p data-neural role="status">First play downloads about 115 MB. Speech is generated on this device.</p></section>
 <section class="panel"><div class="panel-head"><h2>Test a conversation</h2></div><div class="panel-body">
 <p class="hint">Uses the rules in this form. Try “How much?”, “Book it” or “Buy one”, then confirm. Service and purchase requests go to Calls &amp; inbox. No payments or confirmed bookings.</p>
 <label class="field">Offer<select id="offer"></select></label><label class="field">Demo contact<select id="lead"></select></label>
 <div class="row"><button type="button" class="btn primary" id="beginStudio">Start rehearsal</button><button type="button" id="endStudio" class="btn" disabled>End</button><label><input type="checkbox" id="sound" checked> Voice</label></div>
 <div class="thread" id="thread" role="log"></div><div class="row"><input class="flex" id="replyStudio" aria-label="Reply" placeholder="That's expensive" disabled maxlength="360"><button class="btn" disabled id="speakStudio" type="button">Mic</button><button class="btn" disabled id="sendStudio">Send</button></div>
 <p class="hint">Microphone recognition may use your browser’s speech provider. Use fictional details.</p><button type="button" class="btn" data-page="calls">Calls &amp; inbox</button>
 </div></section></div></form>`;
}
function bind(){
 const f=$('#studio');if(!f)return;
 const el=k=>f.elements.namedItem(k),read=()=>Object.fromEntries(Object.keys(defaults).map(k=>[k,el(k).value.trim()]));
 const note=(s,err=false)=>{$('#note').textContent=s;$('#note').classList.toggle('warn',err)};
 let call,mic,blocked=new Set();
 const guard=fn=>async e=>{try{await fn(e)}catch(x){if(f.isConnected){note(x.message,true);toast(x.message)}}};
 function refresh(){
   const p=read(),info=parse(p);
   $('#offer').innerHTML=options(info.products.map(x=>x.name+' · $'+x.price),'0');
   $('#lead').innerHTML=options(['Fictional walk-through',...info.contacts.map(x=>x.name+' · '+x.phone.slice(-4))],'0');
   note(info.products.length+' offers · '+info.contacts.length+' eligible contacts');
 }
 function fill(p){for(const k in defaults)el(k).value=p[k];$('#pace').textContent=p.speed+'×';refresh();sample();note('Draft loaded. Save to keep changes.')}
 const fileText=async input=>{const file=input.files[0];if(!file||file.size>100000)throw Error('Choose a file under 100 KB.');input.value='';return file.text()};
 f.querySelectorAll('[data-file]').forEach(i=>i.onchange=guard(async()=>{el(i.dataset.file).value=await fileText(i);refresh()}));
 $('#example').onchange=guard(e=>{if(e.target.value!=='')fill({...defaults,...presets[e.target.value]})});
 $('#import').onclick=()=>$('#json').click();
 $('#json').onchange=guard(async e=>{
   const obj=JSON.parse(await fileText(e.target));
   if(!obj?.name||!obj.catalog)throw Error('Include name and catalog.');
   const p={...defaults,rules:'',facts:''};
   for(const k in defaults)if(k!=='leads'&&obj[k]!=null)p[k]=String(obj[k]);
   parse(p);fill(p)
 });
 $('#export').onclick=guard(()=>{const p=read();parse(p);delete p.leads;const a=document.createElement('a');a.download='agent-profile.json';a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(p,null,2));a.click()});
 $('#saveAgent').onclick=guard(()=>{const p=read();refresh();localStorage.setItem(key,JSON.stringify(p));note('Saved on this device. '+$('#note').textContent)});
 $('#clearAgent').onclick=()=>{if(confirm('Reset this profile and remove its contacts from this browser?')){localStorage.removeItem(key);render()}};
 el('speed').oninput=()=>$('#pace').textContent=el('speed').value+'×';
 function sample(){ $('#styleLine').textContent='On price · “'+styles[el('tone').value][0]+'”' }
 el('tone').onchange=sample;sample();
 const settings=p=>({voice:p.voice,speed:+p.speed*({Calm:.93,Direct:1.04,Upbeat:1.06,Warm:.98,Curious:1}[p.tone])});
 function opening(p,item){
   const s=p.opening.replaceAll('{agent}',()=>p.agent).replaceAll('{business}',()=>p.name).replaceAll('{item}',()=>item.name);
   return /\bAI (?:assistant|agent)\b/i.test(s)?s:'Hi, I’m '+p.agent+', the AI assistant at '+p.name+'. '+s;
 }
 $('#preview').onclick=guard(()=>{const p=read(),item=parse(p).products[+$('#offer').value]||parse(p).products[0];Neural.stop();Neural.speak(opening(p,item),settings(p))});
 $('#previewStyle').onclick=guard(()=>{const p=read();parse(p);Neural.stop();Neural.speak(styles[p.tone][0],settings(p))});
 $('#silence').onclick=()=>Neural.stop();
 $('#sound').onchange=()=>Neural.stop();
 const log=$('#thread'),input=$('#replyStudio');
 function line(s,human=false){
   const node=document.createElement('p');node.textContent=s;if(human)node.className='caller';log.append(node);log.scrollTop=log.scrollHeight;
   if(!human&&$('#sound').checked){Neural.stop();Neural.speak(s,settings(call.p))}
 }
 function active(on){
   for(const id of ['beginStudio','offer','lead','saveAgent','example','import','clearAgent','preview','previewStyle'])$('#'+id).disabled=on;
   for(const id of ['replyStudio','speakStudio','sendStudio','endStudio'])$('#'+id).disabled=!on;
   for(const k in defaults)el(k).disabled=on;
   f.querySelectorAll('[data-file]').forEach(i=>i.disabled=on)
 }
 function save(status){
   const c=call;
   const item={id:c.id,clinic_id:c.clinic,caller:c.contact?.name||'Studio demo',started_at:c.at,duration_seconds:Math.floor((Date.now()-Date.parse(c.at))/1000),status,outcome:[c.p.name,c.item.name,'$'+c.item.price,...c.tags,status].join(' · ')};
   state.data.calls=[item,...state.data.calls.filter(x=>x.id!==c.id)].slice(0,100);
   return api('/sales-result',{method:'POST',body:JSON.stringify(item)})
 }
 async function end(status,s){
   if(!call)return;
   mic?.abort();mic=null;
   if(status==='Opted out'&&call.contact){
     blocked.add(call.contact.phone);const p=read();p.leads=csv(p.leads).map(row=>{
       if(row[1]?.replace(/\D/g,'').slice(-10)===call.contact.phone)row[2]='no';
       return row.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')
     }).join('\n');el('leads').value=p.leads;
     try{localStorage.setItem(key,JSON.stringify(p));refresh()}catch{toast('Could not persist opt-out. Check storage.')}
   }
   const last=call;
   const done=save(status);call=null;
   try{await done;if(f.isConnected){call=last;line(s);call=null}}catch{toast('Storage error. Request not confirmed.')}finally{if(f.isConnected)active(false)}
 }
 $('#beginStudio').onclick=guard(()=>{
   const p=read(),info=parse(p),item=info.products[+$('#offer').value],contact=info.contacts[+$('#lead').value-1];
   if(!item||(+$('#lead').value&&(!contact||blocked.has(contact.phone))))throw Error('Save your changes and select an eligible contact.');
   call={p,item,contact,rules:info.rules,at:new Date().toISOString(),id:crypto.randomUUID(),clinic:state.clinicId,tags:new Set()};
   active(true);log.replaceChildren();line(opening(p,item));input.focus()
 });
 $('#endStudio').onclick=()=>end('Ended','Thanks for your time. Goodbye.');
 f.onsubmit=guard(async e=>{
   e.preventDefault();const raw=input.value.trim();if(!call||!raw)return;
   Neural.stop();input.value='';line(raw,true);
   const t=raw.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').trim().replace(/\s+/g,' ');
   const {p,item,pending}=call;call.pending=null;
   if(/\b(stop|unsubscribe|opt out|remove me|take me off|never call|no more calls|dont call|do not call|dont contact|do not contact)\b/.test(t))return end('Opted out','Understood. I’ll end the call now.');
   if(/^(no|nope|pass)$|\b(not interested|no thanks|no thank you|cancel|wrong number|goodbye|hang up|dont book|do not book|do not order|dont order)\b/.test(t))return end('Declined','Thanks for your time. Goodbye.');
   if(pending&&pending!=='ask'&&/^(yes|yes please|confirm|i confirm|yes submit it)$/.test(t))return end(pending,'Done. Your demo request is saved. No charge was made.');
   const concern=/expensive|nervous|anxious|scared|worried|afford|budget|think/.test(t);
   const prefix=concern?{Curious:'Help me understand. ',Warm:'I hear you. ',Direct:'',Calm:'Take your time. ',Upbeat:'I understand. '}[p.tone]:
     (p.tone==='Upbeat'&&!call.tags.size?'Happy to help. ':'');
   const rule=call.rules.find(r=>r.words.some(x=>(' '+t+' ').includes(' '+x.replace(/[’']/g,'')+' ')));
   let response,tag;
   if(/\b(no callback|not now|no call back|dont want|do not want|not today|no need to call)\b/.test(t))return end('Declined','Of course. Goodbye.');
   if(/\b(call me back|staff|callback|human|representative)\b/.test(t)||pending==='ask'&&/^yes( please)?$/.test(t)){tag='Staff';call.pending='Callback requested';response='Should I save a test callback request for the team?'}
   else if(rule){tag=rule.words[0];response=rule.answer}
   else if(/\b(scared|afraid|anxious|nervous|needles)\b/.test(t)){tag='Anxiety';response=styles[p.tone][1];if(p.tone==='Direct')call.pending='ask'}
   else if(call.tags.has('Budget')&&/^(yes|yes please|sure|what is included|whats included)$/.test(t)){tag='Details';response=item.desc}
   else if(/\b(tuesday afternoon)\b/.test(t)&&item.type==='service'){tag='Tuesday afternoon';response='Would you like me to save a request for Tuesday afternoon?';call.pending='Service request'}
   else if(/\b(expensive|afford|budget|too much|pricey)\b/.test(t)){tag='Budget';response=styles[p.tone][0]}
   else if(/\b(discount|payment|deal|cheaper)\b/.test(t)){tag='Terms';response=p.discount||'I can’t confirm special terms. Would you like to ask the team?'}
   else if(/\b(price|total|cost|how much|include|included|features|details|tell me more)\b/.test(t)){tag='Price';response=item.name+' is $'+item.price+'. '+item.desc}
   else if(/\b(think|unsure|later|partner)\b/.test(t)){tag='Decision';response='What would help you decide, the price or the details?'}
   else if(/^(?:please |i want to |id like to |can i |yes )?(?:book|order|buy|schedule|request)(?: it| one| a visit| an appointment)?$/.test(t)){tag='Interest';call.pending=item.type==='product'?'Purchase request':'Service request';response='Shall I save a test request for '+item.name+' at $'+item.price+'?'}
   else {tag='Unanswered';response='I don’t have that information in my business notes. Would you like to ask a staff member?'}
   if(['Unanswered','Terms'].includes(tag)&&response.endsWith('team?'))call.pending='ask';
   call.tags.add(tag);const phrase=(['Budget','Anxiety','Interest','Staff','Unanswered'].includes(tag)?'':prefix)+response;
   line(call.last===phrase?'What part should we go over with the team?':phrase);call.last=phrase;input.focus()
 });
 $('#speakStudio').onclick=guard(()=>{
   Neural.stop();const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)throw Error('Voice input unavailable. Type your reply.');
   mic?.abort();const r=mic=new R();r.lang='en-US';r.onresult=e=>{if(mic===r&&call){input.value=e.results[0][0].transcript;f.requestSubmit()}};r.onerror=()=>{if(mic===r)toast('Check microphone access.')};r.start()
 });
 for(const k of ['catalog','leads'])el(k).onchange=guard(refresh);
 const watcher=new MutationObserver(()=>{if(!f.isConnected){watcher.disconnect();mic?.abort();mic=null;Neural.stop();if(call)save('Ended').catch(()=>toast('Storage unavailable'))}});
 watcher.observe($('#app'),{childList:true});refresh()
}
return {page,voice,parse};
})();
