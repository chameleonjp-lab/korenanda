/* 絵をマスに分けて回す仕組みと */
const $=i=>document.getElementById(i), KEY='mawaru-mosaic';
const board=$('board'), ctx=board.getContext('2d');
const rnd=n=>Math.floor(Math.random()*n), mod=(a,n)=>((a%n)+n)%n;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---- 画像を選ぶ前に出す「？」の札。問題の絵ではない ---- */
const blank=document.createElement('canvas');
{const c=blank.getContext('2d');blank.width=1200;blank.height=900;
  c.fillStyle='#ffd60a';c.fillRect(0,0,1200,900);c.fillStyle='#d8101c';c.beginPath();c.arc(600,450,400,0,7);c.fill();
  c.strokeStyle='#fff';c.lineWidth=96;c.lineCap='round';c.lineJoin='round';c.beginPath();c.arc(600,330,135,Math.PI*1.05,Math.PI*2.25);c.quadraticCurveTo(600,490,600,570);c.stroke();
  c.fillStyle='#fff';c.beginPath();c.arc(600,725,60,0,7);c.fill()}

/* ---- 状態: S=今の画面の設定、pict=今の絵 ---- */
let S={},pict=blank,scr='home';
let C,R,plan,frames,off,at=0,run=null,queue=[],busy=false,src=null,cell=0,sharp=2;
const WAVE=.5; /* 左上→右下へ動き出しをずらす幅(単位は「回」) */
const picture=()=>pict;

/* 細かさ=長い辺のマス数。マスは必ず正方形にする(90度回しても枠に収まるため) */
function grid(){
  const p=picture(),w=p.width,h=p.height,n=S.cols;
  if(w>=h){C=n;R=Math.max(2,Math.round(n*h/w))}else{R=n;C=Math.max(2,Math.round(n*w/h))}
}

/* 場所の動きは「完成した並び」から逆向きに作るので、必ず最後にそろう。
   act(i)=その回にまだ動いてよい場所。おさまった場所は二度と動かさない */
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
function swapStep(prev,act){
  const used=new Set(),m=Array.from({length:C*R},(_,i)=>[i,0,0]),order=shuf(m.map((_,i)=>i));
  for(const again of[false,true])for(const i of order){
    if(used.has(i)||!act(i))continue;const x=i%C,y=i/C|0;
    const near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b])=>{const j=i+a+b*C;return x+a>=0&&x+a<C&&y+b>=0&&y+b<R&&!used.has(j)&&act(j)&&(again||!prev||prev[i][0]!==j)});
    if(!near.length)continue;const[a,b]=near[rnd(near.length)],j=i+a+b*C;
    used.add(i).add(j);m[i]=[j,a,b];m[j]=[i,-a,-b];
  }
  return m;
}
function slideStep(row,act,far){
  const m=[],len=row?C:R,max=Math.max(1,far?Math.round(len*far):Math.min(3,len>>1));
  const sh=Array.from({length:row?R:C},(_,l)=>act(l)?(1+rnd(max))*(rnd(2)?1:-1):0);
  for(let i=0;i<C*R;i++){const x=i%C,y=i/C|0,d=sh[row?y:x];m[i]=row?[y*C+mod(x+d,C),d,0]:[mod(y+d,R)*C+x,0,d]}
  return m;
}
/* 何回目でおさまるかを、かたまりごとに均等に割りふる。必ず最後の回まで残るものがある */
function share(count,f){const o=shuf(Array.from({length:count},(_,i)=>i)),r=[];o.forEach((u,i)=>r[u]=clamp(Math.ceil(f((i+1)/count)*S.steps-1e-9),1,S.steps));return r}
/* 「最後に一気に」で、k回目に列をずらす幅(絵の幅に対する割合)。
   並びは完成からさかのぼって作る。いつも小さくずらすと、マスが元の場所の近くに残り、始めから形が見えてしまう。
   そこで中ほどで大きくずらして形を消し、終わりへ向けて幅を小さくして、形が少しずつ出るようにする */
