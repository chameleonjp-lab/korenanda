/* 画面の切りかえ、クイズ、自分でつくる、画像の準備 */
{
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

/* ---- この端末に入れたお題の画像 ---- */
const local=new Map();
const db=new Promise(ok=>{try{const r=indexedDB.open('mawaru-quiz',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)}catch{ok(null)}});
const loaded=db.then(d=>d&&new Promise(ok=>{const c=d.transaction('images').objectStore('images').openCursor();c.onsuccess=()=>{const v=c.result;if(!v)return ok();local.set(v.key,v.value);v.continue()};c.onerror=()=>ok()}));
async function putLocal(no,blob){
  local.set(no,blob);const d=await db;if(!d)return false;
  return new Promise(ok=>{const t=d.transaction('images','readwrite');t.objectStore('images').put(blob,no);t.oncomplete=()=>ok(true);t.onerror=t.onabort=()=>ok(false)});
}
const real=q=>!!q.img||local.has(q.no);
async function imageOf(q){
  if(local.has(q.no))return readFile(local.get(q.no));
  if(q.img)return toCanvas(await openImage(q.img));
  throw new Error('no image');
}

/* ---- 画面の切りかえ ---- */
/* クイズ全問の動き方。「自分でつくる」の最初の設定も同じ */
const quizLook={mode:'move',move:'slide',reveal:'last',cols:60,steps:30,speed:.4,soft:50};
const homeLook={mode:'move',move:'swap',reveal:'slow',cols:20,steps:10,speed:1.1,soft:60};
let visit=0,cancel=false;
const names=['home','game','make','images'];
const go=n=>{if((location.hash.slice(1)||'home')===n)show();else location.hash=n==='home'?'':n};
function show(){
  const n=location.hash.slice(1);scr=names.includes(n)?n:'home';visit++;stop();if(busy)cancel=true;
  for(const i of names)$(i).hidden=i!==scr;
  if(scr!=='images')$(scr+'-slot').append($('view'));$('view').hidden=scr==='images';
  Sound.bgm(scr==='home'?'home':null);scrollTo(0,0);({home:openHome,game:newGame,make:openMake,images:openImages})[scr]();
}
/* 画像の準備は答えが全部見えるので、トップからは開けない。アドレスの最後に #images を付けて開く */
for(const n of['game','make'])$('go-'+n).onclick=()=>go(n);
for(const b of document.querySelectorAll('[data-home]'))b.onclick=()=>go('home');
addEventListener('hashchange',show);
/* 音のあり・なし。ほかのボタンは、押すと小さく鳴る(すぐ別の音が鳴るものは除く) */
const muteLook=()=>{$('mute').setAttribute('aria-pressed',!Sound.muted);$('mute').title=Sound.muted?'音を出す':'音を消す'};muteLook();
$('mute').onclick=()=>{Sound.toggle();muteLook()};
addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('#ans')&&!['again','go-game'].includes(b.id))Sound.play('tap')});
function tell(left,end){if(scr==='make')makeInfo(left,end);else if(scr==='game')gameInfo(left)}
window.tell=tell;

/* ---- トップ: 「？」の札がくり返し動く ---- */
let turnNo=0;
function openHome(){
  const best=+store('-best2')||0;$('best').textContent=best?`これまでの最高は${best}点です。`:'';$('best').hidden=!best;
  const me=visit;
  const loop=()=>{if(me!==visit)return;pict=blank;turnNo++;S={...homeLook,move:turnNo%2?'swap':'slide'};restart(true);fill();
    start({from:0,to:S.steps,T:-.8,auto:true,then:()=>setTimeout(loop,1800)})};
  loop();
}

