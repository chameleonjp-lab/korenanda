/* 描いたコマを動画ファイルにする */
const type=window.MediaRecorder?.isTypeSupported&&HTMLCanvasElement.prototype.captureStream&&['video/mp4;codecs=avc1.64002a,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
/* 1コマずつ正確な時刻を付けて書き出すので、端末が遅くても動画はなめらかになる(毎秒60コマ) */
const FPS=60;
/* 音を動画に入れられる形を探す。AACが使えなければOpus、どちらもだめならnull */
async function soundConf(){
  if(!window.AudioEncoder)return null;
  for(const[codec,name]of[['mp4a.40.2','aac'],['opus','opus']]){const o={codec,sampleRate:48000,numberOfChannels:2,bitrate:192000};
    try{if((await AudioEncoder.isConfigSupported(o)).supported)return[o,name]}catch{}}
  return null;
}
async function addSound(mux,conf,b){
  let bad=null;const enc=new AudioEncoder({output:(k,m)=>mux.addAudioChunk(k,m),error:e=>bad=e});enc.configure(conf);
  try{for(let i=0;i<b.length;i+=4800){if(bad)throw bad;const n=Math.min(4800,b.length-i),d=new Float32Array(n*2);for(let k=0;k<2;k++)d.set(b.getChannelData(k).subarray(i,i+n),k*n);
      const a=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i*1e6/48000),data:d});enc.encode(a);a.close()}
    await enc.flush();if(bad)throw bad}finally{try{enc.close()}catch{}}
}
/* sound=付ける音(なければ無音の動画)。音を入れられない時はnullを返し、別の方法に任せる */
async function encode(c,shot,secs,say,sound,ac){
  if(!window.VideoEncoder||!window.Mp4Muxer)return null;
  let conf=null;
  for(const codec of['avc1.64002a','avc1.4d002a','avc1.42002a']){const o={codec,width:c.width,height:c.height,bitrate:12e6,framerate:FPS};
    try{if((await VideoEncoder.isConfigSupported(o)).supported){conf=o;break}}catch{}}
  if(!conf)return null;
  let bad=null;const target=new Mp4Muxer.ArrayBufferTarget(),mux=new Mp4Muxer.Muxer({target,video:{codec:'avc',width:c.width,height:c.height,frameRate:FPS},audio:{codec:ac[1],numberOfChannels:2,sampleRate:48000},fastStart:'in-memory',firstTimestampBehavior:'cross-track-offset'});
  const enc=new VideoEncoder({output:(k,m)=>mux.addVideoChunk(k,m),error:e=>bad=e});enc.configure(conf);
  try{await addSound(mux,ac[0],sound);const n=Math.round(secs*FPS);
    for(let i=0;i<n;i++){if(bad)throw bad;shot(i/FPS);const f=new VideoFrame(c,{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)});enc.encode(f,{keyFrame:i%FPS===0});f.close();
      if(i%6===0){say(i/n);await new Promise(r=>setTimeout(r))}while(enc.encodeQueueSize>8&&!bad)await new Promise(r=>setTimeout(r,4))}
    await enc.flush();if(bad)throw bad;enc.close();mux.finalize();return new Blob([target.buffer],{type:'video/mp4'})}
  catch{try{enc.close()}catch{}return null}
}
/* 上の方法が使えないブラウザ用: 再生しながら録画する。live=音を流すための部品(AudioContext) */
async function record(c,shot,secs,say,sound,live){
  if(!type||!live)throw new Error('recorder');
  await Promise.race([live.resume(),new Promise(r=>setTimeout(r,1000))]);
  if(live.state!=='running')throw new Error('audio');
  const to=live.createMediaStreamDestination(),play=live.createBufferSource();
  play.buffer=sound;
  play.connect(to);
  const film=c.captureStream(FPS),parts=[];
  try{
    film.addTrack(to.stream.getAudioTracks()[0]);
    const rec=new MediaRecorder(film,{mimeType:type,videoBitsPerSecond:12e6});
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    const ended=new Promise(resolve=>{
      rec.onstop=()=>resolve(true);
      rec.onerror=()=>resolve(false);
    });
    shot(0);
    rec.start(500);
    const startTime=live.currentTime;
    play.start(startTime);
    try{
      // 録画の描画も音声と同じ時計で進める。
      while(rec.state==='recording'){
        if(live.state!=='running')throw new Error('audio interrupted');
        const t=live.currentTime-startTime;
        shot(t);say(t/secs);
        if(t>=secs)break;
        await new Promise(requestAnimationFrame);
      }
    }finally{
      if(rec.state!=='inactive')rec.stop();
      play.stop();
    }
    if(!await ended||!parts.length)throw new Error('recording');
    return new Blob(parts,{type:type.split(';')[0]});
  }finally{
    for(const track of film.getTracks())track.stop();
  }
}
