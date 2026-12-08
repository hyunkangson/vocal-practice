'use strict';
{
const V=window.VP,{A,CORE,cfg,S,$,playNote,micOn,collect,exWait,stopEx,today,nn,ko,fold,med,mean,r0,sgn,m2hz,pc}=V;
const pct=(a,p)=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.round(p*(s.length-1))))]};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const vf=fr=>fr.filter(s=>s.v&&Number.isFinite(s.m));
const fin=Number.isFinite;

/* ===== 채점 (순수 함수) ===== */
const DC={
 speak(fr){const v=vf(fr);if(v.length<40)return null;const ms=v.map(s=>s.m);return{sp:med(ms),p10:pct(ms,.1),p90:pct(ms,.9)}},
 glide(fr){const v=vf(fr),ok=v.filter((s,k)=>{const nb=[v[k-1],v[k+1]].filter(x=>x&&Math.abs(x.t-s.t)<.06);return nb.some(x=>Math.abs(x.m-s.m)<.8)});
  if(ok.length<30)return null;const ms=ok.map(s=>s.m),br=[];
  for(let k=1;k<ok.length;k++){if(ok[k].t-ok[k-1].t>.06)continue;const a=ok[k-1].m,b=ok[k].m,j=Math.abs(b-a);if(j>=2.5&&j<=13){const mid=Math.min(a,b)+j/2;if(!br.some(x=>Math.abs(x-mid)<2))br.push(mid)}}
  return{lo:pct(ms,.02),hi:pct(ms,.98),br:br.slice(0,3)}},
 hold(fr,t){const v=vf(fr);if(v.length<10)return{ok:false,miss:true};const t0=v[0].t,dur=v[v.length-1].t-t0,st=v.filter(s=>s.t>=t0+.3);
  if(dur<.9||st.length<8)return{ok:false,dur};const dev=(med(st.map(s=>s.m))-t)*100;return{ok:Math.abs(dev)<=60,dev,dur}},
 match(fr,tg){const v=vf(fr);if(v.length<15)return{tg,miss:true};const t0=v[0].t,on=med(v.slice(0,4).map(s=>s.m));let st=v.filter(s=>s.t>=t0+.3);if(st.length<8)st=v.slice(v.length>>1);
  const ms=st.map(s=>s.m),set=med(ms),raw=(set-tg)*100,acc=fold(raw);return{tg,acc,scoop:(set-on)*100,sd:Math.sqrt(mean(ms.map(m=>((m-set)*100)**2))),oct:Math.round((raw-acc)/1200)}},
 interval(fr,a,b){const ns=CORE.notes(fr).filter(n=>n.dur>=.2);if(ns.length<2)return{a,b,miss:true};const n1=ns[0],n2=ns[ns.length-1],sung=(n2.m-n1.m)*100;
  return{a,b,sung,err:sung-(b-a)*100,first:fold((n1.m-a)*100)}},
 mpt(fr){const v=vf(fr);return v.length<10?null:{sec:v[v.length-1].t-v[0].t}},
 vibrato(fr){if(fr.length<60)return null;const t0=fr[0].t,t1=fr[fr.length-1].t,N=Math.floor((t1-t0)*100);if(N<150)return null;const y=new Float64Array(N);let j=0;
  for(let i=0;i<N;i++){const t=t0+i/100;while(j<fr.length-2&&fr[j+1].t<t)j++;const a=fr[j],b=fr[j+1],w=b.t>a.t?(t-a.t)/(b.t-a.t):0;y[i]=(a.m+(b.m-a.m)*Math.min(1,Math.max(0,w)))*100}
  const k=20,d=[];for(let i=k;i<N-k;i++){let q=0;for(let z=-k;z<=k;z++)q+=y[i+z];d.push(y[i]-q/(2*k+1))}if(d.length<100)return null;
  let zc=0,peak=0,last=d[0]>0;const ext=[];for(const v of d){const pos=v>0;if(pos!==last){zc++;ext.push(Math.abs(peak));peak=0;last=pos}if(Math.abs(v)>Math.abs(peak))peak=v}
  const rate=zc/2/(d.length/100),extent=ext.length>2?med(ext.slice(1)):0;return{rate,extent,on:rate>=4&&rate<=8.5&&extent>=15}},
 timbre(P,mid,top){const st=fr=>{const v=vf(fr||[]);if(v.length<20)return null;const t0=v[0].t,c=v.filter(s=>s.t>=t0+.4),S=c.length>=10?c:v;
   const g=k=>{const a=S.map(s=>s[k]).filter(fin);return a.length?med(a):null};return{db:med(S.map(s=>s.db)),br:g('br'),spr:g('spr'),hnr:g('hnr'),m:med(S.map(s=>s.m)),fr:S}};
  const n=st(P.nat),so=st(P.soft),lo=st(P.loud),h=st(P.high),vb=st(P.vib);if(!n)return null;
  return{bright:n.br,spr:n.spr,hnr:n.hnr,hnrSoft:so?so.hnr:null,sprLoud:lo?lo.spr:null,dyn:so&&lo?lo.db-so.db:null,
   high:h?{acc:(h.m-top)*100,hnr:h.hnr,rel:lo?h.db-lo.db:null,ok:Math.abs((h.m-top)*100)<=50&&(!lo||h.db-lo.db>=-4)}:null,top,natVib:DC.vibrato(n.fr),vib:vb?DC.vibrato(vb.fr):null}},
 rhythm(fr,per){const db=fr.map(s=>s.db).filter(fin);if(db.length<30)return{miss:true};const fl=pct(db,.1),pk=pct(db,.95),thr=fl+.5*(pk-fl),on=[];let below=0,lastOn=-9;
  for(const s of fr){if(s.db<thr){below=below||s.t}else{if(below&&s.t-below>=.05&&s.t-lastOn>.5*per){on.push(s.t);lastOn=s.t}below=0}}
  if(fr.length&&fr[0].db>=thr&&(!on.length||on[0]-fr[0].t>.5*per))on.unshift(fr[0].t);
  const o=on.slice(0,8);if(o.length<6)return{miss:true,n:o.length};const iv=[];for(let i=1;i<o.length;i++)iv.push(o[i]-o[i-1]);
  const mi=mean(iv),sd=Math.sqrt(mean(iv.map(x=>(x-mi)**2)))*1000;let sxy=0,sxx=0;const mx=(iv.length-1)/2;iv.forEach((x,i)=>{sxy+=(i-mx)*(x-mi);sxx+=(i-mx)**2});
  return{n:o.length,tempo:(per/mi-1)*100,sd,drift:sxx?sxy/sxx*1000:0}}
};
window.VP_DCORE=DC;V.getDiag=()=>D;
function click(t,acc){const c=A.ctx,o=c.createOscillator(),g=c.createGain();o.frequency.value=acc?1760:1320;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5,t+.003);g.gain.exponentialRampToValueAtTime(.001,t+.06);o.connect(g);g.connect(A.master);o.start(t);o.stop(t+.08);A.pbUntil=Math.max(A.pbUntil,t+.1)}
V.click=click;
async function rhythmRound(bpm,cueFn,fbFn){const EX=V.getEX(),per=60/bpm;cueFn('듣기',`${bpm} BPM · 딸깍 4번 듣고 같은 빠르기로`,'listen');if(!await exWait(1200))return null;
 const t0=A.ctx.currentTime+.1;for(let i=0;i<4;i++)click(t0+i*per,i===0);if(!await exWait(4*per*1000-150))return null;
 cueFn('따!',"딸깍 없이 같은 빠르기로 '따' 8번",'sing');const fr=await collect({wait:3,gap:1.6*per+.3,max:8*per+1.2});if(EX.abort)return null;
 const r=DC.rhythm(fr,per);fbFn(r.miss?'<span class="mid">\'따\'가 6번 넘게 잡히지 않았어요</span>':`<span class="${r.sd<=30?'good':r.sd<=50?'mid':'bad'}">흔들림 ${r0(r.sd)}ms · 빠르기 ${sgn(r.tempo)}%${Math.abs(r.drift)>8?(r.drift<0?' · 점점 빨라짐':' · 점점 느려짐'):''}</span>`);
 await exWait(1300);return{bpm,...r}}
