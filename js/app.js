/* 画面の切りかえ、クイズ、自分でつくる */
{
const {t:msg,answer:translate}=I18n;
const decimal=n=>n.toLocaleString(I18n.lang,{minimumFractionDigits:1,maximumFractionDigits:1});
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(KEY+k);localStorage.setItem(KEY+k,v)}catch{}return null};
const openImage=src=>new Promise((ok,ng)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=ng;im.src=src});
function toCanvas(im,max=1600){
  const w=im.naturalWidth||1000,h=im.naturalHeight||1000,k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);return c;
}
async function readFile(f){
  if(!f||(f.type&&!f.type.startsWith('image/')))throw new Error('type');
  const u=URL.createObjectURL(f);try{return toCanvas(await openImage(u))}finally{URL.revokeObjectURL(u)}
}
const thumb=(img,w=160,h=120)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const k=Math.max(w/img.width,h/img.height);c.getContext('2d').drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k);return c};

/* ---- 画面の切りかえ ---- */
/* クイズ全問の動き方。トップの「？」の札と、「自分でつくる」の最初の設定も同じ */
const quizLook={mode:'move',move:'slide',reveal:'last',cols:60,steps:30,speed:.4,soft:50};
let visit=0,cancel=false,playRequested=false;
const usedPictures=new Set();
const names=['home','game','make'];
const go=n=>{if((location.hash.slice(1)||'home')===n)show();else location.hash=n==='home'?'':n};
function show(){
  const n=location.hash.slice(1);scr=names.includes(n)?n:'home';visit++;stop();if(busy)cancel=true;
  $('view').style.visibility='';
  $('player').pause();
  for(const i of names)$(i).hidden=i!==scr;
  $(scr+'-slot').append($('view'));
  Sound.bgm(scr==='home'?'home':null);scrollTo(0,0);({home:openHome,game:newGame,make:openMake})[scr]();
  playRequested=false;
}
$('go-game').onclick=()=>{playRequested=true;go('game')};
$('go-make').onclick=()=>go('make');
for(const b of document.querySelectorAll('[data-home]'))b.onclick=()=>go('home');
addEventListener('hashchange',show);
/* 音のあり・なし。ほかのボタンは、押すと小さく鳴る(すぐ別の音が鳴るものは除く) */
const muteLook=()=>{$('mute').setAttribute('aria-pressed',!Sound.muted);$('mute').title=msg('sound')};muteLook();
$('mute').onclick=()=>{Sound.toggle();muteLook()};
addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('#ans')&&!['again','go-game'].includes(b.id))Sound.play('tap')});
function tell(left,end){if(scr==='make')makeInfo(left,end);else if(scr==='game')gameInfo(left)}
window.tell=tell;

/* ---- トップに出るたびに、端末に残った古いファイルを最新のものへ置きかえる ----
   ブラウザの控え(キャッシュ)をサーバーと突き合わせ、中身が変わっていたら開き直す。
   変わっていない物は落とし直さない。最高点や設定(localStorage)には触らない。通信できない時は今のまま遊べる */
const freshen=(()=>{
  if(!/^https?:$/.test(location.protocol))return async()=>{};
  const page=location.href.split('#')[0],folder=new URL('.',page).href,known=new Map();
  let changed=false,checking=null;
  const read=async(url,cache)=>{
    const r=await fetch(url,{cache});if(!r.ok)throw new Error(r.status);
    const d=new Uint8Array(await r.arrayBuffer());let h=0;for(const v of d)h=Math.imul(h,31)+v|0;return d.length+':'+h;
  };
  /* 今使っているファイルの中身を覚えておく */
  const files=(async()=>{
    if(document.readyState!=='complete')await new Promise(ok=>addEventListener('load',ok,{once:true}));
    const list=[page,...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(e=>e.src||e.href).filter(u=>u.startsWith(folder))];
    await Promise.all(list.map(async u=>{try{known.set(u,await read(u,'force-cache'))}catch{}}));return list;
  })();
  async function check(){
    const list=await files,pics=[...usedPictures].map(u=>new URL(u,folder).href);usedPictures.clear();
    await Promise.all([...list,...pics].map(async u=>{try{
      const before=known.get(u)??await read(u,'force-cache');
      if(await read(u,'no-cache')!==before)changed=true;
    }catch{}}));
  }
  /* 作った動画や入力した文が消えるときは、開き直さない */
  const working=()=>film||[...document.querySelectorAll('#make input[type=text]')].some(e=>e.value);
  return async()=>{
    await(checking??=check().finally(()=>{checking=null}));
    if(!changed||scr!=='home'||working())return;
    try{const k=KEY+'-reload',t=+sessionStorage.getItem(k);if(Date.now()-t<6e4)return;sessionStorage.setItem(k,Date.now())}catch{return} /* 開き直しをくり返さない */
    location.reload();
  };
})();
addEventListener('pageshow',e=>{if(e.persisted&&scr==='home')freshen()});

