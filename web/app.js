// PROVES app: Orbit layout, Deep Sea palette. Plain script, no build step.
// Reads data.js (stages, templates, idea library) loaded before it.
{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>(v===''||v==null||isNaN(+v))?null:+v;
const fmt=(v,d=1)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('en-US',{maximumFractionDigits:d});
const usd=v=>v==null||!isFinite(v)?'–':(v<0?'−':'')+'$'+Math.abs(Math.round(v)).toLocaleString('en-US');
const pct=v=>v==null||!isFinite(v)?'–':(v>0?'+':'')+fmt(v*100,0)+'%';
const uid=()=>'uc'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let ucs=[],cur=null,view='lab',mode='signedout',armed=null,lastStage='p';
function fromTpl(t,plat){
  return {id:uid(),name:t.n,tpl:t.id,plat,problem:'',pop:'',sponsor:'',owner:'',
    sc:{value:3,vol:3,meas:3,feas:3,risk:2},
    kpi:{n:t.kpi[0],u:t.kpi[1],dir:t.kpi[2],base:t.kpi[3],target:t.kpi[4],thr:t.kpi[5]},
    guards:t.g.map(g=>({n:g[0],u:g[1],dir:g[2],base:g[3],limit:g[4],res:''})),
    design:'control',reqs:'',users:'',weeks:8,start:today(),
    juris:Object.fromEntries(Object.keys(JN).map(k=>[k,false])),jx:[],
    gates:{p:[],r:[],o:[],v:[],e:[],s:[]},
    log:[],fair:[{g:'Group A',apps:'',sel:''},{g:'Group B',apps:'',sel:''}],
    roi:{users:20,h:t.h,rate:50,hires:1000,dd:t.dd,vac:60,other:0,lic:60000,impl:30000,ihrs:300},
    prodOwner:'',golive:'',cadence:'Weekly',audit:'',support:'',
    waves:[{n:'',scope:'',start:'',status:'Planned'}],reviews:[],
    bd:bdFrom(t.id),bl:blank(),idea:null,
    upd:Date.now(),created:Date.now()};
}
function example(){
  const u=fromTpl(T[0],'workday');
  Object.assign(u,{name:'Scheduling agent: Central region store hiring',sample:true,
    problem:'Coordinators spend most of their week trading emails to book phone screens. Candidates wait three days or more and some accept other offers.',
    pop:'store associate requisitions in the Central region',sponsor:'VP, Talent Acquisition',owner:'TA analytics manager',
    sc:{value:5,vol:5,meas:5,feas:4,risk:1},design:'control',reqs:120,users:14,weeks:8,
    juris:{nyc:false,il:true,ca:false,co:true,eu:false},
    gates:{p:[1,1,1,1],r:[1,1,1,1,1,1],o:[1,1,1,1,1],v:[1,0],e:[1,1,0,1,0,0,0],s:[]}});
  u.kpi.base=76;u.kpi.target=12;u.kpi.thr=50;
  u.guards[0].base=4.1;u.guards[0].limit=4.0;u.guards[0].res=4.5;
  u.guards[1].base=14;u.guards[1].limit=16;u.guards[1].res=11;
  const a=[45,62,71,78,82,85,86,88],p=[70,48,30,18,14,11,10,9],c=[77,74,79,75,78,76,73,77],o=[9,7,5,4,3,3,2,2];
  u.log=a.map((x,i)=>({act:x,pilot:p[i],ctrl:c[i],ovr:o[i],note:i===1?'Two stores still booking by phone':i===3?'Added Spanish-language messages':''}));
  u.fair=[{g:'Women',apps:412,sel:190},{g:'Men',apps:380,sel:181},{g:'Age 40 and over',apps:150,sel:66},{g:'Under 40',apps:642,sel:305}];
  u.roi={users:40,h:6,rate:48,hires:2400,dd:2.5,vac:60,other:0,lic:90000,impl:40000,ihrs:300};
  u.prodOwner='TA operations lead';u.cadence='Weekly';u.support='HR service desk, TA tech queue';
  // sample baseline: 412 deterministic values centred near 76 hours
  let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  const vals=Array.from({length:412},()=>Math.max(4,Math.round(76+42*(rnd()+rnd()+rnd()-1.5))));
  Object.assign(u.bl,{src:'ats',report:'Stage history: screen passed to interview scheduled',from:'2026-07-20',to:'2026-09-28',vals:vals.join(', '),missing:3,dup:0.4,outl:6,holiday:1,comps:[{n:'East region',count:388,med:77},{n:'Warehouse roles',count:205,med:61}],pick:0});
  const s=blCalc(u),v=Math.round(s.med*10)/10;u.bl.locked={v,at:'2026-09-30',ver:1,n:s.n,src:u.bl.report};u.bl.versions=[u.bl.locked];u.kpi.base=v;
  u.idea='sched-workday';
  return u;
}
/* ---------- calculations ---------- */
/* ---------- config, auth, API and storage ---------- */
let CFG=null,tok=null,me=null,org=null,saving={},toastT=null;
const LS={get:k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const b64u=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const back=()=>location.origin+location.pathname;
const AUTH=()=>CFG.authBase||`https://${CFG.authDomain}`;
const role=()=>mode==='local'?'admin':(me?.orgs.find(o=>o.id===org)?.role||'viewer');
const canEdit=()=>role()!=='viewer';
function toast(t){const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,5000)}
function setStatus(t){const el=$('#store');if(el)el.textContent=t}
async function signIn(){
  const v=b64u(crypto.getRandomValues(new Uint8Array(48))),st=b64u(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem('pkce',JSON.stringify({v,st}));
  const ch=b64u(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
  location.href=`${AUTH()}/oauth2/authorize?`+new URLSearchParams({response_type:'code',client_id:CFG.clientId,redirect_uri:back(),scope:'openid email profile',code_challenge_method:'S256',code_challenge:ch,state:st});
}
function signOut(){LS.del('proves:tok');LS.del('proves:org');LS.del('proves:local');location.href=`${AUTH()}/logout?`+new URLSearchParams({client_id:CFG.clientId,logout_uri:back()})}
async function tokenReq(p){
  const r=await fetch(`${AUTH()}/oauth2/token`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:CFG.clientId,...p})});
  if(!r.ok)throw new Error('Sign-in failed');const j=await r.json();
  return {id:j.id_token,refresh:j.refresh_token||tok?.refresh,exp:Date.now()+(j.expires_in-60)*1000};
}
async function idToken(){
  if(!tok)return null;
  if(Date.now()>tok.exp){try{tok=await tokenReq({grant_type:'refresh_token',refresh_token:tok.refresh});LS.set('proves:tok',tok)}catch(e){tok=null;LS.del('proves:tok');return null}}
  return tok.id;
}
async function api(method,path,body){
  const t=await idToken();
  if(!t){mode='signedout';view='signin';render();throw new Error('Please sign in again')}
  const r=await fetch('/api'+path,{method,headers:{authorization:'Bearer '+t,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(j.error||('Request failed ('+r.status+')'));e.status=r.status;e.body=j;throw e}
  return j;
}
function save(u){
  u.upd=Date.now();
  if(mode==='local'){LS.set('proves:ucs',ucs);return}
  if(mode!=='cloud'||!canEdit())return;
  clearTimeout(saving[u.id]);setStatus('Saving…');
  saving[u.id]=setTimeout(()=>push(u),800);
}
async function push(u){
  const {version=0,updatedAt,updatedBy,...data}=u;
  try{const r=await api('PUT',`/orgs/${org}/usecases/${u.id}`,{data,version});u.version=r.version;u.updatedAt=r.updatedAt;setStatus('All changes saved.')}
  catch(e){
    if(e.status===409&&e.body?.current){const i=ucs.findIndex(x=>x.id===u.id);if(i>-1)ucs[i]=e.body.current;render();toast(`${e.body.current.updatedBy||'Someone'} changed this use case. You are now seeing their latest version.`)}
    else setStatus('Not saved: '+e.message);
  }
  delete saving[u.id];
}
async function remove(u){
  if(mode==='cloud'){try{await api('DELETE',`/orgs/${org}/usecases/${u.id}`)}catch(e){toast(e.message);return}}
  ucs=ucs.filter(x=>x.id!==u.id);if(cur===u.id)cur=ucs[0]?.id||null;
  if(mode==='local')LS.set('proves:ucs',ucs);
  if(!cur||view==='pilot')view=ucs.some(x=>x.pilot)?'pilot':'find';render();
}
function add(u,v='p'){
  if(mode==='cloud'&&!canEdit()){toast('Viewers cannot add use cases.');return}
  u.version=0;ucs.push(u);cur=u.id;view=v;
  if(mode==='cloud'){clearTimeout(saving[u.id]);saving[u.id]=1;push(u)}else save(u);
  render();scrollTo({top:0});
}
const U=()=>ucs.find(x=>x.id===cur);
async function poll(){
  if(mode!=='cloud'||!org||Object.keys(saving).length||document.visibilityState!=='visible')return;
  const a=document.activeElement;if(a&&$('#main').contains(a)&&a.matches('input,select,textarea'))return;
  try{
    const list=await api('GET',`/orgs/${org}/usecases`);let changed=false;
    const byId=new Map(ucs.map(x=>[x.id,x]));
    const next=list.map(ensure).map(r=>{const l=byId.get(r.id);if(!l||(r.version||0)>(l.version||0)){changed=true;return r}return l});
    if(next.length!==ucs.length)changed=true;
    if(changed){ucs=next.sort((a,b)=>(a.created||0)-(b.created||0));if(!ucs.some(x=>x.id===cur))cur=ucs[0]?.id||null;if(WS_VIEWS.includes(view)||view==='portfolio'||view==='lab')render()}
  }catch(e){}
}
/* ---------- rendering helpers ---------- */
const id=p=>'f-'+p.replace(/\./g,'-');
const inp=(p,lab,v,t='text',x='')=>`<label for="${id(p)}">${lab}<input id="${id(p)}" type="${t}" data-k="${p}" value="${esc(v)}" ${t==='number'?'step="any" inputmode="decimal"':''} ${x}></label>`;
const sel=(p,lab,v,opts)=>`<label for="${id(p)}">${lab}<select id="${id(p)}" data-k="${p}">${opts.map(o=>`<option value="${esc(o[0])}" ${String(o[0])===String(v)?'selected':''}>${esc(o[1])}</option>`).join('')}</select></label>`;
const ta=(p,lab,v,ph='')=>`<label for="${id(p)}">${lab}<textarea id="${id(p)}" data-k="${p}" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`;
const roiInp=(u,k,lab)=>{const d=roiDefaults(u)[k],isD=!u.sample&&!u.roiOk&&Number(u.roi[k])===d;return inp('roi.'+k,`${lab}${isD?' <span class="dflt" title="Placeholder value. Replace it with your own.">default</span>':''}`,u.roi[k],'number')};
const cell=(p,v,t='text')=>`<input id="${id(p)}" type="${t}" data-k="${p}" value="${esc(v)}" ${t==='number'?'step="any" inputmode="decimal"':''} aria-label="${esc(p)}">`;
function gateCard(u,k,extra=''){
  const g=GATES[k],c=u.gates[k]||[];
  return `<div class="card"><h3>Exit gate</h3>${extra}<ul class="checks">${g.map((x,i)=>`<li><label for="${id('gates.'+k+'.'+i)}"><input type="checkbox" id="${id('gates.'+k+'.'+i)}" data-k="gates.${k}.${i}" ${c[i]?'checked':''}>${esc(x)}</label></li>`).join('')}</ul><p class="note" data-c="gate_${k}"></p></div>`;
}
const autoList=a=>`<ul class="checks" style="margin-bottom:10px">${a.map(x=>`<li class="auto"><span class="pill ${x[0]?'ok':'no'}">${x[0]?'Pass':'Not yet'}</span><span>${esc(x[1])}</span></li>`).join('')}</ul>`;

/* computed blocks */
const C={
  score:(u,r)=>`<div class="row"><span class="big">${r.score}</span><span>out of 100<br><span class="pill ${r.verdict[1]}">${r.verdict[0]}</span></span></div>${quad(u)}`,
  hyp:(u,r)=>{const t=tplOf(u),k=u.kpi;return `<p class="hyp">If we use ${esc(t.f[u.plat]||t.f.other)} for ${esc(u.pop||'[the pilot population]')}, ${esc(k.n.toLowerCase())} will move from ${esc(fmt(num(k.base)))} to ${esc(fmt(num(k.target)))} ${esc(k.u)} within ${esc(u.weeks||8)} weeks, worth about ${usd(r.net)} a year net of cost.</p>${estTip(u)}`},
  gate_p:(u,r)=>gnote(r,'p'),gate_r:(u,r)=>gnote(r,'r'),gate_o:(u,r)=>gnote(r,'o'),gate_v:(u,r)=>gnote(r,'v'),gate_e:(u,r)=>gnote(r,'e'),gate_s:(u,r)=>gnote(r,'s'),
  law:u=>{const on=Object.keys(JN).filter(j=>u.juris[j]),own=(u.jx||[]).filter(x=>String(x.n||'').trim());return `${on.map(j=>`<details class="lawx" open><summary>${esc(JN[j])}</summary>${esc(LAW[j])}${lawSrc(j)}</details>`).join('')}${own.map(x=>`<details class="lawx own" open><summary>${esc(x.n)} <span class="note">your location</span></summary>${String(x.note||'').trim()?esc(x.note):'PROVES has no summary for this location. Ask your legal team what applies, then note it here.'}</details>`).join('')}${on.length||own.length?'':'<p class="note" style="margin:0 0 8px">Tick where the pilot jobs are, or add your own location, to see what applies.</p>'}<details class="lawx"><summary>Everywhere: ${LAW.all.length} baseline controls</summary><ul>${LAW.all.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${lawSrc('all')}</details>`},
  autoO:(u,r)=>autoList(r.autoO),
  autoV:(u,r)=>autoList(r.autoV),
  opsum:(u,r)=>`<div class="kpis"><div><span>Weeks logged</span><b>${r.weeks}</b></div><div><span>Pilot, recent avg</span><b>${fmt(r.pilot)}</b> ${esc(u.kpi.u)}</div><div><span>${u.design==='control'?'Control, recent avg':'Baseline'}</span><b>${fmt(u.design==='control'?r.ctrl:num(u.kpi.base))}</b> ${esc(u.kpi.u)}</div><div><span>Active users, last 2 weeks</span><b>${r.adopt==null?'–':fmt(r.adopt,0)+'%'}</b></div></div>`,
  results:(u,r)=>{const k=u.kpi;return `<div class="kpis"><div><span>Baseline</span><b>${fmt(num(k.base))}</b> ${esc(k.u)}</div>${u.design==='control'?`<div><span>Control</span><b>${fmt(r.ctrl)}</b> ${esc(k.u)}</div>`:''}<div><span>Pilot</span><b>${fmt(r.pilot)}</b> ${esc(k.u)}</div><div><span>Change vs ${r.refName}</span><b>${pct(r.impRef)}</b></div><div><span>Target ${fmt(num(k.target))}</span><b>${r.targetHit==null?'–':r.targetHit?'Hit':'Missed'}</b></div></div>${confBox(r)}<p class="note">Last four weeks averaged · pass mark ${fmt(num(k.thr),0)}%</p>`},
  guardres:(u,r)=>u.guards.map((g,i)=>`<span class="pill ${r.guards[i]==null?'mid':r.guards[i]?'ok':'no'}" style="margin:0 6px 6px 0">${esc(g.n)}: ${r.guards[i]==null?'no result':r.guards[i]?'pass':'breached'}</span>`).join(''),
  fairres:(u,r)=>`${r.fairSmall.length?`<p class="warnline">Small groups: ${esc(r.fairSmall.join(', '))}. With fewer than ${FAIR_MIN.apps} candidates or ${FAIR_MIN.sel} advanced in a group, the ratio can swing by chance. Treat it as a first screen and ask HR analytics for a statistical test.</p>`:''}<table class="stack"><thead><tr><th>Group</th><th>Selection rate</th><th>Impact ratio</th><th>Four-fifths</th></tr></thead><tbody>${u.fair.map((f,i)=>{const x=r.fair[i];return `<tr><td>${esc(f.g)}</td><td>${x?fmt(x.rate*100,1)+'%':'–'}</td><td>${x?fmt(x.ir,2):'–'}</td><td>${x?`<span class="pill ${x.ir>=0.8?'ok':'no'}">${x.ir>=0.8?'Pass':'Below 0.8'}</span>`:''}</td></tr>`}).join('')}</tbody></table>`,
  roiout:(u,r)=>{const mx=Math.max(r.value,r.cost,1);const b=(l,v,c='')=>`<div><span>${l}</span><i class="${c}" style="width:${Math.max(0,v/mx*100)}%"></i><b>${usd(v)}</b></div>`;
    return `${estTip(u)}<div class="kpis" style="margin:10px 0 12px"><div><span>Year-one net value</span><b>${usd(r.net)}</b></div><div><span>ROI</span><b>${r.roi==null?'–':fmt(r.roi*100,0)+'%'}</b></div><div><span>Payback</span><b>${r.payback==null?'–':fmt(r.payback,1)+' mo'}</b></div></div><div class="bars">${b('Recruiter time',r.vTime)}${b('Faster hiring',r.vSpeed)}${b('Hard savings',r.vOther)}${b('Total cost',r.cost,'c')}</div><details class="note calc"><summary>How it is calculated, with your numbers</summary><ul><li><b>Recruiter time</b> = ${fmt(num(u.roi.users),0)} users × ${fmt(num(u.roi.h))} hours a week × 48 weeks × $${fmt(num(u.roi.rate))} = ${usd(r.vTime)}</li><li><b>Faster hiring</b> = ${fmt(num(u.roi.dd))} days × ${fmt(num(u.roi.hires),0)} hires × $${fmt(num(u.roi.vac))} a day = ${usd(r.vSpeed)}</li><li><b>Other savings</b> = ${usd(r.vOther)}</li><li><b>Cost</b> = $${fmt(num(u.roi.lic),0)} license + $${fmt(num(u.roi.impl),0)} implementation + ${fmt(num(u.roi.ihrs),0)} hours × $${fmt(num(u.roi.rate))} = ${usd(r.cost)}</li><li><b>Net value</b> = ${usd(r.value)} − ${usd(r.cost)} = ${usd(r.net)}</li></ul>Recruiter time counts as capacity unless the hours are redeployed or removed.</details>`},
  decision:(u,r)=>`<div class="decision"><span class="note">Recommendation</span><div class="big"><span class="pill ${r.dec[1]}" style="font-size:inherit;padding:2px 14px">${r.dec[0]}</span></div>${r.why.map(w=>`<p style="margin:4px 0">${esc(w)}</p>`).join('')}</div>`,
  md:u=>`<div class="md" id="mdtext">${esc(md(u))}</div>`
};
/* ---------- value estimate labels ---------- */
const dstr=ms=>new Date(ms).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
function confBox(r){
  const c=r.conf,L={clear:['Clear','ok','The improvement is clearly larger than normal week-to-week swings.'],likely:['Likely','mid','Probably a real improvement, but not certain yet. Two more weeks will tell.'],unclear:['Not clear','no','The difference could be normal week-to-week variation.'],none:['Too early','mid','Log at least three weeks of results to check this.']}[c.level];
  return `<div class="confbox"><span class="pill ${L[1]}">Confidence: ${L[0]}</span> <span>${esc(L[2])}</span> <span class="note">${esc(confText(c))}${c.design==='baseline'&&c.level!=='none'?' · before-and-after cannot rule out seasonal changes':''} · <button class="link" data-act="view" data-v="method">How this is checked</button></span></div>`;
}
const lawSrc=k=>(LAW_SRC[k]||[]).length?`<p class="lawsrc">${LAW_SRC[k].map(([t,h])=>`<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join(' · ')} <span class="note">· checked ${esc(dstr(Date.parse(LAW_CHECKED+'T12:00:00')))}</span></p>`:'';
function startNote(u){
  const any=['base','target','thr'].some(k=>kpiIsDefault(u,k))||u.guards.some((_,i)=>guardIsDefault(u,i,'base')||guardIsDefault(u,i,'limit'));
  if(!any||u.sample)return '';
  return `<div class="startnote"><p><b>Starting suggestions.</b> Numbers marked <span class="dflt">starting suggestion</span> come from the template, not from your data. Replace the baseline with your locked data, and agree the target, pass mark and guardrail limits with your sponsor.</p>${canEdit()?'<button class="btn ghost sm" data-act="kpiok">These numbers fit this use case</button>':''}</div>`;
}
function lockBox(u){
  const L=u.kpiLock,log=(u.kpiLog||[]).filter(x=>x.kind!=='lock');
  const snap=x=>`target ${fmt(num(x.target))} ${esc(u.kpi.u)}, pass mark ${fmt(num(x.thr),0)}%`;
  const hist=log.length?`<ul class="lockhist">${log.map(x=>`<li><b>${esc(dstr(x.at))}</b> · ${x.kind==='unlock'?`Unlocked: “${esc(x.reason)}”`:`Locked again${x.diff?`: ${esc(x.diff)}`:' with no changes'}`}${x.by?` · ${esc(x.by)}`:''}</li>`).join('')}</ul>`:'';
  const more=mode==='cloud'?' <button class="link" data-act="ws" data-v="scorecard">Full change history</button>':'';
  if(!L)return `<div class="lockbox"><p>🔓 <b>Not locked yet.</b> The target, pass mark, guardrail limits, comparison and decision rules lock when the first pilot result is logged, so the bar can't move once results come in.${more}</p></div>`;
  if(L.open)return `<div class="lockbox open"><p>🔓 <b>Unlocked for a change.</b> Make the change, then lock again. The change and its reason stay on record.</p>${canEdit()?'<button class="btn sm" data-act="kpirelock">Lock again</button>':''}${hist}</div>`;
  return `<div class="lockbox"><p>🔒 <b>Locked when the pilot started</b> on ${esc(dstr(L.at))}: ${snap(L)}.${more}</p>${canEdit()?`<details class="unlock"><summary>Need to change them?</summary><label for="kpi-reason">Reason for the change (kept on record)<textarea id="kpi-reason" maxlength="300" placeholder="e.g. Sponsor agreed a stricter target after legal review"></textarea></label><button class="btn ghost sm" data-act="kpiunlock">Unlock with this reason</button></details>`:''}${hist}</div>`;
}
const LOCK_SEL='[data-k="kpi.n"],[data-k="kpi.u"],[data-k="kpi.target"],[data-k="kpi.thr"],[data-k="kpi.dir"],[data-k="design"],[data-k^="rules."],[data-k^="guards."][data-k$=".limit"],[data-k^="guards."][data-k$=".dir"],[data-act=addrow][data-l=guards],[data-act=delrow][data-l=guards]';
function estInfo(u){
  const st=estState(u),left=roiLeft(u).length;
  return {sample:{c:'ewarm',l:'Sample numbers',t:'This is the worked example. Its inputs are made up to show how the value model works. Do not quote this figure.'},
  partial:{c:'ewarn',l:`Estimate: ${left} of 9 inputs still default`,t:`Some inputs are still placeholders. Replace them, or confirm them if they already match this business unit, before you share the figure.`},
  default:{c:'ewarn',l:'Estimate: default assumptions',t:`Built from placeholder inputs, not your data: ${u.roi.users} users, $${u.roi.rate} an hour, ${u.roi.hires} hires a year, $${u.roi.vac} a day per open role, a $${Number(u.roi.lic).toLocaleString()} license and $${Number(u.roi.impl).toLocaleString()} to implement. Replace them with this use case's and business unit's numbers before you share the figure.`},
  yours:{c:'eok',l:`Your estimate · updated ${dstr(u.roiAt)}`,t:`Your team's inputs. Revisit them when scope, volumes or prices change, and at every quarterly value review.`},
  stale:{c:'ewarn',l:`Review due · last updated ${dstr(u.roiAt)}`,t:`These inputs are more than ${ROI_REVIEW_DAYS} days old. Check them against current volumes, rates and contract prices for this business unit.`}}[st];
}
function estTip(u,{small=false}={}){
  const e=estInfo(u);
  return `<details class="est ${e.c}${small?' sm':''}"><summary aria-label="${esc(e.l)}: what this number is based on"><span class="estl">${esc(e.l)}</span><span class="esti" aria-hidden="true">i</span></summary><div class="estp" role="note"><p>${esc(e.t)}</p><p class="estf">Net value = recruiter time saved + faster hiring + other savings − cost.</p>${canEdit()&&!u.sample?`<button class="btn sm" data-act="editvalue" data-id="${esc(u.id)}">${['default','partial'].includes(estState(u))?'Update the estimate':'Review the inputs'}</button>`:''}</div></details>`;
}
function gnote(r,k){const [d,t]=r.prog[k];return `${d} of ${t} gate checks complete.${d===t?' This stage can close.':''}`}
function quad(u){
  const s=u.sc,vx=(s.feas+s.meas)/2,vy=(s.value+s.vol)/2,X=20+(vx-1)/4*200,Y=200-(vy-1)/4*180;
  return `<svg viewBox="0 0 240 230" style="width:100%;max-width:300px;display:block;margin-top:12px" role="img" aria-label="Value versus ease"><rect x="20" y="20" width="200" height="180" fill="none" stroke="var(--line)"/><line x1="120" y1="20" x2="120" y2="200" stroke="var(--line)"/><line x1="20" y1="110" x2="220" y2="110" stroke="var(--line)"/><text x="170" y="38" text-anchor="middle" font-size="11" fill="var(--good)">Start here</text><text x="70" y="38" text-anchor="middle" font-size="11" fill="var(--soft)">Big but hard</text><text x="170" y="192" text-anchor="middle" font-size="11" fill="var(--soft)">Quick but small</text><text x="70" y="192" text-anchor="middle" font-size="11" fill="var(--soft)">Skip</text><text x="120" y="222" text-anchor="middle" font-size="11" fill="var(--soft)">Ease: feasibility and measurability →</text><text x="10" y="110" font-size="11" fill="var(--soft)" transform="rotate(-90 10 110)" text-anchor="middle">Value and volume →</text><circle cx="${X}" cy="${Y}" r="9" fill="var(--mag)"/></svg>`;
}
/* ---------- stage panels ---------- */
const P={
p:u=>{const t=tplOf(u);return `
<div class="card"><h3>Define the use case</h3><div class="grid">
${inp('name','Use case name',u.name)}
${sel('plat','Platform',u.plat,Object.entries(PLAT))}
${sel('tpl','Use case type',u.tpl,T.map(x=>[x.id,x.n]))}
${inp('pop','Pilot population',u.pop,'text','placeholder="e.g. store roles in the Central region"')}
${inp('sponsor','Business sponsor',u.sponsor)}
${inp('owner','Metric owner',u.owner)}
</div><div style="margin-top:12px">${ta('problem','The problem',u.problem,'What hurts, for whom, what it costs')}</div>
<p class="ev"><b>Feature:</b> ${esc(t.f[u.plat]||t.f.other)} ${u.plat==='other'?'':`<span class="vnote" title="PROVES’s closest match on this platform, not a vendor statement">closest match · confirm with your vendor</span>`}${t.ev?`<br><b>Published result</b> <span class="skind ${t.id==='jd'?'research':'vendor'}">${t.id==='jd'?SRC_KIND.research:SRC_KIND.vendor}</span>: ${esc(t.ev[0])} <a href="${esc(t.ev[1])}" target="_blank" rel="noopener noreferrer">Source</a><br><span class="note">As the source reported it. PROVES has not verified it.</span>`:'<br><span class="note">No published result for this general template. Your pilot measures your own.</span>'}</p></div>
<div class="card"><h3>Score it</h3><div class="grid" style="align-items:start"><div>
${[['value','Value at stake'],['vol','Volume'],['meas','Measurability'],['feas','Feasibility'],['risk','Risk to candidates']].map(([k,l])=>`<label for="${id('sc.'+k)}" style="margin-bottom:10px">${l}: <span data-c="sv_${k}"></span><input type="range" min="1" max="5" step="1" id="${id('sc.'+k)}" data-k="sc.${k}" value="${u.sc[k]}"></label>`).join('')}
</div><div data-c="score"></div></div></div>
<div class="card"><h3>Value hypothesis</h3><div data-c="hyp"></div><button class="btn alt sm" data-act="copyhyp">Copy sentence</button></div>
${gateCard(u,'p')}`},
r:u=>`
<div class="card"><h3>KPI and baseline</h3><div class="grid">
${inp('kpi.n','KPI',u.kpi.n)}${inp('kpi.u','Unit',u.kpi.u)}
${sel('kpi.dir','Better is',u.kpi.dir,[['down','Lower'],['up','Higher']])}
${inp('kpi.base',`Baseline${kpiIsDefault(u,'base')?' <span class="dflt" title="Starting suggestion from the template. Replace it with your own number.">starting suggestion</span>':''}`,u.kpi.base,'number',u.bl?.locked?'disabled':'')}${inp('kpi.target',`Target${kpiIsDefault(u,'target')?' <span class="dflt" title="Starting suggestion from the template. Replace it with your own number.">starting suggestion</span>':''}`,u.kpi.target,'number')}${inp('kpi.thr',`Minimum improvement to pass (%)${kpiIsDefault(u,'thr')?' <span class="dflt" title="Starting suggestion from the template. Replace it with your own number.">starting suggestion</span>':''}`,u.kpi.thr,'number')}
</div>${startNote(u)}<p class="note" style="margin:12px 0 0">${u.bl?.locked?`Baseline locked in version ${u.bl.locked.ver} on ${esc(u.bl.locked.at)}.`:'Build and lock the baseline with its data checks.'} <button class="link" data-act="ws" data-v="bl">Open Baseline</button></p>${lockBox(u)}</div>
<div class="card"><h3>Guardrails <span class="note">must not get worse</span></h3><div class="scroll"><table class="stack"><thead><tr><th>Metric</th><th>Unit</th><th>Better is</th><th>Baseline</th><th>Worst acceptable</th><th></th></tr></thead><tbody>
${u.guards.map((g,i)=>`<tr><td>${cell(`guards.${i}.n`,g.n)}</td><td>${cell(`guards.${i}.u`,g.u)}</td><td><select id="${id(`guards.${i}.dir`)}" data-k="guards.${i}.dir" aria-label="Better is"><option value="up" ${g.dir==='up'?'selected':''}>Higher</option><option value="down" ${g.dir==='down'?'selected':''}>Lower</option></select></td><td>${cell(`guards.${i}.base`,g.base,'number')}</td><td>${cell(`guards.${i}.limit`,g.limit,'number')}</td><td><button class="btn alt sm" data-act="delrow" data-l="guards" data-i="${i}" aria-label="Remove guardrail">Remove</button></td></tr>`).join('')}
</tbody></table></div><button class="btn alt sm" data-act="addrow" data-l="guards" style="margin-top:10px">Add guardrail</button></div>
<div class="card"><h3>Pilot design</h3><div class="grid">
${sel('design','Comparison',u.design,[['control','Control group keeps the old process'],['prepost','Before and after (no control)']])}
${inp('reqs','Requisitions in pilot',u.reqs,'number')}${inp('users','Pilot users',u.users,'number')}${inp('weeks','Pilot length (weeks)',u.weeks,'number')}${inp('start','Start date',u.start,'date')}
${inp('rules.minWeeks','Weeks of results before a decision',rulesOf(u).minWeeks,'number','min="3" max="52"')}${inp('rules.adopt','Active users needed to go live (%)',rulesOf(u).adopt,'number','min="0" max="100"')}
</div><p class="note" style="margin:10px 0 0">The comparison and these two rules lock with the target when the first pilot result is logged. <button class="link" data-act="view" data-v="method">Why these defaults</button></p></div>
<div class="card"><h3>Compliance <span class="note">where are the pilot jobs?</span></h3>${JN_GROUPS.map(([g,ks])=>`<fieldset class="jgrp"><legend>${esc(g)}</legend>${ks.map(k=>`<label for="${id('juris.'+k)}" class="jchk"><input type="checkbox" id="${id('juris.'+k)}" data-k="juris.${k}" ${u.juris[k]?'checked':''}>${esc(JN[k])}</label>`).join('')}</fieldset>`).join('')}
<fieldset class="jgrp"><legend>Your own locations</legend><div class="jown">${(u.jx||[]).map((x,i)=>`<div class="jrow"><input id="${id(`jx.${i}.n`)}" data-k="jx.${i}.n" value="${esc(x.n)}" maxlength="60" placeholder="e.g. Ohio, Brazil, Singapore" aria-label="Location ${i+1}"><input id="${id(`jx.${i}.note`)}" data-k="jx.${i}.note" value="${esc(x.note)}" maxlength="300" placeholder="What applies, from your legal team (optional)" aria-label="What applies in location ${i+1}"><button class="btn alt sm" data-act="delrow" data-l="jx" data-i="${i}" aria-label="Remove location ${i+1}">Remove</button></div>`).join('')}</div><button class="btn ghost sm" data-act="addrow" data-l="jx">+ Add a location</button></fieldset>
<div data-c="law" style="margin-top:12px"></div><p class="note">Each summary links to its primary source and was last checked on ${esc(dstr(Date.parse(LAW_CHECKED+'T12:00:00')))}. Laws change: not legal advice, so confirm with your legal team.</p></div>
${gateCard(u,'r')}`,
o:u=>`
<div class="card"><h3>Weekly pilot log</h3><div data-c="opsum"></div>
<svg id="chart" role="img" aria-label="Pilot versus ${u.design==='control'?'control':'baseline'} by week" style="margin-top:14px"></svg>
<div class="legend"><span><i style="background:var(--mag)"></i>Pilot</span>${u.design==='control'?'<span><i style="background:var(--brown)"></i>Control</span>':''}<span><i style="background:var(--soft)"></i>Baseline</span><span><i style="background:var(--good)"></i>Target</span></div>
<div class="scroll" style="margin-top:12px"><table class="stack"><thead><tr><th>Week</th><th>Active users %</th><th>Pilot ${esc(u.kpi.u)}</th>${u.design==='control'?`<th>Control ${esc(u.kpi.u)}</th>`:''}<th>Overrides</th><th>Note</th><th></th></tr></thead><tbody>
${u.log.map((w,i)=>`<tr><td>${i+1}</td><td>${cell(`log.${i}.act`,w.act,'number')}</td><td>${cell(`log.${i}.pilot`,w.pilot,'number')}</td>${u.design==='control'?`<td>${cell(`log.${i}.ctrl`,w.ctrl,'number')}</td>`:''}<td>${cell(`log.${i}.ovr`,w.ovr,'number')}</td><td>${cell(`log.${i}.note`,w.note)}</td><td><button class="btn alt sm" data-act="delrow" data-l="log" data-i="${i}" aria-label="Remove week">Remove</button></td></tr>`).join('')}
</tbody></table></div><button class="btn sm" data-act="addrow" data-l="log" style="margin-top:10px">Add week</button>
<p class="note">Overrides: times a user rejected the AI output.</p></div>
${gateCard(u,'o','<div data-c="autoO"></div>')}`,
v:u=>`
<div data-c="decision"></div>
<div class="card"><h3>Primary KPI result</h3><div data-c="results"></div></div>
<div class="card"><h3>Guardrail results</h3><div class="scroll"><table class="stack"><thead><tr><th>Metric</th><th>Baseline</th><th>Worst acceptable</th><th>Pilot result</th></tr></thead><tbody>
${u.guards.map((g,i)=>`<tr><td>${esc(g.n)} (${esc(g.u)})</td><td>${esc(fmt(num(g.base)))}</td><td>${esc(fmt(num(g.limit)))}</td><td>${cell(`guards.${i}.res`,g.res,'number')}</td></tr>`).join('')}
</tbody></table></div><div data-c="guardres" style="margin-top:10px"></div></div>
<div class="card"><h3>Fairness <span class="note">candidates seen vs advanced, by group</span></h3>
<div class="scroll"><table class="stack"><thead><tr><th>Group</th><th>Candidates</th><th>Advanced</th><th></th></tr></thead><tbody>
${u.fair.map((f,i)=>`<tr><td>${cell(`fair.${i}.g`,f.g)}</td><td>${cell(`fair.${i}.apps`,f.apps,'number')}</td><td>${cell(`fair.${i}.sel`,f.sel,'number')}</td><td><button class="btn alt sm" data-act="delrow" data-l="fair" data-i="${i}" aria-label="Remove group">Remove</button></td></tr>`).join('')}
</tbody></table></div><button class="btn alt sm" data-act="addrow" data-l="fair" style="margin:10px 0">Add group</button>
<div data-c="fairres"></div><p class="note">Under 0.8 = investigate. A screen, not a legal finding.</p></div>
<div class="card" id="valuemodel"><h3>Value model <span class="note">estimate for this use case and business unit</span></h3><p class="note" style="margin:0 0 10px">${u.roiOk?`Inputs confirmed for this business unit. Review them when scope, volumes or prices change.`:`Fields marked <span class="dflt">default</span> still hold a placeholder. Replace them with your own numbers, or confirm them if they already fit.`}</p><div class="grid">
${roiInp(u,'users','Users at full scale')}${roiInp(u,'h','Hours saved per user a week')}${roiInp(u,'rate','Loaded cost per hour ($)')}
${roiInp(u,'hires','Hires a year in scope')}${roiInp(u,'dd','Days saved per hire')}${roiInp(u,'vac','Cost of an open role per day ($)')}
${inp('roi.other','Other hard savings a year ($)',u.roi.other,'number','placeholder="agency fees, job ads"')}${roiInp(u,'lic','Annual license ($)')}${roiInp(u,'impl','One-time implementation ($)')}${roiInp(u,'ihrs','Internal project hours')}
</div>${canEdit()&&!u.sample?`<button class="btn ghost sm" data-act="roiok" style="margin:4px 0 8px">${u.roiOk?'Confirm again after review':'Confirm these inputs for this business unit'}</button>`:''}<div data-c="roiout"></div></div>
${gateCard(u,'v','<div data-c="autoV"></div>')}`,
e:u=>`
<div class="card"><h3>Run-state service</h3><div class="grid">
${inp('prodOwner','Product owner',u.prodOwner)}${inp('golive','Production go-live',u.golive,'date')}
${sel('cadence','KPI and fairness monitoring',u.cadence,[['Weekly','Weekly'],['Every two weeks','Every two weeks'],['Monthly','Monthly']])}
${inp('audit','Next bias audit',u.audit,'date')}${inp('support','Support path',u.support,'text','placeholder="e.g. HR service desk queue"')}
</div></div>
${gateCard(u,'e')}`,
s:u=>`
<div class="card"><h3>Expansion waves</h3><div class="scroll"><table class="stack"><thead><tr><th>Wave</th><th>Scope</th><th>Start</th><th>Status</th><th></th></tr></thead><tbody>
${u.waves.map((w,i)=>`<tr><td>${cell(`waves.${i}.n`,w.n)}</td><td>${cell(`waves.${i}.scope`,w.scope)}</td><td>${cell(`waves.${i}.start`,w.start,'date')}</td><td><select id="${id(`waves.${i}.status`)}" data-k="waves.${i}.status" aria-label="Status">${['Planned','In progress','Live','Paused'].map(s=>`<option ${w.status===s?'selected':''}>${s}</option>`).join('')}</select></td><td><button class="btn alt sm" data-act="delrow" data-l="waves" data-i="${i}" aria-label="Remove wave">Remove</button></td></tr>`).join('')}
</tbody></table></div><button class="btn alt sm" data-act="addrow" data-l="waves" style="margin-top:10px">Add wave</button></div>
<div class="card"><h3>Quarterly value reviews</h3><div class="scroll"><table class="stack"><thead><tr><th>Quarter</th><th>KPI value</th><th>Net value ($)</th><th>Keep or retire</th><th></th></tr></thead><tbody>
${u.reviews.map((w,i)=>`<tr><td>${cell(`reviews.${i}.q`,w.q)}</td><td>${cell(`reviews.${i}.kpi`,w.kpi,'number')}</td><td>${cell(`reviews.${i}.net`,w.net,'number')}</td><td><select id="${id(`reviews.${i}.call`)}" data-k="reviews.${i}.call" aria-label="Keep or retire">${['Keep','Fix','Retire'].map(s=>`<option ${w.call===s?'selected':''}>${s}</option>`).join('')}</select></td><td><button class="btn alt sm" data-act="delrow" data-l="reviews" data-i="${i}" aria-label="Remove review">Remove</button></td></tr>`).join('')}
</tbody></table></div><button class="btn alt sm" data-act="addrow" data-l="reviews" style="margin-top:10px">Add review</button>
</div>
<div class="row" style="margin:22px 0"><button class="btn acc" data-act="view" data-v="start">Start the next use case →</button></div>
${gateCard(u,'s')}`
};
const ROWS={guards:()=>({n:'',u:'',dir:'up',base:'',limit:'',res:''}),log:()=>({act:'',pilot:'',ctrl:'',ovr:'',note:''}),fair:()=>({g:'',apps:'',sel:''}),waves:()=>({n:'',scope:'',start:'',status:'Planned'}),reviews:()=>({q:'',kpi:'',net:'',call:'Keep'}),jx:()=>({n:'',note:''})};