/* ---- クイズ ---- */
const ROUND=5;let G=null;
async function newGame(){
  const me=visit;$('play').hidden=false;$('empty').hidden=true;$('result').hidden=true;$('ans').textContent='';$('say').textContent='';$('now').textContent='';$('qno').textContent='準備しています';$('view').style.visibility='hidden';
  await loaded;if(me!==visit)return;
  let pool=QUIZ.filter(real); /* 用意された画像がある問題だけを出す */
  $('play').hidden=pool.length<ROUND;$('empty').hidden=pool.length>=ROUND;
  if(pool.length<ROUND){$('have').textContent=pool.length?`今は${pool.length}枚入っています。あと${ROUND-pool.length}枚で遊べます。`:'まだ1枚も入っていません。5枚入れると遊べます。';return}
  let seen=[];try{seen=JSON.parse(store('-seen')||'[]')}catch{}
  pool=shuf(pool.slice()).sort((a,b)=>seen.indexOf(a.no)-seen.indexOf(b.no)); /* 最近出た問題は後ろへ */
  G={pool,seen,i:0,res:[],q:null,done:true};ask();
}
async function ask(){
  const me=visit;let img=null,q;
  while(!img&&(q=G.pool.shift()))try{img=await imageOf(q)}catch{} /* 開けない画像は飛ばす */
  if(me!==visit)return;
  if(!img)return finish();
  G.seen=[...G.seen.filter(n=>n!==q.no),q.no].slice(-Math.floor(QUIZ.filter(real).length*.9));store('-seen',JSON.stringify(G.seen));
  Object.assign(G,{q,img,done:false,miss:[],time:0});pict=img;S={...quizLook};
  $('qno').textContent=`第${G.i+1}問 / 全${ROUND}問`;$('say').textContent=G.i?'':'絵がそろう前に当ててください。早いほど高得点です。';$('view').style.visibility='';
  $('ans').replaceChildren(...shuf([q.a,...q.w]).map(t=>{const b=node('button',t);b.onclick=()=>answer(t,b);return b}));
  restart(true);fill();heard=0;Sound.bgm('quiz');Sound.duck(false);Sound.play('question');start({from:0,to:S.steps,T:-1/S.speed,auto:true,then:timeUp});clock();
  if(G.pool[0]?.img)new Image().src=G.pool[0].img; /* 次の絵を先に読み込み、待たせない */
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
    const t=`今答えると${points()}点`;if($('now').textContent!==t)$('now').textContent=t;requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
let heard=0; /* 音を鳴らし終えた回 */
function gameInfo(){
  if(!G||G.done)return;
  if(at>heard){heard=at;Sound.heat(at/S.steps);if(at<S.steps)Sound.play('turn',at/S.steps);else Sound.heat(0)}
}
function answer(t,btn){
  if(!G||G.done||btn.disabled)return;
  if(t!==G.q.a){ /* まちがい: その答えだけ消して、絵がそろうまで続ける */
    G.miss.push(t);btn.disabled=true;btn.className='ng';btn.textContent='× '+t;
    Sound.play('wrong');Sound.duck(true);const g=G,q=G.q;setTimeout(()=>{if(G===g&&g.q===q&&!g.done)Sound.duck(false)},900);
    $('say').textContent=G.miss.length<3?'ちがいます。もう一度どうぞ。':'ちがいます。残りは1つです。';return;
  }
  const p=points(),n=G.miss.length+1;G.done=true;G.res.push({q:G.q,img:G.img,p,n,time:G.time});Sound.duck(true);Sound.play('right');
  for(const b of $('ans').children){b.disabled=true;b.className=b===btn?'ok':'ng'}btn.textContent='○ '+t;
  $('now').textContent=`合計 ${G.res.reduce((s,r)=>s+r.p,0)}点`;$('say').textContent=`${n}回目で正解！ ${p}点`;
  if(run)run.rate=Math.max(1,(endOf(S.steps)-run.T)*S.speed/1.4); /* 答えたら、残りは早回しで見せる */
  if(run)run.then=goNext;else goNext();
}
/* 絵が完成して1秒たったら、自動で次の問題(最後は結果)へ進む */
function goNext(){const g=G,me=visit;setTimeout(()=>{if(G!==g||me!==visit)return;stop();if(++g.i<ROUND)ask();else finish()},1000)}
/* 当たらないまま絵が完成した: 不正解(0点)にして、正解を見せてから進む。n=0が不正解の印 */
function timeUp(){
  if(!G||G.done)return;
  G.done=true;G.res.push({q:G.q,img:G.img,p:0,n:0,time:G.time});Sound.duck(true);Sound.play('wrong');
  for(const b of $('ans').children){b.disabled=true;const ok=b.textContent===G.q.a;b.className=ok?'ok':'ng'}
  $('now').textContent=`合計 ${G.res.reduce((s,r)=>s+r.p,0)}点`;$('say').textContent=`不正解。正解は「${G.q.a}」です。`;
  goNext();
}
function finish(){
  stop();const sum=G.res.reduce((s,r)=>s+r.p,0);if(sum>(+store('-best2')||0))store('-best2',sum);
  const hit=G.res.filter(r=>r.n===1).length,got=G.res.filter(r=>r.n);Sound.bgm(null);if(G.res.length)Sound.play(hit===G.res.length?'perfect':hit?'fanfare':'zero');
  $('play').hidden=true;$('result').hidden=false;
  $('total').replaceChildren(String(sum),node('small',`点 / ${ROUND*100}点`));
  $('detail').textContent=G.res.length?`正解${got.length}問（1回目で${hit}問）`+(got.length?`、平均${(got.reduce((s,r)=>s+r.time,0)/got.length).toFixed(1)}秒`:''):'';
  $('score').replaceChildren(...G.res.map(r=>{const li=node('li'),d=node('div');d.append(node('b',r.q.a),node('span',`${r.p}点`),node('small',r.n?`${r.n}回目・${r.time.toFixed(1)}秒`:'不正解'));li.append(thumb(r.img,240,240),d);return li}));
}
$('empty-go').onclick=()=>go('images');
$('again').onclick=()=>{visit++;newGame()};

/* ---- 自分でつくる ---- */
const M={...quizLook,shape:'quiz',q:'この絵はなに？',a:'',w1:'',w2:'',w3:''};
let mine=null,film=null,ready=null;
try{const o=JSON.parse(store('')||'{}');if((o.v||0)<2){delete o.cols;delete o.speed}if((o.v||0)<3)delete o.mode;if((o.v||0)<4&&o.pic!=='mine')for(const k of['a','w1','w2','w3'])delete o[k]; /* 前の版の見本の答えは消す */
  for(const k in M)if(typeof o[k]===typeof M[k])M[k]=o[k]}catch{}
const keep=()=>store('',JSON.stringify({...M,v:4}));
const words=['a','w1','w2','w3'];
function openMake(){
  cancel=false;S=M;
  ready??=(async()=>{const url=store('-img');if(url)try{mine=toCanvas(await openImage(url))}catch{}})();
  const me=visit;ready.then(()=>{if(me!==visit)return;pict=mine||blank;upText();restart(true);labels()});
}
function makeInfo(left,end){
  const auto=!!run?.auto,back=!!run?.back;
  for(const i of['left','mix','right'])$(i).disabled=busy||auto||back||end;
  $('auto').disabled=busy||back;$('auto').textContent=auto?'止める':end?'もう一度見る':'自動で最後まで';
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
  $('colsv').textContent=`${C}×${R}マス`;$('softv').textContent=M.soft?M.soft+'%':'なし';$('stepsv').textContent=M.steps+'回';$('speedv').textContent=M.speed.toFixed(1)+'秒';$('moveset').hidden=M.mode!=='move';
}
/* 何かを変えたら、作り終えた動画は古いので片づける */
function drop(){if(!film)return;URL.revokeObjectURL(film.url);film=null;$('player').removeAttribute('src');$('film').hidden=true;$('msg').textContent=''}
function apply(){keep();drop();restart(true);labels()}
for(const n of['mode','move','reveal'])for(const r of document.getElementsByName(n)){r.checked=r.value===M[n];r.onchange=()=>{M[n]=r.value;apply()}}
for(const r of document.getElementsByName('shape')){r.checked=r.value===M.shape;r.onchange=()=>{M.shape=r.value;keep();drop()}}
for(const n of['cols','steps','speed','soft']){const r=$(n);M[n]=clamp(M[n],+r.min,+r.max);r.value=M[n];r.oninput=()=>{M[n]=+r.value;if(n==='cols'||n==='steps')return apply();keep();drop();labels();if(n==='soft')size()}}
for(const n of['q',...words]){$(n).value=M[n];$(n).oninput=()=>{M[n]=$(n).value;keep();drop()}}
const upText=()=>{$('uptext').textContent=mine?'別の画像に替える':'画像を選ぶ'};
async function load(f){
  if(!f)return;if(busy){$('msg').textContent='動画を作り終えてから、画像を選んでください。';return}
  $('msg').textContent='画像を読み込んでいます。';
  try{const c=await readFile(f);mine=c;pict=c;try{store('-img',c.toDataURL('image/jpeg',.85))}catch{}
    upText();apply();$('msg').textContent='画像を読み込みました。正解と、ちがう答えを入れてください。'}
  catch(e){$('msg').textContent=e.message==='type'?'画像のファイルを選んでください。':'この画像は開けませんでした。JPEGかPNGにして、もう一度試してください。'}
}
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''};
addEventListener('paste',e=>{const f=e.clipboardData?.files?.[0];if(f&&scr==='make')load(f)});
addEventListener('dragover',e=>{e.preventDefault();if(scr==='make')$('wrap').classList.add('drop')});
addEventListener('dragleave',e=>{if(!e.relatedTarget)$('wrap').classList.remove('drop')});
addEventListener('drop',e=>{e.preventDefault();$('wrap').classList.remove('drop');if(scr==='make')load(e.dataTransfer.files[0])});