/* ---- トップ: 「？」の札がくり返し動く ---- */
function homeText(){
  const best=+store('-best2')||0;$('best').textContent=best?msg('best',best):'';$('best').hidden=!best;
}
function openHome(){
  homeText();freshen();
  const me=visit;
  const loop=()=>{if(me!==visit)return;pict=blank;S={...quizLook};restart(true);fill();
    start({from:0,to:S.steps,T:-1/S.speed,auto:true,then:()=>setTimeout(loop,1800)})};
  loop();
}

/* ---- クイズ ---- */
// 実験場の共通送信処理が受け取るまで、開始時刻と同じIDを保持する。
const recordStart=(()=>{
  if(location.origin!=='https://chameleonjp.com'||!['/korenanda/','/korenanda/index.html'].includes(location.pathname))return ()=>{};
  const prefix='korenanda:pending:',pending=new Map();
  const sender='/chameleonjp_lab/play-start.js?v=7c43f48cf941';
  let record,sending=false,timer,attempt=0;
  async function flush(){
    if(sending||navigator.onLine===false)return;
    clearTimeout(timer);sending=true;
    try{
      record??=(await import(attempt?sender+'&retry='+attempt:sender)).recordPlayStart;
      for(const [id,startedAt] of pending){
        if(!record('korenanda',{id,startedAt}))continue;
        pending.delete(id);
        try{localStorage.removeItem(prefix+id)}catch{}
      }
    }catch{}finally{
      sending=false;
      if(pending.size)timer=setTimeout(flush,5000*2**Math.min(attempt++,5));
      else attempt=0;
    }
  }
  function recover(){
    try{
      for(const key of Object.keys(localStorage)){
        if(!key.startsWith(prefix))continue;
        const id=key.slice(prefix.length),time=Number(localStorage.getItem(key));
        if(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)&&
           Number.isSafeInteger(time)&&time>0&&time<=Date.now()+60000)pending.set(id,time);
      }
    }catch{}
    flush();
  }
  addEventListener('online',recover);
  addEventListener('pageshow',recover);
  return ()=>{
    try{
      const id=crypto.randomUUID(),time=Date.now();
      pending.set(id,time);
      try{localStorage.setItem(prefix+id,String(time))}catch{}
      flush();
    }catch{}
  };
})();
const ROUND=5;let G=null;
function newGame(manual=playRequested){
  scrollTo(0,0);
  $('play').hidden=false;$('empty').hidden=true;$('result').hidden=true;
  $('ans').textContent='';$('say').textContent='';$('now').textContent='';
  $('qno').textContent=msg('loading');$('view').style.visibility='hidden';
  let seen=[];try{seen=JSON.parse(store('-seen')||'[]')}catch{}
  if(!Array.isArray(seen))seen=[];
  let shown=[];try{shown=JSON.parse(store('-shown')||'[]')}catch{}
  if(!Array.isArray(shown))shown=[];
  const pool=shuf(QUIZ.slice()).sort((a,b)=>seen.indexOf(a.no)-seen.indexOf(b.no)); /* 最近出た問題は後ろへ */
  G={pool,seen,shown,used:new Set(),next:null,i:0,res:[],q:null,done:true,manual};ask();
}
/* 次の問題を出し、4つの選択肢のどれを正解にするか決める。
   しばらく見ていない絵を先に選び、1回の5問の中では同じ絵を2度使わない */