V.rhythmRound=rhythmRound;

/* ===== 저장 ===== */
const D={cur:S.get('diagCur',null),hist:S.get('diagHist',[])};
const save=()=>{S.set('diagCur',D.cur);S.set('diagHist',D.hist)};
const ensureCur=()=>{if(!D.cur){D.cur={date:today(),ts:Date.now(),s:{}};save()}};
const prev=()=>D.hist.length?D.hist[D.hist.length-1]:null;
const rangeOf=()=>{const R=D.cur&&D.cur.s.range;let lo=R&&fin(R.ulo)?R.ulo:cfg.lo,hi=R&&fin(R.uhi)?R.uhi:cfg.hi;if(hi-lo<4){lo-=2;hi+=2}return[lo,hi]};

const STEPS=[
 {k:'range',t:'음역',d:"'우~'로 가장 낮은 음에서 가장 높은 음까지 미끄러지듯 올렸다 내리기",mic:true,min:'1'},
 {k:'match',t:'음 맞추기',d:'음 8개를 듣고 하나씩 따라 부르기',mic:true,min:'1.5'},
 {k:'breath',t:'길게 버티기',d:'들은 음을 숨이 다할 때까지 한 번 길게',mic:true,min:'1'},
 {k:'ear',t:'귀',d:'두 번째 음이 높은지 낮은지 고르기. 듣기만 해요',mic:false,min:'2'}];

/* ===== 진행 화면 ===== */
let dDraw=null;
A.subs.add(()=>{if(V.view()==='diag'&&V.getEX()&&dDraw)V.drawTrace($('#dCv'),dDraw())});
const cue=(ph,sub,mode)=>{$('#dCue').className='cue '+(mode||'');$('#dPh').textContent=ph;$('#dSub').textContent=sub||''};
const fb=h=>{$('#dFb').innerHTML=h};
const cls=(v,a,b)=>Math.abs(v)<=a?'good':Math.abs(v)<=b?'mid':'bad';
function answer(){return new Promise(res=>{const EX=V.getEX();if(!EX||EX.abort)return res(null);
 const h=e=>{const b=e.target.closest('button[data-a]');if(b)done(+b.dataset.a)},done=v=>{$('#dAns').removeEventListener('click',h);EX.w.delete(ab);res(v)},ab=()=>done(null);
 $('#dAns').addEventListener('click',h);EX.w.add(ab)})}

const RUN={
 async speak(){const EX=V.getEX();let c=60;dDraw=()=>({center:c,secs:8,span:9});
  cue('읽기','평소 말투로 소리 내어 읽어주세요','sing');$('#dText').hidden=false;
  $('#dText').textContent='오늘은 날씨가 좋아서 오랜만에 산책을 나갔어요. 저녁에는 친구를 만나서 맛있는 밥을 먹을 거예요.';$('#dDone').hidden=false;
  const fr=await collect({wait:10,gap:3,max:25,manual:true,on:s=>{if(s.v&&fin(s.m)&&Math.abs(s.m-c)>6)c=s.m}});
  $('#dDone').hidden=true;$('#dText').hidden=true;if(EX.abort)return null;const r=DC.speak(fr);
  if(!r){fb('<span class="bad">목소리가 충분히 잡히지 않았어요</span>');await exWait(1500);return null}
  fb(`말하는 높이 <b>${nn(r.sp)}</b> · ${r0(m2hz(r.sp))}Hz`);await exWait(1500);return r},

 async range(){const EX=V.getEX(),sp=D.cur.s.speak;let c=sp?sp.sp+5:(cfg.lo+cfg.hi)/2;dDraw=()=>({center:c,secs:7,span:12});
  cue('사이렌 ↑',"가장 낮은 음에서 가장 높은 음까지 '우~' 천천히",'listen');if(!await exWait(2300))return null;
  cue('부르세요','아래 → 위','sing');const f1=await collect({wait:5,gap:.8,max:7,on:s=>{if(s.v&&fin(s.m)&&Math.abs(s.m-c)>9)c=s.m}});if(EX.abort)return null;
  cue('사이렌 ↓','가장 높은 음에서 가장 낮은 음까지','listen');if(!await exWait(1800))return null;
  cue('부르세요','위 → 아래','sing');const f2=await collect({wait:5,gap:.8,max:7,on:s=>{if(s.v&&fin(s.m)&&Math.abs(s.m-c)>9)c=s.m}});if(EX.abort)return null;
  const g=DC.glide(f1.concat(f2));if(!g||!fin(g.lo)||!fin(g.hi))return null;
  let ulo=Math.round(g.lo)+2,uhi=Math.round(g.hi)-2;if(uhi-ulo<5){const c2=(g.lo+g.hi)/2;ulo=Math.round(c2-3);uhi=ulo+6}
  const r={glo:g.lo,ghi:g.hi,br:g.br||[],ulo,uhi,est:true,steps:[]};
  fb(`<span class="good">${ko(Math.round(g.lo))} ~ ${ko(Math.round(g.hi))}</span>`);await exWait(1300);
  return r},

 async match(){const EX=V.getEX(),[lo,hi]=rangeOf(),tg=[];for(let i=0;i<8;i++)tg.push(Math.round(lo+(hi-lo)*(i+.5)/8));
  for(let i=tg.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[tg[i],tg[j]]=[tg[j],tg[i]]}
  const rs=[];let cur=tg[0];dDraw=()=>({center:cur,target:cur,secs:4,span:4});
  for(let i=0;i<tg.length;i++){cur=tg[i];cue('듣기',`${i+1}/8 · ${ko(cur)}`,'listen');playNote(cur,1.2);if(!await exWait(1500))return null;
   cue('부르기',"'아'로 같은 음, 2초",'sing');const fr=await collect({wait:4,gap:.35,max:2.2});if(EX.abort)return null;
   const r=DC.match(fr,cur);rs.push(r);fb(r.miss?'<span class="mid">소리 없음</span>':`<span class="${cls(r.acc,25,50)}">${sgn(r.acc)}센트${r.scoop>50?' · 아래에서 끌어올림':''}</span>`);if(!await exWait(700))return null}
  const g=rs.filter(r=>!r.miss);if(g.length<4)return null;const so=[...g].sort((a,b)=>a.tg-b.tg),k=Math.max(2,Math.floor(g.length/3));
  return{n:g.length,mae:mean(g.map(r=>Math.abs(r.acc))),bias:mean(g.map(r=>r.acc)),hit:g.filter(r=>Math.abs(r.acc)<=25).length,scoopRate:100*g.filter(r=>r.scoop>50).length/g.length,
   sd:mean(g.map(r=>r.sd)),oct:g.filter(r=>r.oct).length,lowBias:mean(so.slice(0,k).map(r=>r.acc)),highBias:mean(so.slice(-k).map(r=>r.acc)),trials:rs}},

 async interval(){const EX=V.getEX(),[lo,hi]=rangeOf(),IV=[4,7,2,5,-3,-5],NM={2:'장2도',3:'단3도',4:'장3도',5:'완전4도',7:'완전5도'},mid=Math.round((lo+hi)/2),rs=[];let cur=mid;
  dDraw=()=>({center:cur,secs:5,span:6});
  for(let i=0;i<IV.length;i++){const iv=IV[i],a=Math.round(mid-iv/2),b=a+iv;cur=(a+b)/2;
   cue('듣기',`${i+1}/${IV.length} · ${NM[Math.abs(iv)]} ${iv>0?'올라감':'내려감'}`,'listen');playNote(a,.8);playNote(b,.8,.95);if(!await exWait(2000))return null;
   cue('부르기',"두 음을 순서대로 '아-아'",'sing');const fr=await collect({wait:4,gap:.7,max:4});if(EX.abort)return null;
   const r=DC.interval(fr,a,b);rs.push({...r,iv});
   fb(r.miss?'<span class="mid">두 음이 잡히지 않았어요</span>':`<span class="${cls(r.err,20,40)}">간격 ${sgn(r.err*Math.sign(iv))}센트 ${Math.abs(r.err)<=20?'':r.err*Math.sign(iv)>0?'(넓게 부름)':'(좁게 부름)'}</span>`);if(!await exWait(800))return null}
  const g=rs.filter(r=>!r.miss);if(g.length<3)return null;
  return{n:g.length,mae:mean(g.map(r=>Math.abs(r.err))),stretch:mean(g.map(r=>r.err*Math.sign(r.iv))),trials:rs}},

 async breath(){const EX=V.getEX(),[lo,hi]=rangeOf(),cur=Math.round(lo+(hi-lo)*.4);
  dDraw=()=>({center:cur,target:cur,secs:10,span:4});$('#dLvlW').hidden=false;
  cue('듣기',`${ko(cur)} · 이 음으로 길게 버틸 거예요`,'listen');playNote(cur,1.5);if(!await exWait(1900))return null;
  cue('최대한 길게',"같은 음으로 '아~' 숨이 다할 때까지",'sing');
  const fr=await collect({wait:5,gap:.6,max:60,on:(s,el)=>{$('#dSub').textContent=el.toFixed(1)+'초';$('#dLvl').style.width=Math.min(100,el/20*100)+'%'}});if(EX.abort)return null;
  const v=vf(fr),t0=v.length?v[0].t:0,r=CORE.sustain(fr.filter(x=>x.t<=t0+6.4),cur),m=DC.mpt(fr),ok=r&&!r.miss&&!r.short;
  if(m)fb(`한 숨에 <b>${m.sec.toFixed(1)}</b>초`);await exWait(1300);
  if(!ok&&!m)return null;
  return{sd:ok?r.sd:null,drift:ok?r.drift:null,drop:ok?r.drop:null,held:r&&!r.miss?r.held:null,mpt:m?m.sec:null}},

 async timbre(){const EX=V.getEX(),[lo,hi]=rangeOf(),mid=Math.round(lo+(hi-lo)*.4),top=Math.max(mid+3,hi-2),P={};let cur=mid;dDraw=()=>({center:cur,target:cur,secs:6,span:4});
  const task=async(key,note,title,sub,dur)=>{cur=note;cue('듣기',`${title} · ${ko(note)}`,'listen');playNote(note,1.2);if(!await exWait(1450))return false;
   cue(title,sub,'sing');const fr=await collect({wait:4,gap:.45,max:dur});if(EX.abort)return false;P[key]=fr;fb(vf(fr).length>20?'<span class="good">좋아요</span>':'<span class="mid">소리가 짧게 잡혔어요</span>');await exWait(500);return true};
  A.spec=true;try{
   if(!await task('nat',mid,'보통 크기',"편하게 '아' 4초",4))return null;
   if(!await task('soft',mid,'가장 작게',"들릴 듯 말 듯 가장 작게 '아' 3초",3))return null;
   if(!await task('loud',mid,'가장 크게','소리 지르지 말고, 낼 수 있는 가장 크고 꽉 찬 소리로 3초',3))return null;
   if(!await task('high',top,'높은 음 크게','이 높은 음을 힘 있게 3초. 아프면 바로 멈추세요',3))return null;
   if(!await task('vib',mid,'떨어보기','비브라토를 넣어서 4초. 못 하겠으면 그냥 길게',4))return null}
  finally{A.spec=false}
  return DC.timbre(P,mid,top)},

 async rhythm(){const res=[];for(const bpm of[80,120]){const r=await rhythmRound(bpm,cue,fb);if(!r)return null;res.push(r)}
  const g=res.filter(r=>!r.miss);if(!g.length)return null;return{sd:mean(g.map(r=>r.sd)),tempo:mean(g.map(r=>r.tempo)),drift:mean(g.map(r=>r.drift)),trials:res}},

 async ear(){const EX=V.getEX(),st={d:60,cc:0,last:null,rev:[],n:0};$('#dAns').hidden=false;
  while(st.rev.length<6&&st.n<32){const base=cfg.lo+Math.random()*(cfg.hi-cfg.lo),dir=Math.random()<.5?-1:1;
   cue('듣기',`문제 ${st.n+1}`,'listen');playNote(base,.6);playNote(base+dir*st.d/100,.6,.95);if(!await exWait(1700))return null;
   cue('두 번째 음은?',`지금 차이 ${r0(st.d)}센트`,'');const a=await answer();if(EX.abort||a==null)return null;
   const ok=a===dir;st.n++;fb(ok?'<span class="good">맞았어요</span>':'<span class="bad">틀렸어요</span>');
   let d=null;if(ok){if(++st.cc>=2){st.cc=0;d='down'}}else{st.cc=0;d='up'}
   if(d){if(st.last&&d!==st.last)st.rev.push(st.d);st.last=d;st.d=Math.min(200,Math.max(3,d==='down'?st.d/1.3:st.d*1.3))}
   if(!await exWait(450))return null}
  $('#dAns').hidden=true;const rv=st.rev.slice(-4);return{thr:rv.length?Math.exp(mean(rv.map(Math.log))):st.d,n:st.n}}
};

