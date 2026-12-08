'use strict';
{
const $=s=>document.querySelector(s);
const NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const KO=['도','도#','레','레#','미','파','파#','솔','솔#','라','라#','시'];
const m2hz=m=>440*2**((m-69)/12),hz2m=f=>69+12*Math.log2(f/440);
const pc=m=>((Math.round(m)%12)+12)%12;
const nn=m=>NAMES[pc(m)]+(Math.floor(Math.round(m)/12)-1);
const ko=m=>`${KO[pc(m)]} (${nn(m)})`;
const fold=c=>c-1200*Math.round(c/1200);
const med=a=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2};
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:NaN;
const r0=Math.round,sgn=v=>(v>0?'+':'')+r0(v);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const S={get(k,d){try{const v=localStorage.getItem('vp-'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('vp-'+k,JSON.stringify(v))}catch(e){}}};

/* ===== 채점 (순수 함수: 테스트 가능) ===== */
const CORE={
 yin(x,off,W,tmin,tmax,sr,d){let run=0;d[0]=1;
  for(let t=1;t<=tmax;t++){let q=0;for(let j=0;j<W;j++){const v=x[off+j]-x[off+j+t];q+=v*v}run+=q;d[t]=run>0?q*t/run:1}
  let tau=-1;for(let t=tmin;t<tmax;t++){if(d[t]<.15){while(t+1<tmax&&d[t+1]<d[t])t++;tau=t;break}}
  if(tau<0){let m=9;for(let t=tmin;t<tmax;t++)if(d[t]<m){m=d[t];tau=t}if(m>.3)return{f:0,ap:m}}
  if(tau<=tmin||tau>=tmax)return{f:0,ap:1};const p=d[tau-1],q=d[tau],r=d[tau+1],den=p-2*q+r;
  return{f:sr/(tau+(den?(p-r)/(2*den):0)),ap:q}},
 onset(fr,tg){const v=fr.filter(s=>s.v&&Number.isFinite(s.m));if(v.length<6)return{tg,miss:true};
  const t0=v[0].t,on=med(v.slice(0,4).map(s=>s.m));let st=v.filter(s=>s.t>=t0+.18);if(st.length<4)st=v.slice(v.length>>1);
  const set=med(st.map(s=>s.m)),acc=fold((set-tg)*100),scoop=(set-on)*100;
  return{tg,acc,scoop,dur:v[v.length-1].t-t0,hit:Math.abs(acc)<=25&&Math.abs(scoop)<=40}},
 onsetSum(rs){const g=rs.filter(r=>!r.miss);if(!g.length)return null;
  return{n:g.length,hit:g.filter(r=>r.hit).length,mae:mean(g.map(r=>Math.abs(r.acc))),bias:mean(g.map(r=>r.acc)),scoopRate:100*g.filter(r=>r.scoop>50).length/g.length}},
 sustain(fr,tg){const v=fr.filter(s=>s.v&&Number.isFinite(s.m));if(v.length<20)return{tg,miss:true};
  const t0=v[0].t,t1=v[v.length-1].t,held=t1-t0,core=v.filter(s=>s.t>=t0+.4);if(core.length<15||held<1.6)return{tg,held,short:true};
  const mm=med(core.map(s=>s.m)),pts=core.map(s=>[s.t,(s.m-mm)*100]).filter(p=>Math.abs(p[1])<300),n=pts.length;
  const mx=mean(pts.map(p=>p[0])),my=mean(pts.map(p=>p[1]));let sxy=0,sxx=0;for(const[x,y]of pts){sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2}
  const sl=sxx?sxy/sxx:0,sd=Math.sqrt(mean(pts.map(([x,y])=>(y-my-sl*(x-mx))**2)));
  const first=core.filter(s=>s.t<t0+1.4),last=core.filter(s=>s.t>t1-1);
  const drift=(med(last.map(s=>s.m))-med(first.map(s=>s.m)))*100,drop=med(last.map(s=>s.db))-med(first.map(s=>s.db));
  const acc=fold((mm-tg)*100);return{tg,held,sd,drift,drop,acc,pass:held>=5.6&&sd<=12&&Math.abs(drift)<=15&&drop>=-4}},
 notes(fr){const v=fr.filter(s=>s.v&&Number.isFinite(s.m)),out=[];let cur=[];
  const flush=()=>{if(cur.length>=2&&cur[cur.length-1].t-cur[0].t>=.2)out.push({t:cur[0].t,dur:cur[cur.length-1].t-cur[0].t,m:med(cur.map(s=>s.m))});cur=[]};
  for(const s of v){if(cur.length&&(s.t-cur[cur.length-1].t>.12||Math.abs(s.m-med(cur.map(c=>c.m)))>.4))flush();cur.push(s)}flush();return out},
 drift(fr,tonic){const ns=CORE.notes(fr),dos=ns.map(n=>({t:n.t,dur:n.dur,c:fold((n.m-tonic)*100)})).filter(n=>Math.abs(n.c)<120);
  if(dos.length<2)return{miss:true,notes:ns.length,dos};const f=dos[0],l=dos[dos.length-1];return{first:f.c,last:l.c,drift:l.c-f.c,dos,notes:ns.length}}
};
window.VP_CORE=CORE;

/* ===== 설정과 기록 ===== */
const cfg=Object.assign({lo:57,hi:69,tonic:60,base:null,voice:null},S.get('cfg',{}));
/* 개인 설정 링크: #base=귀,오차,끌어올림%,흔들림,표류&lo=57&hi=69&tonic=58 (한 번 읽고 주소에서 지움) */
(()=>{const h=location.hash.slice(1);if(!h.includes('='))return;const q=new URLSearchParams(h);
 if(q.get('base')){const v=q.get('base').split(',').map(Number);if(v.length===5&&v.every(Number.isFinite))cfg.base={ear:v[0],mae:v[1],scoopRate:v[2],sd:v[3],drift:v[4]}}
 for(const k of['lo','hi','tonic']){const n=+q.get(k);if(q.get(k)&&n>=36&&n<=84)cfg[k]=n}if(q.get('lo'))cfg.voice='custom';
 S.set('cfg',cfg);history.replaceState(null,'',location.pathname+location.search)})();
let recs=S.get('recs',[]);
const GOAL={ear:25,mae:15,scoopRate:15,sd:10,drift:15};
function addRec(r){r.date=today();r.ts=Date.now();recs.push(r);S.set('recs',recs);persist();renderLast();renderLog()}
function persist(){try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}}
/* 시작 기준값: 직접 넣은 값이 있으면 그것, 없으면 각 항목의 첫 기록 */
function baseOf(k){if(cfg.base&&Number.isFinite(cfg.base[k]))return cfg.base[k];const c=CH.find(x=>x.k===k),p=c&&byDay(c.type,c.key,c.agg)[0];return p?(c.abs?Math.abs(p.v):p.v):null}
const was=(k,u)=>{const b=baseOf(k);return b==null?'':` <span class="small">(시작 때 ${r0(b)}${u})</span>`};

