/* BGMと効果音。音源ファイルは使わず、その場で音を作って鳴らす */
const Sound=(()=>{
const hz=n=>440*2**((n-69)/12); /* 60=ド(C4) */
const noises=new WeakMap();
function noise(c){
  let b=noises.get(c);if(b)return b;
  b=c.createBuffer(1,c.sampleRate,c.sampleRate);const d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  noises.set(c,b);return b;
}
/* 音を1つ。f=高さ d=長さ g=大きさ a=立ち上がり hold=伸ばすか(しないと鳴ってすぐ減る) cut=高い音を削る to=高さを動かす vib=ゆらす */
function tone(c,out,t,{f,d=.2,type='sine',g=.2,a=.004,hold=false,cut,to,vib}){
  const o=c.createOscillator(),e=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
  e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(g,t+a);
  if(hold){e.gain.setValueAtTime(g,Math.max(t+a,t+d-.05));e.gain.linearRampToValueAtTime(0,t+d)}else{e.gain.exponentialRampToValueAtTime(g*.001,t+d);e.gain.linearRampToValueAtTime(0,t+d+.01)}
  let last=o;if(cut){const l=c.createBiquadFilter();l.type='lowpass';l.frequency.value=cut;o.connect(l);last=l}
  last.connect(e).connect(out);
  if(vib){const v=c.createOscillator(),w=c.createGain();v.frequency.value=6;w.gain.value=vib;v.connect(w).connect(o.frequency);v.start(t+.12);v.stop(t+d+.02)}
  o.start(t);o.stop(t+d+.02);
}
/* ザッという音。シンバルや小太鼓に使う */
function hiss(c,out,t,{d=.05,g=.1,low=6000}){
  const s=c.createBufferSource(),h=c.createBiquadFilter(),e=c.createGain();s.buffer=noise(c);s.loop=true;h.type='highpass';h.frequency.value=low;
  e.gain.setValueAtTime(g,t);e.gain.exponentialRampToValueAtTime(g*.001,t+d);s.connect(h).connect(e).connect(out);s.start(t,Math.random()*.5);s.stop(t+d+.02);
}
const drum=(c,out,t,g=.5)=>tone(c,out,t,{f:150,to:45,d:.22,g});
const brass=(c,out,t,ns,d,g=.09)=>{for(const n of ns)for(const k of[.997,1.003])tone(c,out,t,{f:hz(n)*k,d,type:'sawtooth',g,a:.02,hold:true,cut:2600})};
const bell=(c,out,t,n,d=.5,g=.22)=>{tone(c,out,t,{f:hz(n),d,g});tone(c,out,t,{f:hz(n)*3,d:d*.4,g:g*.25})};

/* ---- 効果音 ---- */
const SE={
  tap(c,o,t){tone(c,o,t,{f:900,to:1400,d:.08,g:.45})},
  /* 出題「デデン！」 */
  question(c,o,t){drum(c,o,t,.45);brass(c,o,t,[48,55],.1);drum(c,o,t+.15,.6);brass(c,o,t+.15,[48,55,60,63],.55);hiss(c,o,t+.15,{d:.4,g:.07})},
  /* マスが1回まわるごと。残りが減るほど高くなる */
  turn(c,o,t,p=0){tone(c,o,t,{f:520+520*p,d:.09,type:'triangle',g:.5})},
  /* だれも答えないまま絵が完成 */
  whole(c,o,t){[72,76,79,84].forEach((n,i)=>bell(c,o,t+i*.07,n,.4,.2))},
  /* 正解「ピンポンピンポン」 */
  right(c,o,t){[88,84,88,84].forEach((n,i)=>bell(c,o,t+i*.15,n,i===3?.8:.4,.26))},
  /* 不正解のブザー「ブブー」 */
  wrong(c,o,t){for(const[s,d]of[[0,.15],[.22,.65]])for(const f of[116,123,233])tone(c,o,t+s,{f,d,type:'square',g:.11,a:.005,hold:true,cut:1500})},
  /* 結果発表のファンファーレ */
  fanfare(c,o,t,end=1.3){
    [[0,[67],.11],[.13,[67],.11],[.26,[67],.11],[.39,[67,72,76],.42],[.85,[65,69,74],.2],[1.08,[67,71,74],.2],[1.31,[67,72,76,79],end]].forEach(([s,n,d])=>brass(c,o,t+s,n,d,.07));
    for(const s of[0,.13,.26])hiss(c,o,t+s,{d:.07,g:.09,low:2500});
    drum(c,o,t+.39);drum(c,o,t+1.31,.6);hiss(c,o,t+.39,{d:.5,g:.07});hiss(c,o,t+1.31,{d:end,g:.11,low:5000});
  },
  /* 全問正解。もり上がって、上の音まで上がる */
  perfect(c,o,t){
    SE.fanfare(c,o,t);const u=t+1.95;
    for(let i=0;i<8;i++)hiss(c,o,u+i*.055,{d:.06,g:.03+.012*i,low:2500});
    [[.45,[69,74,77],.2],[.68,[71,74,79],.2],[.91,[72,76,79,84],1.9]].forEach(([s,n,d])=>brass(c,o,u+s,n,d,.07));
    drum(c,o,u+.45);drum(c,o,u+.91,.65);hiss(c,o,u+.91,{d:1.8,g:.13,low:5000});
    [84,88,91,96,91,96,100,96].forEach((n,i)=>bell(c,o,u+.95+i*.11,n,.5,.09));
  },
  /* 1問も当たらなかったとき。しょんぼり下がる */
  zero(c,o,t){[[0,58,.3],[.36,57,.3],[.72,56,.3],[1.08,55,1.1]].forEach(([s,n,d],i)=>{for(const k of[1,2])tone(c,o,t+s,{f:hz(n)*k,d,type:'sawtooth',g:k===1?.15:.05,a:.03,hold:true,cut:1400,vib:i===3?7:0})})},
};

/* ---- BGM: 8分音符ごとに、鳴らす音を決める ---- */
const SONGS={
  /* トップ: 明るくはずむ曲 */
  home:{beat:.235,play(c,o,t,i){
    const bar=(i>>3)%8,s=i%8,ch=[[48,52,55],[45,48,52],[41,45,48],[43,47,50]][bar%4];
    const tune=[76,0,79,0,84,0,79,76, 81,0,76,0,72,0,76,0, 77,0,81,0,84,0,81,77, 79,0,83,0,86,0,0,0,
                76,79,84,0,83,84,79,0, 81,84,88,0,84,0,81,0, 81,0,84,81,77,0,81,0, 83,0,79,0,84,0,0,0][i%64];
    if(tune)tone(c,o,t,{f:hz(tune),d:.3,type:'triangle',g:.15});
    if(s%4===0)tone(c,o,t,{f:hz(ch[s?2:0]-(s?12:0)),d:.3,type:'triangle',g:.26});
    if(s%4===2)for(const n of ch)tone(c,o,t,{f:hz(n+12),d:.14,type:'triangle',g:.055});
    if(s%4===0)drum(c,o,t,.16);if(s%2)hiss(c,o,t,{d:.035,g:.03});
  }},
  /* クイズ中: 時計のように刻む、考える曲。絵がそろってくると音が増える */
  quiz:{beat:.25,play(c,o,t,i,hot){
    const bar=(i>>3)%8,s=i%8,[r,ch]=[[45,[69,72,76]],[45,[69,72,76]],[41,[69,72,77]],[41,[69,72,77]],[38,[69,74,77]],[38,[69,74,77]],[40,[68,71,76]],[40,[68,71,74]]][bar];
    if([1,0,0,1,0,0,1,0][s])tone(c,o,t,{f:hz(r),d:.3,type:'triangle',g:.3});
    const p=[0,-1,1,-1,2,-1,1,2][s];if(p>=0)tone(c,o,t,{f:hz(ch[p]),d:.22,type:'triangle',g:.11});
    if(s%2===0)tone(c,o,t,{f:s%4?1500:1900,d:.03,type:'square',g:.022});
    if(s%4===0)drum(c,o,t,.18);
    if(hot>.55){hiss(c,o,t,{d:.03,g:.03});hiss(c,o,t+.125,{d:.03,g:.018});if(s%2)tone(c,o,t,{f:hz(ch[(i>>1)%3]+12),d:.16,type:'triangle',g:.05})}
  }},
};

/* ---- 動画に付ける音。長さsecs秒ぶんを、まとめて作る ----
   1回動くたびにドレミ…と1つずつ上がり、絵が完成した時(end秒)から3秒のファンファーレ */
const FANFARE=3;
async function forVideo({head,steps,speed,end,secs}){
  const A=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!A)return null;
  const rate=48000,c=new A(2,Math.ceil(secs*rate),rate),o=c.createDynamicsCompressor();o.threshold.value=-14;o.ratio.value=6;o.connect(c.destination);
  const low=steps>15?48:60,scale=[0,2,4,5,7,9,11]; /* 回数が多い時は、低いドから始める */
  for(let k=0;k<steps;k++)bell(c,o,head+k*speed,low+12*Math.floor(k/7)+scale[k%7],Math.min(.6,Math.max(.25,speed*1.2)),.3);
  SE.fanfare(c,o,end,FANFARE-1.31-.05);
  const b=await c.startRendering();let top=0;
  for(let n=0;n<2;n++)for(const v of b.getChannelData(n))top=Math.max(top,Math.abs(v));
  if(top)for(let n=0;n<2;n++){const d=b.getChannelData(n);for(let i=0;i<d.length;i++)d[i]*=.85/top}
  return b;
}

/* ---- 鳴らす仕組み ---- */
let ac=null,out=null,mute=false,want=null,now=null,hot=0;
try{mute=localStorage.getItem(KEY+'-mute')==='1'}catch{}
const quiet=()=>mute||document.hidden;
/* ブラウザは、画面を1度押すまで音を出せない。最初に押された時に用意する */
function wake(){
  if(mute)return;
  if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    try{ac=new A()}catch{return}
    out=ac.createDynamicsCompressor();out.threshold.value=-14;out.ratio.value=6;const v=ac.createGain();v.gain.value=.8;out.connect(v).connect(ac.destination);setTimeout(sync,150)}
  if(ac.state!=='running'&&!document.hidden)ac.resume().catch(()=>{});
}
for(const e of['click','touchend','keydown'])addEventListener(e,wake,true);
function halt(fade=.25){
  if(!now)return;clearInterval(now.timer);const g=now.gain.gain,t=ac.currentTime;g.cancelScheduledValues(t);g.setTargetAtTime(0,t,fade/4);const old=now.gain;setTimeout(()=>old.disconnect(),fade*1000+300);now=null;
}
/* 今かけたい曲(want)に合わせる */
function sync(){
  if(!ac)return;const name=mute?null:want;if((now?.name||null)===name)return;
  halt();if(!name)return;
  const gain=ac.createGain(),song=SONGS[name],me=now={name,gain,i:0,t:ac.currentTime+.08};gain.gain.value=LEVEL;gain.connect(out);
  const fill=()=>{if(now!==me||ac.state!=='running')return;if(me.t<ac.currentTime)me.t=ac.currentTime+.05; /* 止まっていた分は飛ばす */
    while(me.t<ac.currentTime+.4){song.play(ac,gain,me.t,me.i++,hot);me.t+=song.beat}};
  me.timer=setInterval(fill,100);fill();
}
const LEVEL=.5;
document.addEventListener('visibilitychange',()=>{if(ac)(quiet()?ac.suspend():ac.resume()).catch(()=>{})});
return{
  SE,SONGS,forVideo,FANFARE,
  play(name,p){if(ac&&!quiet())SE[name](ac,out,ac.currentTime+.01,p)},
  bgm(name){want=name;hot=0;sync()},
  /* 答えたあとなど、効果音を聞かせたい間はBGMを小さくする */
  duck(on){if(now)now.gain.gain.setTargetAtTime(on?LEVEL*.25:LEVEL,ac.currentTime,.08)},
  heat(p){hot=p},
  get muted(){return mute},
  toggle(){mute=!mute;try{localStorage.setItem(KEY+'-mute',mute?'1':'0')}catch{}
    if(mute){sync();if(ac)ac.suspend().catch(()=>{})}else{wake();setTimeout(sync,150)}return mute},
};
})();