function md(u){
  const r=calc(u),k=u.kpi,t=tplOf(u);
  const L=[`# ${u.name}`,'',`Platform: ${PLAT[u.plat]} · Feature: ${t.f[u.plat]||t.f.other} · Sponsor: ${u.sponsor||'–'} · Metric owner: ${u.owner||'–'}`,'',`## Recommendation: ${r.dec[0]}`,...r.why.map(w=>'- '+w),'',`## Value hypothesis`,`If we use ${t.f[u.plat]||t.f.other} for ${u.pop||'the pilot population'}, ${k.n.toLowerCase()} will move from ${fmt(num(k.base))} to ${fmt(num(k.target))} ${k.u} within ${u.weeks||8} weeks.`,'',
  `## Result`,`| Measure | Value |`,`| --- | --- |`,`| Baseline | ${fmt(num(k.base))} ${k.u} |`,...(u.design==='control'?[`| Control (last 4 weeks) | ${fmt(r.ctrl)} ${k.u} |`]:[]),`| Pilot (last 4 weeks) | ${fmt(r.pilot)} ${k.u} |`,`| Change vs ${r.refName} | ${pct(r.impRef)} (pass mark ${fmt(num(k.thr),0)}%) |`,`| Weeks logged | ${r.weeks} |`,`| Active users, last 2 weeks | ${r.adopt==null?'–':fmt(r.adopt,0)+'%'} |`,'',
  `## Guardrails`,...u.guards.map((g,i)=>`- ${g.n}: baseline ${fmt(num(g.base))}, limit ${fmt(num(g.limit))}, pilot ${fmt(num(g.res))} — ${r.guards[i]==null?'no result':r.guards[i]?'pass':'breached'}`),'',
  `## Fairness (four-fifths screen)`,...u.fair.map((f,i)=>`- ${f.g}: ${r.fair[i]?fmt(r.fair[i].rate*100,1)+'% advanced, impact ratio '+fmt(r.fair[i].ir,2):'not entered'}`),'',
  `## Value, year one`,`- Recruiter time: ${usd(r.vTime)}`,`- Faster hiring: ${usd(r.vSpeed)}`,`- Hard savings: ${usd(r.vOther)}`,`- Total cost: ${usd(r.cost)}`,`- Basis: ${estInfo(u).l}`,`- Net value: ${usd(r.net)} · ROI ${r.roi==null?'–':fmt(r.roi*100,0)+'%'} · Payback ${r.payback==null?'–':fmt(r.payback,1)+' months'}`,'',
  `## Baseline`,u.bl?.locked?`- Locked at ${fmt(u.bl.locked.v)} ${k.u} (version ${u.bl.locked.ver}, ${u.bl.locked.at})${u.bl.locked.n?`, n = ${u.bl.locked.n}`:''}${u.bl.locked.src?`, source: ${u.bl.locked.src}`:''}`:'- Not locked yet','',
  `## Breakdown`,...[1,2].map(w=>`- Wave ${w}: `+((u.bd?.items||[]).filter(i=>+i[4]===w&&String(i[1]).trim()).map(i=>`${LENS[i[0]].n}: ${i[1]}`).join('; ')||'none')),'',
  `## Measures agreed before results`,u.kpiLock?`- Locked when the pilot started (${dstr(u.kpiLock.at)}): target ${fmt(num(u.kpiLock.target))} ${k.u}, pass mark ${fmt(num(u.kpiLock.thr),0)}%, at least ${rulesOf(u).minWeeks} weeks and ${rulesOf(u).adopt}% active users`:'- Not locked yet',...(u.kpiLog||[]).filter(x=>x.kind!=='lock').map(x=>`- ${dstr(x.at)}: ${x.kind==='unlock'?'unlocked, reason: '+x.reason:'locked again'+(x.diff?' ('+x.diff+')':'')}`),`- Confidence: ${confText(r.conf)}`,'',
  `## Compliance locations`,`- ${[...Object.keys(JN).filter(j=>u.juris?.[j]).map(j=>JN[j]),...(u.jx||[]).map(x=>String(x.n||'').trim()).filter(Boolean)].join(', ')||'None selected'}`,'',
  `## Stage gates`,...ST.map(s=>`- ${s.n}: ${r.prog[s.k][0]} of ${r.prog[s.k][1]} checks`),'',`Generated with PROVES - Your AI Playbook for Recruitment${u.sample?' (worked example, sample numbers)':''}.`];
  return L.join('\n');
}
/* ---------- views ---------- */
function startView(){
  return `<div class="labhead"><div><h1>Start from a template</h1><p class="goal">Or pick an idea with a published result in the <button class="link" data-act="view" data-v="lab">Idea Lab</button>.</p></div></div>
<div class="card"><div class="row"><label for="newplat" style="min-width:260px">Platform<select id="newplat">${Object.entries(PLAT).map(([k,n])=>`<option value="${k}" ${k===myPlat()?'selected':''}>${esc(n)}</option>`).join('')}</select></label><button class="btn ghost" data-act="example">See a worked example</button></div></div>
<div class="ideas">${T.map(t=>`<div class="idea"><span class="chip" style="align-self:flex-start">${t.kpi[2]==='down'?'Lower is better':'Higher is better'}</span><h3>${esc(t.n)}</h3><p>${esc(t.kpi[0])}</p><p class="note">${esc(featureOn(t.id,myPlat()||'other'))}</p><button class="btn sm" data-act="new" data-t="${t.id}">Start this one</button></div>`).join('')}</div>`;
}
function portfolio(){
  if(!ucs.length)return `<h2 class="sr">Portfolio</h2><p class="goal">No use cases yet.</p>`;
  const rows=ucs.map(u=>{const r=calc(u);const st=ST.find(s=>r.prog[s.k][0]<r.prog[s.k][1])||ST[5];return {u,r,st}});
  const tot=rows.reduce((a,x)=>a+(x.r.dec[0]==='Go to production'||x.st.k==='e'||x.st.k==='s'?x.r.net:0),0);
  const out=rows.map(x=>({Use_case:x.u.name,Platform:PLAT[x.u.plat],Stage:x.st.n,Priority:x.r.score,KPI_change:pct(x.r.impRef),Net_value:usd(x.r.net),Value_basis:estInfo(x.u).l,Recommendation:x.r.dec[0]}));
  window.__rows=out;
  return `<h2 class="sr">Portfolio</h2>
<div class="card"><div class="kpis"><div><span>Use cases</span><b>${ucs.length}</b></div><div><span>Ready for or in production</span><b>${rows.filter(x=>x.r.dec[0]==='Go to production').length}</b></div><div><span>Projected net value, year one <span class="note">use cases ready for production</span></span><b>${usd(tot)}</b></div></div>${rows.some(x=>estState(x.u)==='default'||estState(x.u)==='stale')?`<p class="note" style="margin:10px 0 0">Some net values below use default or out-of-date assumptions. Open each label to update it.</p>`:''}</div>
<div class="card scroll"><table class="stack" id="ptable"><thead><tr><th>Use case</th><th>Platform</th><th>Current stage</th><th>Priority</th><th>KPI change</th><th>Net value</th><th>Recommendation</th></tr></thead><tbody>${rows.map(x=>`<tr><td><a href="#" data-act="open" data-id="${esc(x.u.id)}">${esc(x.u.name)}</a></td><td>${esc(PLAT[x.u.plat])}</td><td>${esc(x.st.n)}</td><td>${x.r.score}</td><td>${pct(x.r.impRef)}</td><td>${usd(x.r.net)}${estTip(x.u,{small:true})}</td><td><span class="pill ${x.r.dec[1]}">${esc(x.r.dec[0])}</span></td></tr>`).join('')}</tbody></table></div>`;
}
function scorecard(u){
  return `<h2>Scorecard</h2>${u.sample?'<p class="sample">Worked example with sample numbers</p>':''}<div data-c="decision"></div><div class="card"><div class="row" style="margin-bottom:12px"><button class="btn" data-act="copymd">Copy as Markdown</button><button class="btn ghost" data-act="dl">Download .md file</button><span class="note" id="cpmsg"></span></div><div data-c="md"></div></div>${mode==='cloud'?`<div class="card" id="histcard"><h3>Change history <span class="note">who changed which number, and when</span></h3><p class="note" style="margin:0 0 10px">Recorded by the server for signed-in teams. Edits by the same person within five minutes are grouped.</p><div id="histbody"><button class="btn ghost sm" data-act="loadhist">Show the change history</button></div></div>`:''}`;
}
function histHtml(list){
  if(!list.length)return '<p class="note">No saved changes yet.</p>';
  return `<ul class="hist">${list.map(e=>`<li><div class="histh"><b>${esc(new Date(e.at).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}</b> · ${esc(e.by||'')}</div><ul>${e.changes.slice(0,12).map(c=>`<li>${esc(c.f)}: ${c.from==='–'?'':`<span class="from">${esc(c.from)}</span> → `}<span class="to">${esc(c.to)}</span></li>`).join('')}${e.changes.length>12?`<li class="note">and ${e.changes.length-12} more</li>`:''}</ul></li>`).join('')}</ul>`;
}
async function teamView(m){
  if(mode!=='cloud'){m.innerHTML=`<h2>Team</h2><p class="goal">Teams need an account. You are working in this browser only.</p>${CFG?'<button class="btn mag" data-act="signin">Sign in</button>':''}`;return}
  const create=`<div class="card"><h3>${org?'Create another organization':'Create your organization'}</h3><div class="row"><label for="neworg" style="flex:1;min-width:220px">Organization name<input id="neworg" placeholder="e.g. Acme Talent Acquisition"></label><button class="btn" data-act="createorg" style="align-self:flex-end">Create</button></div><p class="note">Have an invite link? Just open it.</p></div>`;
  if(!org){m.innerHTML=`<h2>Welcome</h2>${create}`;return}
  m.innerHTML='<p>Loading team…</p>';
  try{
    const o=await api('GET',`/orgs/${org}`);if(view!=='team')return;
    const admin=o.role==='admin';
    m.innerHTML=`<h2>${esc(o.name)}</h2><p class="goal">You are ${o.role==='admin'?'an':'a'} <mark>${esc(o.role)}</mark></p>
${admin?`<div class="card"><h3>Invite</h3><div class="grid"><label for="invemail">Email <span class="note">optional</span><input id="invemail" type="email"></label><label for="invrole">Role<select id="invrole"><option value="editor">Editor</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label></div><button class="btn" data-act="invite" style="margin-top:12px">Create invite link</button><div id="invout" style="margin-top:12px"></div></div>
<div class="card scroll"><h3>Members</h3><table class="stack"><thead><tr><th>Email</th><th>Role</th><th></th></tr></thead><tbody>${o.members.map(x=>`<tr><td>${esc(x.email||x.sub)}</td><td>${esc(x.role)}</td><td>${x.sub===me.sub?'You':`<button class="btn alt sm" data-act="rmmember" data-sub="${esc(x.sub)}">Remove</button>`}</td></tr>`).join('')}</tbody></table></div>`:''}
${create}`;
  }catch(e){m.innerHTML=`<p>${esc(e.message)}</p>`}
}
async function usageView(m){
  if(mode!=='cloud'||!org){m.innerHTML='<h2>Usage</h2><p class="goal">Sign in to see usage.</p>';return}
  m.innerHTML='<p>Loading usage…</p>';
  try{
    const d=await api('GET',`/orgs/${org}/usage`);if(view!=='usage')return;
    let adminHtml='';
    if(me.admin){try{const p=await api('GET','/platform/usage');adminHtml=`<div class="card scroll"><h3>Platform usage, ${esc(p.month)} (admins only)</h3><table class="stack"><thead><tr><th>Organization</th><th>API requests</th><th>DB capacity units</th><th>Active users</th></tr></thead><tbody>${p.orgs.map(o=>`<tr><td>${esc(o.orgId)}</td><td>${fmt(o.requests,0)}</td><td>${fmt(o.capacity,1)}</td><td>${fmt(o.users,0)}</td></tr>`).join('')}</tbody></table></div>`}catch(e){}}
    m.innerHTML=`<h2>Usage and cost</h2>
<div class="card"><h3>Usage by month</h3><div class="ubars">${(()=>{const mx=Math.max(1,...d.usage.map(u=>u.requests));return d.usage.slice().reverse().map(u=>`<div><i style="height:${Math.max(4,u.requests/mx*100)}%"></i><span>${esc(u.month.slice(5))}</span></div>`).join('')})()}</div></div><div class="card scroll"><h3>Detail</h3><table class="stack"><thead><tr><th>Month</th><th>API requests</th><th>DB capacity units</th><th>Active users</th></tr></thead><tbody>${d.usage.map(u=>`<tr><td>${esc(u.month)}</td><td>${fmt(u.requests,0)}</td><td>${fmt(u.capacity,1)}</td><td>${fmt(u.users,0)}</td></tr>`).join('')||'<tr><td colspan="4">No usage yet.</td></tr>'}</tbody></table></div>
<div class="card"><h3>Cost-share statements</h3>${d.statements.length?d.statements.map(s=>`<p style="margin-bottom:4px"><b>${esc(s.month)}: ${usd2(s.total)}</b> of a ${usd2(s.platformTotal)} platform bill</p><div class="scroll"><table class="stack"><thead><tr><th>AWS service</th><th>Split by</th><th>Your share</th><th>Amount</th></tr></thead><tbody>${(s.lines||[]).map(l=>`<tr><td>${esc(l.service)}</td><td>${esc(l.driver)}</td><td>${fmt(l.share*100,1)}%</td><td>${usd2(l.amount)}</td></tr>`).join('')}</tbody></table></div>`).join(''):'<p style="margin:0">No statements yet. The first one appears on the 3rd of next month.</p>'}
<details class="note"><summary>How the split works</summary>API Gateway, Lambda and logs by requests · DynamoDB by capacity units · Cognito, CloudFront and S3 by active users. Free-tier savings flow through.</details></div>${adminHtml}`;
  }catch(e){m.innerHTML=`<p>${esc(e.message)}</p>`}
}
const usd2=v=>v==null?'–':'$'+(+v).toFixed(2);
async function feedbackView(m){
  const ctxt=ST.find(s=>s.k===lastStage)?.n||'';
  const form=`<div class="card"><h3>Send feedback</h3><div class="grid"><label for="fbkind">Type<select id="fbkind"><option value="idea">Idea or suggestion</option><option value="bug">Something is broken</option><option value="question">Question</option><option value="praise">What works well</option></select></label><label for="fbctx">About<input id="fbctx" value="${esc(ctxt)}"></label></div><label for="fbtext" style="margin-top:12px">Your feedback<textarea id="fbtext" placeholder="What happened, or what would help?"></textarea></label><button class="btn mag" data-act="sendfb" style="margin-top:12px">Send</button></div>`;
  if(mode!=='cloud'){m.innerHTML=`<h2>Feedback</h2><p class="goal">Sign in to send feedback and vote.</p>${CFG?'<button class="btn mag" data-act="signin">Sign in</button>':''}${CFG?.repoUrl?`<p>Or open an issue on <a href="${esc(CFG.repoUrl)}/issues">the project’s issue tracker</a>.</p>`:''}`;return}
  m.innerHTML=`<h2>Feedback</h2>${form}<div id="fblist"><p>Loading…</p></div>`;
  try{
    const list=await api('GET','/feedback');if(view!=='feedback')return;
    $('#fblist').innerHTML=list.length?list.map(f=>`<div class="card"><div class="row"><span class="pill mid">${esc(f.kind)}</span><span class="pill ${f.status==='done'?'ok':f.status==='declined'?'no':'mid'}">${esc(f.status)}</span>${f.public?'':'<span class="note">Private</span>'}<span class="note" style="margin-left:auto">${esc(f.created.slice(0,10))}${f.context?' · '+esc(f.context):''}${f.email?' · '+esc(f.email):''}</span></div><p>${esc(f.text)}</p>${f.response?`<p class="ev">Maintainer: ${esc(f.response)}</p>`:''}<div class="row"><button class="btn alt sm" data-act="vote" data-id="${esc(f.id)}">Vote · ${f.votes}</button></div>${me.admin?`<div class="grid" style="margin-top:12px"><label for="st-${esc(f.id)}">Status<select id="st-${esc(f.id)}">${['new','planned','in-progress','done','declined'].map(s=>`<option ${f.status===s?'selected':''}>${s}</option>`).join('')}</select></label><label for="rs-${esc(f.id)}">Response<input id="rs-${esc(f.id)}" value="${esc(f.response)}"></label><label for="pb-${esc(f.id)}" style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="pb-${esc(f.id)}" ${f.public?'checked':''}>Show on public roadmap</label></div><button class="btn sm" data-act="triage" data-id="${esc(f.id)}" style="margin-top:8px">Save</button>`:''}</div>`).join(''):'<p>No feedback yet. Be the first.</p>';
  }catch(e){$('#fblist').innerHTML=`<p>${esc(e.message)}</p>`}
}
function drawChart(){
  const svg=$('#chart');const u=U();if(!svg||!u)return;
  const W=svg.clientWidth||600,H=260,pl=44,pr=14,pt=14,pb=30;
  const L=u.log;const vals=[];L.forEach(w=>{[w.pilot,u.design==='control'?w.ctrl:null].forEach(v=>{if(num(v)!=null)vals.push(+v)})});
  [u.kpi.base,u.kpi.target].forEach(v=>{if(num(v)!=null)vals.push(+v)});
  if(!L.length||!vals.length){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--soft)" font-size="14">Add your first week of results to see the trend.</text>`;return}
  const mx=Math.max(...vals)*1.08,mn=Math.min(0,...vals);
  const X=i=>pl+(L.length===1?(W-pl-pr)/2:i*(W-pl-pr)/(L.length-1)),Y=v=>pt+(1-(v-mn)/(mx-mn||1))*(H-pt-pb);
  const path=k=>{let d='',on=false;L.forEach((w,i)=>{const v=num(w[k]);if(v==null){on=false;return}d+=(on?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1);on=true});return d};
  const ticks=[0,.25,.5,.75,1].map(f=>mn+f*(mx-mn));
  let s=ticks.map(t=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${pl-6}" y="${Y(t)+4}" text-anchor="end" font-size="12" fill="var(--soft)">${fmt(t,0)}</text>`).join('');
  s+=L.map((_,i)=>`<text x="${X(i)}" y="${H-8}" text-anchor="middle" font-size="12" fill="var(--soft)">W${i+1}</text>`).join('');
  if(num(u.kpi.base)!=null)s+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(+u.kpi.base)}" y2="${Y(+u.kpi.base)}" stroke="var(--soft)" stroke-dasharray="5 4"/>`;
  if(num(u.kpi.target)!=null)s+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(+u.kpi.target)}" y2="${Y(+u.kpi.target)}" stroke="var(--good)" stroke-dasharray="5 4"/>`;
  if(u.design==='control')s+=`<path d="${path('ctrl')}" fill="none" stroke="var(--brown)" stroke-width="2.5"/>`;
  s+=`<path d="${path('pilot')}" fill="none" stroke="var(--mag)" stroke-width="3.5"/>`;
  s+=L.map((w,i)=>num(w.pilot)==null?'':`<circle cx="${X(i)}" cy="${Y(+w.pilot)}" r="4.5" fill="var(--mag)"/>`).join('');
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;
}
const chartRO=new ResizeObserver(()=>drawChart());chartRO.observe($('#main'));
/* ---------- platform, Idea Lab, Breakdown, Baseline ---------- */
const STAGE_VIEWS=['p','r','o','v','e','s'];
const WS_VIEWS=STAGE_VIEWS.concat(['bd','bl','scorecard']);
const VNAME={bd:'Breakdown',bl:'Baseline',scorecard:'Scorecard'};
const PSHORT={avature:'Avature',workday:'Workday',sap:'SAP SuccessFactors',phenom:'Phenom',eightfold:'Eightfold AI',ashby:'Ashby',workable:'Workable',juicebox:'Juicebox',deel:'Deel',other:'Other'};
let lab={lens:[],step:''};
const myPlat=()=>LS.get('proves:plat')||'';
const featureOn=(tplId,plat)=>{const t=T.find(x=>x.id===tplId)||T[0];return t.f[plat]||t.f.other};
const blank=()=>({src:'ats',report:'',from:'',to:'',vals:'',med:'',p25:'',p75:'',n:'',missing:'',dup:'',outl:'',holiday:0,comps:[{n:'',count:'',med:''}],pick:-1,locked:null,versions:[]});
const bdFrom=id=>{const b=BD[id]||BD.sched;return {steps:b.steps.map(s=>[...s]),share:{...b.share},items:b.items.map(i=>[...i])}};
function ensure(u){u.bd=u.bd||bdFrom(u.tpl);u.bl=u.bl||blank();u.juris=u.juris||{};u.jx=Array.isArray(u.jx)?u.jx:[];if(!u.kpiLock&&pilotStarted(u)){u.kpiLock={at:u.sample?Date.parse('2026-08-03'):Date.now(),...lockSnapshot(u)};u.kpiLog=u.kpiLog||[{kind:'lock',at:u.kpiLock.at}]}return u}
function totals(r){return ST.reduce((a,s)=>[a[0]+r.prog[s.k][0],a[1]+r.prog[s.k][1]],[0,0])}
function nextStep(u,r){
  if(!u.pop)return{k:'p',text:'Name the pilot population'};
  for(const s of ST){
    if(s.k==='r'&&!u.bl?.locked)return{k:'bl',text:'Build and lock the baseline'};
    const auto=s.k==='o'?r.autoO:s.k==='v'?r.autoV:[];
    const a=auto.find(x=>!x[0]);
    if(a)return{k:s.k,text:a[1].replace(/\s*\(.*\)$/,'')};
    const g=GATES[s.k],c=u.gates[s.k]||[],i=g.findIndex((_,j)=>!c[j]);
    if(i>-1)return{k:s.k,text:g[i]};
  }
  return{k:'s',text:'Run the next quarterly value review'};
}
const vname=k=>VNAME[k]||ST.find(s=>s.k===k)?.n||'';
function miniRing(p,col){const C=2*Math.PI*17;return `<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="17" fill="none" style="stroke:var(--card2)" stroke-width="6"/><circle cx="22" cy="22" r="17" fill="none" style="stroke:${col}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(C*p/100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 22 22)"/></svg>`}
function dial(u,r){
  const C=2*Math.PI*200,L=C/6-12;let segs='',fill='',labs='';
  ST.forEach((s,i)=>{const [d,t]=r.prog[s.k],rot=-88+i*60,a=(-60+i*60)*Math.PI/180,done=t&&d===t;
    segs+=`<circle class="seg" data-act="stage" data-s="${s.k}" cx="260" cy="260" r="200" fill="none" style="stroke:var(--card2)" stroke-width="${view===s.k?42:34}" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}" transform="rotate(${rot} 260 260)"><title>${s.n}: ${d} of ${t}</title></circle>`;
    if(d)fill+=`<circle cx="260" cy="260" r="200" fill="none" pointer-events="none" style="stroke:${done?'var(--pass)':'var(--act)'}" stroke-width="${view===s.k?42:34}" stroke-dasharray="${(L*d/t).toFixed(1)} ${C.toFixed(1)}" transform="rotate(${rot} 260 260)"/>`;
    labs+=`<text x="${(260+250*Math.cos(a)).toFixed(0)}" y="${(268+250*Math.sin(a)).toFixed(0)}" text-anchor="middle" font-family="Unbounded,sans-serif" font-weight="800" font-size="22" style="fill:${done?'var(--pass)':d?'var(--act)':'var(--soft)'}">${s.n[0]}</text>`});
  const k=u.kpi,big=`${fmt(num(k.base))} → ${r.pilot==null?'?':fmt(r.pilot)}`,fs=Math.min(54,Math.round(250/(big.length*.62)));
  const kn=k.n.length>30?k.n.slice(0,28)+'…':k.n;
  return `<svg class="dial" viewBox="-30 -30 580 580" role="img" aria-label="Six PROVES stages around the outcome: ${esc(k.n)} ${esc(big)} ${esc(k.u)}">${segs}${fill}<circle cx="260" cy="260" r="150" style="fill:var(--card)"/>${labs}<text x="260" y="196" text-anchor="middle" font-size="15" style="fill:var(--soft)">${esc(kn)}, ${esc(k.u)}</text><text x="260" y="${258+fs/3}" text-anchor="middle" font-family="Unbounded,sans-serif" font-weight="800" font-size="${fs}" style="fill:var(--ink)">${esc(big)}</text><text x="260" y="320" text-anchor="middle" font-family="Unbounded,sans-serif" font-weight="700" font-size="30" style="fill:var(--pass)">${pct(r.impRef)}</text><text x="260" y="350" text-anchor="middle" font-size="14" style="fill:var(--soft)">vs ${esc(r.refName)}</text></svg>`;
}
function keyChips(r){
  return `<div class="key" aria-label="PROVES stages">${ST.map(s=>{const [d,t]=r.prog[s.k],cl=view===s.k?'on':t&&d===t?'done':d?'part':'todo';return `<button class="${cl}" data-act="stage" data-s="${s.k}"><span class="L">${s.n[0]}</span><span class="nm">${s.n}</span><small>${d}/${t}</small></button>`}).join('')}</div>`;
}
C.hero=(u,r)=>{
  const [d,t]=totals(r),nx=nextStep(u,r);
  return `<div class="ws"><div><h1>${esc(u.name)}</h1><div class="chips"><span class="chip">${esc(PSHORT[u.plat])}</span><span class="chip">${esc(tplOf(u).n)}</span>${u.bl?.locked?`<span class="chip">Baseline v${u.bl.locked.ver} locked</span>`:''}${u.sample?'<span class="chip warm">Sample data</span>':''}</div>${dial(u,r)}${keyChips(r)}</div>
<div class="side"><div class="tile dec ${r.dec[1]==='ok'?'':r.dec[1]}"><span>Decision</span><b>${esc(r.dec[0])}</b></div>
<div class="tile"><span>Net value, year one</span><b>${usd(r.net)}</b><small>${r.roi==null?'':fmt(r.roi*100,0)+'% ROI'}${r.payback==null?'':' · '+fmt(r.payback,1)+' month payback'}</small>${estTip(u,{small:true})}</div>
<div class="tile"><span>Progress</span><b>${d}<small style="display:inline;font-size:18px"> / ${t}</small></b><small>gate checks complete</small></div>
<div class="tile next"><span>Next step · ${esc(vname(nx.k))}</span><p>${esc(nx.text)}</p>${view===nx.k?'':`<button class="btn sm" data-act="ws" data-v="${nx.k}">Open ${esc(vname(nx.k))}</button>`}</div></div></div>
<div class="subnav"><button class="${view==='bd'?'on':''}" data-act="ws" data-v="bd">Breakdown</button><button class="${view==='bl'?'on':''}" data-act="ws" data-v="bl">Baseline</button><button class="${view==='scorecard'?'on':''}" data-act="ws" data-v="scorecard">Scorecard</button></div>`;
};