const farOf=k=>{const t=k/S.steps,mix=(a,b,p,q)=>a+(b-a)*clamp((t-p)/(q-p),0,1);return t<.72?mix(.07,.3,.3,.45):mix(.3,.065,.72,1-1/S.steps)};
function scramble(){
  grid();const n=C*R,slow=S.reveal==='slow',move=S.mode==='move',slide=move&&S.move==='slide';
  let done=Array(n).fill(S.steps),lines=null;
  if(slow&&slide){ /* 行と列の両方が止まったマスが、ちょうど均等に増えるようにする */
    lines=[share(C,v=>v*v),share(R,v=>v*v)];done=done.map((_,i)=>Math.max(lines[0][i%C],lines[1][i/C|0]));
  }else if(slow&&move){ /* となり同士の2マスを一組にして、同じ回でおさめる */
    const m=swapStep(null,()=>true),head=m.map((q,i)=>Math.min(i,q[0])),set=[...new Set(head)],r=share(set.length,v=>v),at=new Map(set.map((h,i)=>[h,r[i]]));
    done=head.map(h=>at.get(h));
  }else if(slow)done=share(n,v=>v);
  const pos=Array.from({length:n},(_,i)=>i),moves=[];
  if(move){let prev=null;const o=rnd(2);
    for(let k=S.steps-1;k>=0;k--){
      const row=(k+o)%2===0,back=slide?slideStep(row,l=>!lines||lines[row?1:0][l]>k,slow?0:farOf(k)):swapStep(prev,i=>done[i]>k);prev=back;
      const step=Array(n);for(let i=0;i<n;i++){const[to,dx,dy]=back[pos[i]];step[i]=[-dx,-dy];pos[i]=to}
      moves[k]=step;
    }
  }
  const spin=Array.from({length:n},()=>rnd(2)?1:-1);
  plan={moves,done,spin};off=Array.from({length:n},(_,i)=>WAVE*((i%C)/(C-1)+(i/C|0)/(R-1))/2);
  frames=[{ang:done.map((d,i)=>slow?-spin[i]*90*(d%4?d:d+1):90*(1+rnd(3))),pos,dir:0}];at=0;
}
function nextFrame(dir,k,f){
  const mv=plan.moves[k],ang=f.ang.slice(),pos=f.pos.slice();
  for(let i=0;i<ang.length;i++){
    if(k<plan.done[i]&&S.reveal==='slow'){
      /* マスごとに同じ向きへ回り続ける(行ったり来たりすると、そのたびに止まって見えるため)。
         a=そろうまでに要る回転(90度単位)。残りの回数で足りるように、必要な時だけ多めに回す */
      const dd=dir||plan.spin[i],r=plan.done[i]-k;let a=mod(-dd*ang[i]/90,4);while(a<r)a+=4;
      ang[i]+=dd*90*(1+Math.round((a-r)/r));
    }else if(k<plan.done[i]){
      const cur=mod(ang[i]/90,4);let to=0;
      if(k+1<plan.done[i]){ /* まだそろえない: 0以外の別の向きへ。90度の動きを優先 */
        const c=[1,2,3].filter(v=>v!==cur),q=c.filter(v=>dir?mod(dir*(v-cur),4)===1:mod(v-cur,2)===1);
        const l=q.length?q:c;to=l[rnd(l.length)];
      }
      let d=mod(to-cur,4);
      if(dir)d=dir*mod(dir*(to-cur),4);else if(d===3)d=-1;else if(d===2&&rnd(2))d=-2;
      ang[i]+=d*90;
    }
    if(mv){const x=mod(pos[i]%C+mv[i][0],C),y=mod((pos[i]/C|0)+mv[i][1],R);pos[i]=y*C+x}
  }
  return{ang,pos,dir};
}