/* ===== 오디오 ===== */
const A={ctx:null,on:false,subs:new Set(),hist:[],floor:-60,pbUntil:0,mb:[]};window.VP_A=A;
function ctxEnsure(){if(!A.ctx){const C=window.AudioContext||window.webkitAudioContext;A.ctx=new C();A.master=A.ctx.createGain();A.master.gain.value=.8;A.master.connect(A.ctx.destination)}
 if(A.ctx.state!=='running')A.ctx.resume().catch(()=>{});return A.ctx}
function playNote(m,dur,delay=0.05,g=.35){const c=ctxEnsure(),t=c.currentTime+delay,f=m2hz(m),o=c.createGain();
 o.gain.setValueAtTime(0,t);o.gain.linearRampToValueAtTime(g,t+.03);o.gain.setValueAtTime(g,t+dur-.08);o.gain.linearRampToValueAtTime(0,t+dur);o.connect(A.master);
 [[1,1],[2,.45],[3,.25],[4,.12]].forEach(([h,a])=>{if(f*h>c.sampleRate/2)return;const s=c.createOscillator();s.frequency.value=f*h;const q=c.createGain();q.gain.value=a/1.82;s.connect(q);q.connect(o);s.start(t);s.stop(t+dur+.05)});
 A.pbUntil=Math.max(A.pbUntil,t+dur+.25);return t+dur}
function micMsg(t){const m=$('#micMsg');m.hidden=!t;m.textContent=t||''}
async function micOn(){ctxEnsure();if(A.on)return true;
 if(!window.isSecureContext||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){micMsg('이 화면에서는 마이크를 쓸 수 없어요. https 주소로 열었는지 확인해 주세요.');return false}
 try{A.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}
 catch(e){micMsg(e&&e.name==='NotAllowedError'?'마이크 권한이 거부됐어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 마이크를 허용한 뒤 다시 눌러주세요.':'마이크를 열 수 없어요: '+(e&&e.message||e));return false}
 micMsg('');try{await A.ctx.resume()}catch(e){}
 const src=A.ctx.createMediaStreamSource(A.stream);A.an=A.ctx.createAnalyser();A.an.fftSize=4096;A.an.smoothingTimeConstant=0;src.connect(A.an);
 const z=A.ctx.createGain();z.gain.value=0;A.an.connect(z);z.connect(A.ctx.destination);
 A.raw=new Float32Array(A.an.fftSize);A.k=Math.max(1,Math.floor(A.ctx.sampleRate/16000));A.sr2=A.ctx.sampleRate/A.k;A.ds=new Float32Array(Math.floor(A.raw.length/A.k));
 A.W=Math.round(A.sr2*.03);A.tmin=Math.floor(A.sr2/1100);A.tmax=Math.ceil(A.sr2/65);A.d=new Float32Array(A.tmax+2);A.fbuf=new Float32Array(A.an.frequencyBinCount);
 A.on=true;const p=$('#mic');p.classList.add('on');p.lastElementChild.textContent='마이크 켜짐';$('#tMic').textContent='마이크 끄기';{const sy=$('#tSay');if(sy){sy.className='say';sy.textContent='소리를 내보세요'}}requestAnimationFrame(tick);return true}