/* 保存: Claudeの中では専用の保存機能、それ以外はふつうのダウンロード */
const hosted=!!window.claude?.use,saver=hosted?window.claude.use('downloads').catch(()=>null):null;
async function save(blob,name){
  if(hosted){
    const d=await Promise.race([saver,new Promise(r=>setTimeout(()=>r(null),6000))]);if(!d)return'この画面からは保存できません。ページの持ち主として開き直して、もう一度試してください。';
    try{await d.save({filename:name,data:blob});return'保存しました。'}
    catch(e){return e?.code==='declined'?'保存をやめました。もう一度押すと保存できます。':e?.code==='rate_limited'?'少し待ってから、もう一度押してください。':e?.code==='host_unavailable'?'このアプリからは保存できません。ブラウザで開いて試してください。':'保存できませんでした。もう一度試してください。'}
  }
  const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);return'';
}
const even=v=>v-v%2;
const newCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
$('png').onclick=()=>{if(run||busy)return;if(!mine){$('msg').textContent='先に画像を選んでください。';return}const s=even(Math.floor(1600/Math.max(C,R))),[c,g]=newCanvas(s*C,s*R);paint(g,cut(s),s,at,at,at);c.toBlob(async b=>{$('msg').textContent=await save(b,`mosaic-${at}.png`)},'image/png')};