async function runSteps(keys){if(!keys.length)return;
 if(keys.some(k=>STEPS.find(s=>s.k===k).mic)&&!(await micOn())){V.show('tuner');return}
 V.ctxEnsure();ensureCur();const EX={name:'diag',view:'diag',abort:false,w:new Set()};V.setEX(EX);await V.wakeOn();
 $('#dHome').hidden=true;$('#dRun').hidden=false;window.scrollTo(0,0);
 for(const k of keys){if(EX.abort&&!EX.skip)break;EX.abort=false;EX.skip=false;EX.w=new Set();
  const st=STEPS.find(s=>s.k===k),si=STEPS.indexOf(st);$('#dTitle').textContent=`${si+1}/${STEPS.length} · ${st.t}`;$('#dBar').style.width=((si+.5)/STEPS.length*100)+'%';fb('');
  $('#dText').hidden=true;$('#dAns').hidden=true;$('#dDone').hidden=true;$('#dLvlW').hidden=true;$('#dCv').hidden=!st.mic;dDraw=null;
  let res=null;try{res=await RUN[k]()}catch(err){console.error(err);res=null}
  if(res&&!EX.abort){D.cur.s[k]=res;D.cur.date=today();save()}
  else if(!EX.abort){fb('<span class="mid">이 단계는 결과 없이 넘어가요</span>');await new Promise(r=>setTimeout(r,1200))}}
 V.setEX(null);V.wakeOff();dDraw=null;$('#dRun').hidden=true;$('#dHome').hidden=false;render();
 const rp=$('#dReport');if(rp.firstChild)rp.scrollIntoView({behavior:'smooth',block:'start'})}
$('#dStop').onclick=()=>{const EX=V.getEX();if(EX){EX.skip=false;stopEx()}};
$('#dSkip').onclick=()=>{const EX=V.getEX();if(EX){EX.skip=true;EX.w.forEach(f=>f());EX.w.clear();EX.abort=true}};
$('#dDone').onclick=()=>{const EX=V.getEX();if(EX&&EX.finish)EX.finish()};
$('#dAll').onclick=()=>{const s=D.cur?D.cur.s:{};runSteps(STEPS.filter(st=>!s[st.k]).map(st=>st.k))};
$('#dSteps').addEventListener('click',e=>{const b=e.target.closest('button[data-step]');if(b)runSteps([b.dataset.step])});
let newArm=false;$('#dNew').onclick=()=>{if(!newArm){newArm=true;$('#dNew').textContent='한 번 더 누르면 지금 결과를 이력으로 넘기고 새로 시작';setTimeout(()=>{newArm=false;render()},4000);return}
 newArm=false;if(D.cur&&Object.keys(D.cur.s).length){D.hist.push(D.cur);D.hist=D.hist.slice(-12)}D.cur=null;save();render()};