/* ---- 描画 ---- */
function size(){
  const wrap=$('wrap'),st=getComputedStyle(wrap),room=wrap.clientWidth-parseFloat(st.paddingLeft)*2;
  if(room<=0||!plan)return;
  const vh=Math.min(innerHeight,window.visualViewport?.height||innerHeight);
  const wide=matchMedia('(min-width: 880px), (min-width: 560px) and (max-height: 540px) and (orientation: landscape)').matches;
  // Scale the display separately from tile resolution, even below 240 CSS px.
  let maxH=vh*.55;
  if(scr==='game')maxH=wide?vh-154:Math.min(vh*.5,vh-316);
  if(scr==='home')maxH=wide&&vh<=540?vh*.56:Math.min(vh*.5,vh-(innerWidth<880?355:320));
  const cw=Math.min(room/C,Math.max(135,maxH)/R),dpr=Math.min(run?sharp:2,devicePixelRatio||1);
  cell=Math.max(4,Math.round(cw*dpr));board.width=cell*C;board.height=cell*R;
  board.style.width=cw*C+'px';board.style.height='auto';
  src=cut(cell);draw();
}
/* 描くための材料: 完成図、ぼかした下地、ふちを薄くしたマスの一覧 */
function cut(s){
  const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
  const W=s*C,H=s*R,[img,g]=make(W,H),p=picture(),k=Math.max(W/p.width,H/p.height);
  g.imageSmoothingQuality='high';g.drawImage(p,(W-p.width*k)/2,(H-p.height*k)/2,p.width*k,p.height*k);
  /* 下地: 小さく縮めてから広げると、色だけが残ってぼける。
     「最後に一気に」では1点まで縮めて1色にする(すき間から、元の色の場所が見えてしまうため) */
  const long=Math.max(W,H),flat=S.reveal==='last',least=flat?1:2;let small=img;
  for(let n=long/2;flat?small.width>1||small.height>1:n>24;n/=2){const[c,q]=make(Math.max(least,Math.round(W*n/long)),Math.max(least,Math.round(H*n/long)));q.imageSmoothingQuality='high';q.drawImage(small,0,0,c.width,c.height);small=c}
  const[back,b]=make(W,H);b.imageSmoothingQuality='high';b.drawImage(small,0,0,back.width,back.height);
  /* マスは枠より広めに切り出し、外側へ向けて透明にする。となりと重なって色が混ざる */
  const f=S.soft/100,out=.03+.3*f,core=.5-.36*f,h=Math.ceil(s*(.5+out)),t=2*h,pad=h;
  const[wide,q]=make(W+pad*2,H+pad*2);q.drawImage(img,0,0,wide.width,wide.height);
  q.drawImage(img,0,0,W,1,pad,0,W,pad);q.drawImage(img,0,H-1,W,1,pad,pad+H,W,pad);q.drawImage(img,0,0,1,H,0,pad,pad,H);q.drawImage(img,W-1,0,1,H,pad+W,pad,pad,H);q.drawImage(img,pad,pad);
  const[mask,m]=make(t,t),d=m.createImageData(t,t),fade=v=>{const e=clamp((h/s-v)/(h/s-core),0,1);return e*e*(3-2*e)};
  for(let y=0;y<t;y++)for(let x=0;x<t;x++)d.data[(y*t+x)*4+3]=255*fade(Math.abs(x+.5-h)/s)*fade(Math.abs(y+.5-h)/s);
  m.putImageData(d,0,0);
  const[tiles,z]=make(t*C,t*R);
  for(let y=0;y<R;y++)for(let x=0;x<C;x++)z.drawImage(wide,pad+(x+.5)*s-h,pad+(y+.5)*s-h,t,t,x*t,y*t,t,t);
  z.globalCompositeOperation='destination-in';z.fillStyle=z.createPattern(mask,'repeat');z.fillRect(0,0,tiles.width,tiles.height);
  const[layer,lg]=make(W,H),[map,mg]=make(C,R);
  return{img,back,tiles,t,h,layer,lg,map,mg};
}
/* マスごとの動きを、回と回のつなぎ目でも速さが途切れない曲線でつなぐ。
   T=今の時刻(回が単位)。from〜toの間を動く。w=toの先へ続く勢い(途中で止める時に1→0へ減らす) */