/* 縦長のクイズ動画の1コマ。上から、問題文・絵・残り回数・4つの答え */
const FONT='"Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif';
function fit(g,text,size,width){for(;size>20;size-=2){g.font=`900 ${size}px ${FONT}`;if(g.measureText(text).width<=width)break}}
function card(g,pc,T,reveal,list){
  const W=1080,H=1920,many=list.length>1;
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#0f0e0c';g.fillRect(0,0,W,H);g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#ffd60a';fit(g,M.q,84,W-120);g.fillText(M.q,W/2,220);
  const top=330,room=many?960:1200,y=top+(room-pc.height)/2;
  g.fillStyle='#23211c';g.beginPath();g.roundRect((W-pc.width)/2-20,y-20,pc.width+40,pc.height+40,28);g.fill();g.drawImage(pc,(W-pc.width)/2,y);
  const by=top+room+50,n=M.steps,gap=8,w=(960-gap*(n-1))/n;
  for(let i=0;i<n;i++){g.fillStyle='#4a463b';g.beginPath();g.roundRect(60+i*(w+gap),by,w,18,9);g.fill();const p=clamp(T-i,0,1);if(p>0){g.fillStyle=T>=n?'#d8101c':'#ffd60a';g.beginPath();g.roundRect(60+i*(w+gap),by,Math.max(6,w*p),18,Math.min(9,w*p/2));g.fill()}}
  if(many)list.forEach((t,i)=>{const bw=470,bh=150,x=60+(i%2)*490,yy=by+60+(i>>1)*170,ok=t===M.a.trim();
    g.fillStyle='#ffd60a';g.beginPath();g.roundRect(x,yy,bw,bh,28);g.fill();if(reveal){g.globalAlpha=reveal;g.fillStyle=ok?'#d8101c':'#35322a';g.beginPath();g.roundRect(x,yy,bw,bh,28);g.fill();g.globalAlpha=1}
    g.fillStyle=reveal>.5?'#fff':'#14120d';g.textAlign='left';g.font=`900 44px ${FONT}`;g.fillText('ABCD'[i],x+30,yy+bh/2);g.textAlign='center';fit(g,t,54,bw-130);g.fillText(t,x+bw/2+30,yy+bh/2);g.globalAlpha=1});
  else if(M.a.trim()){g.globalAlpha=reveal;const t=`正解は ${M.a.trim()}`;g.fillStyle='#ffd60a';fit(g,t,76,W-120);g.fillText(t,W/2,by+150);g.globalAlpha=1}
}
$('movie').onclick=async()=>{
  if(busy)return;
  if(!mine){$('msg').textContent='先に画像を選んでください。';$('file').focus();return}
  const right=M.a.trim(),others=[...new Set(['w1','w2','w3'].map(k=>M[k].trim()).filter(t=>t&&t!==right))];
  if(M.shape==='quiz'&&!right){$('msg').textContent='正解を入れてください。';$('a').focus();return}
  const AC=window.AudioContext||window.webkitAudioContext,live=!window.AudioEncoder&&AC?new AC():null; /* 録画で音を付ける端末では、ボタンを押したこの時に用意する */
  live?.resume().catch(()=>{});
  if(run){stop();at=0;size()}drop();busy=true;cancel=false;info();$('msg').textContent='動画を作る準備をしています。';
  try{
    fill();const quiz=M.shape==='quiz',list=quiz&&others.length?shuf([right,...others]):[],room=list.length>1?920:1160;
    const s=quiz?even(Math.floor(Math.min(960/C,room/R))):even(Math.floor(1080/Math.max(C,R)));
    const[pc,pg]=newCanvas(Math.max(2,s)*C,Math.max(2,s)*R),kit=cut(Math.max(2,s)),[c,g]=quiz?newCanvas(1080,1920):[pc,pg];
    if(quiz)await Promise.race([document.fonts.load(`900 60px "Zen Maru Gothic"`,M.q+right+others.join('')+'正解はABCD'),new Promise(r=>setTimeout(r,4000))]).catch(()=>{});
    const head=1,endT=head+endOf(M.steps)*M.speed,secs=endT+Sound.FANFARE; /* 完成した絵を写したまま、ファンファーレ3秒 */
    const shot=t=>{if(cancel)throw new Error('cancel');const T=Math.max(0,(t-head)/M.speed);paint(pg,kit,Math.max(2,s),T,0,M.steps);if(quiz)card(g,pc,T,clamp((t-endT-.7)/.35,0,1),list)};
    const say=p=>{if(!cancel)$('msg').textContent=`動画を作っています。${Math.min(99,Math.round(p*100))}%。この画面を開いたままにしてください。`};
    const sound=await Sound.forVideo({head,steps:M.steps,speed:M.speed,end:endT,secs}).catch(()=>null);
    let blob=null,heardIn=!!sound;
    if(sound)blob=await encode(c,shot,secs,say,sound)||(cancel?null:await record(c,shot,secs,say,sound,live).catch(()=>null));
    if(!blob&&!cancel){heardIn=false;blob=await encode(c,shot,secs,say)||await record(c,shot,secs,say)} /* どうしても音が付かない時は、絵だけでも作る */
    if(cancel)throw 0;
    film={blob,url:URL.createObjectURL(blob),name:'korenanda.'+(blob.type.includes('mp4')?'mp4':'webm')};
    $('player').src=film.url;$('player').play().catch(()=>{});$('film').hidden=false;$('msg').textContent=heardIn?'動画ができました。再生すると、音も出ます。':'動画ができました。この端末では、音を付けられませんでした。';$('film').scrollIntoView({block:'center'});
  }catch{$('msg').textContent=cancel?'':'このブラウザでは動画を作れませんでした。'}
  live?.close().catch(()=>{});busy=false;cancel=false;if(scr==='make')info();
};
$('download').onclick=async()=>{if(film)$('msg').textContent=await save(film.blob,film.name)};