function nextQuestion(){
  for(let q;q=G.pool.shift();){
    const a=shuf(q.words.filter(w=>!G.used.has(w))).sort((x,y)=>G.shown.indexOf(x)-G.shown.indexOf(y))[0];
    if(!a)continue;
    G.used.add(a);usedPictures.add(PICTURES.get(a));
    return {no:q.no,a,words:q.words,img:PICTURES.get(a)};
  }
}
async function ask(){
  const me=visit;let img=null,q;
  while(me===visit&&!img&&(q=G.next||nextQuestion())){G.next=null;try{img=toCanvas(await openImage(q.img))}catch{}} /* 開けない画像は飛ばす */
  if(me!==visit)return;
  if(!img){
    Sound.bgm(null);$('play').hidden=true;$('empty').hidden=false;
    return;
  }
  G.seen=[...G.seen.filter(n=>n!==q.no),q.no].slice(-Math.floor(QUIZ.length*.9));store('-seen',JSON.stringify(G.seen));
  G.shown=[...G.shown.filter(n=>n!==q.a),q.a];store('-shown',JSON.stringify(G.shown));
  Object.assign(G,{q,img,done:false,miss:[],time:0});pict=img;S={...quizLook};
  $('qno').textContent=msg('question',G.i+1,ROUND);$('say').textContent=G.i?'':msg('prompt');$('view').style.visibility='';
  $('ans').replaceChildren(...shuf(q.words.slice()).map((word,i)=>{
    const b=node('button',translate(word));
    if(word===q.a)G.correctButton=b;
    b.dataset.number=i+1;
    b.setAttribute('aria-keyshortcuts',String(i+1));
    b.onclick=()=>answer(word,b);
    return b;
  }));
  restart(true);fill();heard=0;Sound.bgm('quiz');Sound.duck(false);Sound.play('question');start({from:0,to:S.steps,T:-1/S.speed,auto:true,then:timeUp});clock();
  if(G.manual&&G.i===0)recordStart();
  if(G.i+1<ROUND&&(G.next=nextQuestion()))new Image().src=G.next.img; /* 次の絵を先に読み込み、待たせない */
}
/* 点数 = 速さの点 × 何回目で当てたか
   速さ: 動く前は100点。絵がそろう時に40点まで下がる。それまでに当たらなければ不正解で0点
   回数: 1回目はそのまま、2回目は4割、3回目は1割、4回目は残り1つなので0点。
   絵を見ずに順番に押すと平均37点ほどで、そろうまで待って1回で当てる40点より低い */