/* ===== 해석 ===== */
const TYPES=[{k:'베이스',lo:40,hi:64,g:'m'},{k:'바리톤',lo:45,hi:69,g:'m'},{k:'테너',lo:48,hi:72,g:'m'},{k:'알토',lo:53,hi:77,g:'f'},{k:'메조소프라노',lo:57,hi:81,g:'f'},{k:'소프라노',lo:60,hi:84,g:'f'}];
function gender(s){if(s.speak)return s.speak.sp<52.5?'m':'f';return cfg.voice==='low'?'m':cfg.voice==='high'?'f':(cfg.lo<54?'m':'f')}
function vtype(s){const R=s.range;if(!R||R.ulo==null)return null;const g=gender(s),c=(R.ulo+R.uhi)/2;
 return TYPES.filter(t=>t.g===g).map(t=>({...t,d:Math.abs((t.lo+t.hi)/2-c)})).sort((a,b)=>a.d-b.d)[0]}
function practiceRange(R){let lo=R.ulo+1,hi=R.uhi-2;if(hi-lo<7){const c=(R.ulo+R.uhi)/2;lo=Math.round(c-4);hi=lo+7}return{lo,hi,tonic:Math.max(lo,Math.min(lo+1,hi-7))}}
const LV={good:'좋음',ok:'보통',warn:'약함',bad:'문제'};
const lvl=(v,a,b,c,rev)=>rev?(v>=a?'good':v>=b?'ok':v>=c?'warn':'bad'):(v<=a?'good':v<=b?'ok':v<=c?'warn':'bad');
function meter(h,val,l,p,note,was){return`<div class="mt"><h4>${h}</h4><div class="v">${val}</div><div class="m"><i class="lv-${l}" style="width:${Math.max(6,Math.min(100,p))}%"></i></div><div class="n">${LV[l]} · ${note}${was?` · 지난번 ${was}`:''}</div></div>`}

