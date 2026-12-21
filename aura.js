const Aura=(()=>{
const copy={
 Warm:{
 hello:"Hi, I'm Ava, Pearl Dental's AI assistant. Is now a good time to talk about a consultation?",
 budget:"I get it. Would it help to go over what's included?",
 price:"It's about seventy-five dollars for a thirty-minute consultation. How does that sound?",
 fear:"Thanks for telling me. Would it help to talk with the team before you come in?",
 staff:"I can add a note asking the team to call first. What day would work for you?",
 time:"I can check Tuesday afternoon. Would one o'clock work for you?",
 offer:"I have a spot at one on Tuesday afternoon, Eastern time. Shall I book the consultation?",
 done:"You're all set! Your test consultation is on the calendar.",
 clarify:"Sorry, I didn't catch that. Could you say it another way?"
 },
 Curious:{
 hello:"Hi, I'm Ava, the AI assistant at Pearl Dental. What would you like to know about a consultation?",
 budget:"What's giving you pause, the price itself or what you get for it?",
 price:"The estimate is seventy-five dollars for thirty minutes. What else would you like to know?",
 fear:"What helped you feel more at ease on your last visit?",
 staff:"Would a call from the team help? I can note that request. When would you like to come in?",
 time:"How does Tuesday afternoon at one sound?",
 offer:"I found an opening on Tuesday at one, Eastern time. Want me to book that consultation?",
 done:"You're booked for a test consultation! The details are in your schedule.",
 clarify:"Could you tell me a little more about that?"
 }}
const common={bye:"Of course. Thanks for your time. Goodbye.",missing:"That time isn't available. I haven't booked anything.",confirm:"Just to check, should I book the Tuesday consultation at one?",ask:"Would you prefer a call from the team before the visit?",note:"I'll add that request if you book. Would Tuesday afternoon work for you?",decline:"No problem. Would Tuesday afternoon work for you?",later:"Take your time. Is there anything about the price or the visit you'd like to go over?",urgent:"I can't assess urgent symptoms. Please contact a clinician now. For an emergency, call nine one one.",no:"Okay, I won't book it. Thanks for your time."};
const words=(tone,key)=>copy[tone][key]||common[key];
function next(prev,input){
 const t=input.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const yes=/^(yes|yeah|yep|sure|please|absolutely|book it|confirm|that works)( please| book it| go ahead| that works| i confirm)?$/.test(t);
 if(/\b(do not call|dont call|stop|unsubscribe|remove me|opt out|never call|no more calls)\b/.test(t))return 'bye';
 if(/\b(emergency|cant breathe|chest pain|bleeding)\b/.test(t))return 'urgent';
 if(/\b(no thanks|not interested|goodbye|no thank you|wrong number|hang up|not now)\b/.test(t))return 'bye';
 if(/\b(no|nope|cancel|do not book|dont book|not yet|dont want)\b/.test(t))return ['fear','ask'].includes(prev)?'decline':'no';
 if(yes){
  if(['offer','confirm'].includes(prev))return 'done';
  if(['fear','ask'].includes(prev))return 'note';
  if(['time','note','decline'].includes(prev))return 'offer';
  return prev==='budget'||prev==='hello'?'price':'time';
 }
 if(/\b(too expensive|expensive|afford|budget|too much|pricey|costs too much)\b/.test(t))return 'budget';
 if(/\b(price|cost|how much|included|total|dollars|what do i get)\b/.test(t))return 'price';
 if(/\b(needles?|nervous|scared|afraid|anxious|worried|shots?)\b/.test(t))return 'fear';
 if(/\b(call me|talk|someone|staff|a call|human|talking)\b/.test(t))return 'ask';
 if(/\b(think|not sure|unsure)\b/.test(t))return 'later';
 if(/\b(tuesday|tuesdays)\b/.test(t)&&!/\b(not|except|morning|evening|instead|cant|after |before |wednesday|friday|monday|thursday|saturday|sunday)\b/.test(t))return 'offer';
 if(/^(book|schedule|a consultation|appointment|consultation|when|what time|when can i come in)/.test(t))return 'time';
 return 'clarify';
}
async function slot(api,clinic){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const date=new Date(today+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+((2-date.getUTCDay()+7)%7||7));
 for(let week=0;week<4;week++,date.setUTCDate(date.getUTCDate()+7)){
 const day=date.toISOString().slice(0,10);
 const slots=await api('/clinics/'+clinic+'/slots?service_id=consultation&day='+day);
 const free=slots.find(s=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s.start))===day&&new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hour12:false}).format(new Date(s.start))==='13');
 if(free)return free;
 }
}
async function respond(c,input,api){
 if(c.closed)throw Error('Call ended');
 const k=next(c.last,input);
 if(k==='offer')c.slot=await slot(api,c.clinic);
 let key=k==='offer'&&!c.slot?'missing':k;
 if(k==='done'){
  if(!c.slot)throw Error('No slot offered');
  c.saved=await api('/clinics/'+c.clinic+'/appointments',{method:'POST',body:JSON.stringify({service_id:'consultation',provider_id:c.slot.provider_id,start:c.slot.start,patient_name:'Taylor Demo',phone:'+12025550142',confirmed:true,idempotency_key:c.id,call_id:c.id,notes:c.note?'Requested a call before the visit':''})});
 }
 if(k==='note')c.note=true;
 if(k==='decline')c.note=false;
 c.last=key;c.tags.add(key);
 if(['bye','no','done','urgent','missing'].includes(key)){
  c.closed=true;
  const status=key==='done'?'Booked':key==='bye'?'Declined':key==='no'?'Not booked':'Ended';
  await api('/sales-result',{method:'POST',body:JSON.stringify({id:c.id,clinic_id:c.clinic,caller:'Taylor Demo',started_at:c.at,duration_seconds:Math.round((Date.now()-Date.parse(c.at))/1000),status,outcome:[c.engine||'Aura-2',c.tone,...c.tags,c.saved?'Dental consultation · '+c.slot.label:'No booking',c.saved&&c.note?'Call before visit':''].filter(Boolean).join(' · ')})});
 }
 return key;
}
function begin(tone,clinic){return {tone,clinic,at:new Date().toISOString(),id:crypto.randomUUID(),tags:new Set(),last:'hello'}}
return {copy,common,words,next,slot,respond,begin}
})();
if(typeof module!=='undefined')module.exports=Aura;