/* Breakdown */
function lane(u,L){
  const its=u.bd.items.map((it,i)=>[it,i]).filter(([it])=>it[0]===L);
  return `<div class="lane ${L}"><h3>${LENS[L].n}<small>${LENS[L].d}</small></h3>${its.map(([it,i])=>`<div class="item"><textarea id="${id(`bd.items.${i}.1`)}" data-k="bd.items.${i}.1" aria-label="${LENS[L].n} idea">${esc(it[1])}</textarea><div class="row"><label for="${id(`bd.items.${i}.2`)}">Fixes step<input id="${id(`bd.items.${i}.2`)}" data-k="bd.items.${i}.2" value="${esc(it[2])}" style="width:64px"></label><label for="${id(`bd.items.${i}.3`)}">Effort<select id="${id(`bd.items.${i}.3`)}" data-k="bd.items.${i}.3">${['S','M','L'].map(x=>`<option ${it[3]===x?'selected':''}>${x}</option>`).join('')}</select></label><label for="${id(`bd.items.${i}.4`)}">Wave<select id="${id(`bd.items.${i}.4`)}" data-k="bd.items.${i}.4">${[1,2].map(w=>`<option value="${w}" ${+it[4]===w?'selected':''}>${w}</option>`).join('')}</select></label><button class="link" data-act="delitem" data-i="${i}">Remove</button></div></div>`).join('')}<button class="btn ghost sm" data-act="additem" data-l="${L}">+ Add</button></div>`;
}
function bdPanel(u){
  const b=u.bd;
  return `<div class="stagehead"><b class="L" style="background:var(--int);color:var(--onint)">B</b><div><h2>Break it down</h2><p class="goal">What should a rule, a model and a connection each do?</p></div></div>
<p class="ev">On ${esc(PSHORT[u.plat])}: <b>${esc(featureOn(u.tpl,u.plat))}</b> ${u.plat==='other'?'':`<span class="vnote" title="PROVES’s closest match on this platform, not a vendor statement">closest match · confirm with your vendor</span>`}</p>
<div class="card"><h3>Today's process <span class="note">each step and how long it takes</span></h3><div class="proc" role="list">${b.steps.length?`<div class="ph" aria-hidden="true"><span>Step</span><span>What happens</span><span>How long</span><span></span></div>`:''}${b.steps.map((s,i)=>`<div class="s" role="listitem"><b class="n">${i+1}</b><input id="${id(`bd.steps.${i}.0`)}" data-k="bd.steps.${i}.0" value="${esc(s[0])}" placeholder="e.g. Check calendars" aria-label="Step ${i+1}: what happens"><input id="${id(`bd.steps.${i}.1`)}" data-k="bd.steps.${i}.1" value="${esc(s[1])}" placeholder="e.g. 20 min" aria-label="Step ${i+1}: how long it takes"><button class="link" data-act="delstep" data-i="${i}" aria-label="Remove step ${i+1}"><span class="rmt">Remove</span><span class="rmx" aria-hidden="true">×</span></button></div>`).join('')}</div><button class="btn ghost sm" data-act="addstep" style="margin-top:10px">+ Step</button></div>
<div class="sparks" style="margin:16px 0"><div><i style="background:var(--act)"></i><span><b>Automation:</b> ${LENS.auto.q}</span></div><div><i style="background:var(--pass)"></i><span><b>AI:</b> ${LENS.ai.q}</span></div><div><i style="background:var(--int)"></i><span><b>Integration:</b> ${LENS.int.q}</span></div></div>
<div class="lanes">${['auto','ai','int'].map(L=>lane(u,L)).join('')}</div>
<div class="card"><h3>Share of improvement <span class="note">your team's estimate</span></h3><div class="grid">${['auto','int','ai'].map(L=>`<label for="${id('bd.share.'+L)}">${LENS[L].n}<input type="range" min="0" max="100" step="5" id="${id('bd.share.'+L)}" data-k="bd.share.${L}" value="${b.share[L]}"></label>`).join('')}</div><div data-c="bdbar" style="margin-top:12px"></div></div>
<div class="card"><h3>Recommended play</h3><div data-c="bdwaves"></div><div class="row" style="margin-top:14px"><button class="btn" data-act="ws" data-v="p">Wave 1 becomes your pilot: open Prioritize</button></div></div>`;
}
C.bdbar=u=>{const s=u.bd.share,tot=(s.auto+s.int+s.ai)||1;const seg=(L,bg,fg)=>{const p=Math.round(s[L]/tot*100);return p?`<div style="width:${p}%;background:${bg};color:${fg}">${LENS[L].n} ${p}%</div>`:''};return `<div class="stackbar">${seg('auto','var(--act)','var(--onact)')}${seg('int','var(--int)','var(--onint)')}${seg('ai','var(--pass)','var(--onpass)')}</div>`};
C.bdwaves=u=>{const w=n=>u.bd.items.filter(i=>+i[4]===n&&String(i[1]).trim());const li=a=>a.length?`<ul>${a.map(i=>`<li><span class="tag ${i[0]}">${LENS[i[0]].n}</span> ${esc(i[1])}${i[3]?` <span class="note">· effort ${esc(i[3])}</span>`:''}</li>`).join('')}</ul>`:'<p class="note">Nothing yet.</p>';const lo=w(1).filter(i=>i[0]==='ai').length;return `<div class="waves"><div><b>Wave 1</b> <span class="note">${lo?'includes AI: keep a human fallback':'rules and connections, low risk'}</span>${li(w(1))}</div><div><b>Wave 2</b> <span class="note">after Wave 1 proves out</span>${li(w(2))}</div></div>`};

