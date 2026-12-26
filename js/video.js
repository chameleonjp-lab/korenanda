/* 描いたコマを動画ファイルにする */
const type=window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&['video/mp4;codecs=avc1.640028','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
/* 1コマずつ正確な時刻を付けて書き出すので、端末が遅くても動画はなめらかになる(毎秒60コマ) */
const FPS=60;
async function encode(c,shot,secs,say){
  if(!window.VideoEncoder||!window.Mp4Muxer)return null;
  let conf=null;
  for(const codec of['avc1.64002a','avc1.4d002a','avc1.42002a']){const o={codec,width:c.width,height:c.height,bitrate:12e6,framerate:FPS};
    try{if((await VideoEncoder.isConfigSupported(o)).supported){conf=o;break}}catch{}}
  if(!conf)return null;
  let bad=null;const target=new Mp4Muxer.ArrayBufferTarget(),mux=new Mp4Muxer.Muxer({target,video:{codec:'avc',width:c.width,height:c.height,frameRate:FPS},fastStart:'in-memory'});
  const enc=new VideoEncoder({output:(k,m)=>mux.addVideoChunk(k,m),error:e=>bad=e});enc.configure(conf);
  try{const n=Math.round(secs*FPS);
    for(let i=0;i<n;i++){if(bad)throw bad;shot(i/FPS);const f=new VideoFrame(c,{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)});enc.encode(f,{keyFrame:i%FPS===0});f.close();
      if(i%6===0){say(i/n);await new Promise(r=>setTimeout(r))}while(enc.encodeQueueSize>8&&!bad)await new Promise(r=>setTimeout(r,4))}
    await enc.flush();if(bad)throw bad;enc.close();mux.finalize();return new Blob([target.buffer],{type:'video/mp4'})}
  catch{try{enc.close()}catch{}return null}
}
async function record(c,shot,secs,say){ /* 上の方法が使えないブラウザ用: 再生しながら録画 */
  if(!type)throw 0;
  const rec=new MediaRecorder(c.captureStream(FPS),{mimeType:type,videoBitsPerSecond:12e6}),parts=[];rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
  const ended=new Promise((ok,ng)=>{rec.onstop=ok;rec.onerror=ng});shot(0);rec.start(500);const t0=performance.now();
  await new Promise(ok=>{const tick=()=>{const t=(performance.now()-t0)/1000;shot(t);say(t/secs);t<secs?requestAnimationFrame(tick):ok()};tick()});
  rec.stop();await ended;const b=new Blob(parts,{type:type.split(';')[0]});if(!b.size)throw 0;return b;
}
