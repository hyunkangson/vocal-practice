'use strict';
{
const V=window.VP,{A,CORE,cfg,S,$,playNote,collect,exWait,today,nn,ko,fold,med,mean,r0,sgn,GOAL,CH}=V;
const fin=Number.isFinite,esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const recs=()=>V.getRecs();

/* ===== 멜로디 (순수 함수) ===== */
const SCALE=[0,2,4,5,7,9,11,12,14,16];
const LEVELS={1:{n:4,max:1,dur:.6},2:{n:5,max:2,dur:.55},3:{n:6,max:4,dur:.5},4:{n:8,max:5,dur:.42}};
const MEL={
 gen(lv,lo,hi,rnd=Math.random){const L=LEVELS[lv];for(let tries=0;tries<200;tries++){
  const key=lo+Math.floor(rnd()*Math.max(1,hi-lo-6)),deg=[[0,2,4][Math.floor(rnd()*3)]];
  while(deg.length<L.n){const st=1+Math.floor(rnd()*L.max),d=deg[deg.length-1]+(rnd()<.5?-st:st);if(d<0||d>=SCALE.length)continue;if(SCALE[d]===SCALE[deg[deg.length-1]])continue;deg.push(d)}
  const ms=deg.map(d=>key+SCALE[d]);if(Math.min(...ms)>=lo&&Math.max(...ms)<=hi)return ms}
  return Array.from({length:L.n},(_,i)=>lo+[0,2,4,2,0,4,7,4][i%8])},
 score(fr,mel){const ns=CORE.notes(fr).filter(n=>n.dur>=.15),n=ns.length,m=mel.length,INF=1e9,GAP=1.6;
  const c=(i,j)=>Math.min(3,Math.abs(fold((ns[i].m-mel[j])*100))/100);
  const D=Array.from({length:n+1},()=>new Float64Array(m+1).fill(INF)),B=Array.from({length:n+1},()=>new Int8Array(m+1));D[0][0]=0;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){if(i&&j&&D[i-1][j-1]+c(i-1,j-1)<D[i][j]){D[i][j]=D[i-1][j-1]+c(i-1,j-1);B[i][j]=1}
   if(i&&D[i-1][j]+GAP<D[i][j]){D[i][j]=D[i-1][j]+GAP;B[i][j]=2}if(j&&D[i][j-1]+GAP<D[i][j]){D[i][j]=D[i][j-1]+GAP;B[i][j]=3}}
  const per=Array(m).fill(null);let i=n,j=m;while(i>0||j>0){const b=B[i][j];if(b===1){per[j-1]=fold((ns[i-1].m-mel[j-1])*100);i--;j--}else if(b===2)i--;else j--}
  const ok=per.filter(e=>e!=null&&Math.abs(e)<=50);return{per,pct:100*ok.length/m,mae:ok.length?mean(ok.map(Math.abs)):null,sung:n}}
};
window.VP_MEL=MEL;