function keyboard(s){const R=s.range||{},sp=s.speak,P=R.ulo!=null?practiceRange(R):null;
 const vals=[R.glo,R.ghi,R.ulo,R.uhi,sp&&sp.sp].filter(fin);if(!vals.length)return'';let a=Math.floor(Math.min(...vals))-3,b=Math.ceil(Math.max(...vals))+3;
 while(b-a<30){a--;b++}a=Math.max(28,a);const W=400,n=b-a+1,cw=W/n,X=m=>(m-a)*cw,blk=m=>[1,3,6,8,10].includes(pc(m));
 let g='';const y0=86,kh=46;
 for(let m=a;m<=b;m++){g+=`<rect x="${X(m)}" y="${y0}" width="${cw}" height="${kh}" fill="${blk(m)?'var(--ink)':'var(--bg)'}" stroke="var(--line)" stroke-width=".5"/>`;
  if(pc(m)===0)g+=`<text x="${X(m)+cw/2}" y="${y0+kh+15}" font-size="11" text-anchor="middle" fill="var(--mute)">${nn(m)}</text>`}
 const bar=(lo,hi,y,h,fill,op)=>`<rect x="${X(lo)}" y="${y}" width="${X(hi)-X(lo)+cw}" height="${h}" rx="4" fill="${fill}" opacity="${op}"/>`;
 if(fin(R.glo))g+=bar(Math.round(R.glo),Math.round(R.ghi),20,14,'var(--coral)',.35);
 if(fin(R.ulo))g+=bar(R.ulo,R.uhi,40,14,'var(--teal2)',.9);
 if(P)g+=`<rect x="${X(P.lo)}" y="${60}" width="${X(P.hi)-X(P.lo)+cw}" height="14" rx="4" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
 if(sp)g+=`<path d="M${X(Math.round(sp.sp))+cw/2} ${y0-2} l-6 -9 h12z" fill="var(--amber)"/>`;
 for(const x of R.br||[])g+=`<line x1="${X(x)+cw/2}" x2="${X(x)+cw/2}" y1="16" y2="${y0+kh}" stroke="var(--coral)" stroke-width="2"/>`;
 const sem=(lo,hi)=>`${nn(lo)}–${nn(hi)} (${r0(hi-lo)}반음)`;
 return`<div class="kb"><svg viewBox="0 0 ${W} ${y0+kh+20}" role="img" aria-label="음역 건반 그림">${g}</svg>
 <div class="kbl">${fin(R.glo)?`<span><i style="background:var(--coral);opacity:.5"></i>전체 음역 ${sem(R.glo,R.ghi)}</span>`:''}
 ${fin(R.ulo)?`<span><i style="background:var(--teal2)"></i>사용 가능 ${sem(R.ulo,R.uhi)}</span>`:''}${P?`<span><i style="border:1.5px dashed var(--ink)"></i>연습 추천 ${nn(P.lo)}–${nn(P.hi)}</span>`:''}
 ${sp?`<span><i style="background:var(--amber)"></i>말하는 높이 ${nn(sp.sp)} (${r0(m2hz(sp.sp))}Hz)</span>`:''}${(R.br||[]).length?`<span><i style="background:var(--coral)"></i>목소리 뒤집힘 ${R.br.map(nn).join(', ')}</span>`:''}</div></div>`}

function findings(s){const f=[],E=s.ear,M=s.match,I=s.interval,B=s.breath,R=s.range;
 if(E&&E.thr>100)f.push({k:'ear',h:'높낮이 구분부터 약한 편',p:`반음보다 큰 차이(${r0(E.thr)}센트)가 나야 구분했어요. 이어폰을 끼고 조용한 곳에서 진단의 귀 단계만 다시 해보세요. 그래도 같다면 부르기보다 듣기 훈련이 먼저예요.`,d:['연습의 높다·낮다 맞히기를 매일','튜너를 보면서 천천히 음 찾기']});
 if(M&&M.mae>50&&(!E||E.thr<=100))f.push({k:'voice',h:'귀는 되는데 목이 그 음을 못 찾아감',p:`평균 ${r0(M.mae)}센트 어긋났어요. 가장 흔한 유형이고, 소리를 눈으로 보면서 연습하면 빨리 좋아져요.`,d:['튜너에서 목표음 정하고 맞춘 뒤 3초 유지','허밍(음~)으로 먼저 맞추고 나서 \'아\'로']});
 if(M&&Math.abs(M.bias)>=20&&M.n>=4)f.push({k:M.bias>0?'hi':'lo',h:M.bias>0?'전체적으로 음이 높게 나와요':'전체적으로 음이 낮게 나와요',p:`목표보다 평균 ${Math.abs(M.bias)<100?'반음보다 조금':`반음 ${(Math.abs(M.bias)/100).toFixed(1)}개쯤`} ${M.bias>0?'높게':'낮게'} 불러요.${fin(M.lowBias)&&fin(M.highBias)&&Math.abs(M.lowBias-M.highBias)>20?` 특히 ${Math.abs(M.lowBias)>Math.abs(M.highBias)?'낮은 음':'높은 음'}에서 차이가 커요.`:''}${E&&E.thr>Math.abs(M.bias)?' 귀로 구분할 수 있는 차이보다 작아서 본인은 잘 못 느낄 수 있어요.':''}`,
  d:M.bias>0?['힘 빼고 작게 불러보기: 음이 내려와 맞으면 원인은 긴장','튜너로 눈으로 확인하며 맞추기',"'음이 뜨는지 체크'로 노래 중에 쌓이는지 확인"]:['목표보다 살짝 위를 노린다는 느낌으로','숨을 일정하게 내보내며 부르기']});
 if(M&&M.scoopRate>30)f.push({k:'scoop',h:'음을 아래에서 끌어올려 시작',p:`${r0(M.scoopRate)}%의 음이 반음 넘게 아래에서 시작했어요. 음정이 흐릿하게 들리는 주원인이에요.`,d:["연습의 '한 번에 음 찍기'",'\'나\', \'마\'처럼 자음으로 시작해서 한 번에 그 음으로']});
 if(I&&I.mae>30)f.push({k:'iv',h:'음과 음 사이 간격이 부정확',p:`평균 ${r0(I.mae)}센트 어긋났어요.${Math.abs(I.stretch)>15?` 간격을 ${I.stretch>0?'넓게':'좁게'} 부르는 경향(${sgn(I.stretch)}센트)이 있어요.`:''}`,d:['피아노 앱으로 도-미, 도-솔 같은 간격을 치고 따라 부르기','노래를 절반 속도로 튜너 보며 부르기']});
 if(B&&fin(B.sd)&&(B.sd>20||Math.abs(B.drift)>20))f.push({k:'hold',h:'긴 음을 고르게 붙잡는 힘이 약함',p:`흔들림 ${r0(B.sd)}센트, 끝에서 ${sgn(B.drift)}센트 ${B.drift<0?'처짐':'올라감'}.`,d:["연습의 '끝까지 밀기'",'스-- 소리로 20초 동안 숨을 일정하게 내보내기']});
 else if(B&&fin(B.drop)&&B.drop<-5)f.push({k:'fade',h:'긴 음 끝에서 소리가 작아짐',p:`음은 고르게 유지하는데(흔들림 ${r0(B.sd)}센트), 끝으로 갈수록 소리가 ${(-B.drop).toFixed(1)}dB 작아져요. 숨이 끝까지 받쳐주지 못하는 신호예요.`,d:["연습의 '끝까지 밀기': 마지막 1초를 첫 1초와 같은 크기로",'스-- 소리로 20초 동안 숨을 일정하게 내보내기']});
 if(B&&fin(B.mpt)&&B.mpt<10)f.push({k:'mpt',h:'숨이 빨리 떨어짐',p:`최대 ${B.mpt.toFixed(1)}초. 10초가 안 되면 짧은 편이에요. 숨이 모자라기보다 숨이 새는 경우가 많아요.`,d:['작은 소리로 길게 유지하기','스-- 소리로 숨 오래 내보내기']});
 if(R&&fin(R.ulo)&&R.uhi-R.ulo<12)f.push({k:'range',h:'쓸 수 있는 음역이 좁음',p:`버틸 수 있는 범위가 ${r0(R.uhi-R.ulo)}반음이에요. 억지로 지르기보다 사이렌으로 넓히는 게 안전해요.`,d:['립트릴이나 \'우~\'로 사이렌 매일 5번','높은 음은 작은 소리로 먼저']});
 if(R&&(R.br||[]).length)f.push({k:'brk',h:`${R.br.map(nn).join(', ')} 근처에서 목소리가 뒤집힘`,p:'말하는 목소리에서 가성 쪽으로 넘어가는 지점이에요. 노래하다 갑자기 삑사리가 나거나 막히는 곳이 대개 여기예요.',d:['그 근처를 \'우\'나 립트릴로 천천히 오르내리며 이어 붙이기','그 지점에서 소리를 키우지 말고 작게 지나가기']});
 if(s.rhythm&&s.rhythm.sd>40)f.push({k:'rh',h:'박자가 흔들림',p:`박 사이 간격이 평균 ${r0(s.rhythm.sd)}ms씩 흔들려요.${Math.abs(s.rhythm.tempo)>4?` 그리고 원래보다 ${s.rhythm.tempo>0?'빨라지는':'느려지는'} 경향(${sgn(s.rhythm.tempo)}%)이 있어요.`:''}`,d:["연습의 '박자 지키기'",'노래할 때 발이나 손으로 박을 세면서 부르기']});
 if(!f.length&&Object.keys(s).length>=4)f.push({k:'good',h:'음정 기본기는 좋아요',p:'잰 항목에서 큰 문제가 없어요. 노래가 아쉽게 느껴진다면 음색, 발성 긴장, 리듬, 곡 선택 쪽일 가능성이 커요. 노래 한 소절을 녹음해 Claude에게 보내보세요.',d:[]});
 return f}

function genres(s){const T=s.timbre,R=s.range,M=s.match,B=s.breath,Rh=s.rhythm,I=s.interval,m=gender(s)==='m';if(!T)return[];
 const vib=(T.vib&&T.vib.on)||(T.natVib&&T.natVib.on),span=R&&fin(R.ulo)?R.uhi-R.ulo:null;
 const C=(lab,v)=>({lab,v}),G=[
 {k:'성악',c:[C('비브라토를 낼 수 있음',vib),C('큰 소리에서 울림이 강함(-18dB 이상)',fin(T.sprLoud)?T.sprLoud>-18:null),C('강약 폭이 넓음',fin(T.dyn)?T.dyn>=18:null),C('사용 음역이 넓음(19반음 이상)',span!=null?span>=19:null),C('음정이 정확함',M?M.mae<=25:null)]},
 {k:'락',c:[C('높은 음을 힘 있게 버팀',T.high?T.high.ok:null),C('큰 소리를 낼 수 있음(강약 폭 15dB 이상)',fin(T.dyn)?T.dyn>=15:null),C('밝은 소리(밝기 -14dB 이상)',fin(T.bright)?T.bright>-14:null),C('박자 흔들림 35ms 이하',Rh?Rh.sd<=35:null)]},
 {k:'발라드',c:[C('긴 음이 고르게 유지됨',B&&fin(B.sd)?B.sd<=15:null),C('강약 조절 폭',fin(T.dyn)?T.dyn>=15:null),C(`클라이맥스 고음(${m?'A4':'D5'} 이상)`,R&&fin(R.uhi)?R.uhi>=(m?69:74):null),C('음정이 정확함',M?M.mae<=30:null),C('숨이 길다(15초 이상)',B&&fin(B.mpt)?B.mpt>=15:null)]},
 {k:'재즈·어쿠스틱',c:[C('작게 부를 때 부드러운 숨소리',fin(T.hnrSoft)&&fin(T.hnr)?T.hnrSoft<=T.hnr-2:null),C(`낮은 음이 편함(${m?'A2':'G3'} 이하)`,R&&fin(R.ulo)?R.ulo<=(m?45:55):null),C('음정 간격이 정확함',I?I.mae<=25:null),C('박자 흔들림 30ms 이하',Rh?Rh.sd<=30:null)]},
 {k:'팝·R&B',c:[C('밝은 소리(밝기 -14dB 이상)',fin(T.bright)?T.bright>-14:null),C('비브라토를 낼 수 있음',vib),C('박자 흔들림 30ms 이하',Rh?Rh.sd<=30:null),C('끌어올림을 조절할 수 있음',M?M.scoopRate<=30:null),C('사용 음역 15반음 이상',span!=null?span>=15:null)]}];
 return G.map(g=>{const k=g.c.filter(x=>x.v!=null);return{k:g.k,n:k.length,ok:k.filter(x=>x.v).length,yes:k.filter(x=>x.v).map(x=>x.lab),no:k.filter(x=>!x.v).map(x=>x.lab)}}).filter(g=>g.n>=2).sort((a,b)=>b.ok/b.n-a.ok/a.n)}

function detail(c){const s=c.s,p=prev(),ps=p?p.s:{};
 const was=(get,fmt)=>{try{const v=get(ps);return fin(v)?fmt(v):''}catch(e){return''}};
 const mt=[];
 if(s.ear)mt.push(meter('귀',`${r0(s.ear.thr)}센트`,lvl(s.ear.thr,25,50,100),100-Math.log(s.ear.thr/3)/Math.log(200/3)*100,'구분할 수 있는 가장 작은 차이',was(x=>x.ear.thr,v=>r0(v)+'센트')));
 if(s.match){const M=s.match;mt.push(meter('음 맞추기',`${r0(M.mae)}센트`,lvl(M.mae,25,50,100),100-M.mae,`평균 오차 · 반음 이내 ${M.hit}/${M.n} · 경향 ${sgn(M.bias)}`,was(x=>x.match.mae,v=>r0(v)+'센트')));
  mt.push(meter('끌어올려 시작',`${r0(M.scoopRate)}%`,lvl(M.scoopRate,15,30,50),100-M.scoopRate,'음을 아래에서 미끄러져 시작한 비율',was(x=>x.match.scoopRate,v=>r0(v)+'%')))}
 if(s.interval)mt.push(meter('음정 간격',`${r0(s.interval.mae)}센트`,lvl(s.interval.mae,15,30,50),100-s.interval.mae*1.5,`평균 오차 · ${Math.abs(s.interval.stretch)<=10?'넓이 경향 없음':s.interval.stretch>0?'넓게 부르는 경향':'좁게 부르는 경향'}`,was(x=>x.interval.mae,v=>r0(v)+'센트')));
 if(s.breath&&fin(s.breath.sd))mt.push(meter('음 유지',`${r0(s.breath.sd)}센트`,lvl(s.breath.sd,12,25,40),100-s.breath.sd*2,`흔들림 · 끝 ${sgn(s.breath.drift)}센트 · 크기 ${fin(s.breath.drop)?s.breath.drop.toFixed(1):'-'}dB`,was(x=>x.breath.sd,v=>r0(v)+'센트')));
 if(s.breath&&fin(s.breath.mpt))mt.push(meter('최대 발성 시간',`${s.breath.mpt.toFixed(1)}초`,lvl(s.breath.mpt,20,15,10,true),s.breath.mpt/30*100,'숨 한 번으로 끌 수 있는 시간',was(x=>x.breath.mpt,v=>v.toFixed(1)+'초')));
 if(s.range&&fin(s.range.ulo))mt.push(meter('사용 가능 음역',`${r0(s.range.uhi-s.range.ulo)}반음`,lvl(s.range.uhi-s.range.ulo,19,14,10,true),(s.range.uhi-s.range.ulo)/28*100,`${nn(s.range.ulo)}–${nn(s.range.uhi)} · 2초 버틸 수 있는 음`,was(x=>x.range.uhi-x.range.ulo,v=>r0(v)+'반음')));
 const T=s.timbre;if(T){
  if(fin(T.hnr))mt.push(meter('소리 맑기',`${r0(T.hnr)}dB`,lvl(T.hnr,15,10,6,true),T.hnr/25*100,`배음 대 잡음 비율. 낮을수록 숨소리나 거친 소리가 섞임${fin(T.hnrSoft)?` · 작게 부를 때 ${r0(T.hnrSoft)}dB`:''}`,was(x=>x.timbre.hnr,v=>r0(v)+'dB')));
  if(fin(T.dyn))mt.push(meter('강약 폭',`${r0(T.dyn)}dB`,lvl(T.dyn,20,14,8,true),T.dyn/30*100,'가장 작은 소리와 가장 큰 소리의 차이',was(x=>x.timbre.dyn,v=>r0(v)+'dB')));
  const vb=T.vib&&T.vib.on?T.vib:T.natVib&&T.natVib.on?T.natVib:null;
  mt.push(`<div class="mt"><h4>음색 특징</h4><div class="v"></div><div class="n" style="font-size:15px;color:var(--ink)">밝기 <b>${!fin(T.bright)?'-':T.bright>-14?'밝은 편':T.bright>-24?'중간':'어두운 편'}</b>${fin(T.bright)?` (${r0(T.bright)}dB)`:''} · 울림 <b>${!fin(T.sprLoud)?'-':T.sprLoud>-18?'강한 편':T.sprLoud>-28?'중간':'약한 편'}</b>${fin(T.sprLoud)?` (${r0(T.sprLoud)}dB)`:''}<br>비브라토 <b>${vb?`있음 · ${vb.rate.toFixed(1)}Hz, ±${r0(vb.extent)}센트`:'없음'}</b>${T.natVib&&T.natVib.on?' (저절로 나옴)':''} · 높은 음 ${nn(T.top)} 크게 <b>${T.high?(T.high.ok?'됨':'어려움'):'-'}</b></div></div>`)}
 if(s.rhythm)mt.push(meter('박자',`${r0(s.rhythm.sd)}ms`,lvl(s.rhythm.sd,25,40,60),100-s.rhythm.sd,`박 사이 흔들림 · 빠르기 ${sgn(s.rhythm.tempo)}%${Math.abs(s.rhythm.drift)>8?(s.rhythm.drift<0?' · 점점 빨라짐':' · 점점 느려짐'):''}`,was(x=>x.rhythm.sd,v=>r0(v)+'ms')));
 return mt.join('')}
const ICON={ear:'<path d="M8 18c0 2 4 3 5 0 1-2 5-4 5-9a6 6 0 0 0-12 0"/><path d="M10 10a2 2 0 1 1 4 0c0 2-2 2-2 4"/>',target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',up:'<path d="M12 19V5M6 11l6-6 6 6"/>',iv:'<path d="M4 18 10 8l4 6 6-10"/>',wave:'<path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/>',wind:'<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',range:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',clock:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>',drop:'<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/>'};
const svg=k=>`<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;
const HL={ear:'음 높이를 듣는 귀부터<br>키워볼게요',voice:'목이 음을 찾아가는<br>연습부터 해요',hi:'음이 전체적으로<br>높게 나오는 편이에요',lo:'음이 전체적으로<br>낮게 나오는 편이에요',scoop:'음을 한 번에<br>찍는 연습부터 해요',iv:'음과 음 사이 간격을<br>다듬어볼게요',hold:'긴 음을 고르게<br>버티는 연습부터 해요',fade:'긴 음 끝까지<br>힘을 유지해볼게요',mpt:'숨을 조금 더<br>길게 써볼게요',range:'쓸 수 있는 음역을<br>넓혀볼게요',brk:'목소리가 뒤집히는 곳을<br>이어볼게요',rh:'박자를 일정하게<br>잡아볼게요',good:'음정 기본기는<br>좋아요'};
function rows(s){const o=[],E=s.ear,M=s.match,B=s.breath,R=s.range,I=s.interval,Rh=s.rhythm,T=s.timbre;
 const add=(ic,t,d,l)=>o.push({l,h:`<div class="rw"><span class="ic ${l==='good'||l==='ok'?'g':'w'}">${svg(ic)}</span><div class="tx"><b>${t}</b><span>${d}</span></div><em class="${l==='good'||l==='ok'?'g':'w'}">${l==='good'?'좋아요':l==='ok'?'괜찮아요':'연습 필요'}</em></div>`});
 if(E){const t=E.thr;add('ear','듣는 귀',t<100?`반음보다 작은 차이(${r0(t)}센트)까지 구분해요`:`반음 ${(t/100).toFixed(1)}개 이상 차이 나야 구분해요`,lvl(t,25,50,100))}
 if(M){const m=M.mae;let d=m<=25?'거의 정확하게 맞춰요':m<100?`평균 ${r0(m)}센트 벗어나요. 반음 안쪽이에요`:`목표에서 평균 반음 ${(m/100).toFixed(1)}개 벗어나요`;if(Math.abs(M.bias)>=20&&m>25)d+=` · 대체로 ${M.bias>0?'높게':'낮게'} 불러요`;add('target','음 맞추기',d,lvl(m,25,50,100));
  if(M.scoopRate>30)add('up','음 시작',`${r0(M.scoopRate)}%를 아래에서 끌어올려 시작해요`,lvl(M.scoopRate,15,30,50))}
 if(I)add('iv','음 사이 간격',I.mae<=15?'간격을 정확하게 불러요':`${I.mae>=100?`평균 반음 ${(I.mae/100).toFixed(1)}개쯤`:`평균 ${r0(I.mae)}센트`} 어긋나요${Math.abs(I.stretch)>15?` · ${I.stretch>0?'넓게':'좁게'} 부르는 편`:''}`,lvl(I.mae,15,30,50));
 if(B&&fin(B.sd))add('wave','음 유지',B.sd<=12?'흔들림 없이 고르게 버텨요':`길게 낼 때 음이 ${r0(B.sd)}센트쯤 흔들려요`,lvl(B.sd,12,25,40));
 if(B&&fin(B.mpt))add('wind','숨 길이',`한 숨에 ${B.mpt.toFixed(1)}초${B.mpt<10?' · 10초는 넘겨볼게요':B.mpt<15?' · 15초가 목표예요':' · 충분해요'}`,lvl(B.mpt,20,15,10,true));
 if(R&&fin(R.ulo)){const n=R.uhi-R.ulo;add('range','편하게 쓰는 음역',`${ko(R.ulo)}부터 ${ko(R.uhi)}까지, 반음 ${r0(n)}개`,lvl(n,19,14,10,true))}
 if(Rh)add('clock','박자',Rh.sd<=25?`일정해요${Math.abs(Rh.tempo)>4?` · 혼자 하면 조금 ${Rh.tempo>0?'빨라지는':'느려지는'} 편`:''}`:`박 사이가 평균 ${r0(Rh.sd)}ms씩 흔들려요`,lvl(Rh.sd,25,40,60));
 if(T&&fin(T.hnr))add('drop','소리 맑기',T.hnr>=15?'숨소리 섞이지 않고 깨끗해요':T.hnr>=10?'숨소리가 조금 섞여요':'숨소리나 거친 소리가 많이 섞여요',lvl(T.hnr,15,10,6,true));
 return o}
function voiceCard(s){const R=s.range,sp=s.speak,t=vtype(s),g=gender(s);
 const title=t?`${t.k}에 가까운 목소리`:g==='m'?'낮은 목소리':'높은 목소리';let bar='',key='',miss='';
 if(R&&fin(R.glo)&&fin(R.ghi)){const a=Math.min(R.glo,sp?sp.sp:99)-4,b=Math.max(R.ghi,sp?sp.sp:0)+4,P=m=>Math.max(0,Math.min(100,(m-a)/(b-a)*100));
  bar=`<div class="vbar"><i class="all" style="left:${P(R.glo)}%;right:${100-P(R.ghi)}%"></i>${fin(R.ulo)?`<i class="use" style="left:${P(R.ulo)}%;right:${100-P(R.uhi+1)}%"></i>`:''}${sp?`<b style="left:${P(sp.sp)}%"></b>`:''}</div><div class="vlab"><span>${ko(Math.round(R.glo))}</span>${sp?`<span class="me">말할 때 ${KO2(sp.sp)}</span>`:fin(R.ulo)?`<span class="me">편한 음역 ${KO2(R.ulo)}~${KO2(R.uhi)}</span>`:''}<span>${ko(Math.round(R.ghi))}</span></div>`}
 if(R&&fin(R.uhi)){const top=g==='m'?74:77,sh=R.uhi-top;key=`<p class="vkey">노래방에서는 <b>${sh>=0?'원키 그대로':`${-sh}키 낮춰서`}</b> 시작해 보세요</p>`}
 if(!R||!fin(R.ulo))miss=`<div class="vmiss"><span class="ic">${svg('info')}</span><span>음역은 아직 안 쟀어요</span><button class="link" data-step="range">1분 재기</button></div>`;
 return`<div class="vcard"><span class="cap">내 목소리</span><h3>${title}</h3>${bar}${key}${miss}</div>`}
const KO2=m=>{const r=Math.round(m);return V.KO[pc(r)]+' ('+nn(r)+')'};
const SONGS={m:[['서른 즈음에','김광석',52,68],['먼지가 되어','김광석',45,67],['감사','김동률',41,68],['기억의 습작','김동률(전람회)',43,68],['Replay','김동률',41,68],['아이처럼','김동률',45,67],['이미 넌 고마운 사람','김연우',46,68],['별 시','박효신',56,68],['너에게로 또 다시','변진섭',51,68],['그대에게','신해철(무한궤도)',47,68],['친구','안재욱',50,68],['겨울을 걷는다','윤딴딴',47,68],['가로수 그늘 아래 서면','이문세',43,68],['그대를 사랑하는 10가지 이유','이석훈',46,68],['어떻게 사랑이 그래요','이승환',46,68],['비상','임재범',48,68],['잠이 오질 않네요','장범준',44,68],['스토커','10CM',49,68],['별','이수',48,68],['내가 널 닮아서','뮤지',41,68],['고등어','노라조',56,68],['숨','박효신',null,70],['야생화','박효신',null,72]],
 f:[['사랑 그 쓸쓸함에 대하여','양희은',53,67],['미스코리아','이효리',53,70],['STAY','BLACKPINK',56,70],['상록수','양희은',52,71],['비도 오고 그래서','헤이즈',56,71],['가리워진 길','볼빨간사춘기',55,71],['라라라','이수영',54,71],['홀로','이하이',51,71],['스물다섯, 스물하나','자우림',55,72],['24시간이 모자라','선미',60,72],['우리가 헤어져야 했던 이유','BIBI',55,72],['LATATA','(여자)아이들',57,72],['Sweet Dream','장나라',57,72],['인연','이선희',52,73],['기다리다','윤하',55,73],['줄게','조현아',58,73],['Fabulous','태연',54,73],['Ditto','NewJeans',54,73],['시간이 흐른 뒤','윤미래',54,73]]};
function songCard(s){const R=s.range,g=gender(s),L=SONGS[g==='f'?'f':'m'];
 const top=R&&fin(R.uhi)?R.uhi:R&&fin(R.ghi)?Math.round(R.ghi)-2:g==='f'?71:66,bot=R&&fin(R.ulo)?R.ulo:R&&fin(R.glo)?Math.round(R.glo)+2:g==='f'?55:45;
 const M=s.match,E=s.ear,narrow=(M&&M.mae>100)||(E&&E.thr>100);
 const fit=x=>x[2]==null||x[2]>=bot-2;
 let easy=L.filter(x=>x[3]<=top&&fit(x)).sort((a,b)=>narrow?(a[3]-(a[2]??a[3]-12))-(b[3]-(b[2]??b[3]-12)):b[3]-a[3]).slice(0,3).map(x=>({x,k:0}));
 if(easy.length<3)easy=easy.concat(L.filter(x=>x[3]>top&&fit(x)&&!easy.some(e=>e.x===x)).sort((a,b)=>a[3]-b[3]).slice(0,3-easy.length).map(x=>({x,k:top-x[3]})));
 const used=new Set(easy.map(e=>e.x));
 const mx=Math.max(top,...easy.map(e=>e.x[3])),hard=L.filter(x=>x[3]>mx&&x[3]<=top+6&&!used.has(x)).sort((a,b)=>a[3]-b[3]).slice(0,3).map(x=>({x,up:x[3]-top}));
 if(!easy.length&&!hard.length)return'';
 const row=(x,tag,cls,sub)=>`<div class="sg"><div><b>${esc(x[0])}</b><span>${esc(x[1])} · ${sub}</span></div><em class="${cls}">${tag}</em></div>`;
 return`<div class="sec"><h2>불러볼 만한 노래</h2><span class="small">내 음역 기준</span></div>
 <div class="songs"><h4>지금 편하게 부를 곡</h4>${narrow?'<p class="small">음 폭이 좁은 곡부터 골랐어요. 음정 연습용으로 좋아요.</p>':''}${easy.map(e=>row(e.x,e.k?`${e.k}키`:'원키',e.k?'w':'g',e.k?`${-e.k}키 낮추면 편해요`:`최고음 ${KO2(e.x[3])}`)).join('')}
 ${hard.length?`<h4 style="margin-top:14px">도전해볼 만한 곡</h4>${hard.map(h=>row(h.x,'도전','w',`최고음 ${KO2(h.x[3])} · 편한 음보다 반음 ${h.up}개 위`)).join('')}`:''}
 <p class="small" style="margin:10px 0 0">곡 음역은 공개된 자료를 바탕으로 한 대략값이에요. 노래방에서는 키를 1~2 낮춰 시작해 보세요.</p></div>`}
function report(c){const s=c.s,f=findings(s),k=f.length?f[0].k:'good',R=rows(s),need=R.filter(x=>x.l==='warn'||x.l==='bad').length,n=Object.keys(s).length;
 const o=[];
 o.push(`<div class="row" style="justify-content:space-between;margin:4px 0 10px"><span class="small" style="font-weight:500">${esc(c.date)} 진단${n<STEPS.length?` · ${n}/${STEPS.length}단계`:''}</span><button class="link" id="dRedo">다시 진단하기</button></div>`);
 o.push(`<h1>${HL[k]||HL.good}</h1><p class="lead" style="margin-bottom:0">${R.length}가지를 살펴봤어요.${need?` ${need}가지는 연습이 필요하고, 가장 먼저 할 것부터 골라뒀어요.`:' 지금처럼만 꾸준히 해요.'}</p>`);
 o.push(voiceCard(s));
 if(R.length)o.push(`<div class="sec"><h2>한눈에 보기</h2><span class="small">${need?`${need}가지 연습 필요`:'모두 좋아요'}</span></div><div class="rws">${R.map(x=>x.h).join('')}</div>`);
 o.push(songCard(s));
 const ff=f.filter(x=>x.d.length).slice(0,2);
 if(ff.length)o.push(`<div class="todo"><span class="cap">먼저 손볼 것</span><ul>${ff.map(x=>`<li><h4>${esc(x.h)}</h4><p>${esc(x.p)}</p>${x.d.map(d=>`<div class="tip">${esc(d)}</div>`).join('')}</li>`).join('')}</ul></div>`);
 o.push(`<details class="more"><summary><div>숫자로 자세히 보기<span>센트·dB 원래 값, 지난번과 비교, 복사</span></div></summary><div class="in">${detail(c)}<div class="row" style="margin-top:14px"><button class="ghost" id="dCopy" style="background:var(--bg)">결과 텍스트 복사</button></div><textarea id="dTxt" hidden readonly></textarea>${D.hist.length?`<p class="small" style="margin-top:12px">지난 진단 ${D.hist.length}번 · 가장 최근 ${esc(prev().date)}</p>`:''}</div></details>`);
 o.push(`<div class="cta"><button class="big" id="dApply">이 결과로 연습 시작하기</button><p class="small" id="dMsg" aria-live="polite" style="text-align:center;margin:6px 0 0"></p></div>`);
 return o.join('')}

function text(c){const s=c.s,L=[`[목소리 진단 ${c.date}]`];
 if(s.speak)L.push(`말하는 높이: ${nn(s.speak.sp)} (${r0(m2hz(s.speak.sp))}Hz)`);
 if(s.range){const R=s.range;L.push(`음역: 전체 ${fin(R.glo)?nn(R.glo)+'–'+nn(R.ghi):'-'}, 사용 가능 ${fin(R.ulo)?nn(R.ulo)+'–'+nn(R.uhi)+` (${R.uhi-R.ulo}반음)`:'-'}${(R.br||[]).length?', 뒤집힘 '+R.br.map(nn).join(','):''}`);const t=vtype(s);if(t)L.push('성부 추정: '+t.k)}
 if(s.match){const M=s.match;L.push(`음 맞추기: 오차 ${r0(M.mae)}센트, 경향 ${sgn(M.bias)} (낮은 음 ${sgn(M.lowBias)}, 높은 음 ${sgn(M.highBias)}), 반음 이내 ${M.hit}/${M.n}, 끌어올림 ${r0(M.scoopRate)}%`)}
 if(s.interval)L.push(`음정 간격: 오차 ${r0(s.interval.mae)}센트, 넓이 경향 ${sgn(s.interval.stretch)}`);
 if(s.breath){const B=s.breath;L.push(`음 유지: 흔들림 ${fin(B.sd)?r0(B.sd):'-'}센트, 끝 ${fin(B.drift)?sgn(B.drift):'-'}, 크기 ${fin(B.drop)?B.drop.toFixed(1):'-'}dB, 최대 발성 ${fin(B.mpt)?B.mpt.toFixed(1):'-'}초`)}
 const T=s.timbre;if(T)L.push(`음색: 맑기 ${fin(T.hnr)?r0(T.hnr):'-'}dB(작게 ${fin(T.hnrSoft)?r0(T.hnrSoft):'-'}), 밝기 ${fin(T.bright)?r0(T.bright):'-'}dB, 울림(큰 소리) ${fin(T.sprLoud)?r0(T.sprLoud):'-'}dB, 강약 폭 ${fin(T.dyn)?r0(T.dyn):'-'}dB, 비브라토 ${T.vib&&T.vib.on?T.vib.rate.toFixed(1)+'Hz ±'+r0(T.vib.extent)+'c':'없음'}, 높은 음 크게 ${T.high?(T.high.ok?'됨':'어려움'):'-'}`);
 if(s.rhythm)L.push(`박자: 흔들림 ${r0(s.rhythm.sd)}ms, 빠르기 ${sgn(s.rhythm.tempo)}%`);
 if(s.ear)L.push(`귀: ${r0(s.ear.thr)}센트`);const G=genres(s);if(G.length)L.push('장르 겹침: '+G.map(g=>`${g.k} ${g.ok}/${g.n}`).join(', '));return L.join('\n')}

function render(){const c=D.cur,s=c?c.s:{},done=Object.keys(s).filter(k=>STEPS.some(st=>st.k===k)).length,any=Object.keys(s).length;
 $('#dSteps').innerHTML=STEPS.map((st,i)=>`<div class="stp"><span class="n ${s[st.k]?'ok':''}">${s[st.k]?'✓':i+1}</span><div><b>${st.t}</b> <span class="small">· ${st.min}분</span><div class="small">${st.d}</div></div><button data-step="${st.k}">${s[st.k]?'다시':'하기'}</button></div>`).join('');
 const left=STEPS.length-done;$('#dAll').textContent=done===0?'진단 시작하기 · 약 5분':left?`남은 ${left}단계 이어서 하기`:'모든 단계 완료';$('#dAll').hidden=left===0;
 $('#dNew').hidden=!any;$('#dNew').textContent='처음부터 새로 진단';
 $('#dIntroH').innerHTML=any?'진단 단계':'5분이면 내 목소리를<br>알 수 있어요';$('#dIntroP').hidden=!!any;$('#dIntro').hidden=!!any&&!$('#dIntro').dataset.open;
 $('#dReport').innerHTML=any?report(c):'';
 const rd=$('#dRedo');if(rd)rd.onclick=()=>{$('#dIntro').dataset.open='1';$('#dIntro').hidden=false;$('#dIntro').scrollIntoView({behavior:'smooth',block:'start'})};
 const ap=$('#dApply');if(ap)ap.onclick=()=>{const R=s.range;if(R&&fin(R.ulo)){Object.assign(cfg,practiceRange(R),{voice:'custom'})}
  const b=Object.assign({},cfg.base||{});if(s.ear)b.ear=r0(s.ear.thr);if(s.match){b.mae=r0(s.match.mae);b.scoopRate=r0(s.match.scoopRate)}if(s.breath&&fin(s.breath.sd))b.sd=r0(s.breath.sd);cfg.base=b;
  S.set('cfg',cfg);V.fillSel();V.renderLog();V.renderLast();{const pl=S.get('plan',null);if((!pl||pl.start<c.date)&&V.makePlan)V.makePlan()}V.hooks.forEach(h=>{try{h()}catch(e){}});V.show('practice')};
 const cp=$('#dCopy');if(cp)cp.onclick=async()=>{const t=text(c),ta=$('#dTxt');ta.value=t;try{await navigator.clipboard.writeText(t);cp.textContent='복사됨'}catch(e){ta.hidden=false;ta.focus();ta.select();cp.textContent='아래 글을 길게 눌러 복사'}}}
$('#dReport').addEventListener('click',e=>{const b=e.target.closest('button[data-step]');if(b)runSteps([b.dataset.step])});
render();
}
