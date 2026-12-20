// PROVES calculations: plain functions with no page access, so the tests can load them too.
// Loaded after data.js and before app.js. Every rule here is explained on the in-app Method page.
const num=v=>(v===''||v==null||isNaN(+v))?null:+v;
const fmt=(v,d=1)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('en-US',{maximumFractionDigits:d});
const pct=v=>v==null||!isFinite(v)?'–':(v>0?'+':'')+fmt(v*100,0)+'%';

/* ---------- decision rules a team can set per use case (locked when the pilot starts) ---------- */
const RULES_D={minWeeks:6,adopt:70};
const rulesOf=u=>{const r=u.rules||{};return {minWeeks:num(r.minWeeks)??RULES_D.minWeeks,adopt:num(r.adopt)??RULES_D.adopt}};
// Below these counts a group's four-fifths ratio is too noisy to rely on (PROVES convention).
const FAIR_MIN={apps:30,sel:5};

/* ---------- statistics ---------- */
function lgamma(x){const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(const k of c)s+=k/++y;return -t+Math.log(2.5066282746310005*s/x)}
function betacf(a,b,x){let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<1e-30)d=1e-30;d=1/d;let h=d;for(let m=1;m<=200;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;h*=d*c;aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-12)break}return h}
function ibeta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(lgamma(a+b)-lgamma(a)-lgamma(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b}
// Two-sided p-value for a t statistic with df degrees of freedom.
const tP=(t,df)=>ibeta(df/(df+t*t),df/2,0.5);
// One-sample t-test of xs against mu0.
function tTest(xs,mu0=0){
  const n=xs.length;if(n<3)return null;
  const mean=xs.reduce((a,b)=>a+b,0)/n,sd=Math.sqrt(xs.reduce((a,b)=>a+(b-mean)**2,0)/(n-1));
  if(sd===0)return {n,mean,sd,t:mean===mu0?0:Infinity,df:n-1,p:mean===mu0?1:0};
  const t=(mean-mu0)/(sd/Math.sqrt(n));return {n,mean,sd,t,df:n-1,p:tP(t,n-1)};
}
// Is the pilot's improvement bigger than normal week-to-week swings?
// Control design: paired test on each week's pilot-versus-control gap. Before-and-after: pilot weeks against the baseline.
// Weeks that count for the decision: those logged since the latest change of fixes (pilot.from).
const logOf=u=>(u.log||[]).slice(Math.max(0,Math.floor(num(u.pilot?.from)||0)));
function confidence(u){
  const down=u.kpi.dir==='down',ctl=u.design==='control';
  const gaps=[];
  for(const w of logOf(u)){const p=num(w.pilot);if(p==null)continue;
    const ref=ctl?num(w.ctrl):num(u.kpi.base);if(ref==null)continue;
    gaps.push(down?ref-p:p-ref)}
  const t=tTest(gaps,0);
  if(!t)return {level:'none',n:gaps.length,design:ctl?'control':'baseline'};
  const better=gaps.filter(g=>g>0).length;
  const level=t.mean>0&&t.p<0.05?'clear':t.mean>0&&t.p<0.10?'likely':'unclear';
  return {level,n:t.n,p:t.p,better,design:ctl?'control':'baseline'};
}
const confText=c=>c.level==='none'?'needs at least 3 weeks with results':`pilot better in ${c.better} of ${c.n} weeks, p ${c.p<0.001?'< 0.001':'= '+c.p.toFixed(3)}`;

/* ---------- value estimate ---------- */
const ROI_D={users:20,rate:50,hires:1000,vac:60,other:0,lic:60000,impl:30000,ihrs:300};
const ROI_REVIEW_DAYS=90;
const roiDefaults=u=>{const t=tplOf(u);return {...ROI_D,h:t.h,dd:t.dd}};
const roiLeft=u=>{if(u.roiOk)return [];const d=roiDefaults(u);return Object.keys(d).filter(k=>Number(u.roi?.[k])===d[k]&&k!=='other')};
function estState(u,now=Date.now()){
  if(u.sample)return 'sample';
  if(!u.roiAt)return 'default';
  if(roiLeft(u).length)return 'partial';
  return (now-u.roiAt)/864e5>ROI_REVIEW_DAYS?'stale':'yours';
}

/* ---------- starting KPI and guardrail numbers from the template ---------- */
const kpiDefaults=u=>{const t=tplOf(u);return {base:t.kpi[3],target:t.kpi[4],thr:t.kpi[5]}};
const guardDefaults=u=>tplOf(u).g.map(g=>({base:g[3],limit:g[4]}));
const kpiIsDefault=(u,k)=>!u.sample&&!u.kpiOk&&!(k==='base'&&u.bl?.locked)&&Number(u.kpi[k])===kpiDefaults(u)[k];
const guardIsDefault=(u,i,k)=>{const d=guardDefaults(u)[i];return !u.sample&&!u.kpiOk&&!!d&&Number(u.guards[i]?.[k])===d[k]};
// The target, pass mark, guardrail limits and decision rules lock when the first pilot result is logged.
const pilotStarted=u=>(u.log||[]).some(w=>num(w.pilot)!=null);
const lockSnapshot=u=>({target:u.kpi.target,thr:u.kpi.thr,dir:u.kpi.dir,limits:u.guards.map(g=>g.limit),rules:rulesOf(u)});
const isLocked=u=>!!u.kpiLock&&!u.kpiLock.open;

/* ---------- Find savings and the pilot board ---------- */
// Up to five use cases run at once. Hours a month = hours a week each × people × 4.33 weeks.
const PILOT_MAX=5;
const taskMo=(h,p)=>Math.round((num(h)||0)*(num(p)||0)*4.33);
const taskBack=(h,p,share)=>Math.round(taskMo(h,p)*(num(share)||0)/100);
const pilotSt=u=>u&&u.pilot?u.pilot.st:null;
const activeCount=list=>list.filter(u=>pilotSt(u)==='active').length;
const hasSlot=list=>activeCount(list)<PILOT_MAX;

/* ---------- calculations ---------- */
const tplOf=u=>T.find(t=>t.id===u.tpl)||T[0];
function calc(u){
  const r={};const s=u.sc;
  r.score=Math.round(((s.value*.3+s.vol*.2+s.meas*.2+s.feas*.2+(6-s.risk)*.1))*20);
  r.verdict=r.score>=70?['Strong first pilot','ok']:r.score>=50?['Viable: shore up the weak scores','mid']:['Park it for now','no'];
  const LG=logOf(u),L=LG.filter(w=>num(w.pilot)!=null);
  const last=L.slice(-4);const avg=k=>{const v=last.map(w=>num(w[k])).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  r.weeks=L.length;r.pilot=avg('pilot');r.ctrl=avg('ctrl');
  const ad=LG.slice(-2).map(w=>num(w.act)).filter(x=>x!=null);r.adopt=ad.length?ad.reduce((a,b)=>a+b,0)/ad.length:null;
  const k=u.kpi,down=k.dir==='down',base=num(k.base);
  const ref=(u.design==='control'&&r.ctrl!=null)?r.ctrl:base;r.refName=(u.design==='control'&&r.ctrl!=null)?'control':'baseline';
  const imp=(a,b)=>a==null||b==null||b===0?null:(down?(b-a)/b:(a-b)/b);
  r.impRef=imp(r.pilot,ref);r.impBase=imp(r.pilot,base);
  r.kpiPass=r.impRef!=null&&num(k.thr)!=null?r.impRef*100>=num(k.thr):null;
  r.targetHit=r.pilot!=null&&num(k.target)!=null?(down?r.pilot<=num(k.target):r.pilot>=num(k.target)):null;
  r.guards=u.guards.map(g=>{const v=num(g.res),l=num(g.limit);return v==null||l==null?null:(g.dir==='down'?v<=l:v>=l)});
  r.guardPass=r.guards.length&&r.guards.every(x=>x!=null)?r.guards.every(x=>x):null;
  const rates=u.fair.map(f=>{const a=num(f.apps),b=num(f.sel);return a&&b!=null?b/a:null});
  const mx=Math.max(...rates.filter(x=>x!=null),0);
  r.fair=rates.map(x=>x==null||!mx?null:{rate:x,ir:x/mx});
  const fv=r.fair.filter(Boolean);r.fairMin=fv.length?Math.min(...fv.map(f=>f.ir)):null;
  r.fairPass=fv.length>=2?r.fairMin>=0.8:null;
  const RU=rulesOf(u);r.rules=RU;
  r.fairSmall=u.fair.filter(f=>num(f.apps)!=null&&(num(f.apps)<FAIR_MIN.apps||(num(f.sel)??0)<FAIR_MIN.sel)).map(f=>f.g);
  r.conf=confidence(u);
  r.kpiChanged=(u.kpiLog||[]).filter(x=>x.kind==='unlock').length;
  r.autoO=[[r.weeks>=RU.minWeeks,`At least ${RU.minWeeks} weeks of pilot data (${r.weeks} logged)`],[r.adopt!=null&&r.adopt>=RU.adopt,`At least ${RU.adopt}% of pilot users active in recent weeks (${r.adopt==null?'not logged':fmt(r.adopt,0)+'%'})`]];
  r.autoV=[[r.kpiPass===true,`Primary KPI beat the ${fmt(num(k.thr),0)}% threshold (${r.impRef==null?'no results yet':pct(r.impRef)+' vs '+r.refName})`],[r.guardPass===true,'No guardrail breached'],[r.fairPass===true,`Every group passes the four-fifths test (${r.fairMin==null?'not entered':'lowest ratio '+fmt(r.fairMin,2)})`],[r.conf.level==='clear',`The improvement is clearly larger than week-to-week variation (${confText(r.conf)})`]];
  const R=u.roi,n=x=>num(x)||0;
  r.vTime=n(R.users)*n(R.h)*48*n(R.rate);
  r.vSpeed=n(R.dd)*n(R.hires)*n(R.vac);
  r.vOther=n(R.other);
  r.value=r.vTime+r.vSpeed+r.vOther;
  r.cost=n(R.lic)+n(R.impl)+n(R.ihrs)*n(R.rate);
  r.net=r.value-r.cost;r.roi=r.cost?r.net/r.cost:null;
  const mo=(r.value-n(R.lic))/12;r.payback=mo>0?(n(R.impl)+n(R.ihrs)*n(R.rate))/mo:null;
  // decision
  const why=[];let dec;
  if(r.weeks<RU.minWeeks||r.pilot==null){dec=['Keep running','mid'];why.push(`The pilot needs at least ${RU.minWeeks} weeks of logged results before a decision.`)}
  else if(r.fairPass===false){dec=['Hold','no'];why.push('A group falls below the four-fifths ratio. Investigate with legal and the vendor before going further.');if(r.fairSmall.length)why.push(`Some groups are small (${r.fairSmall.join(', ')}), so the ratio can swing by chance. Ask HR analytics to run a statistical test as well.`)}
  else if(r.guardPass===false){dec=['Hold','no'];why.push('A guardrail metric is worse than its limit. Fix the cause, then rerun.')}
  else if(r.kpiPass===true&&(r.adopt??0)>=RU.adopt&&r.conf.level!=='clear'){dec=['Keep running','mid'];why.push(`The KPI improved ${pct(r.impRef)} against the ${r.refName}, above the pass mark, but the difference is not yet clearly larger than normal week-to-week variation (${confText(r.conf)}). Run two more weeks, then decide.`)}
  else if(r.kpiPass===true&&(r.adopt??0)>=RU.adopt){dec=['Go to production','ok'];why.push(`The primary KPI improved ${pct(r.impRef)} against the ${r.refName}, above the ${fmt(num(k.thr),0)}% threshold.`);if(r.fairPass==null)why.push('Enter fairness results before the production decision is final.');if(r.guardPass==null)why.push('Enter guardrail results before the production decision is final.')}
  else if(r.impRef!=null&&r.impRef>0){dec=['Iterate','mid'];why.push(r.kpiPass?`Results beat the threshold but adoption is under ${RU.adopt}%. Fix the workflow and training, then rerun two weeks.`:`The KPI improved ${pct(r.impRef)} but missed the ${fmt(num(k.thr),0)}% threshold. Check overrides for the cause.`)}
  else{dec=['Stop','no'];why.push('The KPI did not improve against the '+r.refName+'. Retire this use case and take the next one from the backlog.')}
  if(r.fairSmall.length&&r.fairPass!==false)why.push(`Fairness groups with few candidates (${r.fairSmall.join(', ')}) make the four-fifths ratio unreliable. Treat it as a first screen only.`);
  if(r.kpiChanged)why.push(`The target or pass mark was changed after the pilot started (${r.kpiChanged} time${r.kpiChanged>1?'s':''}). The reasons are recorded with the use case.`);
  r.dec=dec;r.why=why;
  // stage progress
  r.prog={};
  for(const st of ST){const g=GATES[st.k],c=u.gates[st.k]||[];let t=g.length,d=g.filter((_,i)=>c[i]).length;
    const a=st.k==='o'?r.autoO:st.k==='v'?r.autoV:[];t+=a.length;d+=a.filter(x=>x[0]).length;r.prog[st.k]=[d,t]}
  return r;
}

if(typeof module!=='undefined')module.exports={logOf,PILOT_MAX,taskMo,taskBack,pilotSt,activeCount,hasSlot,num,fmt,pct,RULES_D,rulesOf,FAIR_MIN,tTest,tP,confidence,confText,ROI_D,roiDefaults,roiLeft,estState,kpiDefaults,guardDefaults,kpiIsDefault,guardIsDefault,pilotStarted,lockSnapshot,isLocked,tplOf,calc};