/* ===== 멜로디 따라 부르기 ===== */
async function runMelody(){if(!await V.startEx('melody','멜로디 따라 하기'))return;let lv=S.get('melLv',1);const lv0=lv,rs=[],N=5;let draw={center:(cfg.lo+cfg.hi)/2,secs:8,span:7};V.setExDraw(()=>draw);V.dots(rs,N);
 for(let i=0;i<N;i++){const EX=V.getEX();if(!EX||EX.abort)break;const mel=MEL.gen(lv,cfg.lo,cfg.hi),L=LEVELS[lv];draw={center:(Math.min(...mel)+Math.max(...mel))/2,secs:8,span:Math.max(5,(Math.max(...mel)-Math.min(...mel))/2+2)};
  V.exCue('듣기',`${i+1}/${N} · 레벨 ${lv} · ${mel.length}음`,'listen');let t=.05;for(const n of mel){playNote(n,L.dur*.9,t);t+=L.dur}if(!await exWait(t*1000+300))break;
  V.exCue('부르기',"'라'로 똑같이",'sing');const fr=await collect({wait:4,gap:.8,max:mel.length*L.dur+2.5});if(EX.abort)break;
  const r=MEL.score(fr,mel);rs.push({...r,hit:r.pct>=80,lv});V.dots(rs,N);
  V.exFb(`<div class="nt">${r.per.map(e=>e==null?'<span class="b">–</span>':`<span class="${Math.abs(e)<=50?'g':'b'}">${Math.abs(e)<=50?(Math.abs(e)<=20?'○':sgn(e)):e>0?'↑':'↓'}</span>`).join('')}</div>${r0(r.pct)}% 맞음${r.sung>mel.length+1?' · 음이 더 많이 잡혔어요':''}`);
  if(!await exWait(1800))break}
 V.endEx();V.exCue('끝','','');const g=rs.filter(r=>r.sung>0);if(!g.length){V.exFb('기록할 만큼 소리가 잡히지 않았어요.');return}
 const pct=mean(g.map(r=>r.pct)),ms=g.map(r=>r.mae).filter(fin),mae=ms.length?mean(ms):null;
 if(g.length>=3){if(pct>=85&&lv<4)lv++;else if(pct<50&&lv>1)lv--;S.set('melLv',lv)}
 V.addRec({type:'melody',level:lv0,wrong:100-pct,mae,n:g.length});
 $('#exRes').innerHTML=`<div class="card sum">맞은 음 <b>${r0(pct)}%</b> · 레벨 ${lv0}${mae!=null?`<br>맞은 음의 평균 오차 <b>${r0(mae)}</b>센트`:''}<br>${lv>lv0?'다음엔 레벨 '+lv+'로 올라가요':lv<lv0?'다음엔 레벨 '+lv+'로 내려서 해요':'다음에도 레벨 '+lv}</div><p class="small">○ 정확(±20센트), 숫자 반음 안쪽 오차, ↑↓ 다른 음, – 빠짐</p>`}

/* ===== 박자 유지 ===== */
async function runRhythm(){if(!await V.startEx('rhythm','박자 지키기'))return;$('#exCv').hidden=true;const rs=[];
 for(const bpm of[80,110]){const EX=V.getEX();if(!EX||EX.abort)break;const r=await V.rhythmRound(bpm,V.exCue,V.exFb);if(!r)break;rs.push(r)}
 V.endEx();V.exCue('끝','','');const g=rs.filter(r=>!r.miss);if(!g.length){V.exFb('기록할 만큼 소리가 잡히지 않았어요.');return}
 const sd=mean(g.map(r=>r.sd)),tempo=mean(g.map(r=>r.tempo));V.addRec({type:'rhythm',sd,tempo});
 $('#exRes').innerHTML=`<div class="card sum">박 사이 흔들림 <b>${r0(sd)}</b>ms · 빠르기 ${sgn(tempo)}%</div><p class="small">흔들림 30ms 이하면 안정적이에요. 빠르기가 +면 원래보다 빨라진 것(서두름), −면 느려진 것(늘어짐).</p>`}

/* ===== 워밍업 ===== */
const WU=[{h:'목과 어깨 풀기',s:'어깨를 크게 돌리고, 고개를 천천히 좌우로. 턱에 힘 빼기',d:20},
 {h:'립트릴',s:"입술을 가볍게 떨며 '부르르', 편한 높이에서 위아래로",d:30},
 {h:'허밍 사이렌',s:"'음~'으로 낮은 데서 높은 데로, 다시 아래로 천천히",d:30},
 {h:'5음 스케일',s:"'마'로 소리 따라 부르기: 도레미파솔파미레도, 한 키씩 올라가요",d:0,scale:true},
 {h:'호흡',s:"'스--' 소리로 일정하게 길게. 20초 버티기",d:20},
 {h:'하품 한숨',s:'하품하듯 목을 열고 높은 데서 \'하~\' 하고 내려오기, 3번',d:15}];
