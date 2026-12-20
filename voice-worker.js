let model,epoch=0,queue=Promise.resolve();
onmessage=({data:d})=>{
  if(d.cancel){epoch=d.epoch;return}
  queue=queue.then(async()=>{
    if(d.epoch!==epoch)return;
    if(!model){
      const {KokoroTTS}=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js');
      model=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{device:'wasm',dtype:'q8',progress_callback:p=>{
        if(p.status==='progress'&&p.total>5e7)postMessage({load:Math.round(p.progress)});
      }});
    }
    for(const sentence of d.text.match(/[^.!?]+[.!?]*|[.!?]+/g)||[]){
      if(d.epoch!==epoch)return;
      if(!/[a-z0-9]/i.test(sentence))continue;
      const speed=d.speed*(/worry|stress|sorry|understand|nervous|frustrating/i.test(sentence)?.93:/[?]$/.test(sentence)?1.02:1);
      const {audio}=await model.generate(sentence.trim(),{voice:d.voice,speed});
      if(d.epoch===epoch)postMessage({id:d.id,audio},[audio.buffer]);
    }
    postMessage({id:d.id,end:true});
  }).catch(e=>postMessage({id:d.id,error:String(e.message).slice(0,140)}));
};