const TRY=[1,.4,.1,0];
const pace=()=>run?100-60*clamp(run.T/endOf(S.steps),0,1):40;
const points=()=>Math.round(pace()*TRY[G.miss.length]);
/* 答えを待つ間、毎コマ時間を進めて、今の点を見せる。画面を隠している間は進まない */
function clock(){
  const g=G,q=G.q;let last=null;
  const tick=now=>{
    if(G!==g||g.q!==q||g.done||scr!=='game')return;
    const dt=last===null?0:Math.min(100,now-last)/1000;last=now;g.time+=dt;
    const t=msg('now',points());if($('now').textContent!==t)$('now').textContent=t;requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
let heard=0; /* 音を鳴らし終えた回 */
function gameInfo(){
  if(!G||G.done)return;
  if(at>heard){heard=at;Sound.heat(at/S.steps);if(at<S.steps)Sound.play('turn',at/S.steps);else Sound.heat(0)}
}
addEventListener('keydown',e=>{
  if(scr!=='game'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.isComposing)return;
  if(/^[1-4]$/.test(e.key))$('ans').children[Number(e.key)-1]?.click();
});
function answer(t,btn){
  if(!G||G.done||btn.disabled||scr!=='game'||!$('ans').contains(btn))return;
  if(t!==G.q.a){ /* まちがい: その答えだけ消して、絵がそろうまで続ける */
    G.miss.push(t);btn.disabled=true;btn.className='ng';btn.textContent='× '+translate(t);
    Sound.play('wrong');Sound.duck(true);const g=G,q=G.q;setTimeout(()=>{if(G===g&&g.q===q&&!g.done)Sound.duck(false)},900);
    $('say').textContent=msg(G.miss.length<3?'retry':'one');return;
  }
  const p=points(),n=G.miss.length+1;G.done=true;G.res.push({q:G.q,img:G.img,p,n,time:G.time});Sound.duck(true);Sound.play('right');
  for(const b of $('ans').children){b.disabled=true;b.className=b===btn?'ok':'ng'}btn.textContent='○ '+translate(t);
  $('now').textContent=msg('total',G.res.reduce((s,r)=>s+r.p,0));$('say').textContent=msg('correct',n,p);
  if(run)run.rate=Math.max(1,(endOf(S.steps)-run.T)*S.speed/1.4); /* 答えたら、残りは早回しで見せる */
  if(run)run.then=goNext;else goNext();
}
/* 絵が完成して1秒たったら、自動で次の問題(最後は結果)へ進む */
function goNext(){const g=G,me=visit;setTimeout(()=>{if(G!==g||me!==visit)return;stop();if(++g.i<ROUND)ask();else finish()},1000)}
/* 当たらないまま絵が完成した: 不正解(0点)にして、正解を見せてから進む。n=0が不正解の印 */
function timeUp(){
  if(!G||G.done)return;
  G.done=true;G.res.push({q:G.q,img:G.img,p:0,n:0,time:G.time});Sound.duck(true);Sound.play('wrong');
  for(const b of $('ans').children){b.disabled=true;const ok=b===G.correctButton;b.className=ok?'ok':'ng'}
  $('now').textContent=msg('total',G.res.reduce((s,r)=>s+r.p,0));$('say').textContent=msg('timeout',translate(G.q.a));
  goNext();
}
function finish(){
  stop();const sum=G.res.reduce((s,r)=>s+r.p,0);if(sum>(+store('-best2')||0))store('-best2',sum);
  const hit=G.res.filter(r=>r.n===1).length,got=G.res.filter(r=>r.n);Sound.bgm(null);if(G.res.length)Sound.play(hit===G.res.length?'perfect':hit?'fanfare':'zero');
  $('play').hidden=true;$('result').hidden=false;
  scrollTo(0,0);
  $('total').replaceChildren(String(sum),node('small',' / '+ROUND*100));
  $('detail').textContent=msg('stats',got.length,hit)+(got.length?' · '+msg('average',decimal(got.reduce((s,r)=>s+r.time,0)/got.length)):'');
  $('score').replaceChildren(...G.res.map(r=>{
    const li=node('li'),d=node('div');
    d.append(node('b',translate(r.q.a)),node('span',msg('points',r.p)),node('small',r.n?msg('attempt',r.n,decimal(r.time)):msg('miss')));
    li.append(thumb(r.img,240,240),d);
    return li;
  }));
}
$('empty-go').onclick=$('again').onclick=()=>{visit++;newGame(true)};

/* ---- 自分でつくる ---- */
const M={...quizLook,q:'',a:'',w1:'',w2:'',w3:''};
let mine=null,film=null,ready=null;
try{const o=JSON.parse(store('')||'{}');if((o.v||0)<2){delete o.cols;delete o.speed}if((o.v||0)<3)delete o.mode;if((o.v||0)<4&&o.pic!=='mine')for(const k of['a','w1','w2','w3'])delete o[k]; /* 前の版の見本の答えは消す */
  // 旧版で自動入力された問題文は、未入力の見本として扱う。
  if((o.v===5&&!o.customQ)||((o.v||0)<5&&o.q===MESSAGES.ja.defaultQ))delete o.q;
  for(const k in M)if(typeof o[k]===typeof M[k])M[k]=o[k]}catch{}
const keep=()=>store('',JSON.stringify({...M,v:6}));
const words=['a','w1','w2','w3'];
function openMake(){
  S=M;
  ready??=(async()=>{const url=store('-img');if(url)try{mine=toCanvas(await openImage(url))}catch{}})();
  const me=visit;ready.then(()=>{if(me!==visit)return;pict=mine||blank;upText();restart(true);labels()});
}
function makeInfo(left,end){
  const auto=!!run?.auto,back=!!run?.back;
  for(const i of['left','mix','right'])$(i).disabled=busy||auto||back||end;
  $('auto').disabled=busy||back;$('auto').textContent=msg(auto?'stop':end?'replay':'auto');
  $('undo').disabled=busy||auto||back||at===0;$('reset').disabled=busy||back||(at===0&&!run);$('shuffle').disabled=busy;$('movie').disabled=busy;
  for(const e of document.querySelectorAll('#make aside input,#make aside button'))e.disabled=busy;
}
$('left').onclick=()=>turn(-1);$('right').onclick=()=>turn(1);$('mix').onclick=()=>turn(0);
$('auto').onclick=runAuto;$('undo').onclick=()=>{if(!run&&at)start({from:at-1,to:at,T:endOf(at),back:true})};
$('reset').onclick=()=>rewind();$('shuffle').onclick=()=>restart(true);
board.onclick=()=>{if(scr==='make'&&!busy)runAuto()};
addEventListener('keydown',e=>{if(scr!=='make'||e.target.matches('input,video')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='ArrowLeft')turn(-1);else if(e.key==='ArrowRight')turn(1);else return;e.preventDefault()});
function labels(){
  $('colsv').textContent=`${C} × ${R}`;$('softv').textContent=M.soft?M.soft+'%':msg('none');$('stepsv').textContent=M.steps;$('speedv').textContent=msg('seconds',decimal(M.speed));$('moveset').hidden=M.mode!=='move';
}
/* 何かを変えたら、作り終えた動画は古いので片づける */
function drop(){if(!film)return;$('share-video').onclick=null;URL.revokeObjectURL(film.url);film=null;$('player').removeAttribute('src');$('film').hidden=true;$('msg').textContent=''}
function apply(){keep();drop();restart(true);labels()}
for(const n of['mode','move','reveal'])for(const r of document.getElementsByName(n)){r.checked=r.value===M[n];r.onchange=()=>{M[n]=r.value;apply()}}
for(const n of['cols','steps','speed','soft']){const r=$(n);M[n]=clamp(M[n],+r.min,+r.max);r.value=M[n];r.oninput=()=>{M[n]=+r.value;if(n==='cols'||n==='steps')return apply();keep();drop();labels();if(n==='soft')size()}}
$('q').placeholder=msg('defaultQ');
for(const n of['q',...words]){$(n).value=M[n];$(n).oninput=()=>{M[n]=$(n).value;keep();drop()}}
const upText=()=>{$('uptext').textContent=msg(mine?'change':'upload')};
async function load(f){
  if(!f)return;if(busy){$('msg').textContent=msg('wait');return}
  $('msg').textContent=msg('reading');
  const me=visit;
  try{const c=await readFile(f);if(visit!==me||busy)return;mine=c;pict=c;try{store('-img',c.toDataURL('image/jpeg',.85))}catch{}
    upText();apply();$('msg').textContent=msg('read')}
  catch(e){$('msg').textContent=msg('badFile')}
}
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''};
addEventListener('paste',e=>{const f=e.clipboardData?.files?.[0];if(f&&scr==='make')load(f)});
addEventListener('dragover',e=>{e.preventDefault();if(scr==='make')$('wrap').classList.add('drop')});
addEventListener('dragleave',e=>{if(!e.relatedTarget)$('wrap').classList.remove('drop')});
addEventListener('drop',e=>{e.preventDefault();$('wrap').classList.remove('drop');if(scr==='make')load(e.dataTransfer.files[0])});

function save(blob,name){
  if(!blob)return msg('saveError');
  const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);return /Twitter|\bX\/|\bwv\b/i.test(navigator.userAgent)?msg('browser'):'';
}
const even=v=>v-v%2;
const newCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
$('png').onclick=()=>{if(run||busy)return;if(!mine){$('msg').textContent=msg('needFile');return}const s=even(Math.floor(1600/Math.max(C,R))),[c,g]=newCanvas(s*C,s*R);paint(g,cut(s),s,at,at,at);c.toBlob(b=>{$('msg').textContent=save(b,`mosaic-${at}.png`)},'image/png')};