async function runWarmup(){if(!await V.startEx('warmup','워밍업',true))return;$('#exCv').hidden=true;$('#exLvlWrap').hidden=false;
 for(let i=0;i<WU.length;i++){const EX=V.getEX();if(!EX||EX.abort)break;const w=WU[i];V.exFb(`${i+1}/${WU.length}`);
  if(w.scale){const base=Math.max(cfg.lo-2,45);for(let k=0;k<6;k++){V.exCue(w.h,`${w.s} · ${ko(base+k)}`,'sing');let t=.05;for(const d of[0,2,4,5,7,5,4,2,0]){playNote(base+k+d,.3,t,.3);t+=.32}
    $('#exLvl').style.width=((k+1)/6*100)+'%';if(!await exWait(t*1000+700))break}}
  else{V.exCue(w.h,w.s,'listen');const t0=Date.now();while(Date.now()-t0<w.d*1000){const left=w.d-(Date.now()-t0)/1000;$('#exLvl').style.width=Math.min(100,(1-left/w.d)*100)+'%';$('#cueSub').textContent=`${w.s} · ${Math.ceil(left)}초`;if(!await exWait(250))break}}
  $('#exLvl').style.width='0'}
 const ok=V.getEX()&&!V.getEX().abort;V.endEx();V.exCue('끝','','');$('#exLvlWrap').hidden=true;if(ok){V.addRec({type:'warmup'});V.exFb('<span class="good">목이 풀렸어요. 이제 연습해요.</span>')}}

Object.assign(V.RUNNERS,{melody:runMelody,rhythm:runRhythm,warmup:runWarmup});

/* ===== 기록 차트 ===== */
CH.push({k:'melody',t:'멜로디 틀린 음 비율',u:'%',type:'melody',key:'wrong'},{k:'rhythm',t:'박자 흔들림',u:'ms',type:'rhythm',key:'sd'});
Object.assign(GOAL,{melody:20,rhythm:30});

/* ===== 4주 플랜 ===== */
const TASK={warmup:{t:'워밍업',run:'warmup'},ear:{t:'높다·낮다 맞히기',tab:'ear'},onset:{t:'한 번에 음 찍기',run:'onset'},sustain:{t:'끝까지 밀기',run:'sustain'},drift:{t:'음이 뜨는지 체크',run:'drift'},
 melody:{t:'멜로디 따라 하기',run:'melody'},rhythm:{t:'박자 지키기',run:'rhythm'},tuner:{t:'튜너로 목표음 맞추기 3분',tab:'tuner',manual:true},song:{t:'좋아하는 노래 한 소절 녹음해서 Claude에게 보내기',manual:true}};
function issues(){const D=V.getDiag?V.getDiag():null,s=D&&D.cur?D.cur.s:{},b=cfg.base||{},I=[];
 const ear=s.ear?s.ear.thr:b.ear,mae=s.match?s.match.mae:b.mae,scoop=s.match?s.match.scoopRate:b.scoopRate,bias=s.match?s.match.bias:null;
 if(fin(scoop)&&scoop>30)I.push({k:'onset',w:scoop/30});if(fin(mae)&&mae>30||fin(bias)&&Math.abs(bias)>=20)I.push({k:'tuner',w:Math.max(fin(mae)?mae/30:0,fin(bias)?Math.abs(bias)/20:0)});
 if(fin(ear)&&ear>30)I.push({k:'ear',w:ear/30});if(s.interval&&s.interval.mae>25)I.push({k:'melody',w:s.interval.mae/25});
 if(s.breath&&(s.breath.sd>15||s.breath.drop<-5||(fin(s.breath.mpt)&&s.breath.mpt<15)))I.push({k:'sustain',w:1.2});if(fin(b.drift)&&b.drift>20||bias>20)I.push({k:'drift',w:1.1});
 if(s.rhythm&&s.rhythm.sd>35)I.push({k:'rhythm',w:s.rhythm.sd/35});
 const seen=new Set();return I.sort((a,b)=>b.w-a.w).filter(x=>!seen.has(x.k)&&seen.add(x.k)).map(x=>x.k)}
function makePlan(){const I=issues(),P=['onset','tuner','sustain','ear','melody','drift','rhythm'],top=[...I,...P.filter(k=>!I.includes(k))];
 const W=[{f:'기본기: 귀와 첫 음',t:['warmup','ear',top[0],top[1]]},{f:'정확하게 유지하기',t:['warmup',top[0],top[1],'melody']},{f:'멜로디와 흐름',t:['warmup','melody',top[2],'drift']},{f:'노래에 적용하기',t:['warmup','melody','drift','song']}];
 W.forEach(w=>{w.t=[...new Set(w.t)].filter(Boolean)});return{start:today(),weeks:W,from:I}}