const curve=(t,d,m0,m1)=>t*t*(3-2*t)*d+t*(1-t)*(1-t)*m0-t*t*(1-t)*m1;
const endOf=to=>to+WAVE;
/* 何千個ものマスを、1回の命令でまとめて描く(WebGL)。使えない端末では、paintが1個ずつ描く */
const many=(()=>{
  let c,gl,buf,data=new Float32Array(0),len=0,sheet=null,W=0,H=0,tw=0,th=0;
  function setup(){
    c=document.createElement('canvas');gl=c.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});if(!gl)return;
    const pr=gl.createProgram();
    for(const[k,code]of[[gl.VERTEX_SHADER,'attribute vec4 a;varying vec2 u;void main(){gl_Position=vec4(a.xy,0.,1.);u=a.zw;}'],[gl.FRAGMENT_SHADER,'precision mediump float;varying highp vec2 u;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,u);}']]){
      const h=gl.createShader(k);gl.shaderSource(h,code);gl.compileShader(h);gl.attachShader(pr,h)}
    gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){gl=null;return}
    gl.useProgram(pr);buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);const a=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,4,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }
  return{
    begin(tiles,w,h){
      if(c===undefined)try{setup()}catch{gl=null}
      if(!gl||gl.isContextLost())return false;const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if(Math.max(tiles.width,tiles.height,w,h)>max)return false;
      if(sheet!==tiles){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tiles);sheet=tiles;tw=tiles.width;th=tiles.height}
      if(c.width!==w||c.height!==h){c.width=w;c.height=h}W=w;H=h;len=0;return true;
    },
    /* 真ん中(x,y)、向き(co,si)、大きさt、材料の中の場所(sx,sy) */
    add(x,y,co,si,sx,sy,t){
      if(len+24>data.length){const d=new Float32Array(Math.max(9600,data.length*2));d.set(data);data=d}
      const h=t/2; /* マスのふちは透明なので、となりの材料がにじむ心配はない */
      for(let k=0;k<6;k++){const a=k===1||k===2||k===4?1:-1,b=k===2||k===4||k===5?1:-1,px=x+(a*co-b*si)*h,py=y+(a*si+b*co)*h;
        data[len++]=px/W*2-1;data[len++]=1-py/H*2;data[len++]=(sx+(a>0?t:0))/tw;data[len++]=(sy+(b>0?t:0))/th}
    },
    end(g){gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,len),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,len/4);
      g.setTransform(1,0,0,1,0,0);g.drawImage(c,0,0)},
  };
})();
function paint(g,kit,s,T,from,to,w=0){
  const W=s*C,H=s*R,n=C*R,still=from===to,done=plan.done;
  g.setTransform(1,0,0,1,0,0);
  if(to===S.steps&&(still||T>=endOf(to))){g.drawImage(kit.img,0,0);return}
  g.imageSmoothingQuality='low';g.drawImage(kit.back,0,0);
  const v=clamp(T,from,to),at=i=>still?from:clamp(T-off[i],from,to);
  /* 前後の回とのつなぎ目の速さ。次も動くなら、止まらずに曲がっていく */
  const join=(p,q)=>(p[0]||p[1])&&(q[0]||q[1])?[(p[0]+q[0])/2,(p[1]+q[1])/2]:[0,0];
  const go=(u,step)=>{
    const k=Math.min(Math.floor(u),to-1),d=step(k),m0=k>from?join(step(k-1),d):[0,0];
    let m1=k+1<to?join(d,step(k+1)):[0,0];if(k+1===to&&w&&k+2<frames.length)m1=join(d,step(k+1)).map(e=>e*w);
    return[k,curve(u-k,d[0],m0[0],m1[0]),curve(u-k,d[1],m0[1],m1[1])];
  };
  /* 完成図を、おさまったマスの所だけ見せる。1マス=1点の濃さの表を引きのばすので、境目が自然にぼける */
  const table=kit.mg.createImageData(C,R),full=i=>table.data[i*4+3]===255;
  for(let i=0;i<n;i++){const e=clamp((at(i)-done[i])/.45+1,0,1);table.data[i*4+3]=Math.round(255*e*e*(3-2*e))}
  const {t,h,tiles}=kit,fast=many.begin(tiles,W,H);
  for(const pass of[true,false])for(let i=0;i<n;i++){ /* おさまったマスを先に、動くマスを上に */
    const f=full(i);if(f!==pass)continue;
    const hx=i%C,hy=i/C|0;
    if(f){let hid=true;for(let b=-1;b<2&&hid;b++)for(let a=-1;a<2;a++){const x=hx+a,y=hy+b;if(x>=0&&x<C&&y>=0&&y<R&&!full(y*C+x)){hid=false;break}}if(hid)continue}
    let deg=frames[from].ang[i],p=frames[from].pos[i],x=p%C,y=p/C|0;
    if(!still){
      const[k,d]=go(at(i),k=>[frames[k+1].ang[i]-frames[k].ang[i],0]);deg=frames[k].ang[i]+d;
      if(S.mode==='move'){const[j,dx,dy]=go(v,k=>plan.moves[k][i]);p=frames[j].pos[i];x=p%C+dx;y=(p/C|0)+dy}
    }
    const a=deg*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
    const put=(px,py)=>{if(fast)return many.add((px+.5)*s,(py+.5)*s,co,si,hx*t,hy*t,t);g.setTransform(co,si,-si,co,(px+.5)*s,(py+.5)*s);g.drawImage(tiles,hx*t,hy*t,t,t,-h,-h,t,t)};
    put(x,y);
    if(S.mode==='move'&&S.move==='slide'){const wx=x<0?C:x>C-1?-C:0,wy=y<0?R:y>R-1?-R:0;if(wx)put(x+wx,y);if(wy)put(x,y+wy);if(wx&&wy)put(x+wx,y+wy)}
  }
  if(fast)many.end(g);
  kit.mg.putImageData(table,0,0);
  const l=kit.lg;l.globalCompositeOperation='copy';l.imageSmoothingQuality='low';l.drawImage(kit.map,0,0,W,H);
  l.globalCompositeOperation='source-in';l.drawImage(kit.img,0,0);
  g.setTransform(1,0,0,1,0,0);g.drawImage(kit.layer,0,0);
}
const draw=()=>run?paint(ctx,src,cell,run.T,run.from,run.to,run.w):paint(ctx,src,cell,at,at,at);