/* 動画の文字は書き出す前に一度だけ折り返しと大きさを決める。 */
const FONT='"Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif';
function caption(g,text,width,height,max){
  const chars=Intl.Segmenter?Array.from(new Intl.Segmenter().segment(text),s=>s.segment):[...text];
  g.font=`900 ${max}px ${FONT}`;
  const oneLine=Math.floor(max*width/g.measureText(text).width);
  if(oneLine>=max*.75)max=Math.min(max,oneLine);
  for(let size=max;size>=16;size-=2){
    g.font=`900 ${size}px ${FONT}`;
    const total=g.measureText(text).width;
    const limit=Math.min(width,total/Math.max(1,Math.ceil(total/width))+size);
    const lines=[];
    let line='';
    for(const ch of chars){
      if(line&&g.measureText(line+ch).width>limit){
        const space=line.lastIndexOf(' ');
        const split=space>line.length/2?space+1:line.length;
        lines.push(line.slice(0,split).trim());
        line=line.slice(split);
      }
      line+=ch;
    }
    lines.push(line.trim());
    const dy=size*1.2,font=g.font;
    if(lines.length*dy<=height||size<=17)return (x,y)=>{
      g.font=font;
      lines.forEach((t,i)=>g.fillText(t,x,y+(i-(lines.length-1)/2)*dy,width));
    };
  }
}
/* 絵の下に問題と選択肢を置く。同じ動画では正解を出すまで位置を変えない。 */
function quizCard(g,pc,question,right,list){
  const n=M.steps,gap=8,w=(960-gap*(n-1))/n;
  const by=list.length>2?1110:1200;
  const y=(by-pc.height)/2+24;
  const prompt=caption(g,question,960,184,76);
  const answer=list.length===1?caption(g,msg('a')+' · '+right,920,148,66):null;
  const choices=answer?[]:list.map((word,i)=>({
    x:list.length===3&&i===2?305:60+(i%2)*490,
    y:by+270+Math.floor(i/2)*184,
    correct:word===right,draw:caption(g,word,350,142,54)
  }));
  function box(x,y,width,height,r,color){
    g.fillStyle=color;g.beginPath();g.roundRect(x,y,width,height,r);g.fill();
  }
  g.textAlign='center';g.textBaseline='middle';
  return (T,reveal)=>{
    g.fillStyle='#0f0e0c';g.fillRect(0,0,1080,1920);
    box((1080-pc.width)/2-20,y-20,pc.width+40,pc.height+40,28,'#23211c');
    g.drawImage(pc,(1080-pc.width)/2,y);
    for(let i=0;i<n;i++){
      const x=60+i*(w+gap),p=clamp(T-i,0,1);
      box(x,by,w,18,9,'#4a463b');
      if(p>0)box(x,by,Math.max(6,w*p),18,9,T>=n?'#d8101c':'#ffd60a');
    }
    g.fillStyle='#ffd60a';prompt(540,by+144);
    if(answer){
      g.globalAlpha=reveal;answer(540,by+354);g.globalAlpha=1;
      return;
    }
    choices.forEach(({x,y,correct,draw},i)=>{
      box(x,y,470,164,28,'#ffd60a');
      if(reveal){
        g.globalAlpha=reveal;
        box(x,y,470,164,28,correct?'#d8101c':'#35322a');
        g.globalAlpha=1;
      }
      g.fillStyle=reveal>.5?'#fff':'#14120d';
      g.font=`900 44px ${FONT}`;g.fillText('ABCD'[i],x+48,y+82);
      draw(x+276,y+82);
    });
  };
}
$('movie').onclick=async()=>{
  if(busy)return;
  if(!mine){$('msg').textContent=msg('needFile');$('file').focus();return}
  const right=M.a.trim(),others=[...new Set(['w1','w2','w3'].map(k=>M[k].trim()).filter(t=>t&&t!==right))];
  const question=M.q.trim();
  if(!right&&(question||others.length)){$('msg').textContent=msg('needA');$('a').focus();return}
  const AC=window.AudioContext||window.webkitAudioContext;let live=null;
  try{if(type&&AC)live=new AC()}catch{} /* 録画で音を付ける端末では、ボタンを押したこの時に用意する */
  live?.resume().catch(()=>{});
  if(run){stop();at=0;size()}drop();busy=true;cancel=false;info();$('msg').textContent=msg('preparing');
  try{
    fill();
    const list=right?shuf([right,...others]):[];
    const room=list.length>2?960:1060;
    const s=even(Math.floor(right?Math.min(960/C,room/R):1080/Math.max(C,R)));
    const [pc,pg]=newCanvas(s*C,s*R),kit=cut(s);
    const [c,g]=right?newCanvas(1080,1920):[pc,pg];
    let drawQuiz;
    if(right){
      const prompt=question||msg('defaultQ');
      const text=prompt+list.join('')+msg('a')+'ABCD';
      await Promise.race([document.fonts.load(`900 60px "Zen Maru Gothic"`,text),new Promise(r=>setTimeout(r,4000))]).catch(()=>{});
      drawQuiz=quizCard(g,pc,prompt,right,list);
    }
    const head=1,endT=head+endOf(M.steps)*M.speed,secs=endT+Sound.FANFARE; /* 完成した絵を写したまま、ファンファーレ3秒 */
    const shot=t=>{if(cancel)throw new Error('cancel');const T=Math.max(0,(t-head)/M.speed);paint(pg,kit,s,T,0,M.steps);drawQuiz?.(T,clamp((t-endT-.7)/.35,0,1))};
    const say=p=>{if(!cancel)$('msg').textContent=msg('making',Math.min(99,Math.round(p*100)))};
    const sound=await Sound.forVideo({head,steps:M.steps,speed:M.speed,end:endT,secs}).catch(()=>null);
    if(cancel||!sound)throw new Error('audio');
    // 音声付きのMP4を優先。端末が対応していないときは音声付きの録画を試す。
    const ac=await soundConf();
    const preferRecorder=live&&type.includes('mp4a')&&ac?.[1]!=='aac';
    let blob=null;
    if(preferRecorder)blob=await record(c,shot,secs,say,sound,live).catch(()=>null);
    if(!blob&&!cancel&&ac)blob=await encode(c,shot,secs,say,sound,ac).catch(()=>null);
    if(!blob&&!cancel&&!preferRecorder)blob=await record(c,shot,secs,say,sound,live);
    if(!blob)throw new Error('recording');
    if(cancel)throw new Error('cancel');
    film={blob,url:URL.createObjectURL(blob),name:'korenanda.'+(blob.type.includes('mp4')?'mp4':'webm')};
    prepareShare();
    $('player').src=film.url;$('player').play().catch(()=>{});$('film').hidden=false;$('msg').textContent=msg('complete');$('film').scrollIntoView({block:'center'});
  }catch{$('msg').textContent=cancel?'':msg('unavailable')}
  live?.close().catch(()=>{});busy=false;cancel=false;if(scr==='make')info();
};
$('download').onclick=()=>{if(film)$('msg').textContent=save(film.blob,film.name)};

