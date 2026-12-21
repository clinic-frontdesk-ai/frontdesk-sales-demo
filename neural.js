const Neural=(()=>{
 let ctx,w,epoch=0,id=0,next=0,loaded=false;
 const jobs=new Map(),playing=new Set();
 function status(s){document.querySelectorAll('[data-neural]').forEach(el=>el.textContent=s)}
 function stop(){
   epoch++;w?.postMessage({cancel:true,epoch});
   playing.forEach(s=>s.stop());playing.clear();next=0;
   for(const j of jobs.values()){clearTimeout(j.timer);j.resolve(false)}
   jobs.clear();status(loaded?'Voice ready':'Voice stopped');
 }
 function unlock(){
   ctx ||=new AudioContext();
   if(ctx.state!=='running')ctx.resume();
 }
 function boot(){
   if(w)return;
   w=new Worker('./voice-worker.js?v=2',{type:'module'});
   w.postMessage({cancel:true,epoch});
   w.onerror=()=>{stop();w.terminate();w=null;loaded=false;status('Voice worker unavailable. Check browser support.')};
   w.onmessage=({data:d})=>{
     if(d.load!=null){if(jobs.size)status('Loading voice · '+d.load+'%');return}
     const j=jobs.get(d.id);if(!j)return;
     if(d.error){console.warn('Kokoro',d.error);j.fail();return}
     if(d.audio){
       const buf=ctx.createBuffer(1,d.audio.length,24000);buf.copyToChannel(d.audio,0);
       const s=ctx.createBufferSource();s.buffer=buf;s.connect(ctx.destination);
       next=Math.max(ctx.currentTime,next);s.start(next);next+=buf.duration;playing.add(s);j.pending++;
       if(!j.started){j.started=true;j.start();loaded=true;status('Speaking · Kokoro')}
       s.onended=()=>{playing.delete(s);j.pending--;j.done()};
     }
     if(d.end){j.end=true;j.done()}
   };
 }
 function speak(text,opt={},start=()=>{}){
   try{unlock();boot()}catch{status('Voice unsupported');return Promise.resolve(false)}
   const key=++id;
   status(loaded?'Preparing speech…':'Loading neural voice · first run ≈ 115 MB');
   return new Promise(resolve=>{
     const j={pending:0,resolve,start,fail(){clearTimeout(j.timer);jobs.delete(key);status('Voice unavailable · check connection or retry');resolve(false)},
     done(){if(j.end&&!j.pending&&jobs.has(key)){if(!j.started)return j.fail();clearTimeout(j.timer);jobs.delete(key);if(!jobs.size)status('Voice ready');resolve(true)}}};
     j.timer=setTimeout(j.fail,150000);jobs.set(key,j);
     w.postMessage({epoch,id:key,text:text.slice(0,700).replace(/(\d)\.(\d)/g,'$1 point $2'),voice:opt.voice||'af_heart',speed:Number(opt.speed)||1});
   })
 }
 return {speak,stop,unlock};
})();