function info(){
  const left=S.steps-at,end=left===0;
  $('count').textContent=I18n.t(end?'done':'left',end?S.steps:left);
  $('pips').style.gap=S.steps>15?'2px':'';$('pips').innerHTML=Array.from({length:S.steps},(_,i)=>`<i class="${end?'end':i<at?'on':''}"></i>`).join('');
  board.setAttribute('aria-label',I18n.t('board')+' · '+$('count').textContent);
  tell(left,end); /* 画面ごとの表示は app.js */
}
function stop(){run=null;queue=[]}
function start(o){ /* 1本の連続した動きとして描き続ける。o.back=逆回し */
  const me=run={w:0,rate:1,...o};let last=null,slow=0,seen=0;info();if(sharp<Math.min(2,devicePixelRatio||1))size();
  const tick=now=>{
    if(run!==me)return;
    const raw=last===null?0:now-last,dt=Math.min(50,raw)/1000;last=now;
    /* 端末が追いつかない時は、動いている間だけ絵の細かさを下げてコマ数を守る(止まれば元に戻す) */
    seen++;if(raw>24&&seen>5)slow++;if(seen>=24){if(slow>8&&sharp>.5){sharp=Math.max(.5,Math.min(sharp,devicePixelRatio||1)*.75);size()}seen=slow=0}
    me.T+=dt/S.speed*(me.back?-me.rate:me.rate);if(me.halt)me.w=Math.max(0,me.w-dt*5);
    const over=me.back?me.T<=me.from:me.T>=endOf(me.to);
    const n=over?(me.back?me.from:me.to):clamp(Math.floor(me.T),me.from,me.to-1);
    if(over){at=n;run=null;if(sharp<Math.min(2,devicePixelRatio||1))size();else draw();info();if(me.then)me.then();else if(queue.length)turn(queue.shift());return}
    draw();if(n!==at){at=n;info()}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function turn(dir){
  if(busy||run?.auto||run?.back)return;
  if(run){if(queue.length<3)queue.push(dir);return} /* 動いている間に押した分は、続けて回す */
  if(at>=S.steps)return;
  frames.length=at+1;frames.push(nextFrame(dir,at,frames[at]));start({from:at,to:at+1,T:at});
}
const fill=()=>{for(let k=frames.length-1;k<S.steps;k++)frames.push(nextFrame(0,k,frames[k]))};
function runAuto(){
  if(busy||run?.back)return;
  if(run?.auto){ /* 止める: 今の1回を終えたところで、ゆるやかに止まる */
    const to=Math.floor(run.T)+1;if(!run.halt&&to<run.to){run.to=to;run.w=1;run.halt=true}return}
  if(run)return;
  if(at>=S.steps)return rewind(runAuto);
  fill();start({from:at,to:S.steps,T:at,auto:true});
}
function rewind(then){ /* 最初まで早く巻き戻す */
  queue=[];const T=run?run.T:endOf(at),to=run?run.to:at;if(!to)return;
  start({from:0,to,T,back:true,rate:Math.max(1,T*S.speed/1.3),then});
}
function restart(re){stop();if(re)scramble();else at=0;size();info()}