function micOff(){if(!A.on)return;A.on=false;A.stream.getTracks().forEach(t=>t.stop());const p=$('#mic');p.classList.remove('on');p.lastElementChild.textContent='마이크 꺼짐';$('#tMic').textContent='마이크 켜기';{const sy=$('#tSay');if(sy){sy.className='say';sy.textContent='마이크를 켜고 소리를 내보세요'}}}
function tick(){if(!A.on)return;requestAnimationFrame(tick);
 A.an.getFloatTimeDomainData(A.raw);const k=A.k,ds=A.ds,n=ds.length;for(let i=0;i<n;i++){let s=0;for(let j=0;j<k;j++)s+=A.raw[i*k+j];ds[i]=s/k}
 const off=n-A.W-A.tmax-1;let e=0;for(let i=off;i<off+A.W;i++)e+=ds[i]*ds[i];const db=10*Math.log10(e/A.W+1e-12);
 const r=CORE.yin(ds,off,A.W,A.tmin,A.tmax,A.sr2,A.d),t=A.ctx.currentTime,pb=t<A.pbUntil;
 A.floor=db<A.floor?A.floor*.7+db*.3:Math.min(A.floor+(r.f>0&&r.ap<.25?.002:.05),-25);
 const v=r.f>0&&r.ap<.25&&db>A.floor+10&&db>-70;let m=v?hz2m(r.f):NaN;
 A.mb.push(m);if(A.mb.length>3)A.mb.shift();if(v&&A.mb.length===3&&A.mb.every(Number.isFinite))m=[...A.mb].sort((a,b)=>a-b)[1];
 const smp={t,m,db,pb,v};
 if(A.spec&&v&&!pb){A.an.getFloatFrequencyData(A.fbuf);const bw=A.ctx.sampleRate/A.an.fftSize;let lo=0,hi=0,p1=-300,p2=-300;
  for(let i=Math.ceil(70/bw);i<Math.min(A.fbuf.length,Math.floor(5000/bw));i++){const d=A.fbuf[i];if(!Number.isFinite(d))continue;const f=i*bw,p=10**(d/10);if(f<2000){lo+=p;if(d>p1)p1=d}else{hi+=p;if(f<4000&&d>p2)p2=d}}
  if(lo>0&&hi>0){smp.br=10*Math.log10(hi/lo);smp.spr=p2-p1}
  const T=Math.round(A.sr2/r.f);let best=0;for(let k=Math.max(1,T-1);k<=T+1;k++){let a=0,b=0,c=0;for(let j=0;j<A.W;j++){const x=ds[off+j],y=ds[off+j+k];a+=x*y;b+=x*x;c+=y*y}const rr=b*c>0?a/Math.sqrt(b*c):0;if(rr>best)best=rr}
  best=Math.min(best,.9999);if(best>0)smp.hnr=10*Math.log10(best/(1-best))}A.hist.push(smp);while(A.hist.length&&A.hist[0].t<t-30)A.hist.shift();
 A.subs.forEach(f=>{try{f(smp)}catch(err){console.error(err)}})}

/* ===== 음정 그래프 ===== */
function drawTrace(cv,o){const dpr=window.devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
 const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);const cs=getComputedStyle(document.documentElement);
 const ink=cs.getPropertyValue('--ink').trim(),line=cs.getPropertyValue('--line').trim(),mute=cs.getPropertyValue('--mute').trim(),coral=cs.getPropertyValue('--coral').trim(),teal=cs.getPropertyValue('--teal2').trim();
 const now=A.ctx?A.ctx.currentTime:0,secs=o.secs||6,span=o.span||6,c=o.center,lo=c-span,hi=c+span,pl=46,pr=8;
 const X=t=>pl+(W-pl-pr)*(1-(now-t)/secs),Y=m=>H*(hi-m)/(hi-lo);
 if(o.target!=null){g.fillStyle=teal;g.globalAlpha=.18;g.fillRect(pl,Y(o.target+.25),W-pl-pr,Y(o.target-.25)-Y(o.target+.25));g.globalAlpha=1}
 g.font='11px system-ui';g.textAlign='right';g.textBaseline='middle';
 for(let m=Math.ceil(lo);m<=Math.floor(hi);m++){g.strokeStyle=line;g.lineWidth=1;g.beginPath();g.moveTo(pl,Y(m));g.lineTo(W-pr,Y(m));g.stroke();
  const lab=o.degs?o.degs[((m-o.tonic)%12+12)%12]:(H/(hi-lo)>=13||NAMES[pc(m)].length===1?KO[pc(m)]+' '+nn(m):'');if(lab){g.fillStyle=mute;g.fillText(lab,pl-5,Y(m))}}
 if(o.target!=null){g.strokeStyle=coral;g.lineWidth=2.5;g.beginPath();g.moveTo(pl,Y(o.target));g.lineTo(W-pr,Y(o.target));g.stroke()}
 g.strokeStyle=ink;g.lineWidth=2.5;g.lineJoin='round';g.beginPath();let pen=false,pt=0;
 for(const s of A.hist){if(s.t<now-secs){continue}if(s.v&&!s.pb&&Number.isFinite(s.m)){const x=X(s.t),y=Y(s.m);if(pen&&s.t-pt<.12)g.lineTo(x,y);else g.moveTo(x,y);pen=true;pt=s.t}else pen=false}g.stroke()}

/* ===== 탭 ===== */
let view='tuner';
function show(v){if(EX&&v!==EX.view){stopEx()}view=v;document.querySelectorAll('.view').forEach(s=>s.hidden=s.id!=='v-'+v);
 document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-current',b.dataset.v===v));if(v==='log')renderLog();window.scrollTo(0,0)}
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)show(b.dataset.v)});