// XのWeb投稿画面では端末のファイルを指定できないため、ファイル共有と併設する。
const postText=document.querySelector('link[rel="canonical"]').href+'\n#コレナンダ';
$('post-text').textContent=postText;
$('post-x').href='https://x.com/intent/post?text='+encodeURIComponent(postText);
function prepareShare(){
  const button=$('share-video'),help=$('share-help');
  const current=film;
  const manual=()=>{
    button.hidden=true;
    help.textContent=msg('attachX');
  };
  manual();
  let data;
  try{
    const file=new File([film.blob],film.name,{type:film.blob.type});
    data={files:[file],text:postText};
    if(!navigator.share||!navigator.canShare?.({files:data.files})||!navigator.canShare(data))return;
  }catch{return}
  button.hidden=false;
  button.disabled=false;
  help.textContent=msg('chooseX');
  button.onclick=async()=>{
    if(film!==current||button.disabled)return;
    button.disabled=true;
    $('player').pause();
    try{
      await navigator.share(data);
    }catch(error){
      if(film===current&&error?.name!=='AbortError')manual();
    }finally{
      if(film===current)button.disabled=false;
    }
  };
}

/* ---- はじまり ---- */
document.addEventListener('localechange',()=>{
  muteLook();homeText();info();
  $('q').placeholder=msg('defaultQ');
  $('msg').textContent=film?msg('complete'):'';
  if(film)prepareShare();
});
let resizeFrame=0;
function resize(){
  if(resizeFrame)return;
  resizeFrame=requestAnimationFrame(()=>{
    resizeFrame=0;
    size();
  });
}
addEventListener('resize',resize);
window.visualViewport?.addEventListener('resize',resize);
show();
}