/* ---- 画像の準備 ---- */
let urls=[];
async function openImages(){
  const me=visit;await loaded;if(me!==visit)return;
  urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
  const n=QUIZ.filter(real).length;$('ready').textContent=n<ROUND?`${QUIZ.length}問のうち${n}問に画像があります。5問そろうと、ゲームで遊べます。`:`${QUIZ.length}問のうち${n}問に画像があります。ゲームには、この${n}問から出ます。`;
  const rest=QUIZ.filter(q=>!real(q)).length;$('copy').textContent=rest?`まだ画像がない${rest}問をコピー`:`お題${QUIZ.length}問をコピー`;
  $('list').replaceChildren(...[...new Set(QUIZ.map(q=>q.cat))].map(cat=>{
    const box=node('div');box.append(node('h3',cat),...QUIZ.filter(q=>q.cat===cat).map(q=>{
      const row=node('div',null,'row'),num=String(q.no).padStart(2,'0');let pic;
      if(real(q)){pic=node('img',null,'pic');pic.alt='';pic.loading='lazy';if(local.has(q.no))urls.push(pic.src=URL.createObjectURL(local.get(q.no)));else pic.src=q.img}else pic=node('span',null,'pic');
      const txt=node('div');txt.append(node('b',q.a),node('p','ちがう答え: '+q.w.join('、')),node('p','画像: '+q.tip));
      const up=node('label',null,'up'),inp=node('input');inp.type='file';inp.accept='image/*';inp.setAttribute('aria-label',`${num} ${q.a}の画像を選ぶ`);inp.onchange=()=>take([[q.no,inp.files[0]]]);up.append(node('span',real(q)?'替える':'画像を入れる'),inp);
      row.append(node('span',num,'n'),pic,txt,up);return row}));return box}));
}
$('copy').onclick=async()=>{
  const list=QUIZ.filter(q=>!real(q)),t=(list.length?list:QUIZ).map(q=>`${String(q.no).padStart(2,'0')}\t${q.a}\t${q.tip}`).join('\n');
  try{await navigator.clipboard.writeText(t);$('imsg').textContent='番号・お題・画像の注意を、'+(list.length||QUIZ.length)+'問ぶんコピーしました。'}catch{$('imsg').textContent='コピーできませんでした。下の一覧を選んでコピーしてください。'}
};
async function take(pairs){
  let ok=0;const bad=[];$('imsg').textContent='画像を読み込んでいます。';let kept=true;
  for(const[no,f]of pairs)try{const c=await readFile(f);const b=await new Promise((y,n)=>c.toBlob(v=>v?y(v):n(),'image/jpeg',.86));kept=await putLocal(no,b)&&kept;ok++}catch{bad.push(f?.name||no)}
  if(scr==='images'){const y=scrollY;await openImages();scrollTo(0,y)}
  $('imsg').textContent=`${ok}枚を入れました。`+(bad.length?`開けなかった画像: ${bad.join('、')}`:'')+(kept?'':'この端末に残せなかったので、ページを閉じると消えます。');
}
$('many').onchange=e=>{const fs=[...e.target.files],ok=[],no=[];e.target.value='';
  for(const f of fs){const m=/^0*(\d{1,3})(?!\d)/.exec(f.name),n=m?+m[1]:0;n>=1&&n<=QUIZ.length?ok.push([n,f]):no.push(f.name)}
  if(!ok.length){$('imsg').textContent='番号で始まるファイルがありませんでした。例: 01.jpg';return}
  take(ok).then(()=>{if(no.length)$('imsg').textContent+=`番号がなく入れなかった画像: ${no.join('、')}`})};

/* ---- はじまり ---- */
let lastW=0;const ro=new ResizeObserver(()=>{const w=$('wrap').clientWidth;if(w&&w!==lastW){lastW=w;size()}});ro.observe($('wrap'));
show();
}