/* ===== 튜너 ===== */
let tTarget=null,tCenter=62;
function tUpd(){$('#tTgt').textContent=tTarget==null?'목표음 없음':'목표 '+ko(tTarget)}
$('#tUp').onclick=()=>{tTarget=tTarget==null?cfg.lo+5:Math.min(84,tTarget+1);tUpd()};
$('#tDown').onclick=()=>{tTarget=tTarget==null?cfg.lo+5:Math.max(40,tTarget-1);tUpd()};
$('#tClear').onclick=()=>{tTarget=null;tUpd()};
$('#tPlay').onclick=()=>{playNote(tTarget==null?cfg.lo+5:tTarget,1.5)};
$('#tMic').onclick=async()=>{if(A.on){micOff()}else await micOn()};
A.subs.add(s=>{if(view!=='tuner')return;const note=$('#tNote'),ce=$('#tCents'),nd=$('#tNeedle');
 if(s.v&&!s.pb&&Number.isFinite(s.m)){const ref=tTarget==null?Math.round(s.m):tTarget,c=(s.m-ref)*100,near=Math.round(s.m);
  note.innerHTML=`${KO[pc(near)]}<small>${nn(near)}</small>`;ce.textContent=tTarget!=null&&Math.abs(c)>100?`목표보다 ${c>0?'높음':'낮음'}`:sgn(c)+'센트';
  ce.className='cents '+(Math.abs(c)<=15?'good':Math.abs(c)<=35?'mid':'bad');{const sy=$('#tSay'),ac=Math.abs(c);if(sy){sy.className='say '+(ac<=15?'good':ac<=35?'mid':'bad');sy.textContent=ac<=15?'딱 맞아요':ac<=35?(c<0?'조금 올려요 ↑':'조금 내려요 ↓'):(c<0?'더 올려요 ↑':'더 내려요 ↓')}}nd.style.left=Math.max(0,Math.min(100,50+c))+'%';
  if(Math.abs(s.m-tCenter)>4)tCenter=s.m}
 drawTrace($('#tCv'),{center:tTarget!=null?tTarget:tCenter,target:tTarget,secs:6,span:6})});
tUpd();

/* ===== 연습 공통 ===== */
let EX=null,wake=null;const RUNNERS={};
function exWait(ms){return new Promise(res=>{if(!EX||EX.abort)return res(false);const f=()=>{clearTimeout(id);res(false)},id=setTimeout(()=>{EX&&EX.w.delete(f);res(true)},ms);EX.w.add(f)})}
function collect(o){return new Promise(res=>{if(!EX||EX.abort)return res([]);const fr=[];let st=0,lv=0;const t0=A.ctx.currentTime;
 const sub=s=>{if(s.pb)return;if(!st){if(s.v){st=lv=s.t;fr.push(s)}else if(s.t-t0>o.wait)done();return}
  fr.push(s);if(s.v)lv=s.t;o.on&&o.on(s,s.t-st);if(s.t-lv>o.gap||s.t-st>o.max)done()};
 const done=()=>{A.subs.delete(sub);EX&&EX.w.delete(ab);clearTimeout(hard);res(fr)},ab=()=>done(),hard=setTimeout(done,(o.wait+o.max+3)*1000);A.subs.add(sub);EX.w.add(ab);if(o.manual)EX.finish=done})}
function cue(ph,sub,mode){const c=$('#cue');c.className='cue '+(mode||'');$('#cuePh').textContent=ph;$('#cueSub').textContent=sub||''}
function fb(html){$('#exFb').innerHTML=html}
let exDraw=null;
A.subs.add(()=>{if(view==='practice'&&EX&&exDraw)drawTrace($('#exCv'),exDraw())});
async function startEx(name,title,noMic){if(noMic)ctxEnsure();else if(!(await micOn())){show('tuner');return false}
 EX={name,view:'practice',abort:false,w:new Set()};$('#exList').hidden=true;$('#exRun').hidden=false;$('#exTitle').textContent=title;$('#exRes').innerHTML='';$('#exDots').innerHTML='';fb('');$('#exLvlWrap').hidden=true;$('#exDone').hidden=true;$('#exCv').hidden=false;
 try{wake=await navigator.wakeLock.request('screen')}catch(e){wake=null}return true}
function stopEx(){if(!EX)return;EX.abort=true;EX.w.forEach(f=>f());EX.w.clear()}
function endEx(){EX=null;exDraw=null;try{wake&&wake.release()}catch(e){}wake=null;$('#exStop').textContent='목록으로'}
$('#exStop').onclick=()=>{if(EX)stopEx();else{$('#exRun').hidden=true;$('#exList').hidden=false;$('#exStop').textContent='그만'}};
$('#exDone').onclick=()=>{if(EX&&EX.finish)EX.finish()};
document.querySelector('#exList').addEventListener('click',e=>{const b=e.target.closest('button[data-ex]');if(!b)return;$('#exStop').textContent='그만';const fn=RUNNERS[b.dataset.ex];if(fn)fn()});
const dots=(rs,n)=>{$('#exDots').innerHTML=Array.from({length:n},(_,i)=>`<i class="${rs[i]?(rs[i].hit||rs[i].pass?'g':'b'):''}"></i>`).join('')};
function pickTargets(n){const out=[];let prev=null;for(let i=0;i<n;i++){let t;do{t=cfg.lo+Math.floor(Math.random()*(cfg.hi-cfg.lo+1))}while(t===prev&&cfg.hi>cfg.lo);out.push(t);prev=t}return out}

