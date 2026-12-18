let model,lib,stop;
// Resume large downloads after a network interruption. Only intercept this pinned model.
const nativeFetch=self.fetch.bind(self);
const size=786156820, part=4*1024*1024;
self.fetch=async (input,options)=>{
  const url=String(input.url||input);
  if(!url.endsWith('/22942cb7d7ba4cc81bb4673549ca4d4614469b5e/onnx/model_q4.onnx'))return nativeFetch(input,options);
  const cache=await caches.open('sales-qwen-v1').catch(()=>null);
  const bytes=new Uint8Array(size);
  let next=0,loaded=0;
  async function download(){
    while(next<size){
      const start=next;next+=part;
      const end=Math.min(start+part,size);
      const key=url+'?part='+start;
      let piece=await cache?.match(key);
      if(!piece){
        for(let attempt=0;attempt<3;attempt++){
          try{
            const response=await nativeFetch(url,{headers:{Range:'bytes='+start+'-'+(end-1)},signal:AbortSignal.timeout(120000)});
            if(response.status!==206){await response.body?.cancel();throw Error('Range unavailable');}
            const data=await response.arrayBuffer();
            if(data.byteLength!==end-start)throw Error('Incomplete part');
            piece=new Response(data);
            if(cache)await cache.put(key,piece.clone()).catch(()=>{});
            break;
          }catch(error){if(attempt===2)throw error;}
        }
      }
      bytes.set(new Uint8Array(await piece.arrayBuffer()),start);
      loaded+=end-start;
      postMessage({progress:Math.floor(loaded*1000/size)/10});
    }
  }
  await Promise.all(Array.from({length:4},download));
  return new Response(bytes,{headers:{'Content-Length':String(size)}});
};
async function load(){
  lib=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
  lib.env.allowLocalModels=false;lib.env.useBrowserCache=false;
  lib.env.backends.onnx.wasm.numThreads=self.crossOriginIsolated?3:1;
  model=await lib.pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{
    revision:'22942cb7d7ba4cc81bb4673549ca4d4614469b5e',dtype:'q4',
    progress_callback:p=>{
      if(p.status==='progress'&&p.file.endsWith('.onnx'))postMessage({progress:Math.floor(p.progress*10)/10});
    }
  });
  postMessage({ready:true});
}
onmessage=async({data})=>{
  try{
    if(data.init)return await load();
    if(data.cancel){stop?.interrupt();return;}
    const {id,messages}=data;
    stop=new lib.InterruptableStoppingCriteria();
    const streamer=new lib.TextStreamer(model.tokenizer,{skip_prompt:true,skip_special_tokens:true,
      callback_function:chunk=>postMessage({id,chunk})});
    await model(messages,{max_new_tokens:54,do_sample:false,streamer,stopping_criteria:[stop]});
    postMessage({id,end:true});
  }catch(e){postMessage({error:String(e)})}
};