/* Baseline */
function blCalc(u){
  const b=u.bl||blank(),vals=String(b.vals||'').split(/[\s,;]+/).map(Number).filter(x=>isFinite(x)&&x>=0);
  const q=(a,p)=>{const i=(a.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return a[lo]+(a[hi]-a[lo])*(i-lo)};
  let n,med,p25,p75,hist=null,fromVals=false;
  if(vals.length>=5){const a=[...vals].sort((x,y)=>x-y);n=a.length;med=q(a,.5);p25=q(a,.25);p75=q(a,.75);fromVals=true;
    const mx=a[a.length-1]||1,bins=11,w=mx/bins;hist=Array(bins).fill(0);a.forEach(x=>hist[Math.min(bins-1,Math.floor(x/w))]++);hist={c:hist,mx,mi:Math.min(bins-1,Math.floor(med/w))}}
  else{n=num(b.n);med=num(b.med);p25=num(b.p25);p75=num(b.p75)}
  const f={};
  if(num(b.missing)!=null||num(b.dup)!=null)f.quality=Math.max(0,Math.min(100,Math.round(100-(num(b.missing)||0)*4-(num(b.dup)||0)*8-Math.min(10,num(b.outl)||0))));
  if(n)f.volume=Math.min(100,Math.round(n/200*100));
  const c=b.comps[b.pick];
  if(u.design==='prepost')f.comparability=60;
  else if(c&&num(c.med)!=null&&med)f.comparability=Math.max(0,Math.round(100-Math.abs(num(c.med)-med)/med*300));
  if(b.from&&b.to)f.seasonality=b.holiday?70:95;
  const fv=Object.values(f),score=fv.length?Math.round(fv.reduce((a,x)=>a+x,0)/fv.length):null;
  let best=-1,bd=1e9;b.comps.forEach((x,i)=>{const m=num(x.med),k=num(x.count);if(m==null||!med)return;const dd=Math.abs(m-med)/med;if((k==null||!n||k>=n*.3)&&dd<bd){bd=dd;best=i}});
  return {n,med,p25,p75,hist,fromVals,f,score,ready:score!=null&&score>=75&&fv.length===4,best};
}
function blPanel(u){
  const b=u.bl,k=u.kpi,L=b.locked;
  return `<div class="stagehead"><b class="L" style="background:var(--pass);color:var(--onpass)">B</b><div><h2>Baseline</h2><p class="goal">${esc(k.n)}, ${esc(k.u)}. Lock it before go-live.</p></div></div>
${L?`<div class="locked"><div><b>Locked at ${fmt(L.v)} ${esc(k.u)}</b><div class="note">Version ${L.ver} · ${esc(L.at)}</div></div><button class="btn ghost sm" data-act="unlock" style="margin-left:auto">Start a new version</button></div>`:''}
${u.sample?'<p class="sample">Sample numbers</p>':''}
<div class="bl"><div class="steps" data-c="blsteps"></div><div class="blf">
<div class="card"><h3>Source and window</h3><div class="grid">${sel('bl.src','Data source',b.src,[['ats','ATS report'],['hris','HRIS report'],['sheet','Spreadsheet export'],['manual','Manual count']])}${inp('bl.report','Report and fields',b.report,'text','placeholder="e.g. Stage history: screen passed to interview scheduled"')}${inp('bl.from','From',b.from,'date')}${inp('bl.to','To',b.to,'date')}</div></div>
<div class="card"><h3>Values <span class="note">paste one number per requisition, or type the summary</span></h3>${ta('bl.vals','Values',b.vals,'76, 52, 98, 81, …')}<div class="grid" style="margin-top:12px">${inp('bl.med','Median',b.med,'number')}${inp('bl.p25','25th percentile',b.p25,'number')}${inp('bl.p75','75th percentile',b.p75,'number')}${inp('bl.n','Count',b.n,'number')}</div><div data-c="blstats"></div></div>
<div class="card"><h3>Quality checks</h3><div class="grid">${inp('bl.missing','Missing timestamps, %',b.missing,'number')}${inp('bl.dup','Duplicate candidates, %',b.dup,'number')}${inp('bl.outl','Outliers capped',b.outl,'number')}<label for="${id('bl.holiday')}" style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" id="${id('bl.holiday')}" data-k="bl.holiday" ${b.holiday?'checked':''}>Holiday or unusual weeks in the window</label></div></div>
<div class="card"><h3>Comparison group</h3>${u.design==='prepost'?'<p class="note">Your design is before-and-after, so no group is needed. Change it in Ready.</p>':''}<div class="scroll"><table class="stack"><thead><tr><th>Group</th><th>Requisitions</th><th>Median</th><th></th></tr></thead><tbody>${b.comps.map((c,i)=>`<tr><td>${cell(`bl.comps.${i}.n`,c.n)}</td><td>${cell(`bl.comps.${i}.count`,c.count,'number')}</td><td>${cell(`bl.comps.${i}.med`,c.med,'number')}</td><td><button class="btn ${b.pick===i?'':'ghost'} sm" data-act="pickcomp" data-i="${i}">${b.pick===i?'Chosen':'Use'}</button></td></tr>`).join('')}</tbody></table></div><button class="btn ghost sm" data-act="addcomp" style="margin-top:10px">+ Group</button><div data-c="blmatch"></div></div>
</div><div class="side"><div class="tile" data-c="blready"></div><div class="tile next" data-c="bllock"></div></div></div>`;
}
C.blstats=u=>{const s=blCalc(u);return `<div class="kpis" style="margin-top:14px"><div><span>Median</span><b>${fmt(s.med)}</b></div><div><span>Middle half</span><b>${s.p25==null?'–':fmt(s.p25,0)+'–'+fmt(s.p75,0)}</b></div><div><span>Count</span><b>${fmt(s.n,0)}</b></div></div>${s.hist?`<div class="hist" role="img" aria-label="Spread of values">${s.hist.c.map((x,i)=>`<i class="${i===s.hist.mi?'med':''}" style="height:${Math.max(2,x/Math.max(...s.hist.c)*100)}%"></i>`).join('')}</div><div class="row note" style="justify-content:space-between"><span>0</span><span>${fmt(s.hist.mx,0)}</span></div><p class="note">Using ${s.n} pasted values.</p>`:'<p class="note">Paste values to see the spread.</p>'}`};
C.blready=u=>{const s=blCalc(u),f=s.f,Cc=2*Math.PI*68,sc=s.score??0;const row=(k,l)=>f[k]==null?`<div class="factor"><div><span>${l}</span><b>–</b></div><div class="meter"></div></div>`:`<div class="factor"><div><span>${l}</span><b>${f[k]}</b></div><div class="meter"><i class="${f[k]<75?'lo':''}" style="width:${f[k]}%"></i></div></div>`;
  return `<span>Evaluation</span><svg width="160" height="160" viewBox="0 0 170 170" role="img" aria-label="Readiness ${s.score??'not scored'}" style="display:block;margin:6px auto"><circle cx="85" cy="85" r="68" fill="none" style="stroke:var(--card2)" stroke-width="16"/><circle cx="85" cy="85" r="68" fill="none" style="stroke:${sc>=75?'var(--pass)':'var(--act)'}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${(Cc*sc/100).toFixed(1)} ${Cc.toFixed(1)}" transform="rotate(-90 85 85)"/><text x="85" y="94" text-anchor="middle" font-family="Unbounded,sans-serif" font-weight="800" font-size="36" style="fill:var(--ink)">${s.score??'–'}</text><text x="85" y="118" text-anchor="middle" font-size="13" style="fill:var(--soft)">${s.ready?'ready to lock':'out of 100'}</text></svg><div style="display:grid;gap:9px">${row('quality','Data quality')}${row('volume','Volume')}${row('comparability','Comparability')}${row('seasonality','Seasonality')}</div>`};
C.bllock=u=>{const s=blCalc(u),L=u.bl.locked;if(L)return `<span>Locked</span><p>Version ${L.ver} holds ${fmt(L.v)} ${esc(u.kpi.u)}. Ready and Validate use it.</p>`;
  return `<span>Lock</span><p>${s.med==null?'Add values or a median first.':`Lock ${fmt(s.med)} ${esc(u.kpi.u)} as the baseline`}</p><p class="note" style="font-weight:500;font-size:14px">Locked numbers can't be edited. A change makes a new, dated version.</p><button class="btn sm" data-act="lockbl" ${s.med==null||!canEdit()?'disabled':''}>Lock baseline</button>`};
C.blsteps=u=>{const b=u.bl,s=blCalc(u);const st=[['KPI',`${u.kpi.n?'Set':'Missing'}`,!!u.kpi.n],['Data source',b.report?'Named':'Name the report',!!b.report],['Window',b.from&&b.to?'Set':'Pick dates',!!(b.from&&b.to)],['Values',s.med==null?'Needed':`median ${fmt(s.med)}`,s.med!=null],['Quality checks',s.f.quality==null?'Enter checks':`score ${s.f.quality}`,s.f.quality!=null],['Comparison',u.design==='prepost'?'Not needed':b.pick>=0?'Chosen':'Pick a group',u.design==='prepost'||b.pick>=0],['Lock',b.locked?`v${b.locked.ver}`:'Not yet',!!b.locked]];const now=st.findIndex(x=>!x[2]);return st.map((x,i)=>`<div class="${x[2]?'done':i===now?'now':''}"><i>${x[2]?'✓':i+1}</i><div><b>${x[0]}</b><small>${esc(x[1])}</small></div></div>`).join('')};
C.blmatch=u=>{const s=blCalc(u);if(s.best<0)return '';const c=u.bl.comps[s.best];return `<p class="note" style="margin-top:10px">Closest match: <b>${esc(c.n||'Group '+(s.best+1))}</b> (median ${fmt(num(c.med))} vs ${fmt(s.med)})${u.bl.pick===s.best?'':' · <button class="link" data-act="pickcomp" data-i="'+s.best+'">Use it</button>'}</p>`};

/* Idea Lab */
function ideaCard(it,plat){
  const mine=plat&&plat!=='other'&&it.plat===plat,added=ucs.some(u=>u.idea===it.id);
  const tr=plat&&!mine?`<p class="note" style="font-size:13px">On ${esc(PSHORT[plat])}: ${esc(featureOn(it.tpl,plat))} ${plat==='other'?'':`<span class="vnote" title="PROVES’s closest match on this platform, not a vendor statement">closest match · confirm with your vendor</span>`}</p>`:'';
  return `<div class="idea ${added?'added':''}"><div class="row" style="gap:6px">${it.lens.map(l=>`<span class="tag ${l}">${LENS[l].n}</span>`).join('')}${mine?'<span class="chip" style="margin-left:auto;background:var(--card2)">Reported on '+esc(PSHORT[plat])+'</span>':''}</div><h3>${esc(it.t)}</h3><div class="who">${esc(JOURNEY.find(j=>j[0]===it.step)[1])} · ${esc(it.who)} · ${esc(PSHORT[it.plat])}</div><p>${esc(it.proof)}</p>${tr}${it.kind==='comm'?`<p class="note" style="font-size:13px;margin:0"><span class="pill ${it.status==='approved'?'ok':'mid'}">${it.status==='approved'?'Community':'Waiting for review'}</span></p>`:''}${it.orgs?`<p class="note" style="font-size:13px;margin:0">Added by ${it.orgs} team${it.orgs>1?'s':''}</p>`:''}${it.src?`<a class="src" href="${esc(it.src)}" target="_blank" rel="noopener noreferrer">Source</a> <span class="skind ${it.kind==='comm'?'comm':(it.sk||srcKind(it))}" title="Who published this result">${it.kind==='comm'?'Community-submitted source':SRC_KIND[it.sk||srcKind(it)]}</span>`:'<span class="note" style="font-size:13px">No public source yet</span>'}<button class="btn ${added?'ghost':''} sm" data-act="addidea" data-id="${esc(it.id)}">${added?'In your pipeline':'+ Add to pipeline'}</button></div>`;
}
function funnel(){
  const rs=ucs.map(u=>({u,r:calc(u)}));
  const c=[['Ideas',ucs.length,'var(--card2)','var(--ink)'],['Scored',rs.filter(x=>x.u.scd||x.r.prog.p[0]>0).length,'var(--line2)','var(--ink)'],['Pilot',rs.filter(x=>x.u.log.length>0).length,'var(--act)','var(--onact)'],['Live',rs.filter(x=>x.r.prog.e[0]===x.r.prog.e[1]).length,'var(--pass)','var(--onpass)']];
  const mx=Math.max(1,c[0][1]);
  return `<div class="funnel">${c.map(([l,v,bg,fg])=>`<div><span style="width:${Math.max(34,v/mx*100)}%;background:${bg};color:${fg}">${l}</span><b>${v}</b></div>`).join('')}</div>`;
}
/* ---------- Pressure-test an idea: rules-based, runs in the browser, nothing is sent anywhere ---------- */
const PT={
  auto:['send','remind','reminder','notify','notification','route','assign','schedul','book','rebook','reschedul','trigger','when','automat','workflow','follow up','follow-up','chase','nudge','move to','stage','approv','escalat','template','bulk','knockout','checklist','e-sign','esign','sign','invite','text','sms','email','status','deadline','expire'],
  ai:['rank','match','score','grade','summar','draft','write','writing','generat','answer','chatbot','chat','predict','recommend','detect','assess','evaluat','understand','pars','extract','classif','sentiment','analy','insight','personali','conversational','agent','fit','shortlist','screen','transcri','translat','suggest','smart','intelligen','ai','rediscover','resurfac'],
  int:['sync','integrat','connect','import','export','pull','push','api','feed','single view','one view','one place','hris','payroll','calendar','ats','crm','job board','linkedin','indeed','background check','docusign','workday','avature','successfactors','sap','smartrecruiters','phenom','eightfold','ashby','teams','slack','outlook','gmail','erp','between systems','from the','into the','handoff','hand off']
};
const PT_STEP={
  attract:['sourc','talent pool','rediscover','past applicant','past candidate','crm','job description','job ad','outreach','referral','campaign','career page','employer brand'],
  apply:['apply','application','career site','candidate question','faq','chatbot','drop-off','drop off'],
  screen:['screen','resume','résumé','cv','rank','score','grade','knockout','assess','shortlist','qualif','skills'],
  schedule:['schedul','book','calendar','slot','reschedul','availability'],
  interview:['interview note','feedback','scorecard','hiring manager','debrief','summar','panel','interviewer'],
  offer:['offer','compensation','salary','approval'],
  onboard:['onboard','new hire','background check','i-9','i9','paperwork','day one','first day','pre-hire','prehire','equipment'],
  move:['internal','mobility','transfer','promotion','employee','redeploy','gig']
};
const PT_Q={auto:'Could you write it as "when this happens, do that"?',ai:'Would a person need to read, judge or write something to do it today?',int:'Does data have to move between two systems, or come from one your team doesn\'t work in?'};
const PT_EX=['Remind candidates who haven\'t finished their application','Rank applicants and invite the top 10 to self-schedule','Send new hires from the ATS to payroll'];
lab.pt=lab.pt||{text:'',q:{}};
const ptHits=(txt,words)=>{const s=' '+txt.toLowerCase().replace(/[^a-z0-9é\- ]+/g,' ')+' ';return words.filter(w=>new RegExp('[ \\-]'+w.replace(/[-]/g,'\\-')).test(s))};
function ptRun(){
  const t=lab.pt.text.trim();if(!t)return null;
  const hits={};for(const l of ['auto','ai','int'])hits[l]=[...new Set(ptHits(t,PT[l]))];
  let best='',bs=0;for(const [k,ws] of Object.entries(PT_STEP)){const n=ptHits(t,ws).length;if(n>bs){bs=n;best=k}}
  const low=t.toLowerCase();
  let tpl=STEP_TPL[best]||'';
  if(/summar|interview note|transcri/.test(low))tpl='summ';else if(/skill/.test(low)&&best==='screen')tpl='skills';
  else if(/job description|job ad|outreach|write|draft/.test(low)&&best!=='offer')tpl='jd';
  else if(/frontline|high.volume|hourly|seasonal|warehouse|retail|store/.test(low))tpl='frontline';
  if(hits.auto.length&&hits.auto.every(w=>['send','push','pull','text','email'].includes(w))&&hits.int.some(w=>!['from the','into the','push','pull'].includes(w))&&!hits.ai.length)hits.auto=[];
  const hidden=[];
  if(!hits.int.length&&/schedul|book|calendar|slot/.test(low))hidden.push('a calendar connection to book times');
  if(!hits.int.length&&/offer|sign/.test(low))hidden.push('an e-signature or HR system connection');
  if(!hits.int.length&&/new hire|onboard|payroll/.test(low))hidden.push('a feed from the ATS to the HR system');
  if(!hits.int.length&&/rediscover|past (applicant|candidate)|talent pool/.test(low))hidden.push('access to your CRM or ATS history');
  const on={};for(const l of ['auto','ai','int']){const a=lab.pt.q[l];on[l]=a==='y'?true:a==='n'?false:(hits[l].length>0||(l==='int'&&hidden.length>0))}
  const risky=on.ai&&/rank|score|grade|screen|reject|shortlist|match|assess|fit|select/.test(low);
  const vague=!hits.auto.length&&!hits.ai.length&&!hits.int.length;
  const amb=hits.ai.length===1&&hits.ai[0]==='screen'&&!hits.auto.length&&!lab.pt.q.ai&&!lab.pt.q.auto;
  return {hits,on,best,tpl,hidden,risky,vague,amb};
}
function ptOut(){
  const r=ptRun();
  if(!r)return `<div class="ptex">${PT_EX.map(e=>`<button class="link" data-act="ptex" data-v="${esc(e)}">${esc(e)}</button>`).join('')}</div>`;
  const nm={auto:'Automation',ai:'AI',int:'Integration'};
  const chips=['auto','ai','int'].map(l=>{const w=r.hits[l],q=lab.pt.q[l];const why=q==='y'?'you confirmed':q==='n'?'you ruled it out':w.length?'“'+w.slice(0,3).join('”, “')+'”':(l==='int'&&r.hidden.length?'likely hidden need':'no signal');return `<div class="ptc ${l} ${r.on[l]?'on':''}"><b>${nm[l]}</b><small>${esc(why)}</small></div>`}).join('');
  const verdict=r.vague&&!Object.keys(lab.pt.q).length?'Not enough to tell yet. Try a verb: what should happen, and to whom?':(['auto','ai','int'].filter(l=>r.on[l]).map(l=>nm[l]).join(' + ')||'None of the three')+(r.best?` · ${esc((JOURNEY.find(j=>j[0]===r.best)||[,r.best])[1])} step`:'');
  const quiz=['auto','ai','int'].map(l=>`<div class="ptq"><span>${esc(PT_Q[l])}</span><div>${[['y','Yes'],['n','No'],['u','Not sure']].map(([v,t])=>`<button class="${(lab.pt.q[l]||'u')===v?'on':''}" data-act="ptq" data-l="${l}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
  return `<p class="ptv">${verdict}</p><div class="ptchips">${chips}</div>
${r.hidden.length?`<p class="note" style="margin:8px 0 0">Often missed: ${esc(r.hidden.join('; '))}.</p>`:''}
${r.risky?`<p class="note" style="margin:8px 0 0;color:var(--warn)">AI that affects who moves forward needs human review and a bias check before go-live (see Legal).</p>`:''}
${r.amb?`<p class="note" style="margin:8px 0 0">“Screening” could mean fixed knockout rules (automation) or scoring résumés (AI). The check below settles it.</p>`:''}<details class="ptquiz" ${Object.keys(lab.pt.q).length||r.amb||r.vague?'open':''}><summary>Take the 3-question check</summary>${quiz}</details>
<button class="btn sm" data-act="ptstart" style="margin-top:12px;width:100%" ${r.vague&&!Object.keys(lab.pt.q).length?'disabled':''}>Start as a use case</button>`;
}
function ptTile(){
  return `<div class="tile pt"><span>Pressure-test an idea</span><p style="margin:4px 0 10px">Type it in one line for a first guess: automation, AI or integration. <span class="note" style="font-size:12px">Rule-based keyword check, not AI. Answer the three questions to confirm.</span></p>
<textarea id="pt-text" rows="2" maxlength="300" placeholder="e.g. Rank applicants and invite the top 10 to self-schedule" aria-label="Your idea in one line">${esc(lab.pt.text)}</textarea>
<div id="pt-out" aria-live="polite">${ptOut()}</div><p class="note" style="font-size:12px;margin:10px 0 0">Runs in your browser. Nothing you type is sent anywhere. <button class="link" data-act="view" data-v="method">How it works</button></p></div>`;
}
function ptStart(){
  const r=ptRun();if(!r)return;
  const t=T.find(x=>x.id===r.tpl)||T.find(x=>x.id==='sched');
  const mp=myPlat();const u=fromTpl(t,mp&&mp!=='other'?mp:'workday');
  const text=lab.pt.text.trim();u.name=text.length>80?text.slice(0,77)+'…':text;u.problem=text;
  const keep=['auto','ai','int'].filter(l=>r.on[l]);
  u.bd.items=u.bd.items.filter(i=>keep.includes(i[0]));
  const seed={auto:'Rules and triggers: what happens, when, for whom',ai:'Judgment step: what the AI reads, decides or writes, and who reviews it',int:'Connection: which systems share data, and in which direction'};
  for(const l of keep)if(!u.bd.items.some(i=>i[0]===l))u.bd.items.push([l,seed[l],'','M',1]);
  if(r.hidden.length&&keep.includes('int'))for(const h of r.hidden)u.bd.items.push(['int','Add '+h,'','M',1]);
  add(u,'bd');toast('Started. Adjust the three lanes next.');
}
function platAi(plat){
  const p=PLAT_AI[plat];if(!p)return '';
  return `<details class="platai" open><summary>${esc(PSHORT[plat])} AI at a glance <span class="note">in the vendor’s own product names</span></summary><div class="platai-g">${p.groups.map(([h,items])=>`<div><b>${esc(h)}</b><ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div><p class="note" style="margin:8px 0 0">From ${p.src.map(([t,h])=>`<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join(' · ')}. Availability depends on your contract; confirm with ${esc(PSHORT[plat])}.</p></details>`;
}
// One title size for every platform tile, set by the longest word across all names (SuccessFactors may break as Success-Factors).
const TILE_FS=(140/Math.max(...Object.values(PSHORT).flatMap(n=>n.replace('SuccessFactors','Success Factors').split(' ')).map(w=>w.length))).toFixed(1);
function labView(){
  const plat=myPlat();
  if(!plat)return `<div class="labhead"><div><h1>Idea Lab</h1><p class="goal">First, which recruiting platform do you run? We'll tailor every idea to it.</p></div></div>
<div class="tiles" style="margin-top:18px">${Object.entries(PSHORT).map(([k,n])=>`<button class="plat" data-act="setplat" data-p="${k}" style="container-type:inline-size;background:var(--card);border:1.5px solid var(--line2);border-radius:var(--r);padding:22px;text-align:left;color:var(--ink);min-height:120px"><b style="display:block;font:800 clamp(14px,${TILE_FS}cqi,22px)/1.15 var(--disp);overflow-wrap:anywhere;hyphens:manual">${esc(n).replace('SuccessFactors','Success&shy;Factors')}</b><span class="note">${(n=>n?`${n} published result${n===1?'':'s'}`:'AI features · no published results yet')(IDEAS.filter(i=>i.plat===k).length)}${k==='other'?' · ideas from every vendor':''}</span></button>`).join('')}</div>`;
  const pass=it=>(!lab.step||it.step===lab.step)&&(!lab.lens.length||it.lens.some(l=>lab.lens.includes(l)));
  const all=allIdeas(),list=all.filter(pass).sort((a,b)=>(b.plat===plat)-(a.plat===plat));
  const cnt=s=>all.filter(i=>i.step===s&&(!lab.lens.length||i.lens.some(l=>lab.lens.includes(l)))).length;
  const mineN=list.filter(i=>i.plat===plat).length;
  return `<div class="labhead"><div><h1>Idea Lab</h1><p class="goal">Published ideas for <b style="color:var(--ink)">${esc(PSHORT[plat])}</b> first, then wins from other platforms, translated to yours. <button class="link" data-act="changeplat">Change platform</button></p></div>
<div class="filters">${['auto','ai','int'].map(l=>`<button class="f ${l} ${lab.lens.includes(l)?'on':''}" data-act="lens" data-l="${l}" aria-pressed="${lab.lens.includes(l)}">${LENS[l].n}</button>`).join('')}</div></div>
${platAi(plat)}<div class="journey"><span class="note">The hiring journey · pick a step</span><ol>${JOURNEY.map(([k,n])=>{const c=cnt(k);return `<li class="${lab.step===k?'on':''} ${c?'has':'zero'}"><button data-act="step" data-s="${k}" aria-pressed="${lab.step===k}"><span class="n">${c}</span><span>${n}</span></button></li>`}).join('')}</ol></div>
<div class="lab"><div><p class="note" style="margin:0 0 10px">${list.length} ideas · ${mineN} reported on ${esc(PSHORT[plat])}${lab.step||lab.lens.length?' · <button class="link" data-act="clearf">Clear filters</button>':''}</p><div class="ideas">${list.map(it=>ideaCard(it,plat)).join('')||'<p class="note">No ideas match. Clear a filter, or suggest one.</p>'}</div></div>
<div class="side">${ptTile()}<div class="tile"><span style="margin-bottom:10px">From idea to production</span>${funnel()}<button class="btn ink sm" data-act="scoreideas" style="margin-top:14px;width:100%">Score my ideas</button></div>
<div class="sparks"><span class="note">Spark questions</span>${['auto','ai','int'].map(l=>`<div><i style="background:var(--${l==='auto'?'act':l==='ai'?'pass':'int'})"></i><span>${LENS[l].q}</span></div>`).join('')}</div>
<div class="tile"><span>Have a published win?</span><p style="margin:6px 0 10px">Share it with a public source and it can join the library.</p><button class="btn ghost sm" data-act="suggest">Suggest an idea</button></div>
<button class="btn ghost" data-act="view" data-v="start">Start from a blank template</button></div></div>`;
}
function burst(text){
  const fx=$('#fx'),C=2*Math.PI*70;
  fx.innerHTML=`<div class="burst"><svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="70" fill="none" style="stroke:var(--card2)" stroke-width="16"/><circle cx="90" cy="90" r="70" fill="none" style="stroke:var(--pass)" stroke-width="16" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 90 90)"><animate attributeName="stroke-dashoffset" from="${C}" to="0" dur=".8s" fill="freeze"/></circle><path d="M62 92l18 18 38-40" fill="none" style="stroke:var(--pass)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${esc(text)}</b></div>`;
  setTimeout(()=>fx.innerHTML='',2300);
}

/* ---------- community ideas, submissions, legal ---------- */
let comm={ideas:[],adopted:{},loaded:false};
const STEP_TPL={attract:'redisc',apply:'apply',screen:'screen',schedule:'sched',interview:'hm',offer:'offer',onboard:'onboard',move:'mobility'};
async function loadComm(force){
  if(mode!=='cloud'||(comm.loaded&&!force))return;
  try{const r=await api('GET','/ideas');comm={ideas:r.ideas||[],adopted:r.adopted||{},loaded:true};if(view==='lab')render()}catch(e){comm.loaded=true}
}
const allIdeas=()=>IDEAS.map(i=>({...i,sk:srcKind(i),kind:'lib',orgs:comm.adopted[i.id]||0})).concat(comm.ideas.filter(i=>i.status==='approved'||i.mine).map(i=>({...i,kind:'comm',tpl:STEP_TPL[i.step]||'screen'})));
const NOTICE_IDEAS=(()=>{const c={};IDEAS.forEach(x=>c[srcKind(x)]=(c[srcKind(x)]||0)+1);const PL={vendor:['vendor case study','vendor case studies'],vendorfig:['vendor figure or study','vendor figures or studies'],customer:['customer’s own account','customers’ own accounts'],research:['independent study','independent studies']};const mix=Object.keys(SRC_KIND).filter(k=>c[k]).map(k=>`${c[k]} ${PL[k][c[k]>1?1:0]}`).join(', ');return `Ideas summarize public, linked sources: ${mix}. Most results are published by the software vendor, so treat them as claims to test in your own pilot. Figures are as each source reported them and are not verified by PROVES. No vendor named here endorses or is affiliated with this tool.`})();
function suggestForm(){
  const p=myPlat()||'other';
  return `<div class="card" id="suggest"><h3>Suggest an idea <span class="note">reviewed by maintainers before anyone else sees it</span></h3>
<div class="grid">${`<label for="sg-t">Idea<input id="sg-t" maxlength="120" placeholder="e.g. Text reminders before interviews"></label>`}
<label for="sg-step">Hiring step<select id="sg-step">${JOURNEY.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select></label>
<label for="sg-plat">Platform<select id="sg-plat">${Object.entries(PSHORT).map(([k,n])=>`<option value="${k}" ${k===p?'selected':''}>${n}</option>`).join('')}</select></label>
<label for="sg-ind">Industry <span class="note">optional</span><input id="sg-ind" maxlength="60" placeholder="e.g. Retail"></label></div>
<div class="row" style="margin:12px 0">${['auto','ai','int'].map(l=>`<label for="sg-${l}" style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="sg-${l}">${LENS[l].n}</label>`).join('')}</div>
<label for="sg-proof">Result<textarea id="sg-proof" maxlength="400" placeholder="What changed, with numbers if you have them"></textarea></label>
<div class="grid" style="margin-top:12px"><label for="sg-src">Public source link <span class="note">optional, https</span><input id="sg-src" type="url" placeholder="https://"></label>
<label for="sg-co">Company name <span class="note">only if the source names it</span><input id="sg-co" maxlength="80"></label></div>
<label for="sg-named" style="display:flex;gap:10px;align-items:flex-start;font-weight:500;margin-top:10px"><input type="checkbox" id="sg-named">The public source above names this company, so it may be shown.</label>
<div class="ev" style="margin-top:14px"><b>Privacy:</b> without a public source that names the company, the idea is shown only as “a retail employer on Workday”. Other customers never see your organization, name or email.</div>
<ul class="checks" style="margin-top:12px">
<li><label for="sg-c1"><input type="checkbox" id="sg-c1">This is public information, or mine to share, with no confidential business information.</label></li>
<li><label for="sg-c2"><input type="checkbox" id="sg-c2">It contains no personal data about candidates or employees.</label></li>
<li><label for="sg-c3"><input type="checkbox" id="sg-c3">The project may publish it under its open-source license, edit it, or remove it.</label></li></ul>
<div class="row" style="margin-top:12px"><button class="btn" data-act="sendidea">Submit for review</button><button class="btn ghost" data-act="closesuggest">Cancel</button></div></div>`;
}
function reviewList(){
  const pend=comm.ideas.filter(i=>i.status==='new');
  if(!me?.admin||!pend.length)return '';
  return `<div class="card"><h3>Submissions to review <span class="note">${pend.length} waiting · submitter details are visible to maintainers only</span></h3>${pend.map(i=>`<div class="item" style="margin-bottom:10px"><div class="row" style="gap:6px">${i.lens.map(l=>`<span class="tag ${l}">${LENS[l].n}</span>`).join('')}<span class="note">${esc(i.email||'')}</span></div><b>${esc(i.t)}</b><span class="note">Shown as: ${esc(i.who)}${i.src?` · <a href="${esc(i.src)}" target="_blank" rel="noopener">source</a>`:' · no source'}</span><p style="margin:0">${esc(i.proof)}</p><div class="row"><button class="btn sm" data-act="reviewidea" data-id="${esc(i.id)}" data-s="approved">Approve</button><button class="btn ghost sm" data-act="reviewidea" data-id="${esc(i.id)}" data-s="declined">Decline</button></div></div>`).join('')}</div>`;
}
/* ---------- method: every rule PROVES uses, and where it comes from ---------- */
function methodView(){
  const B={src:['Published source','ok'],std:['Standard statistics','ok'],conv:['PROVES convention','mid'],you:['Your input','mid']};
  const row=(rule,val,basis,note,ch)=>`<tr><td><b>${rule}</b></td><td>${val}</td><td><span class="pill ${B[basis][1]}">${B[basis][0]}</span></td><td>${note}</td><td>${ch}</td></tr>`;
  const ff='<a href="https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XIV/part-1607/section-1607.4" target="_blank" rel="noopener noreferrer">29 CFR 1607.4(D)</a>';
  return `<div class="labhead"><div><h1>Method</h1><p class="goal">Every rule PROVES uses to score, check and decide, and what it is based on.</p></div></div>
<div class="card"><h3>How to read this page</h3><p>Some rules come from a <b>published source</b> or <b>standard statistics</b>. Others are <b>PROVES conventions</b>: sensible starting points, not research findings. Conventions are labelled so you can explain them, and the ones that affect a decision can be changed for each use case before the pilot starts. They then lock with the target, so nobody can move the bar after results come in.</p></div>
<div class="card scroll"><h3>Deciding on a pilot</h3><table class="stack method"><thead><tr><th>Rule</th><th>Default</th><th>Basis</th><th>Why</th><th>Can you change it?</th></tr></thead><tbody>
${row('Pass mark','Set per use case (template suggestion, for example 50% better)','you','Agreed with the sponsor before the pilot, so success is defined in advance.','Yes, until the first pilot result. Then it locks; changes need a recorded reason.')}
${row('Weeks of results before a decision',RULES_D.minWeeks+' weeks','conv','Covers about two weeks of ramp-up plus four steady weeks.','Yes, per use case. Locks at pilot start.')}
${row('Hours lost to a task','Hours a week each × people × 4.33 weeks a month','you','Your team’s own estimate in Find savings. Replace it with measured data in Baseline.','Yes, any time before the pilot starts')}
${row('Hours a fix could give back','Your hours × the share you expect to go (starting suggestion per task)','you','A starting assumption, never a published figure. The pilot replaces it with your measured result.','Yes')}
${row('Use cases running at once',PILOT_MAX+' active, plus a parking lot','conv','Each change needs most of the team using it and its own weekly numbers. Beyond five at once, adoption and attribution suffer.','No. Park or decide one to free a slot.')}
${row('Changing a use case’s fixes','Measurement restarts; only later weeks count','conv','A different change needs its own result. Earlier weeks stay on record but do not count toward the decision.','No')}
${row('Result window','Last 4 weeks averaged','conv','Leaves out the ramp-up weeks, when people are still learning the new process.','No')}
${row('Adoption needed to go live',RULES_D.adopt+'% of pilot users active','conv','A tool most people ignore cannot be judged fairly, and will not deliver value at scale.','Yes, per use case. Locks at pilot start.')}
${row('Confidence check','Clear if p &lt; 0.05; likely if p &lt; 0.10','std','With a control group: a paired t-test on each week’s pilot-versus-control gap, which also cancels out seasonal swings that hit both groups. Before and after: a one-sample t-test of pilot weeks against the baseline, which cannot rule out seasonal change. “Go to production” needs a clear result.','No')}
${row('Guardrails','Must not pass the worst acceptable value','you','Stops a faster process that quietly hurts candidates or quality.','Yes, until the pilot starts. Then the limits lock.')}
</tbody></table></div>
<div class="card scroll"><h3>Fairness</h3><table class="stack method"><thead><tr><th>Rule</th><th>Default</th><th>Basis</th><th>Why</th><th>Can you change it?</th></tr></thead><tbody>
${row('Four-fifths screen','Each group’s advance rate is at least 80% of the highest group’s','src',`From the EEOC Uniform Guidelines, ${ff}. It is a screen for possible adverse impact, not a legal finding.`,'No')}
${row('Small-group warning',`Fewer than ${FAIR_MIN.apps} candidates or ${FAIR_MIN.sel} advanced in a group`,'conv',`The same guideline notes that differences based on small numbers may not be meaningful. Below these counts PROVES warns you and suggests a statistical test.`,'No')}
</tbody></table></div>
<div class="card scroll"><h3>Value estimate</h3><table class="stack method"><thead><tr><th>Rule</th><th>Default</th><th>Basis</th><th>Why</th><th>Can you change it?</th></tr></thead><tbody>
${row('Recruiter time','users × hours saved a week × 48 weeks × cost per hour','conv','48 working weeks allows for holidays and leave. Saved hours count as capacity unless they are redeployed or removed.','The inputs, yes')}
${row('Faster hiring','days saved per hire × hires × cost of an open role per day','you','Cost of an open role differs by job and business, so it is your number.','Yes')}
${row('Starting inputs',`${ROI_D.users} users, $${ROI_D.rate} an hour, ${ROI_D.hires.toLocaleString()} hires, $${ROI_D.vac} a day, $${ROI_D.lic.toLocaleString()} license, $${ROI_D.impl.toLocaleString()} implementation`,'conv','Round placeholders so the model shows a number. Every dollar figure is labelled until you replace or confirm them.','Yes, and you should')}
${row('Review reminder',ROI_REVIEW_DAYS+' days','conv','Volumes, rates and prices drift. Older estimates are marked “Review due”.','No')}
</tbody></table></div>
<div class="card scroll"><h3>Prioritizing and starting numbers</h3><table class="stack method"><thead><tr><th>Rule</th><th>Default</th><th>Basis</th><th>Why</th><th>Can you change it?</th></tr></thead><tbody>
${row('Priority score','Value 30%, volume 20%, measurability 20%, feasibility 20%, low risk 10%. 70+ strong, 50 to 69 viable','conv','Value is weighted highest because a pilot has to be worth running. The score guides the choice; it does not decide anything.','The scores, yes; the weights, no')}
${row('Template KPI and guardrail numbers','For example 72 hours to schedule, target 12','conv','Written as typical starting points, not taken from research. They are marked “starting suggestion” until replaced or confirmed.','Yes, and you should')}
${row('Stage timing','About 16 weeks for a first pilot','conv','A typical plan. Adjust to your organization.','It is guidance only')}
</tbody></table></div>
<div class="card"><h3>Ideas, sources and tools</h3><ul>
<li><b>Source types.</b> Each idea shows who published its result: ${Object.values(SRC_KIND).map(x=>x.toLowerCase()).join(', ')}. Most come from vendors, so treat them as claims to test in your own pilot. PROVES checked each figure against its source on ${esc(dstr(Date.parse(LAW_CHECKED+'T12:00:00')))}.</li>
<li><b>Platform feature names.</b> The product each idea maps to on your platform is PROVES’s closest match, not a vendor statement. Confirm it with your vendor.</li>
<li><b>Pressure-test an idea.</b> A rule-based first guess that looks for keywords. It does not use AI and it can be wrong; the three questions let you correct it.</li>
<li><b>Laws.</b> Short summaries with links to the primary source and the date each was checked. Not legal advice.</li></ul>
<p class="note">The code for every rule is open: see <code>web/calc.js</code> in the repository.</p></div>`;
}
function legalView(){
  return `<div class="labhead"><div><h1>Legal and disclosures</h1><p class="goal">Plain-language terms for using PROVES. Last updated 18 December 2026.</p></div></div>
<div class="card"><h3>Open-source software, provided as is</h3><p>PROVES is free, open-source software under the Apache License 2.0. It is provided “as is”, without warranties or conditions of any kind, and the authors and contributors are not liable for any damages from its use. See the license for the full terms.</p></div>
<div class="card"><h3>How PROVES calculates and decides</h3><p>Every score, check and decision rule, and whether it comes from a published source, standard statistics or a PROVES convention.</p><button class="btn ghost sm" data-act="view" data-v="method">Open the Method page</button></div>
${CFG?.repoUrl?`<div class="card"><h3>Open source on GitHub</h3><p>Anyone can read the code, see how your data is handled, report a problem or suggest an idea.</p><p><a class="btn" href="${esc(CFG.repoUrl)}" target="_blank" rel="noopener noreferrer">Open source on GitHub</a></p></div>`:''}<div class="card"><h3>Not legal, financial or employment advice</h3><p>The playbook, compliance notes, fairness checks and value model are general information to help structure your own work. They are not legal, financial, tax or employment advice. Regulatory notes reflect public sources as of December 2026 and may change. The four-fifths check is a screening heuristic, not a legal determination of adverse impact. Consult qualified counsel before relying on any of it for hiring decisions.</p></div>
<div class="card"><h3>Ideas, results and sources</h3><p>Ideas in the library summarize publicly available information, such as vendor customer stories, analyst and press coverage, and surveys, and link to each source. Figures are reported as each source published them. PROVES has not verified them, and they are not a promise of results. Your outcomes depend on your data, processes and people.</p></div>
<div class="card"><h3>No affiliation or endorsement</h3><p>Avature, Workday, SAP, SuccessFactors, SmartRecruiters, HiredScore, Paradox, Joule, Phenom, Eightfold, Ashby, Workable, Juicebox, Deel, Winston, Olivia, BrightHire, Greenhouse, LinkedIn, Docusign, Zoom and other product and company names are trademarks of their respective owners. They are used only to identify products and published results. PROVES is not affiliated with, sponsored by, or endorsed by any of these companies.</p></div>
<div class="card"><h3>Community submissions</h3><ul><li>Submit only public information, or information you have the right to share.</li><li>Do not submit confidential business information or personal data about candidates or employees.</li><li>A company is named only when a public source that names it is linked. Otherwise ideas are anonymized, for example “a retail employer on Workday”.</li><li>Other customers never see the submitting organization, user or email. Maintainers see them only to review submissions.</li><li>By submitting, you allow the project to publish the idea under its open-source license, and to edit, decline or remove it.</li><li>To report a problem with any idea, including a request to remove a name, use Feedback or the project's issue tracker.</li></ul></div>
<div class="card"><h3>Privacy and data</h3><ul><li>Hosted copies store your email address, organization name, use cases, feedback and anonymous usage counts, in the operator's AWS account.</li><li>Do not enter personal data about candidates or employees. PROVES is designed for aggregate pilot metrics only.</li><li>Usage counts are used to share running costs at cost and to improve the product.</li><li>Ask the operator of your copy to export or delete your data.</li><li>The demo version keeps everything in your own browser and sends nothing to a server.</li></ul></div>
<div class="card"><h3>Who runs each copy</h3><p>Anyone may deploy PROVES. Each operator is responsible for its own copy: its terms, privacy notice, security, data retention and compliance with the laws that apply to it, including employment and AI regulations where its users hire. Cost sharing is a pass-through of actual AWS costs arranged by each operator.</p></div>`;
}

/* ---------- render ---------- */
function acctBox(){
  const el=$('#acct');if(!el)return;
  const tour=`<button class="tour${view==='guide'?' on':''}" data-act="guide" data-k="start" ${view==='guide'?'aria-current="page"':''}>Guided tour</button>`;
  if(mode==='cloud')el.innerHTML=`${tour}<span class="who" title="${esc(me?.email||'')}">${esc(me?.email||'')}</span><button data-act="signout">Sign out</button>`;
  else if(mode==='local'&&CFG)el.innerHTML=`${tour}<button data-act="signin">Sign in</button><button data-act="welcome">Welcome page</button>`;
  else el.innerHTML=tour;
}
function orgBox(){
  const el=$('#org');
  if(mode==='cloud'){el.innerHTML=`${me.orgs.length?`<label for="orgsel" class="lbl">Organization<select id="orgsel">${me.orgs.map(o=>`<option value="${esc(o.id)}" ${o.id===org?'selected':''}>${esc(o.name)}</option>`).join('')}</select></label><span class="lbl">Role: ${esc(role())}</span>`:''}<span class="lbl">${esc(me.email||'')} · <a href="#" data-act="signout">Sign out</a></span>`}
  else if(mode==='local')el.innerHTML=``;
  else el.innerHTML='';
}
function orbits(){
  $('#list').innerHTML=ucs.map(x=>{const r=calc(x),[d,t]=totals(r),p=Math.round(d/t*100);return `<li><button class="orb ${x.id===cur&&WS_VIEWS.includes(view)?'on':''}" data-act="open" data-id="${esc(x.id)}">${miniRing(p,r.dec[1]==='ok'?'var(--pass)':'var(--act)')}<span><b>${esc(x.name)}</b><small>${esc(PSHORT[x.plat])} · ${p}%</small></span></button></li>`}).join('');
}
/* ---------- guide ---------- */
let guideTab=0,guideAll=false;const guideSeen=new Set([0]);
// The tour shows the few topics needed to get started; the stages and tools are one click away.
const GUIDE_CORE=['start','find','board','o'];
const guideList=()=>GUIDE.map((x,j)=>j).filter(j=>guideAll||GUIDE_CORE.includes(GUIDE[j].k));
function guideTry(g){
  if(mode==='signedout')return `<button class="btn try" data-act="local">Try it without an account</button>`;
  if(g.stage){const s=ST.find(x=>x.k===g.stage);return U()?`<button class="btn try" data-act="ws" data-v="${g.stage}">Open ${esc(s.n)} in your use case</button>`:`<button class="btn try" data-act="example" data-v="${g.stage}">See ${esc(s.n)} in the worked example</button>`}
  if(g.go[0]==='ws'&&!U())return `<button class="btn try" data-act="example" data-v="${g.go[1]}">See it in the worked example</button>`;
  return `<button class="btn try" data-act="${g.go[0]}" data-v="${g.go[1]}">${esc(g.go[2])}</button>`;
}
function guideView(){
  if(!guideList().includes(guideTab))guideAll=true;
  const L=guideList(),pos=L.indexOf(guideTab),i=guideTab,g=GUIDE[i],st=g.stage?ST.find(s=>s.k===g.stage):null,gate=g.stage?GATES[g.stage]:null,nx=GUIDE[L[pos+1]],pv=L[pos-1];
  const tabs=`<div class="gtabs" role="tablist" aria-label="Tour topics">${L.map(j=>[GUIDE[j],j]).map(([x,j])=>`<button role="tab" id="gt-${x.k}" aria-selected="${j===i}" aria-controls="gpanel" tabindex="${j===i?0:-1}" class="${j===i?'on':''}${x.stage?' stg':''}${guideSeen.has(j)&&j!==i?' seen':''}" data-act="gtab" data-i="${j}"><b class="L">${esc(x.L)}</b><span>${esc(x.tn||x.n)}</span></button>`).join('')}</div><p class="note" style="margin:-4px 0 14px"><button class="link" data-act="gall" aria-expanded="${guideAll}">${guideAll?'Show fewer topics':`Show all stages and tools (${GUIDE.length-GUIDE_CORE.length} more)`}</button></p>`;
  const extra=g.k==='start'?`<div class="card"><h3>The six stages <span class="note">about 16 weeks for a first pilot</span></h3><div class="flow">${ST.map(s=>`<div><b class="L">${s.n[0]}</b><span>${s.n}</span><small>${esc(s.w)}</small></div>`).join('')}</div></div>`
    :g.k==='tools'||g.k==='lab'?`<div class="card"><h3>The three lenses <span class="note">how PROVES sorts every idea</span></h3><div class="glens">${['auto','ai','int'].map(L=>`<div class="${L}"><b>${LENS[L].n}</b><span>${esc({auto:'Follows a fixed rule: “when this happens, do that.”',ai:'Reads, judges or writes, like a person would.',int:'Moves data between two systems so nobody retypes it.'}[L])}</span></div>`).join('')}</div></div>`:'';
  return `<div class="labhead"><div><h1>Guided tour</h1><p class="goal">Learn PROVES in a few minutes. Pick a topic, or press Next.${mode==='signedout'?' <button class="link" data-act="welcome">Back to welcome</button>':''}</p></div></div>
${tabs}
<section class="gpanel" id="gpanel" role="tabpanel" aria-labelledby="gt-${g.k}" tabindex="-1">
<div class="ghead"><b class="L${g.stage?'':' alt'}">${esc(g.L)}</b><div><h2>${esc(g.n)}</h2><p class="goal">${esc(g.what)}</p><div class="gmeta"><span>⏱ ${esc(st?st.w:g.t)}</span>${gate?`<span>✓ ${gate.length} checks to finish</span>`:''}</div></div></div>
<div class="gbody"><div class="card"><h3>What you do</h3><ol class="gsteps">${g.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>
<div class="gside"><div class="card gex"><h3>Example</h3><p>${esc(g.ex)}</p></div>${gate?`<div class="card"><h3>Done when</h3><ul class="gdone">${gate.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</div></div>
${extra}
<div class="gnav"><button class="btn ghost" data-act="gtab" data-i="${pv??-1}" ${pv!=null?'':'disabled'}>← Back</button><span class="gcount" aria-live="polite">${pos+1} of ${L.length}</span>${guideTry(g)}${nx?`<button class="btn" data-act="gtab" data-i="${L[pos+1]}">Next: ${esc(nx.n)} →</button>`:`<button class="btn" data-act="gtab" data-i="0">Start over</button>`}</div>
</section>`;
}
function signinView(){
  return `<div class="labhead"><div><h1>Recruiting AI, measured.</h1><p class="goal">Find where your team loses time across applications. Then prove which mix of integration, automation and AI gets it back.</p></div></div>
<div class="tiles" style="margin-top:18px"><div><b>6</b><span>stages</span></div><div><b>${IDEAS.length}</b><span>ideas with published results</span></div><div><b>3</b><span>lenses: automation, AI, integration</span></div><div><b>$0</b><span>markup</span></div></div>
<div class="row" style="margin:24px 0"><button class="btn" data-act="signin" ${CFG?'':'disabled'}>Sign in or create an account</button><button class="btn ghost" data-act="local">Try it without an account</button><button class="link" data-act="guide" data-k="start">New here? Take the guided tour</button></div>
<div class="flow">${ST.map(s=>`<div><b class="L">${s.n[0]}</b><span>${s.n}</span><small>${esc(s.goal)}</small></div>`).join('')}</div>`;
}
/* ---------- Find savings: the Week X-ray, then the pilot board ---------- */
// The X-ray sketches one person's week for a role, the person corrects it, then it shows the hours spent moving
// information between apps and how much a mix of fixes could give back. Choices stay in this browser until a pilot
// starts; pilot use cases are ordinary use cases with a pilot record, so they save, sync and keep history.
const xr=Object.assign({step:'role',role:'coord',adj:{},ppl:{},add:{},lev:{int:false,auto:false,ai:false,plat:false},why:null,picks:null},LS.get('proves:xr')||{});
const xrSave=()=>LS.set('proves:xr',xr);
const pb={panel:null,draft:[],reason:'',log:false};
const fsPlat=()=>myPlat()||'other';
const taskOf=id=>TASKS.find(t=>t.id===id);
const platWord=p=>!p||p==='other'?'your platform':PSHORT[p];
const FIXC=['int','auto','ai','plat'];
const LEVK=['int','auto','ai','plat'];
const fixName=(v,j,plat)=>j===2?'AI · '+AI_VERB[v||'an']:j===3?'Already in '+platWord(plat):FIX[j].n;
function platFeature(t,plat){
  if(t.fo&&t.fo[plat])return t.fo[plat];
  const tp=T.find(x=>x.id===t.tpl);
  if(tp&&tp.id!=='task'&&plat!=='other')return tp.f[plat];
  if(tp&&tp.id!=='task')return 'Look for '+tp.f.other+' in your platform';
  return t.id==='reports'?'Built-in reports and dashboards in '+platWord(plat):'Workflow rules and AI features in '+platWord(plat);
}
const runFor=t=>ucs.find(u=>u.task===t.id&&u.pilot&&u.pilot.st!=='done');
const half=n=>Math.round(n*2)/2;
const hfmt=n=>fmt(half(n),1).replace(/\.0$/,'');

// The week for the chosen role: tasks (with hours the person set), people work, and everything else up to 40 hours.
function xrBlocks(){
  const R=XRAY_ROLES[xr.role],key=k=>xr.role+':'+k;
  const base=R.blocks.map(([k,h])=>({k,h})).concat((xr.add[xr.role]||[]).map(k=>({k,h:2,added:true})));
  const on=LEVK.filter(k=>xr.lev[k]).map(k=>LEVK.indexOf(k));
  const bl=base.map((b,i)=>{const t=b.k.startsWith('p:')?null:taskOf(b.k),h=xr.adj[key(b.k)]??b.h;
    const mix=t?on.reduce((a,j)=>a+t.mix[j],0):0;
    return {k:b.k,i,added:b.added,t,n:t?t.n:b.k.slice(2),h,m:!!t,back:t?half(h*t.share/100*mix/100):0,full:t?h*t.share/100:0}});
  const used=bl.reduce((a,b)=>a+b.h,0);
  bl.push({k:'else',i:bl.length,n:'Everything else',h:Math.max(0,40-used),m:false,back:0,full:0});
  return {bl,used,on};
}
const XSH=['#1f5560','#2a6773','#1a4a54','#317684','#235d68','#2c6c79','#19434c','#36808e'];
let xPrev=null,xNext=null;
function xrGrid(bl,mode){
  let seq=[];const push=(n,k,b)=>{for(let i=0;i<n;i++)seq.push({k,b})};
  const back=bl.reduce((a,b)=>a+b.back,0);
  if(mode==='fix'){bl.forEach(b=>push(Math.round((b.h-b.back)*2),b.m?'m':'h',b));push(Math.round(back*2),'f',null)}
  else bl.forEach(b=>push(Math.round(b.h*2),b.m?'m':'h',b));
  seq=seq.slice(0,80);while(seq.length<80)seq.push({k:'h',b:bl[bl.length-1]});
  const cells=seq.map(x=>({k:mode==='plain'?'s':x.k,bg:mode==='plain'?XSH[x.b?x.b.i%XSH.length:0]:'',t:x.k==='f'&&mode==='fix'?'Back to you':x.b?x.b.n:''}));
  xNext=cells;const prev=xPrev&&xPrev.length===80?xPrev:cells;
  const fri=mode==='fix'&&cells.slice(64).some(c=>c.k==='f');
  return `<div class="xwrap"><div class="xtimes" aria-hidden="true"><span>9 am</span><span>11</span><span>1 pm</span><span>3</span><span>5 pm</span></div>
<div class="xgrid" role="img" aria-label="${esc(mode==='plain'?'A typical week in half-hour blocks':`Week grid: ${hfmt(bl.filter(b=>b.m).reduce((a,b)=>a+b.h,0))} of 40 hours moving information between apps${mode==='fix'?`, ${hfmt(back)} hours back`:''}`)}">${['Mon','Tue','Wed','Thu','Fri'].map((d,j)=>`<div class="xday"><span class="xdl${j===4&&fri?' on':''}">${d}</span>${prev.slice(j*16,j*16+16).map((c,i)=>`<span class="xc x-${c.k}" style="--d:${(j*16+i)*9}ms${c.bg?';background:'+c.bg:''}" title="${esc(c.t)}"></span>`).join('')}</div>`).join('')}</div>
${xr.step==='xray'?'<div class="xscan" aria-hidden="true"></div>':''}</div>
<div class="row xleg">${mode==='plain'?'<span><i style="background:#1f5560"></i>A block of work (hover for its name)</span>':`<span><i class="x-m"></i>${mode==='fix'?'Still manual':'Moving information between apps'}</span><span><i class="x-h"></i>People work</span>${mode==='fix'?'<span><i class="x-f"></i>Back to you</span>':''}`}</div>`;
}
// After a render, move the grid from its last colours to the new ones, so the week visibly changes.
function xrAnimate(){
  if(!xNext)return;const next=xNext;xNext=null;
  const els=[...document.querySelectorAll('.xgrid .xc')];if(els.length!==80){xPrev=next;return}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{els.forEach((el,i)=>{el.className='xc x-'+next[i].k;el.style.background=next[i].bg||'';el.title=next[i].t})}));
  xPrev=next;
}

function findView(){
  const R=XRAY_ROLES[xr.role],st=xr.step,plat=fsPlat();
  const STEPS=[['role','Role'],['week','Week'],['xray','X-ray'],['fix','Fix'],['why','Why']],at=STEPS.findIndex(s=>s[0]===st);
  const steps=`<ol class="xsteps" aria-label="Steps">${STEPS.map(([k,n],i)=>i<at?`<li class="done"><button data-act="xstep" data-v="${k}" aria-label="Back to step ${i+1}: ${n}"><span>${i+1}</span>${n}</button></li>`:`<li class="${i===at?'now':''}"${i===at?' aria-current="step"':''}><span>${i+1}</span>${n}</li>`).join('')}</ol>`;
  if(st==='role'){xPrev=null;
    return steps+`<div class="fshead"><p class="eyebrow">Week X-ray</p><h1>Where is your team losing time?</h1><p class="goal">Pick a role. We sketch a typical week, you fix the sketch, then we X-ray it for the hours lost moving information between apps.</p></div>
<div class="xroles">${Object.entries(XRAY_ROLES).map(([k,r])=>{const cells=[];r.blocks.forEach(([,h],i)=>{for(let x=0;x<h;x++)cells.push(XSH[i%XSH.length])});while(cells.length<40)cells.push(XSH[r.blocks.length%XSH.length]);
      return `<button class="xrole" data-act="xrole" data-id="${k}"><b>${esc(r.n)}</b><span class="note">${esc(r.d)}</span><span class="xmini" aria-hidden="true">${cells.slice(0,40).map(c=>`<i style="background:${c}"></i>`).join('')}</span><span class="c-auto">X-ray this role →</span></button>`}).join('')}</div>`;
  }
  const {bl,used,on}=xrBlocks(),ppl=xr.ppl[xr.role]??R.ppl,manual=bl.filter(b=>b.m),manualH=manual.reduce((a,b)=>a+b.h,0),back=bl.reduce((a,b)=>a+b.back,0);
  const mode=st==='week'?'plain':st==='xray'?'xray':'fix';
  const head={week:['Step 2 · A typical week','',`One ${R.n.toLowerCase()}’s week`,'Every block is half an hour. Adjust the list until it looks like a real week for one person.'],
    xray:['Step 3 · X-ray','',`${hfmt(manualH)} of 40 hours go to moving information between apps`,`That is ${Math.round(manualH/40*100)}% of a ${R.n.toLowerCase()}’s week spent copying, chasing and re-typing. The coral blocks are the leaks.`],
    fix:['Step 4 · Give the time back','c-good',back>0?'Watch Friday come back':'Switch on the fixes','Each fix you switch on moves freed time to the end of the week. Green is time back for people work.'],
    why:['Step 5 · Why it matters','c-good','Time back is only worth what you do with it','Pick what the team will do with the hours, then the tasks to fix first.']}[st];
  let side='';
  if(st==='week'){
    const have=new Set(bl.map(b=>b.k)),opts=TASK_GROUPS.map(([g,ids])=>{const o=ids.filter(id=>!have.has(id));return o.length?`<optgroup label="${esc(g)}">${o.map(id=>`<option value="${id}">${esc(taskOf(id).n)}</option>`).join('')}</optgroup>`:''}).join('');
    side=`<div class="card xedit"><h2>Is this your week?</h2><p class="note">A starting sketch, not research data. Change the hours to match one person in this role.</p>
${bl.map(b=>`<div class="xrow"><i style="background:${XSH[b.i%XSH.length]}"></i><span class="xn"><b>${esc(b.n)}</b><span class="note">${b.m?esc(b.t.apps.join(' → ')):b.k==='else'?'Fills the rest of the 40 hours':'Work only people should do'}</span></span>${b.k==='else'?`<b class="xh">${hfmt(b.h)} h</b>`:`<button data-act="xadj" data-id="${esc(b.k)}" data-d="-1" aria-label="Fewer hours: ${esc(b.n)}">−</button><b class="xh">${hfmt(b.h)} h</b><button data-act="xadj" data-id="${esc(b.k)}" data-d="1" aria-label="More hours: ${esc(b.n)}">+</button>${b.added?`<button data-act="xdel" data-id="${esc(b.k)}" aria-label="Remove ${esc(b.n)}">×</button>`:''}`}</div>`).join('')}
${used>40?`<p class="c-warn" style="font-weight:700;margin:8px 0 0">That adds up to ${hfmt(used)} hours: more than a 40-hour week.</p>`:''}
${opts?`<div class="xaddrow"><label for="xadd" class="note">Something missing?</label><select id="xadd"><option value="">Add a task…</option>${opts}</select></div>`:''}</div>
<div class="card xppl"><span>People in this role</span><span class="stepper"><span><button data-act="xppl" data-d="-1" aria-label="Fewer people">−</button><b>${ppl}</b><button data-act="xppl" data-d="1" aria-label="More people">+</button></span></span></div>
<button class="btn xbig aq" data-act="xstep" data-v="xray">X-ray this week</button><button class="link" data-act="xstep" data-v="role">← Pick another role</button>`;
  }else if(st==='xray'){
    side=`<div class="card"><h2 class="xh2">Where it leaks</h2><ol class="xleaks">${manual.slice().sort((a,b)=>b.h-a.h).map(b=>`<li><div class="xlt"><b>${esc(b.n)}</b><b class="c-auto" style="white-space:nowrap">${hfmt(b.h)} h</b></div><div class="xchain">${b.t.apps.map((a,i)=>`<span>${esc(a)}</span>${i<b.t.apps.length-1?'<em aria-hidden="true">→</em>':''}`).join('')}</div><span class="note">${b.t.apps.length-1} hand-offs between apps</span></li>`).join('')}</ol></div>
<button class="btn xbig" data-act="xstep" data-v="fix">Give the time back →</button><button class="link" data-act="xstep" data-v="week">← Change the week</button>`;
  }else if(st==='fix'){
    const teamMo=back*ppl*4.33,fte=Math.round(teamMo/160*10)/10;
    const phrase=back>=8?'A whole day, every week.':back>=4?'Friday afternoon, every week.':back>=2?'Two hours of real work, every week.':back>0?'A start. Switch on more fixes.':'Switch on a fix to see the week change.';
    const verbs=['an','gen','act'].map(v=>[AI_VERB[v],manual.filter(b=>b.t.v===v).map(b=>b.n[0].toLowerCase()+b.n.slice(1))]).filter(x=>x[1].length);
    const D=['Connect the apps so records move on their own.','Rules send the invite, reminder or next step every time.','Reads, writes or acts where rules can’t.',`Turn on what you may already pay for, such as ${manual.slice(0,2).map(b=>platFeature(b.t,plat)).join('; ')}. Confirm with your vendor.`];
    side=`<div class="card xback"><span class="eyebrow c-ai" style="color:var(--good)">Back to each person</span><b class="xbn">${hfmt(back)} h</b><b>${phrase}</b><span class="xteam">× ${ppl} people ≈ ${fmt(Math.round(teamMo),0)} team hours a month, about ${fte} full-time ${fte===1?'person':'people'}’s worth of time.</span><span class="note">Estimate: your hours × a starting share per task. The pilot measures the real number.</span></div>
${LEVK.map((k,j)=>{const onK=!!xr.lev[k],gain=manual.reduce((a,b)=>a+b.h*b.t.share/100*b.t.mix[j]/100,0);
      return `<button class="xlev ${k}${onK?' on':''}" data-act="xlev" data-k="${k}" aria-pressed="${onK}"><span class="xlt"><b>${esc(j===3?'Already in '+platWord(plat):FIX[j].n)}</b><span>+${hfmt(gain)} h<i class="sw" aria-hidden="true"></i></span></span><span class="xld">${esc(D[j])}</span>${j===2&&verbs.length?`<span class="xverbs">${verbs.map(([v,ts])=>`<span><b>${v}</b> ${esc(ts.join(', '))}</span>`).join('')}</span>`:''}</button>`}).join('')}
<div class="row" style="gap:10px"><label for="xplat" class="note">Your platform</label><select id="xplat">${Object.entries(PSHORT).map(([k,n])=>`<option value="${k}" ${k===plat?'selected':''}>${esc(k==='other'?'Not sure / other':n)}</option>`).join('')}</select></div>
<button class="btn xbig gr" data-act="xstep" data-v="why" ${on.length?'':'disabled'}>${on.length?'What will you do with it? →':'Switch on at least one fix'}</button><button class="link" data-act="xstep" data-v="xray">← Back to the X-ray</button>`;
  }else{
    const ranked=manual.slice().sort((a,b)=>b.full-a.full),chosen=(xr.picks||ranked.slice(0,3).map(b=>b.k)).filter(k=>ranked.some(b=>b.k===k));
    const why={calls:`About ${Math.round(back*2)} extra 30-minute candidate calls a week, per person.`,speed:`${hfmt(back)} more hours a week to close offers the same day approvals land.`,managers:`A standing ${hfmt(Math.min(back,3))}-hour weekly block for manager check-ins.`,quality:'Time for structured interviews and proper reference checks.',load:`${hfmt(back)} fewer hours of after-hours catch-up, each week.`};
    const free=PILOT_MAX-activeCount(ucs);
    side=`<div class="card"><h2 class="xh2">What will they do with ${hfmt(back)} h a week?</h2><div class="xopts">${XR_WHY.map(([k,n])=>`<button class="xopt${xr.why===k?' on':''}" data-act="xwhy" data-v="${k}" aria-pressed="${xr.why===k}"><b>${esc(n)}</b>${xr.why===k?`<span class="c-good">${esc(why[k])}</span>`:''}</button>`).join('')}</div></div>
<div class="card"><h2 class="xh2">Fix these first</h2><p class="note" style="margin:0 0 8px">Up to five run at once. The biggest leaks are picked for you.${free<PILOT_MAX?` ${free} of ${PILOT_MAX} pilot slots are free; the rest wait in the parking lot.`:''}</p><div class="xopts">${ranked.map(b=>{const p=chosen.includes(b.k),run=runFor(b.t);
      return `<button class="xopt row2${p?' on':''}" data-act="xpick" data-id="${esc(b.k)}" aria-pressed="${p}" ${run||(!p&&chosen.length>=5)?'disabled':''}><b>${p?'✓':'+'} ${esc(b.n)}</b><span class="c-good">${run?'already in your pilot':'≈ '+hfmt(b.back)+' h back'}</span></button>`}).join('')}</div></div>
<button class="btn xbig" data-act="xstart" ${xr.why&&chosen.some(k=>!runFor(taskOf(k)))?'':'disabled'}>Start the pilot →</button><button class="link" data-act="xstep" data-v="fix">← Back to the fixes</button>`;
  }
  return steps+`<div class="xlay"><div class="xmain"><p class="eyebrow ${head[1]}">${head[0]}</p><h1 class="xh1">${esc(head[2])}</h1><p class="goal">${esc(head[3])}</p>${xrGrid(bl,mode)}</div><div class="xside">${side}</div></div>`;
}

function fromTask(t,plat,o){
  const tp=T.find(x=>x.id===t.tpl)||T.find(x=>x.id==='task');
  const u=fromTpl(tp,plat),h=o.h,p=o.p,sh=t.share,base=h*p,fixes=o.fixes;
  u.name=t.n;u.task=t.id;u.users=p;
  u.kpi={n:'Team hours a week on this task',u:'hours',dir:'down',base,target:Math.round(base*(1-sh/100)*10)/10,thr:Math.max(10,Math.round(sh/2))};
  u.problem=`Today about ${fmt(base)} team hours a week (${h} each × ${p} people) go into this task, moving between ${t.apps.join(' → ')}. Hand-offs: ${t.hops.join(', ')}.${o.why?` Why it matters: ${o.why.toLowerCase()}.`:''} Also watch: ${t.kpi2}. Starting numbers are the team’s own estimate from the Week X-ray; replace them with measured data in Baseline.`;
  u.roi.users=p;u.roi.h=Math.round(h*sh/100*10)/10;
  const lens=['int','auto','ai'],items=fixes.filter(j=>j<3).map(j=>[lens[j],t.L[j],'',j===1?'S':'M',j===2?2:1]);
  if(fixes.includes(3))items.push(['auto','Turn on what you already have: '+platFeature(t,plat),'','S',1]);
  u.bd={steps:t.hops.map((x,j)=>[`${x[0].toUpperCase()+x.slice(1)} (${t.apps[j]} → ${t.apps[j+1]})`,'']),share:{int:t.mix[0],ai:t.mix[2],auto:100-t.mix[0]-t.mix[2]},items};
  u.est={h,p,share:sh,mo:taskMo(h,p),back:taskBack(h,p,sh)};
  return u;
}
const plog=(u,msg)=>{(u.pilot.log=u.pilot.log||[]).push({at:Date.now(),msg,...(mode==='cloud'&&me?.email?{by:me.email}:{})})};
function pilotJoin(u,fixes,v){
  const active=hasSlot(ucs);
  u.pilot={st:active?'active':'parked',fixes:fixes||[0,1,2],v:v||'an',reason:active?'':'Waiting for a slot',dec:'',from:0,restarts:0,at:Date.now(),log:[]};
  plog(u,active?'Joined the pilot in an open slot.':'Joined the parking lot: all five slots were busy.');
}
function xrStart(){
  if(mode==='cloud'&&!canEdit()){toast('Viewers cannot start pilots.');return}
  const plat=fsPlat(),{bl,on}=xrBlocks(),R=XRAY_ROLES[xr.role],ppl=xr.ppl[xr.role]??R.ppl;
  const ranked=bl.filter(b=>b.m).sort((a,b)=>b.full-a.full),chosen=xr.picks||ranked.slice(0,3).map(b=>b.k);
  const why=(XR_WHY.find(w=>w[0]===xr.why)||[])[1];let n=0;
  for(const b of ranked.filter(b=>chosen.includes(b.k))){if(runFor(b.t))continue;
    const u=fromTask(b.t,plat,{h:b.h,p:ppl,fixes:on,why});pilotJoin(u,on,b.t.v);u.version=0;ucs.push(u);n++;
    if(mode==='cloud'){clearTimeout(saving[u.id]);saving[u.id]=1;push(u)}}
  if(!n)return;
  if(mode==='local')LS.set('proves:ucs',ucs);
  cur=ucs[ucs.length-1]?.id||cur;xr.step='role';xr.picks=null;xrSave();view='pilot';render();scrollTo({top:0});burst('Pilot started');
}

function pilotView(){
  const plat=fsPlat(),inP=ucs.filter(u=>u.pilot),act=inP.filter(u=>u.pilot.st==='active'),park=inP.filter(u=>u.pilot.st==='parked'),done=inP.filter(u=>u.pilot.st==='done'),others=ucs.filter(u=>!u.pilot);
  const head=`<div class="fshead"><p class="eyebrow c-ai">Prove it · Pilot board</p><h1>Your pilot</h1></div>`;
  if(!inP.length)return head+`<p class="goal">No pilot yet. Find the tasks that cost your team the most time, then start up to ${PILOT_MAX} at once.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="view" data-v="find">Find savings</button></div>${othersHtml(others)}`;
  const ed=canEdit(),open=PILOT_MAX-act.length,pan=pb.panel||{};
  const tags=u=>`<div class="row" style="gap:6px">${(u.pilot.fixes||[]).map(j=>`<span class="tag ${FIXC[j]}">${esc(fixName(u.pilot.v,j,u.plat))}</span>`).join('')}</div>`;
  const card=u=>{
    const r=calc(u),RU=rulesOf(u),wk=r.weeks,ready=wk>=RU.minWeeks,p=u.pilot,go=r.dec[0]==='Go to production',k=u.kpi;
    const fixP=pan.id===u.id&&pan.k==='fix',parkP=pan.id===u.id&&pan.k==='park';
    return `<div class="slot"><div class="slh"><b>${esc(u.name)}</b><span class="chip ${ready?'ok':''}">${ready?'Ready to decide':`Week ${wk} of ${RU.minWeeks}`}</span></div>
<div class="bar" aria-hidden="true"><i style="width:${Math.min(100,Math.round(wk/RU.minWeeks*100))}%"></i></div>
<p class="note" style="margin:0"><b class="ink">${fmt(num(k.base))} → ${fmt(num(k.target))} ${esc(k.u)}</b> · ${esc(k.n)} · ${isLocked(u)?'target locked':'target locks with the first weekly result'}</p>${tags(u)}
${p.restarts?`<p class="note" style="margin:0">Measurement restarted ${p.restarts} time${p.restarts===1?'':'s'}; only weeks since the last change count.</p>`:''}
${ready?`<div class="decbox"><p style="margin:0"><span class="pill ${r.dec[1]}">${esc(r.dec[0])}</span> <span class="note">is what the numbers say.</span></p>${ed?`<div class="row" style="gap:8px"><button class="btn sm" data-act="pdec" data-id="${esc(u.id)}" data-v="go" ${go?'':'disabled title="Go needs a clear result and a passed fairness check"'}>Go to production</button><button class="btn ghost sm" data-act="pdec" data-id="${esc(u.id)}" data-v="iterate">Iterate</button><button class="btn ghost sm" data-act="pdec" data-id="${esc(u.id)}" data-v="stop">Stop</button></div>`:''}</div>`:''}
<div class="row" style="gap:8px"><button class="btn ghost sm" data-act="pweek" data-id="${esc(u.id)}">Log this week</button><button class="btn ghost sm" data-act="open" data-id="${esc(u.id)}">Open stages</button>${ed?`<button class="btn ghost sm" data-act="pfix" data-id="${esc(u.id)}" aria-expanded="${fixP}">Change fixes</button><button class="btn ghost sm warmb" data-act="ppark" data-id="${esc(u.id)}" aria-expanded="${parkP}">Park it</button>`:''}</div>
${fixP?`<div class="decbox">${[0,1,2,3].map(j=>{const on=pb.draft.includes(j);return `<button class="laneb sm ${FIXC[j]}${on?' on':''}" data-act="pfixt" data-j="${j}" aria-pressed="${on}"><span class="lt"><b>${esc(fixName(p.v,j,u.plat))}</b><span>${on?'✓ In':'Skip'}</span></span></button>`}).join('')}<p class="note c-warn" style="margin:0">Saving restarts this use case’s measurement, because it is now a different change. The others keep running.</p><div class="row" style="gap:8px"><button class="btn sm" data-act="pfixsave" data-id="${esc(u.id)}">Save and restart</button><button class="btn ghost sm" data-act="pclose">Cancel</button></div></div>`:''}
${parkP?`<div class="decbox"><p class="note" style="margin:0">Why park it? Its numbers are kept; weekly results pick up again when it comes back.</p><div class="row" style="gap:6px">${PILOT_REASONS.map(x=>`<button class="tpill sm${pb.reason===x?' on':''}" data-act="preason" data-v="${esc(x)}" aria-pressed="${pb.reason===x}">${esc(x)}</button>`).join('')}</div><div class="row" style="gap:8px"><button class="btn sm" data-act="pparkgo" data-id="${esc(u.id)}" ${pb.reason?'':'disabled'}>Park it</button><button class="btn ghost sm" data-act="pclose">Cancel</button></div></div>`:''}
</div>`};
  const pcard=u=>{const swapP=pan.id===u.id&&pan.k==='swap',r=calc(u);return `<div class="slot parked"><b>${esc(u.name)}</b><span class="note c-warn">Paused at week ${r.weeks} · ${esc(u.pilot.reason)}</span>${tags(u)}
${ed?`<div class="row" style="gap:8px"><button class="btn sm warm" data-act="presume" data-id="${esc(u.id)}">${open>0?'Resume':'Swap in'}</button><button class="btn ghost sm" data-act="open" data-id="${esc(u.id)}">Open stages</button><button class="btn ghost sm" data-act="pdrop" data-id="${esc(u.id)}">Drop</button></div>`:''}
${swapP?`<div class="decbox"><p class="note" style="margin:0">All five slots are busy. Park which one instead?</p>${act.map(a=>`<button class="btn ghost sm" data-act="pswap" data-id="${esc(u.id)}" data-out="${esc(a.id)}" style="justify-content:flex-start">${esc(a.name)} <span class="note">· week ${calc(a).weeks}</span></button>`).join('')}<button class="link" data-act="pclose">Cancel</button></div>`:''}</div>`};
  const empty=Array.from({length:Math.max(0,open)},(_,i)=>`<div class="slot empty"><b class="note">Open slot ${act.length+i+1}</b>${ed?park.slice(0,2).map(u=>`<button class="btn ghost sm warmb" data-act="presume" data-id="${esc(u.id)}">Resume: ${esc(u.name)}</button>`).join(''):''}<button class="btn ghost sm" data-act="view" data-v="find">Find a new use case →</button></div>`).join('');
  const hist=inP.flatMap(u=>(u.pilot.log||[]).map(l=>({...l,n:u.name}))).sort((a,b)=>b.at-a.at);
  const back=act.reduce((a,u)=>a+(u.est?.back||0),0);
  return head+`<div class="row" style="gap:10px"><span class="chip act">${act.length} of ${PILOT_MAX} active</span><span class="chip">${park.length} parked</span><span class="chip">${done.length} decided</span>${back?`<span class="note">≈ ${fmt(back,0)} team hours a month back if the active ones hit their estimates</span>`:''}</div>
${open>0?`<p class="c-warn" style="margin:12px 0 0;font-weight:700">${open} slot${open===1?' is':'s are'} open. The goal is five running at once: resume one from the parking lot or add a new one.</p>`:''}
<h2 class="fsh2">Active</h2><div class="slots">${act.map(card).join('')}${empty}</div>
${park.length?`<h2 class="fsh2">Parking lot</h2><p class="goal" style="margin:-4px 0 12px">Paused, not dropped. Resume where it stopped, or swap it with an active one.</p><div class="slots">${park.map(pcard).join('')}</div>`:''}
${done.length?`<h2 class="fsh2">Decided</h2><ul class="donel">${done.map(u=>`<li><a href="#" data-act="open" data-id="${esc(u.id)}">${esc(u.name)}</a><span class="${u.pilot.dec==='Go to production'?'c-good':'note'}">${esc(u.pilot.dec)}</span></li>`).join('')}</ul>`:''}
${othersHtml(others)}
<div style="margin-top:22px"><button class="link" data-act="plog" aria-expanded="${pb.log}">${pb.log?'Hide':'Show'} pilot history (${hist.length})</button>${pb.log?`<ol class="histl">${hist.slice(0,60).map(l=>`<li><span class="note">${esc(dstr(l.at))}${l.by?' · '+esc(l.by):''} ·</span> <b>${esc(l.n)}</b>: ${esc(l.msg)}</li>`).join('')}</ol>`:''}</div>`;
}
function othersHtml(others){
  if(!others.length)return '';
  return `<details class="card others"><summary>Your other use cases (${others.length})</summary><ul class="donel">${others.map(u=>`<li><a href="#" data-act="open" data-id="${esc(u.id)}">${esc(u.name)}</a>${canEdit()?`<button class="btn ghost sm" data-act="padd" data-id="${esc(u.id)}">Add to pilot</button>`:''}</li>`).join('')}</ul></details>`;
}
const pilotSummary=()=>{const inP=ucs.filter(u=>u.pilot);if(!inP.length)return '';const act=inP.filter(u=>u.pilot.st==='active');const back=act.reduce((a,u)=>a+(u.est?.back||0),0);
  return `<div class="card"><div class="kpis"><div><span>Pilot use cases active</span><b>${act.length} of ${PILOT_MAX}</b></div><div><span>Parked</span><b>${inP.filter(u=>u.pilot.st==='parked').length}</b></div><div><span>Team hours a month back <span class="note">estimate for active ones, until measured</span></span><b>≈ ${fmt(back,0)}</b></div></div><p class="note" style="margin:10px 0 0"><button class="link" data-act="view" data-v="pilot">Open the pilot board</button></p></div>`};
const keepFocus=sel=>{const el=document.querySelector(sel);if(el)el.focus({preventScroll:true})};

function render(){
  const u=U();
  if(STAGE_VIEWS.includes(view))lastStage=view;
  if(WS_VIEWS.includes(view)&&!u)view='find';
  document.body.dataset.view=view;document.body.dataset.mode=mode;
  orgBox();acctBox();orbits();
  document.querySelectorAll('#views button').forEach(b=>b.classList.toggle('on',b.dataset.v===view||(b.dataset.v==='pilot'&&WS_VIEWS.includes(view))));
  const m=$('#main');
  if(view==='signin'){m.innerHTML=signinView();return}
  if(view==='legal'){m.innerHTML=legalView();return}
  if(view==='method'){m.innerHTML=methodView();return}
  if(view==='guide'){m.innerHTML=guideView();return}
  if(view==='team'){teamView(m);return}
  if(view==='usage'){usageView(m);return}
  if(view==='feedback'){feedbackView(m);return}
  if(view==='portfolio'){m.innerHTML=pilotSummary()+portfolio();return}
  if(view==='find'){m.innerHTML=findView();xrAnimate();return}
  if(view==='pilot'){m.innerHTML=pilotView();return}
  if(view==='start'){m.innerHTML=startView();return}
  if(view==='lab'){m.innerHTML=(lab.suggest?suggestForm():'')+reviewList()+labView()+`<p class="note" style="margin-top:18px">${NOTICE_IDEAS} <a href="#" data-act="view" data-v="legal">Disclosures</a></p>`;loadComm();return}
  ensure(u);
  let body;
  if(view==='bd')body=bdPanel(u);
  else if(view==='bl')body=blPanel(u);
  else if(view==='scorecard')body=scorecard(u);
  else{const s=ST.find(x=>x.k===view)||ST[0],i=ST.indexOf(s);
    const del=canEdit()?`<button class="btn ghost sm" data-act="del">${armed===u.id?'Click again to delete':'Delete use case'}</button>`:'';
    body=`<div class="stagehead"><b class="L">${s.n[0]}</b><div><h2>${s.n}</h2><p class="goal">${esc(s.goal)}</p></div></div><div class="meta"><span class="note">Stage ${i+1} of 6 · ${esc(s.w)} · <button class="link" data-act="guide" data-k="${s.k}">How this stage works</button></span>${del}</div>${u.sample?'<p class="sample">Worked example with sample numbers.</p>':''}${P[s.k](u)}<div class="row navrow"><button class="btn ghost" data-act="prev" ${i===0?'hidden':''}>← ${i?ST[i-1].n:''}</button><button class="btn" data-act="next">${s.k==='s'?'See the scorecard →':ST[i+1].n+' →'}</button></div>`}
  m.innerHTML=`<div data-c="hero"></div><div class="panel">${body}</div>`;
  outs();
  if(!canEdit())m.querySelectorAll('.panel [data-k],[data-act=addrow],[data-act=delrow],[data-act=additem],[data-act=delitem],[data-act=addstep],[data-act=delstep]').forEach(e=>e.disabled=true);
  if(u.bl.locked&&view==='bl')m.querySelectorAll('.blf [data-k],.blf [data-act]').forEach(e=>e.disabled=true);
  if(view==='o'&&num(u.pilot?.from)>0){const t=m.querySelector('[data-act=addrow][data-l=log]');if(t)t.insertAdjacentHTML('beforebegin',`<p class="note">The fixes changed after week ${u.pilot.from}, so the decision counts weeks ${u.pilot.from+1} onward. Earlier weeks stay on record.</p>`)}
  if(isLocked(u))m.querySelectorAll(LOCK_SEL).forEach(e=>{e.disabled=true;e.title='Locked when the pilot started'});
  m.querySelectorAll('[data-k^="guards."]').forEach(e=>{const x=e.dataset.k.match(/^guards\.(\d+)\.(base|limit)$/);if(x&&guardIsDefault(u,+x[1],x[2])){e.classList.add('isdflt');e.title='Starting suggestion from the template. Replace it with your own number.'}});
}
function outs(){
  const u=U();if(!u)return;ensure(u);const r=calc(u);
  document.querySelectorAll('[data-c]').forEach(el=>{const k=el.dataset.c;
    if(k.startsWith('sv_')){el.textContent=u.sc[k.slice(3)];return}
    if(C[k])el.innerHTML=C[k](u,r)});
  orbits();drawChart();
}

/* ---------- events ---------- */
function setPath(o,p,v){const k=p.split('.');let x=o;for(let i=0;i<k.length-1;i++){if(x[k[i]]==null)x[k[i]]=/^\d+$/.test(k[i+1])?[]:{};x=x[k[i]]}x[k[k.length-1]]=v}
const toPanel=()=>{const p=document.querySelector('.panel');if(p)p.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
$('#main').addEventListener('input',e=>{
  if(e.target.id==='pt-text'){const had=!!lab.pt.text.trim();lab.pt.text=e.target.value;if(!lab.pt.text.trim()||!had)lab.pt.q={};const r=$('#pt-out');if(r)r.innerHTML=ptOut();return}
  const el=e.target,p=el.dataset.k;const u=U();if(!p||!u)return;
  if(mode==='cloud'&&!canEdit())return;
  let v=el.type==='checkbox'?(el.checked?1:0):el.type==='number'?(el.value===''?'':+el.value):el.type==='range'?+el.value:el.value;
  const before=calc(u).prog;
  setPath(u,p,v);
  if(p.startsWith('sc.'))u.scd=1;
  if(p.startsWith('log.')&&!u.kpiLock&&pilotStarted(u)){u.kpiLock={at:Date.now(),...lockSnapshot(u)};(u.kpiLog=u.kpiLog||[]).push({kind:'lock',at:u.kpiLock.at});toast('Target, pass mark and guardrail limits are now locked for this pilot.')}
  if(/^kpi\.(base|target|thr)$/.test(p)){const lab=el.closest('label'),tag=lab?.querySelector('.dflt');if(tag&&!kpiIsDefault(u,p.slice(4)))tag.remove()}
  if(/^guards\.\d+\.(base|limit)$/.test(p)){const x=p.split('.');el.classList.toggle('isdflt',guardIsDefault(u,+x[1],x[2]))}
  if(p.startsWith('roi.')){u.roiAt=Date.now();const k=p.slice(4),lab=el.closest('label'),tag=lab?.querySelector('.dflt'),d=roiDefaults(u)[k];if(lab&&d!=null){const isD=Number(v)===d;if(!isD&&tag)tag.remove();else if(isD&&!tag&&k!=='other'&&!u.roiOk){const t=document.createElement('span');t.className='dflt';t.title='Placeholder value. Replace it with your own.';t.textContent='default';el.before(t)}}}
  if(p.startsWith('gates.')){const k=p.split('.')[1],a=calc(u).prog[k];if(a[0]===a[1]&&before[k][0]<before[k][1]){const i=ST.findIndex(s=>s.k===k);burst(i<5?`${ST[i].n} complete`:'Fully proven')}}
  if(p==='tpl'){const t=tplOf(u);u.kpi={n:t.kpi[0],u:t.kpi[1],dir:t.kpi[2],base:t.kpi[3],target:t.kpi[4],thr:t.kpi[5]};u.guards=t.g.map(g=>({n:g[0],u:g[1],dir:g[2],base:g[3],limit:g[4],res:''}));u.roi.h=t.h;u.roi.dd=t.dd;u.bd=bdFrom(t.id);save(u);render();return}
  if(p==='plat'||p==='design'){save(u);render();return}
  save(u);outs();
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;const u=U();
  if(b.tagName==='A'||b.tagName==='a')e.preventDefault();
  if(a!=='del')armed=null;
  const fresh=()=>{save(u);render()};
  if(a==='stage'){view=b.dataset.s||lastStage;render();toPanel()}
  else if(a==='ws'){view=b.dataset.v==='ws'?lastStage:b.dataset.v;render();toPanel()}
  else if(a==='view'){view=b.dataset.v;render();scrollTo({top:0})}
  else if(a==='open'){cur=b.dataset.id;if(!WS_VIEWS.includes(view))view='p';render();scrollTo({top:0})}
  else if(a==='new'){const t=T.find(x=>x.id===b.dataset.t);add(fromTpl(t,$('#newplat')?.value||myPlat()||'workday'))}
  else if(a==='example'){const ex=b.dataset.v&&ucs.find(x=>x.sample);if(ex){cur=ex.id;view=b.dataset.v;render();scrollTo({top:0})}else add(example(),b.dataset.v||'p')}
  else if(a==='loadhist'&&u&&mode==='cloud'){const el=$('#histbody');if(!el)return;el.innerHTML='<p class="note">Loading…</p>';try{el.innerHTML=histHtml(await api('GET',`/orgs/${org}/usecases/${encodeURIComponent(u.id)}/history`))}catch(err){el.innerHTML=`<p class="note">Could not load the history: ${esc(err.message)}</p>`}}
  else if(a==='kpiok'&&u){u.kpiOk=1;fresh();burst('Starting numbers confirmed')}
  else if(a==='kpiunlock'&&u&&u.kpiLock){const reason=($('#kpi-reason')?.value||'').trim();if(reason.length<10){toast('Write a short reason first, so the change stays explainable.');$('#kpi-reason')?.focus();return}(u.kpiLog=u.kpiLog||[]).push({kind:'unlock',at:Date.now(),reason,before:lockSnapshot(u),...(mode==='cloud'&&me?.email?{by:me.email}:{})});u.kpiLock={...u.kpiLock,open:true};fresh()}
  else if(a==='kpirelock'&&u&&u.kpiLock){const prev=[...(u.kpiLog||[])].reverse().find(x=>x.kind==='unlock')?.before||u.kpiLock,now=lockSnapshot(u),ch=[];if(String(prev.target)!==String(now.target))ch.push(`target ${fmt(num(prev.target))} → ${fmt(num(now.target))}`);if(String(prev.thr)!==String(now.thr))ch.push(`pass mark ${fmt(num(prev.thr),0)}% → ${fmt(num(now.thr),0)}%`);if(prev.dir!==now.dir)ch.push('direction changed');if(JSON.stringify(prev.limits)!==JSON.stringify(now.limits))ch.push('guardrail limits changed');if(JSON.stringify(prev.rules)!==JSON.stringify(now.rules))ch.push(`decision rules changed`);u.kpiLog.push({kind:'relock',at:Date.now(),diff:ch.join('; '),...(mode==='cloud'&&me?.email?{by:me.email}:{})});u.kpiLock={at:Date.now(),...now};fresh();burst('Locked again')}
  else if(a==='roiok'&&u){u.roiOk=1;u.roiAt=Date.now();fresh();burst('Estimate confirmed')}
  else if(a==='editvalue'){if(b.dataset.id&&b.dataset.id!==cur)cur=b.dataset.id;view='v';render();const c=document.getElementById('valuemodel');if(c){c.scrollIntoView({behavior:'smooth',block:'start'});const f=c.querySelector('label:has(.dflt) input')||c.querySelector('input');setTimeout(()=>f?.focus({preventScroll:true}),400);c.classList.add('flash');setTimeout(()=>c.classList.remove('flash'),1600)}}
  else if(a==='gtab'){const n=+b.dataset.i;if(n>=0&&n<GUIDE.length){guideTab=n;guideSeen.add(n);render();const t=document.getElementById('gt-'+GUIDE[n].k);t?.focus({preventScroll:true});t?.scrollIntoView({block:'nearest',inline:'center'})}}
  else if(a==='gall'){guideAll=!guideAll;if(!guideList().includes(guideTab))guideTab=0;render();keepFocus('[data-act=gall]')}
  else if(a==='guide'){const n=GUIDE.findIndex(x=>x.k===b.dataset.k);guideTab=n<0?0:n;guideSeen.add(guideTab);view='guide';render();scrollTo({top:0})}
  else if(a==='next'){const i=ST.findIndex(s=>s.k===view);view=i<5?ST[i+1].k:'scorecard';render();toPanel()}
  else if(a==='prev'){const i=ST.findIndex(s=>s.k===view);view=ST[Math.max(0,i-1)].k;render();toPanel()}
  else if(a==='addrow'&&u){(u[b.dataset.l]=u[b.dataset.l]||[]).push(ROWS[b.dataset.l]());fresh()}
  else if(a==='delrow'&&u){u[b.dataset.l].splice(+b.dataset.i,1);fresh()}
  else if(a==='additem'&&u){u.bd.items.push([b.dataset.l,'','','S',1]);fresh()}
  else if(a==='delitem'&&u){u.bd.items.splice(+b.dataset.i,1);fresh()}
  else if(a==='addstep'&&u){u.bd.steps.push(['','']);fresh()}
  else if(a==='delstep'&&u){u.bd.steps.splice(+b.dataset.i,1);fresh()}
  else if(a==='addcomp'&&u){u.bl.comps.push({n:'',count:'',med:''});fresh()}
  else if(a==='pickcomp'&&u){u.bl.pick=+b.dataset.i;fresh()}
  else if(a==='lockbl'&&u){const s=blCalc(u);if(s.med==null)return;const ver=u.bl.versions.length+1,v=Math.round(s.med*10)/10;u.bl.locked={v,at:today(),ver,n:s.n||null,src:u.bl.report||u.bl.src};u.bl.versions.push(u.bl.locked);u.kpi.base=v;fresh();burst('Baseline locked')}
  else if(a==='unlock'&&u){u.bl.locked=null;fresh();toast(`Make your changes, then lock version ${u.bl.versions.length+1}.`)}
  else if(a==='del'&&u){if(armed===u.id){armed=null;remove(u)}else{armed=u.id;b.textContent='Click again to delete'}}
  else if(a==='copyhyp'||a==='copymd'){const txt=a==='copymd'?md(u):(document.querySelector('.hyp')?.textContent||'');try{await navigator.clipboard.writeText(txt);b.textContent='Copied'}catch(err){b.textContent='Select the text to copy'}}
  else if(a==='dl'&&u){const url=URL.createObjectURL(new Blob([md(u)],{type:'text/markdown'}));const x=document.createElement('a');x.href=url;x.download=(u.name.replace(/[^\w\- ]+/g,'').trim()||'scorecard')+'.md';document.body.appendChild(x);x.click();x.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  /* Find savings and the pilot board */
  else if(a==='xrole'){xr.role=b.dataset.id;xr.step='week';xr.picks=null;xr.lev={int:false,auto:false,ai:false,plat:false};xrSave();render();scrollTo({top:0})}
  else if(a==='xstep'){xr.step=b.dataset.v;xrSave();render();scrollTo({top:0})}
  else if(a==='xadj'){const k=xr.role+':'+b.dataset.id,blk=XRAY_ROLES[xr.role].blocks.find(x=>x[0]===b.dataset.id),cur0=xr.adj[k]??(blk?blk[1]:2);xr.adj[k]=Math.max(0,Math.min(30,cur0+ +b.dataset.d));xrSave();render();keepFocus(`[data-act=xadj][data-id="${b.dataset.id}"][data-d="${b.dataset.d}"]`)}
  else if(a==='xdel'){xr.add[xr.role]=(xr.add[xr.role]||[]).filter(x=>x!==b.dataset.id);delete xr.adj[xr.role+':'+b.dataset.id];xrSave();render()}
  else if(a==='xppl'){const R=XRAY_ROLES[xr.role];xr.ppl[xr.role]=Math.max(1,Math.min(500,(xr.ppl[xr.role]??R.ppl)+ +b.dataset.d));xrSave();render();keepFocus(`[data-act=xppl][data-d="${b.dataset.d}"]`)}
  else if(a==='xlev'){const k=b.dataset.k;xr.lev[k]=!xr.lev[k];xrSave();render();keepFocus(`[data-act=xlev][data-k=${k}]`)}
  else if(a==='xwhy'){xr.why=b.dataset.v;xrSave();render();keepFocus(`[data-act=xwhy][data-v=${b.dataset.v}]`)}
  else if(a==='xpick'){const {bl}=xrBlocks(),ranked=bl.filter(x=>x.m).sort((p,q)=>q.full-p.full),cur0=xr.picks||ranked.slice(0,3).map(x=>x.k),id=b.dataset.id;xr.picks=cur0.includes(id)?cur0.filter(x=>x!==id):cur0.length<PILOT_MAX?cur0.concat(id):cur0;xrSave();render();keepFocus(`[data-act=xpick][data-id="${id}"]`)}
  else if(a==='xstart'){xrStart()}
  else if(/^p(fix|fixt|fixsave|park|reason|parkgo|resume|swap|drop|dec|add)$/.test(a)&&mode==='cloud'&&!canEdit()){toast('Viewers cannot change the pilot.')}
  else if(a==='pweek'){cur=b.dataset.id;view='o';render();toPanel()}
  else if(a==='pclose'){pb.panel=null;render()}
  else if(a==='plog'){pb.log=!pb.log;render();keepFocus('[data-act=plog]')}
  else if(a==='pfixt'){const j=+b.dataset.j;pb.draft=pb.draft.includes(j)?pb.draft.filter(x=>x!==j):pb.draft.concat(j).sort();render();keepFocus(`[data-act=pfixt][data-j="${j}"]`)}
  else if(a==='preason'){pb.reason=b.dataset.v;render();keepFocus(`[data-act=preason][data-v="${b.dataset.v}"]`)}
  else if(/^p(fix|fixsave|park|parkgo|resume|swap|drop|dec|add)$/.test(a)){
    const x=ucs.find(v=>v.id===b.dataset.id);if(!x)return;const name=v=>fixName(x.pilot?.v,v,x.plat);
    if(a==='padd'){if(x.pilot)return;pilotJoin(x,[0,1,2],'an')}
    else if(a==='pfix'){pb.panel=pb.panel?.id===x.id&&pb.panel.k==='fix'?null:{id:x.id,k:'fix'};pb.draft=[...(x.pilot.fixes||[])];render();return}
    else if(a==='ppark'){pb.panel=pb.panel?.id===x.id&&pb.panel.k==='park'?null:{id:x.id,k:'park'};pb.reason='';render();return}
    else if(a==='pfixsave'){if(!pb.draft.length){toast('Keep at least one fix.');return}x.pilot.fixes=[...pb.draft];x.pilot.from=(x.log||[]).length;x.pilot.restarts=(x.pilot.restarts||0)+1;plog(x,`Fixes changed to ${pb.draft.map(name).join(', ')}. Measurement restarted; earlier weeks no longer count toward the decision.`)}
    else if(a==='pparkgo'){if(!pb.reason)return;x.pilot.st='parked';x.pilot.reason=pb.reason;plog(x,`Parked at week ${calc(x).weeks} (${pb.reason}).`)}
    else if(a==='presume'){if(!hasSlot(ucs)){pb.panel={id:x.id,k:'swap'};render();return}x.pilot.st='active';x.pilot.reason='';plog(x,`Resumed at week ${calc(x).weeks}.`)}
    else if(a==='pswap'){const y=ucs.find(v=>v.id===b.dataset.out);if(!y||y.pilot?.st!=='active')return;y.pilot.st='parked';y.pilot.reason='Swapped out for '+x.name;plog(y,`Parked at week ${calc(y).weeks} to make room for ${x.name}.`);x.pilot.st='active';x.pilot.reason='';plog(x,`Swapped in at week ${calc(x).weeks}, in place of ${y.name}.`);save(y)}
    else if(a==='pdrop'){x.pilot.st='done';x.pilot.dec='Dropped';plog(x,'Dropped. Its record is kept.')}
    else if(a==='pdec'){const r=calc(x),v=b.dataset.v;
      if(v==='go'&&r.dec[0]!=='Go to production'){toast('Go needs a clear result and a passed fairness check.');return}
      if(v==='iterate'){x.pilot.from=(x.log||[]).length;x.pilot.restarts=(x.pilot.restarts||0)+1;plog(x,`Iterate at week ${r.weeks}: adjust it and run again. Measurement restarted.`)}
      else{x.pilot.st='done';x.pilot.dec=v==='go'?'Go to production':'Stopped';plog(x,`Decided “${x.pilot.dec}” at week ${r.weeks}. Its slot is open.`)}}
    pb.panel=null;save(x);render();
  }
  /* Idea Lab */
  else if(a==='setplat'){LS.set('proves:plat',b.dataset.p);render()}
  else if(a==='changeplat'){LS.del('proves:plat');render()}
  else if(a==='lens'){const l=b.dataset.l;lab.lens=lab.lens.includes(l)?lab.lens.filter(x=>x!==l):lab.lens.concat(l);render()}
  else if(a==='step'){lab.step=lab.step===b.dataset.s?'':b.dataset.s;render()}
  else if(a==='clearf'){lab.lens=[];lab.step='';render()}
  else if(a==='ptex'){lab.pt.text=b.dataset.v;lab.pt.q={};const ta=$('#pt-text');if(ta)ta.value=b.dataset.v;$('#pt-out').innerHTML=ptOut()}
  else if(a==='ptq'){const l=b.dataset.l,v=b.dataset.v;if(v==='u')delete lab.pt.q[l];else lab.pt.q[l]=v;$('#pt-out').innerHTML=ptOut()}
  else if(a==='ptstart'){ptStart()}
  else if(a==='addidea'){
    const it=allIdeas().find(x=>x.id===b.dataset.id);if(!it)return;
    const ex=ucs.find(x=>x.idea===it.id);if(ex){cur=ex.id;view='bd';render();return}
    const mp=myPlat(),plat=mp&&mp!=='other'?mp:(it.plat!=='other'?it.plat:'workday');
    const t=T.find(x=>x.id===it.tpl)||T[0],nu=fromTpl(t,plat);
    nu.name=it.t;nu.idea=it.id;nu.problem=`Inspired by ${it.who}: ${it.proof}`;
    add(nu,'bd');toast('Added. Break it down next.');
    if(mode==='cloud'&&org)api('POST',`/ideas/${encodeURIComponent(it.id)}/adopt`,{orgId:org}).then(()=>loadComm(true)).catch(()=>{});
  }
  else if(a==='scoreideas'){const x=ucs.find(v=>!v.scd&&calc(v).prog.p[0]===0);if(x){cur=x.id;view='p';render();toPanel()}else toast(ucs.length?'Every idea is scored.':'Add an idea first.')}
  else if(a==='suggest'){lab.suggest=true;render();$('#suggest')?.scrollIntoView({block:'start'})}
  else if(a==='closesuggest'){lab.suggest=false;render()}
  else if(a==='sendidea'){
    if(mode!=='cloud'){toast('Sign in to share ideas with the community.');return}
    const g=i=>$('#'+i),lens=['auto','ai','int'].filter(l=>g('sg-'+l).checked);
    if(!g('sg-c1').checked||!g('sg-c2').checked||!g('sg-c3').checked){toast('Please confirm all three statements.');return}
    if(!g('sg-t').value.trim()||!g('sg-proof').value.trim()){toast('Add the idea and its result.');return}
    if(!lens.length){toast('Pick Automation, AI or Integration.');return}
    b.disabled=true;
    try{await api('POST','/ideas',{t:g('sg-t').value,step:g('sg-step').value,plat:g('sg-plat').value,industry:g('sg-ind').value,lens,proof:g('sg-proof').value,src:g('sg-src').value.trim(),company:g('sg-co').value,named:g('sg-named').checked,orgId:org});lab.suggest=false;toast('Thanks. Maintainers will review it before it is shared.');await loadComm(true);render()}
    catch(err){toast(err.message);b.disabled=false}
  }
  else if(a==='reviewidea'){try{await api('PATCH',`/ideas/${b.dataset.id}`,{status:b.dataset.s});await loadComm(true);render()}catch(err){toast(err.message)}}
  /* account */
  else if(a==='signin'){signIn()}
  else if(a==='signout'){signOut()}
  else if(a==='welcome'){LS.del('proves:local');mode='signedout';ucs=[];cur=null;view='signin';render();scrollTo({top:0})}
  else if(a==='local'){enterLocal()}
  else if(a==='createorg'){const n=$('#neworg').value.trim();if(!n){toast('Give the organization a name.');return}b.disabled=true;try{const o=await api('POST','/orgs',{name:n});me=await api('GET','/me');org=o.id;toast(`${o.name} is ready.`);await loadOrg()}catch(err){toast(err.message);b.disabled=false}}
  else if(a==='invite'){try{const r=await api('POST',`/orgs/${org}/invites`,{email:$('#invemail').value,role:$('#invrole').value});const link=`${back()}?invite=${encodeURIComponent(r.code)}`;$('#invout').innerHTML=`<p class="note">Share this link. It works once and expires ${esc(r.expires.slice(0,10))}.</p><div class="row"><input id="invlink" readonly value="${esc(link)}" style="flex:1"><button class="btn sm" data-act="copylink">Copy</button></div>`}catch(err){toast(err.message)}}
  else if(a==='copylink'){try{await navigator.clipboard.writeText($('#invlink').value);b.textContent='Copied'}catch(err){$('#invlink').select()}}
  else if(a==='rmmember'){if(b.dataset.armed){try{await api('DELETE',`/orgs/${org}/members/${b.dataset.sub}`);render()}catch(err){toast(err.message)}}else{b.dataset.armed=1;b.textContent='Click again to remove'}}
  else if(a==='sendfb'){const text=$('#fbtext').value.trim();if(!text){toast('Write a few words first.');return}b.disabled=true;try{await api('POST','/feedback',{kind:$('#fbkind').value,text,context:$('#fbctx').value,orgId:org});toast('Thanks. Your feedback is with the maintainers.');render()}catch(err){toast(err.message);b.disabled=false}}
  else if(a==='vote'){try{await api('POST',`/feedback/${b.dataset.id}/vote`);render()}catch(err){toast(err.message)}}
  else if(a==='triage'){const id=b.dataset.id;try{await api('PATCH',`/feedback/${id}`,{status:$('#st-'+id).value,response:$('#rs-'+id).value,public:$('#pb-'+id).checked});toast('Saved.')}catch(err){toast(err.message)}}
});
document.addEventListener('change',async e=>{if(e.target.id==='xplat'){LS.set('proves:plat',e.target.value);render();keepFocus('#xplat');return}if(e.target.id==='xadd'&&e.target.value){const id=e.target.value;(xr.add[xr.role]=xr.add[xr.role]||[]).push(id);xrSave();render();keepFocus('#xadd');return}if(e.target.id==='orgsel'){org=e.target.value;comm.loaded=false;try{await loadOrg()}catch(err){toast(err.message)}}});

/* ---------- boot ---------- */
function enterLocal(){mode='local';LS.set('proves:local',1);ucs=(LS.get('proves:ucs')||[]).map(ensure);cur=ucs[0]?.id||null;view=ucs.some(x=>x.pilot)?'pilot':'find';setStatus(CFG?'Saved in this browser only.':'Demo: your work stays in this browser.');render()}
async function loadOrg(){
  LS.set('proves:org',org);
  ucs=(await api('GET',`/orgs/${org}/usecases`)).map(ensure).sort((a,b)=>(a.created||0)-(b.created||0));
  cur=ucs.some(x=>x.id===cur)?cur:ucs[0]?.id||null;view=ucs.some(x=>x.pilot)?'pilot':'find';
  setStatus(canEdit()?'Changes save to your organization as you type.':'You have view-only access.');render();
}
async function enterCloud(){
  mode='cloud';
  try{me=await api('GET','/me')}catch(e){mode='signedout';view='signin';render();return}
  LS.del('proves:local');
  const code=sessionStorage.getItem('invite');
  if(code){sessionStorage.removeItem('invite');try{const o=await api('POST',`/invites/${encodeURIComponent(code)}/accept`,{});me=await api('GET','/me');org=o.id;toast(`You joined ${o.name}.`)}catch(e){toast('Invite: '+e.message)}}
  org=org||LS.get('proves:org');
  if(!me.orgs.some(o=>o.id===org))org=me.orgs[0]?.id||null;
  if(!org){ucs=[];cur=null;view='team';render();return}
  await loadOrg();
}
async function boot(){
  try{const r=await fetch('config.json',{cache:'no-store'});if(r.ok)CFG=await r.json()}catch(e){}
  try{const r=await fetch('version.json',{cache:'no-store'});if(r.ok){const v=await r.json();$('#ver').textContent=`Version ${String(v.sha||'').slice(0,7)}${v.built?' · built '+v.built.slice(0,10):''}`;if(v.liveUrl&&!CFG){const a=$('#live');a.href=v.liveUrl;a.hidden=false}}}catch(e){}
  if(!CFG)$('#demo').hidden=false;
  const q=new URLSearchParams(location.search);
  if(q.get('invite'))sessionStorage.setItem('invite',q.get('invite'));
  if(q.get('code')&&CFG){
    const p=JSON.parse(sessionStorage.getItem('pkce')||'{}');sessionStorage.removeItem('pkce');
    if(p.st===q.get('state')){try{tok=await tokenReq({grant_type:'authorization_code',code:q.get('code'),redirect_uri:back(),code_verifier:p.v});LS.set('proves:tok',tok)}catch(e){toast(e.message)}}
  }else tok=LS.get('proves:tok');
  if(location.search)history.replaceState(null,'',location.pathname);
  if(!CFG){enterLocal();return}
  if(tok){await enterCloud();return}
  if(sessionStorage.getItem('invite')){mode='signedout';view='signin';render();toast('Sign in to accept your invite.');return}
  if(LS.get('proves:local')){enterLocal();return}
  mode='signedout';view='signin';render();
}
setInterval(poll,30000);
document.addEventListener('visibilitychange',poll);
boot();
// Arrow keys move between guide tabs.
document.addEventListener('keydown',e=>{const t=e.target;if(!t.closest?.('.gtabs [role=tab]'))return;const k={ArrowRight:1,ArrowLeft:-1,Home:'h',End:'e'}[e.key];if(k==null)return;e.preventDefault();const L=guideList(),p=L.indexOf(guideTab),n=k==='h'?L[0]:k==='e'?L[L.length-1]:L[(p+k+L.length)%L.length];guideTab=n;guideSeen.add(n);render();document.getElementById('gt-'+GUIDE[n].k)?.focus()});
}