/* ===== 바로 꽂기 ===== */
async function runOnset(){if(!await startEx('onset','한 번에 음 찍기'))return;const N=10,tg=pickTargets(N),rs=[];let cur=null;
 exDraw=()=>({center:cur!=null?cur:62,target:cur,secs:4,span:4});dots(rs,N);
 for(let i=0;i<N&&!EX.abort;i++){cur=tg[i];cue('듣기',`${i+1}/${N} · ${ko(cur)}`,'listen');playNote(cur,1);if(!await exWait(1300))break;
  cue('나!','짧게 한 번, 바로 그 음으로','sing');const fr=await collect({wait:5,gap:.18,max:1.6});if(EX.abort)break;
  const r=CORE.onset(fr,cur);rs.push(r);dots(rs,N);
  if(r.miss)fb('<span class="mid">소리가 안 잡혔어요. 조금 더 크게.</span>');
  else if(r.hit)fb(`<span class="good">정확! ${sgn(r.acc)}센트</span>`);
  else{const p=[];if(r.scoop>40)p.push(`아래에서 ${r0(r.scoop)}센트 끌어올림`);else if(r.scoop<-40)p.push(`위에서 ${r0(-r.scoop)}센트 내려옴`);if(Math.abs(r.acc)>25)p.push(`${r.acc>0?'높음':'낮음'} ${sgn(r.acc)}센트`);fb(`<span class="bad">${p.join(' · ')}</span>`)}
  cue('','','');if(!await exWait(1200))break}
 const s=CORE.onsetSum(rs);endEx();cue('끝','','');
 if(!s){fb('기록할 만큼 소리가 잡히지 않았어요.');return}
 if(s.n>=5)addRec({type:'onset',...s});
 $('#exRes').innerHTML=`<div class="card sum">맞힘 <b>${s.hit}/${s.n}</b><br>평균 오차 <b>${r0(s.mae)}</b>센트 · 경향 ${sgn(s.bias)}센트<br>끌어올린 비율 <b>${r0(s.scoopRate)}%</b> ${was('scoopRate','%')}</div>
 <table><thead><tr><th>#</th><th>목표</th><th>오차</th><th>시작 끌어올림</th></tr></thead><tbody>${rs.map((r,i)=>`<tr><td>${i+1}</td><td>${nn(r.tg)}</td><td>${r.miss?'–':sgn(r.acc)}</td><td>${r.miss?'–':sgn(r.scoop)}</td></tr>`).join('')}</tbody></table>`}

/* ===== 끝까지 밀기 ===== */
async function runSustain(){if(!await startEx('sustain','끝까지 밀기'))return;const mid=Math.round((cfg.lo+cfg.hi)/2),tg=[mid,Math.min(cfg.hi,mid+2),Math.max(cfg.lo,mid-2)],rs=[];let cur=null;
 exDraw=()=>({center:cur!=null?cur:62,target:cur,secs:7,span:3});dots(rs,3);$('#exLvlWrap').hidden=false;
 for(let i=0;i<3&&!EX.abort;i++){cur=tg[i];cue('듣기',`${i+1}/3 · ${ko(cur)}`,'listen');playNote(cur,1.5);if(!await exWait(1750))break;
  cue('숨','','');if(!await exWait(700))break;cue('유지','6초, 끝까지 같은 음 같은 크기','sing');let ref=null;
  const fr=await collect({wait:5,gap:.45,max:6,on:(s,el)=>{if(ref==null&&el>.5)ref=s.db;$('#exLvl').style.width=Math.min(100,el/6*100)+'%';$('#cueSub').textContent=`${Math.max(0,6-el).toFixed(1)}초`+(ref!=null&&s.db<ref-4?' · 소리가 작아지고 있어요':'')}});if(EX.abort)break;
  const r=CORE.sustain(fr,cur);rs.push(r);dots(rs,3);$('#exLvl').style.width='0';
  if(r.miss)fb('<span class="mid">소리가 안 잡혔어요.</span>');else if(r.short)fb(`<span class="bad">${r.held.toFixed(1)}초에서 끊겼어요</span>`);
  else fb(`<span class="${r.pass?'good':'bad'}">${r.pass?'통과! ':''}흔들림 ${r0(r.sd)} · 끝 ${sgn(r.drift)}센트 · 크기 ${r.drop>=0?'+':''}${r.drop.toFixed(1)}dB</span>`);
  cue('','','');if(!await exWait(1800))break}
 endEx();cue('끝','','');const g=rs.filter(r=>!r.miss&&!r.short);if(!g.length){fb('기록할 만큼 소리가 잡히지 않았어요.');return}
 const s={sd:mean(g.map(r=>r.sd)),drift:mean(g.map(r=>r.drift)),drop:mean(g.map(r=>r.drop)),pass:rs.filter(r=>r.pass).length,n:rs.length};addRec({type:'sustain',...s});
 $('#exRes').innerHTML=`<div class="card sum">통과 <b>${s.pass}/${s.n}</b><br>흔들림 <b>${r0(s.sd)}</b>센트 · 끝 음 변화 ${sgn(s.drift)}센트 · 끝 크기 ${s.drop.toFixed(1)}dB</div>
 <p class="small">통과 기준: 6초 유지, 흔들림 12센트 이하, 끝 음 변화 ±15센트 이내, 소리가 4dB 넘게 작아지지 않기.</p>`}