const dayIdx=p=>{const a=new Date(p.start+'T00:00:00'),b=new Date(today()+'T00:00:00');return Math.round((b-a)/864e5)};
function doneToday(k){if(TASK[k].manual){const c=S.get('planChecks',{});return!!(c[today()]&&c[today()][k])}return recs().some(r=>r.type===k&&r.date===today())}
function renderPlan(){const el=$('#plan');if(!el)return;const p=S.get('plan',null);
 if(!p){el.innerHTML=`<div class="plan"><h2>4주 맞춤 플랜</h2><p class="small" style="margin:6px 0 10px">진단 결과에서 약한 부분을 골라 매일 10–15분 할 일을 정해줘요. 진단을 안 했으면 기본 순서로 만들어요.</p><button id="planMake">플랜 만들기</button></div>`;$('#planMake').onclick=()=>{S.set('plan',makePlan());renderPlan()};return}
 const d=dayIdx(p);if(d>=28){el.innerHTML=`<div class="plan"><h2>4주 플랜 끝!</h2><p>홈에서 다시 진단하면 4주 전과 비교해서 보여줘요.</p><div class="row"><button id="planDiag">다시 진단하기</button><button class="ghost" id="planNew">새 플랜 만들기</button></div></div>`;
  $('#planDiag').onclick=()=>V.show('diag');$('#planNew').onclick=()=>{S.set('plan',makePlan());renderPlan()};return}
 const wk=Math.floor(Math.max(0,d)/7),w=p.weeks[wk],tasks=w.t.filter(k=>!(k==='song'&&![2,6].includes(d%7))),done=tasks.filter(doneToday).length;
 el.innerHTML=`<div class="plan"><h2>4주 플랜 · ${wk+1}주차 ${d%7+1}일째</h2><div class="wk">이번 주: ${esc(w.f)}</div>
 ${tasks.map(k=>{const T=TASK[k],ok=doneToday(k);return`<div class="task"><span class="ck ${ok?'on':''}" aria-label="${ok?'완료':'아직'}">${ok?'✓':''}</span><span>${esc(T.t)}</span>${T.manual?`<button class="ghost" data-chk="${k}">${ok?'취소':'했어요'}</button>`:`<button class="ghost" data-go="${k}">${ok?'다시':'하기'}</button>`}</div>`}).join('')}
 <p class="small" style="margin:10px 0 0">${done}/${tasks.length} 완료${done===tasks.length?' · 오늘 끝! 목 쉬게 해주세요':''}${p.from&&p.from.length?` · 진단에서 고른 집중 항목: ${p.from.slice(0,3).map(k=>TASK[k].t).join(', ')}`:''}</p>
 <p class="small" style="margin:4px 0 0"><a href="#" id="planReset" style="color:var(--mute)">플랜 다시 만들기</a></p></div>`;
 el.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const T=TASK[b.dataset.go];if(T.tab)V.show(T.tab);else{$('#exStop').textContent='그만하기';V.RUNNERS[T.run]()}});
 el.querySelectorAll('[data-chk]').forEach(b=>b.onclick=()=>{const c=S.get('planChecks',{}),k=b.dataset.chk;c[today()]=c[today()]||{};c[today()][k]=!c[today()][k];S.set('planChecks',c);renderPlan()});
 $('#planReset').onclick=e=>{e.preventDefault();S.set('plan',makePlan());renderPlan()}}

/* ===== 최근 기록 표시 ===== */
function lastOf(t){const R=recs();for(let i=R.length-1;i>=0;i--)if(R[i].type===t)return R[i];return null}
V.hooks.push(()=>{const m=lastOf('melody'),r=lastOf('rhythm'),w=lastOf('warmup');
 $('#l-melody').textContent=m?`최근: 레벨 ${m.level} · 틀린 음 ${r0(m.wrong)}%`:`지금 레벨 ${S.get('melLv',1)}`;$('#l-rhythm').textContent=r?`최근: 흔들림 ${r0(r.sd)}ms`:'';$('#l-warmup').textContent=w?`최근: ${w.date}`:'';
 for(const t of['melody','rhythm','warmup'])$('#d-'+t).classList.toggle('done',recs().some(x=>x.type===t&&x.date===today()));renderPlan()});
V.makePlan=()=>{S.set('plan',makePlan());renderPlan()};V.renderLast();V.renderLog();
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b&&b.dataset.v==='practice')renderPlan()});
}