/* ===== 표류 체크 ===== */
async function runDrift(){if(!await startEx('drift','음이 뜨는지 체크'))return;const T=cfg.tonic,DEG={0:'도',2:'레',4:'미',5:'파',7:'솔'};
 exDraw=()=>({center:T+3.5,target:T,secs:10,span:5,degs:Array.from({length:12},(_,i)=>DEG[i]||''),tonic:T});
 cue('듣기',`기준 '도' · ${nn(T)}`,'listen');playNote(T,2.2);if(!await exWait(2500)){endEx();return}
 cue('시작','도레미파솔파미레도 × 3, 마지막 도는 길게','sing');$('#exDone').hidden=false;
 const fr=await collect({wait:8,gap:2.5,max:75,manual:true});$('#exDone').hidden=true;const aborted=EX&&EX.abort;endEx();cue('끝','','');
 if(aborted&&fr.length<50)return;const r=CORE.drift(fr,T);
 if(r.miss){fb('도 음을 두 번 이상 찾지 못했어요. 기준음과 같은 높이에서 시작해 보세요.');return}
 addRec({type:'drift',first:r.first,last:r.last,drift:r.drift});const L=r.last;
 fb(`<span class="${Math.abs(L)<=15?'good':Math.abs(L)<=35?'mid':'bad'}">마지막 도: 기준보다 ${sgn(L)}센트</span>`);
 $('#exCv').hidden=true;
 const W=400,H=170,ts=r.dos.map(d=>d.t),t0=ts[0],t1=Math.max(ts[ts.length-1],t0+1),lim=Math.max(60,...r.dos.map(d=>Math.abs(d.c)))+10,X=t=>40+(W-50)*(t-t0)/(t1-t0),Y=c=>H/2-(H/2-12)*c/lim;
 $('#exRes').innerHTML=`<div class="card"><h3 style="font-size:16px">'도'를 부를 때마다 기준음과의 차이</h3>
 <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto"><rect x="40" y="${Y(25)}" width="${W-50}" height="${Y(-25)-Y(25)}" fill="var(--teal2)" opacity=".15"/><line x1="40" x2="${W-10}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/>
 ${[lim-10,0,-(lim-10)].map(v=>`<text x="34" y="${Y(v)+4}" font-size="13" text-anchor="end" fill="var(--mute)">${sgn(v)}</text>`).join('')}
 <polyline fill="none" stroke="var(--ink)" stroke-width="2" points="${r.dos.map(d=>X(d.t)+','+Y(d.c)).join(' ')}"/>${r.dos.map(d=>`<circle cx="${X(d.t)}" cy="${Y(d.c)}" r="5" fill="${Math.abs(d.c)<=25?'var(--teal2)':'var(--coral)'}"/>`).join('')}</svg>
 <p class="sum">처음 도 ${sgn(r.first)} → 마지막 도 <b>${sgn(r.last)}</b>센트</p><p class="small">위로 갈수록 음이 뜬 것. 목표는 ±15센트 안.${cfg.base?` 시작 때는 약 +${r0(cfg.base.drift)}센트였어요.`:''}</p></div>`}

Object.assign(RUNNERS,{onset:runOnset,sustain:runSustain,drift:runDrift});
/* ===== 귀 훈련 ===== */
let E=null;
function eStat(){$('#eStat').textContent=`지금 차이 ${E?r0(E.d)+'센트':'–'} · 문제 ${E?E.n:0} · 방향 바뀜 ${E?E.rev.length:0}/8`}
function eTrial(){const base=cfg.lo+Math.random()*(cfg.hi-cfg.lo),dir=Math.random()<.5?-1:1;E.cur={base,dir,d:E.d};ePlay()}
function ePlay(){const c=E.cur;playNote(c.base,.6,.05);playNote(c.base+c.dir*c.d/100,.6,.95);$('#eAsk').textContent='두 번째 음은?';$('#eAns').hidden=false;eStat()}
function eAnswer(a){if(!E||!E.cur)return;const ok=+a===E.cur.dir;E.n++;E.cur=null;$('#eFb').innerHTML=ok?'<span class="good">맞았어요</span>':'<span class="bad">틀렸어요</span>';
 let dir=null;if(ok){if(++E.cc>=2){E.cc=0;dir='down'}}else{E.cc=0;dir='up'}
 if(dir){if(E.last&&dir!==E.last)E.rev.push(E.d);E.last=dir;E.d=Math.min(200,Math.max(3,dir==='down'?E.d/1.3:E.d*1.3))}eStat();
 if(E.rev.length>=8||E.n>=40){const rv=E.rev.slice(-6),thr=rv.length?Math.exp(mean(rv.map(Math.log))):E.d;addRec({type:'ear',thr,n:E.n});
  $('#eAsk').textContent=`끝! 구분 한계 약 ${r0(thr)}센트`+(cfg.base?` (시작 때 ${r0(cfg.base.ear)}센트)`:'');$('#eAns').hidden=true;$('#eRep').hidden=true;$('#eStart').hidden=false;$('#eStart').textContent='다시 하기';E=null;return}
 setTimeout(eTrial,600)}
$('#eStart').onclick=()=>{ctxEnsure();E={d:60,cc:0,last:null,rev:[],n:0,cur:null};$('#eStart').hidden=true;$('#eRep').hidden=false;$('#eFb').textContent='';eTrial()};
$('#eRep').onclick=()=>{if(E&&E.cur)ePlay()};
$('#eAns').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(b)eAnswer(b.dataset.a)});

/* ===== 기록 ===== */
function byDay(type,key,agg){const m=new Map();for(const r of recs)if(r.type===type&&Number.isFinite(r[key])){if(!m.has(r.date))m.set(r.date,[]);m.get(r.date).push(r[key])}
 return[...m.entries()].sort((a,b)=>a[0]<b[0]?-1:1).map(([d,v])=>({d,v:agg==='min'?Math.min(...v):mean(v)}))}
const CH=[{k:'ear',t:'귀 구분 한계',u:'센트',type:'ear',key:'thr',agg:'min'},{k:'mae',t:'바로 꽂기 평균 오차',u:'센트',type:'onset',key:'mae'},{k:'scoopRate',t:'아래에서 끌어올린 비율',u:'%',type:'onset',key:'scoopRate'},{k:'sd',t:'긴 음 흔들림',u:'센트',type:'sustain',key:'sd'},{k:'drift',t:'표류: 마지막 도',u:'센트',type:'drift',key:'last',abs:true}];
function chart(c){const pts=byDay(c.type,c.key,c.agg).map(p=>({d:p.d.slice(5).replace('-','/'),v:c.abs?Math.abs(p.v):p.v})),b=baseOf(c.k),gl=GOAL[c.k];
 const W=400,H=160,vals=pts.map(p=>p.v).concat(b==null?[]:[b],gl),mx=Math.max(...vals)*1.15,n=Math.max(pts.length,2),X=i=>44+(W-58)*(n===1?.5:i/(n-1)),Y=v=>H-22-(H-34)*v/mx;
 const last=pts.length?pts[pts.length-1].v:null;
 let s=(b==null?'':`<line x1="44" x2="${W-10}" y1="${Y(b)}" y2="${Y(b)}" stroke="var(--mute)" stroke-dasharray="5 5"/>`)+`
 <line x1="44" x2="${W-10}" y1="${Y(gl)}" y2="${Y(gl)}" stroke="var(--teal2)" stroke-dasharray="3 5"/>
 <text x="38" y="${Y(0)+4}" font-size="13" text-anchor="end" fill="var(--mute)">0</text><line x1="44" x2="${W-10}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/>`;
 if(pts.length){s+=`<polyline fill="none" stroke="var(--ink)" stroke-width="2.5" points="${pts.map((p,i)=>X(i)+','+Y(p.v)).join(' ')}"/>`+pts.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.v)}" r="5" fill="${p.v<=gl?'var(--teal2)':'var(--ink)'}"/>`).join('');
  const lab=pts.length<=7?pts.map((p,i)=>i):[0,pts.length-1];s+=lab.map(i=>`<text x="${X(i)}" y="${H-4}" font-size="13" text-anchor="middle" fill="var(--mute)">${pts[i].d}</text>`).join('')}
 else s+=`<text x="${W/2}" y="${H/2}" font-size="15" text-anchor="middle" fill="var(--mute)">아직 기록 없음</text>`;
 return`<div class="chart"><h3>${c.t}<span>${b==null?'':'시작 '+r0(b)+' · '}목표 ${gl}${last!=null?' · <b style="color:var(--ink)">최근 '+r0(last)+'</b>':''}${c.u==='%'?'%':''}</span></h3><svg viewBox="0 0 ${W} ${H}">${s}</svg></div>`}
function renderLog(){$('#charts').innerHTML=CH.map(chart).join('')}
function renderLast(){const L=t=>{for(let i=recs.length-1;i>=0;i--)if(recs[i].type===t)return recs[i];return null};
 const o=L('onset'),s=L('sustain'),d=L('drift');
 $('#l-onset').textContent=o?`최근: ${o.hit}/${o.n} 맞힘 · 끌어올림 ${r0(o.scoopRate)}%`:'';$('#l-sustain').textContent=s?`최근: 통과 ${s.pass}/${s.n} · 흔들림 ${r0(s.sd)}센트`:'';$('#l-drift').textContent=d?`최근: 마지막 도 ${sgn(d.last)}센트`:'';
 for(const t of['onset','sustain','drift'])$('#d-'+t).classList.toggle('done',recs.some(r=>r.type===t&&r.date===today()));
 (window.VP&&window.VP.hooks||[]).forEach(f=>{try{f()}catch(e){console.error(e)}})}
$('#copy').onclick=async()=>{const B=cfg.base,lines=['[음정 연습 기록]'];if(B)lines.push(`시작 기준: 귀 ${B.ear}센트, 음 맞추기 오차 ${B.mae}센트, 끌어올림 ${B.scoopRate}%, 흔들림 ${B.sd}센트, 표류 +${B.drift}센트`);
 const days=[...new Set(recs.map(r=>r.date))].sort().slice(-14);
 for(const d of days){const rs=recs.filter(r=>r.date===d),p=[];
  rs.filter(r=>r.type==='ear').forEach(r=>p.push(`귀 ${r0(r.thr)}`));rs.filter(r=>r.type==='onset').forEach(r=>p.push(`꽂기 ${r.hit}/${r.n} 오차${r0(r.mae)} 경향${sgn(r.bias)} 끌어올림${r0(r.scoopRate)}%`));
  rs.filter(r=>r.type==='sustain').forEach(r=>p.push(`유지 흔들림${r0(r.sd)} 끝${sgn(r.drift)} 크기${r.drop.toFixed(1)}dB`));rs.filter(r=>r.type==='drift').forEach(r=>p.push(`표류 ${sgn(r.first)}→${sgn(r.last)}`));
  rs.filter(r=>r.type==='melody').forEach(r=>p.push(`멜로디 L${r.level} 틀린음${r0(r.wrong)}% 오차${r0(r.mae)}`));rs.filter(r=>r.type==='rhythm').forEach(r=>p.push(`박자 흔들림${r0(r.sd)}ms 빠르기${sgn(r.tempo)}%`));if(rs.some(r=>r.type==='warmup'))p.push('워밍업');
  lines.push(d+': '+p.join(' / '))}
 lines.push(`설정: 음역 ${nn(cfg.lo)}–${nn(cfg.hi)}, 도 ${nn(cfg.tonic)}`);const txt=lines.join('\n'),ta=$('#copyTxt');ta.value=txt;
 try{await navigator.clipboard.writeText(txt);$('#copy').textContent='복사됨. 채팅에 붙여넣으세요'}catch(e){ta.hidden=false;ta.focus();ta.select();$('#copy').textContent='아래 글을 길게 눌러 복사하세요'}};
let wipeArm=false;$('#wipe').onclick=()=>{if(!wipeArm){wipeArm=true;$('#wipe').textContent='한 번 더 누르면 전부 지워져요';$('#wipe').classList.add('warn');setTimeout(()=>{wipeArm=false;$('#wipe').textContent='기록 전부 지우기';$('#wipe').classList.remove('warn')},4000);return}
 recs=[];S.set('recs',recs);wipeArm=false;$('#wipe').textContent='지웠어요';$('#wipe').classList.remove('warn');renderLog();renderLast()};
function fillSel(id,a,b,val,key){const s=$(id);s.innerHTML='';for(let m=a;m<=b;m++){const o=document.createElement('option');o.value=m;o.textContent=ko(m);s.appendChild(o)}s.value=val;
 s.onchange=()=>{cfg[key]=+s.value;if(cfg.lo>cfg.hi){const t=cfg.lo;cfg.lo=cfg.hi;cfg.hi=t;$('#sLo').value=cfg.lo;$('#sHi').value=cfg.hi}S.set('cfg',cfg)}}
fillSel('#sLo',45,76,cfg.lo,'lo');fillSel('#sHi',45,79,cfg.hi,'hi');fillSel('#sTonic',45,72,cfg.tonic,'tonic');

/* ===== 처음 실행: 목소리 높이 ===== */
const VOICES={low:{lo:48,hi:60,tonic:48},high:{lo:57,hi:69,tonic:60}};
function setVoice(v){Object.assign(cfg,VOICES[v],{voice:v});S.set('cfg',cfg);$('#sLo').value=cfg.lo;$('#sHi').value=cfg.hi;$('#sTonic').value=cfg.tonic;$('#first').hidden=true;show('diag')}
if(!cfg.voice)$('#first').hidden=false;
$('#first').addEventListener('click',e=>{const b=e.target.closest('button[data-voice]');if(b)setVoice(b.dataset.voice)});

/* ===== 백업 ===== */
$('#bkSave').onclick=()=>{const data=JSON.stringify({app:'vocal-practice',v:1,saved:new Date().toISOString(),cfg,recs},null,1),url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download=`음정연습-백업-${today()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);$('#bkMsg').textContent=`기록 ${recs.length}개를 파일로 저장했어요. 다운로드 폴더를 확인하세요.`};
$('#bkLoad').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const d=JSON.parse(await f.text());if(d.app!=='vocal-practice'||!Array.isArray(d.recs))throw 0;const have=new Set(recs.map(r=>r.ts));let n=0;
  for(const r of d.recs)if(r&&typeof r.type==='string'&&typeof r.date==='string'&&!have.has(r.ts)){recs.push(r);n++}
  recs.sort((a,b)=>(a.ts||0)-(b.ts||0));S.set('recs',recs);if(d.cfg&&!cfg.base&&d.cfg.base)cfg.base=d.cfg.base;if(d.cfg&&d.cfg.voice&&!cfg.voice){Object.assign(cfg,{lo:d.cfg.lo,hi:d.cfg.hi,tonic:d.cfg.tonic,voice:d.cfg.voice});$('#first').hidden=true}
  S.set('cfg',cfg);persist();renderLog();renderLast();$('#bkMsg').textContent=`기록 ${n}개를 불러왔어요.`}
 catch(err){$('#bkMsg').textContent='이 앱의 백업 파일이 아니에요.'}};

/* ===== 설치 안내, 오프라인 ===== */
const standalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone;
if(!standalone){const ios=/iPhone|iPad|iPod/.test(navigator.userAgent),el=$('#install');el.hidden=false;
 el.textContent=ios?'앱처럼 쓰려면: Safari 아래 공유 버튼 → "홈 화면에 추가". 홈 화면 아이콘으로 열면 전체 화면으로 실행돼요.':'앱처럼 쓰려면: Chrome 오른쪽 위 메뉴(⋮) → "앱 설치" 또는 "홈 화면에 추가".'}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&EX)stopEx()});
persist();renderLast();renderLog();
window.VP={A,CORE,cfg,S,$,RUNNERS,CH,addRec,startEx,endEx,exCue:cue,exFb:fb,dots,pickTargets,setExDraw:f=>{exDraw=f},getRecs:()=>recs,hooks:[],playNote,micOn,ctxEnsure,drawTrace,collect,exWait,stopEx,show,today,nn,ko,fold,med,mean,r0,sgn,m2hz,hz2m,pc,KO,NAMES,GOAL,renderLog,renderLast,persist,
 getEX:()=>EX,setEX:o=>{EX=o},view:()=>view,wakeOn:async()=>{try{wake=await navigator.wakeLock.request('screen')}catch(e){wake=null}},wakeOff:()=>{try{wake&&wake.release()}catch(e){}wake=null},
 fillSel:()=>{$('#sLo').value=cfg.lo;$('#sHi').value=cfg.hi;$('#sTonic').value=cfg.tonic}};
drawTrace($('#tCv'),{center:62,target:null});
}
