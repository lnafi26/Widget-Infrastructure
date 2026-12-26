// First-party operations monitor. Public GitHub GETs; local diagnostics never leave device.
const MIN=60000,H=60*MIN,D=24*H;
const REPO="lnafi26/Widget-Infrastructure";
const API="https://api.github.com/repos/"+REPO+"/actions/workflows/",RUNS="https://api.github.com/repos/"+REPO+"/actions/runs?per_page=30";
const batchKey="operations.workflow-list.v1";
const WEB="https://github.com/"+REPO+"/actions";
const WORKFLOWS=[
  {id:"live-widgets.yml",label:"Live data",branch:"production",maxAge:2*H},
  {id:"ci.yml",label:"CI checks",branch:null,maxAge:null},
  {id:"diagnostics.yml",label:"Diagnostics",branch:null,maxAge:null}
];
const SOURCES=[["lunar","NASA Moon",H],["iss","ISS orbit",6*H],["stations","NOAA stations",30*D]];
const ACTIVE=["queued","in_progress","requested","waiting","pending"];
const BAD=["failure","timed_out","action_required","startup_failure","stale"];
const STATES=["success","failure","cancelled","skipped","neutral","unknown",...ACTIVE,...BAD];
function stamp(t,now){return Number.isSafeInteger(t)&&t>0&&t<=now;}
function state(r){
  if(ACTIVE.includes(r.status))return r.status;
  return r.status==="completed"&&STATES.includes(r.conclusion)?r.conclusion:"unknown";
}
function normalizeRuns(raw,w,now){
  if(!raw||!Array.isArray(raw.workflow_runs))throw Error("invalid dataset");
  if(!raw.workflow_runs.length)return {run:null};
  const r=raw.workflow_runs[0],at=Date.parse(r.updated_at);
  if(!Number.isSafeInteger(r.id)||r.id<=0||!stamp(at,now)||typeof r.status!=="string"||
    (w.branch&&r.head_branch!==w.branch))throw Error("invalid dataset");
  const branch=typeof r.head_branch==="string"?r.head_branch.slice(0,80):"unknown";
  return {run:{id:r.id,at,branch,state:state(r)}};
}
function validRun(v){
  return v&&Object.prototype.hasOwnProperty.call(v,"run")&&(v.run===null||
    (Number.isSafeInteger(v.run.id)&&v.run.id>0&&Number.isSafeInteger(v.run.at)&&v.run.at>0&&
     typeof v.run.branch==="string"&&v.run.branch.length<=80&&STATES.includes(v.run.state)));
}
function normalizeBatch(raw,now){
  if(!raw||!Array.isArray(raw.workflow_runs))throw Error("invalid dataset");
  const rows={};
  for(const w of WORKFLOWS){
    // API path is exact; production-only filter for the data publisher.
    const r=raw.workflow_runs.find(x=>x.path===".github/workflows/"+w.id&&(!w.branch||x.head_branch===w.branch));
    if(r)rows[w.id]=normalizeRuns({workflow_runs:[r]},w,now);
  }
  return rows;
}
function validBatch(v){
  return !!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>WORKFLOWS.some(w=>w.id===k)&&validRun(v[k]));
}
const runPolicy={interval:5*MIN,retryInterval:5*MIN,maxCacheAge:24*H,maxSourceAge:24*H,validate:validRun};
function workflowView(w,r,now){
  const run=r.value?.run;
  const stale=!stamp(r.fetchedAt,now)||now-r.fetchedAt>30*MIN;
  const offline=r.execution==="failure"||(r.execution==="cooldown"&&!!r.reason);
  const cache=stale||offline;
  let label="NO DATA",tone="gray";
  if(run&&stamp(run.at,now)){
    if(run.state==="success"){label="PASS";tone="green";}
    else if(BAD.includes(run.state)){label="FAIL";tone="red";}
    else if(ACTIVE.includes(run.state)){label=run.state==="in_progress"?"RUNNING":"QUEUED";tone="amber";}
    else if(run.state==="cancelled"||run.state==="skipped"){label=run.state.toUpperCase();tone="amber";}
    else {label="UNKNOWN";tone="gray";}
    if(w.maxAge&&now-run.at>w.maxAge&&tone!=="red"){label="OVERDUE";tone="amber";}
    if(cache&&tone==="red"){label="LAST FAIL";tone="amber";}
    else if(cache&&tone!=="gray"){label="CACHED";tone="amber";}
  }else if(r.value?.run===null&&!cache){label="NO RUN";}
  return {label:w.label,status:label,tone,checkedAt:r.fetchedAt||null,runAt:run?.at||null,
    branch:run?.branch||w.branch||"any",cache,reason:r.reason||null,runState:run?.state||null,
    url:run?WEB+"/runs/"+run.id:WEB+"/workflows/"+w.id};
}
function publicViews(doc,now){
  const checked=stamp(doc?.publishedAt,now)?doc.publishedAt:null;
  return SOURCES.map(([key,label,maxAge])=>{
    const row=doc?.health?.[key],actual=key==="lunar"?doc?.lunar?.frameAt:doc?.[key]?.sourceAt;
    const dataAt=stamp(actual,now)?actual:null;
    const reported=stamp(row?.sourceAt,now)?row.sourceAt:null;
    const at=dataAt||reported,execution=typeof row?.execution==="string"?row.execution:"unknown";
    const failure=execution!=="unknown"&&execution!=="success"&&execution!=="cooldown";
    let status=doc?.status==="missing"?"FEED OFFLINE":"NO DATA",tone="gray";
    if(checked){
      if(!at){status=row?"MISSING":"UNKNOWN";tone=status==="MISSING"?"red":"gray";}
      else if(now-at>maxAge){status="STALE";tone="amber";}
      else if(!dataAt||reported&&reported!==dataAt){status="INVALID";tone="red";}
      else if(failure){status="RETRY";tone="amber";}
      else if(execution==="unknown"){status="UNCONFIRMED";tone="amber";}
      else if(now-checked>2*H){status="OLD FEED";tone="amber";}
      else if(doc.execution==="failure"||doc.execution==="cooldown"&&doc.reason){status="CACHED";tone="amber";}
      else {status="FRESH";tone="green";}
    }
    return {label,status,tone,sourceAt:at,execution};
  });
}
function localViews(core,hub,geo,lunar,fm,now){
  const loc=hub.read("observer.v1",core.policies.location);
  const views=[["GPS",loc.status]];
  for(const [label,key,policy] of [["WX",core.weatherKey,core.policies.weather],["NWS",core.alertsKey,core.policies.alerts]]){
    const status=loc.value?hub.read(key(loc.value),policy).status:"missing";
    views.push([label,loc.status!=="fresh"&&status==="fresh"?(core.usableObserver(loc,now)?"saved":"stale"):status]);
  }
  const tide=geo.readTideView(core,hub,now,now+H,now);
  views.push(["TIDE",tide?(tide.location.gps?"fresh":"stale"):"missing"]);
  const cache=lunar.createCache(fm),image=cache.displayMetadata?cache.displayMetadata(now):cache.readDisplay(now);
  views.push(["MOON",image?.status||"missing"]);
  views.push(["ISS",hub.read(geo.keys.iss,geo.policies.iss).status]);
  return views.map(([label,status])=>({label,status,tone:status==="fresh"?"green":["stale","saved"].includes(status)?"amber":"gray"}));
}
function summary(workflows,publicRows,local){
  const rows=[...workflows,...publicRows,...local];
  if(!rows.some(r=>r.tone!=="gray"))return {label:"NO HEALTH DATA",tone:"gray"};
  if(workflows.some(r=>r.tone==="red"))return {label:"WORKFLOW FAILURE",tone:"red"};
  if(rows.some(r=>r.tone==="red"||r.tone==="amber"||r.tone==="gray"))return {label:"PARTIAL DEGRADATION",tone:"amber"};
  return {label:"ALL SYSTEMS NOMINAL",tone:"green"};
}
function age(at,now){
  if(!stamp(at,now))return "—";
  const n=Math.floor((now-at)/MIN);
  return n<60?n+"m":n<1440?Math.floor(n/60)+"h":Math.floor(n/1440)+"d";
}
async function requestJSON(url,headers,timeout=4){
  const r=new Request(url);
  r.headers=headers;r.timeoutInterval=timeout;r.onRedirect=()=>null;
  let timer,s;
  try{
    const task=r.loadString();
    s=typeof Timer==="undefined"?await task:await Promise.race([task,new Promise((_,reject)=>{
      timer=Timer.schedule(timeout*1000,false,()=>reject(Error("timeout")));
    })]);
  }catch(e){if(String(e?.message)==="timeout")throw e;throw Error("network unavailable");}
  finally{if(timer)timer.invalidate();}
  if(r.response?.statusCode!==200)throw Error("HTTP "+(r.response?.statusCode||0));
  if(typeof s!=="string"||s.length>2800000)throw Error("response too large");
  try{return JSON.parse(s);}catch(_){throw Error("invalid JSON");}
}
async function collect(core,hub,geo,source,lunar,fm,options={}){
  const now=options.clock||Date.now,fetch=options.getJSON||requestJSON;
  const deadline=now()+(options.background?2800:20000);
  const get=async(url,headers,timeout=4)=>{
    if(!options.background)return fetch(url,headers,timeout);
    const remaining=deadline-now();
    if(remaining<300)throw Error("refresh budget exhausted");
    const ms=Math.min(remaining,Math.ceil(timeout*1000));
    let timer;
    try{
      const task=fetch(url,headers,ms/1000);
      return typeof Timer==="undefined"?await task:await Promise.race([task,new Promise((_,reject)=>{
        timer=Timer.schedule(ms,false,()=>reject(Error("timeout")));
      })]);
    }finally{if(timer)timer.invalidate();}
  };
  const headers={"Accept":"application/vnd.github+json","User-Agent":"WidgetInfrastructure/1.2"};
  // One five-minute repository-level request instead of three. Preserve
  // existing provider throttling across release upgrades.
  const batchPolicy={...runPolicy,validate:validBatch};
  const oldThrottle=WORKFLOWS.map(w=>hub.attemptInfo?.("operations.workflow.v1."+w.id))
    .find(a=>a&&["HTTP 403","HTTP 429"].includes(a.reason)&&a.retryAt>now());
  const jobs=(async()=>{
    const batch=oldThrottle?{...hub.read(batchKey,batchPolicy),execution:"cooldown",reason:oldThrottle.reason}:
      await hub.refresh(batchKey,options.manual?{...batchPolicy,force:true,recover:true}:batchPolicy,async()=>({
        value:normalizeBatch(await get(RUNS,headers,options.background?2:4),now()),sourceAt:now()
      }));
    const rows=await Promise.all(WORKFLOWS.map(async w=>{
      const key="operations.workflow.v1."+w.id,prior=hub.read(key,runPolicy);
      const current=batch.value?.[w.id];
      if(current){
        // Only persist independently when the batch actually obtained a new result.
        if(batch.execution==="success"){
          await hub.refresh(key,{...runPolicy,interval:0,force:true,recover:true},async()=>({value:current,sourceAt:batch.fetchedAt}));
        }
        if(!prior.value||!prior.fetchedAt||batch.fetchedAt>=prior.fetchedAt)
          return workflowView(w,{...batch,value:current},now());
      }
      // A busy repo may have no CI run in its 30 latest records. Query the
      // individual workflow only if missing from a successfully refreshed list,
      // and only once an hour. Never fan out after a list failure or throttle.
      if(batch.execution==="success"&&!current&&(!prior.fetchedAt||now()-prior.fetchedAt>=H)){
        const r=await hub.refresh(key,{...runPolicy,interval:H,retryInterval:H},async()=>({
          value:normalizeRuns(await get(API+w.id+"/runs?per_page=1"+(w.branch?"&branch="+w.branch:""),headers),w,now()),sourceAt:now()
        }));
        return workflowView(w,r,now());
      }
      if(!current&&batch.execution==="success"&&prior.value)return workflowView(w,prior,now());
      return workflowView(w,{...prior,execution:batch.execution,reason:batch.reason},now());
    }));
    return rows;
  })();
  // Recover the shared public snapshot through two documented public endpoints.
  // Check schema inside the fetch attempt so an HTML/object/error response can
  // actually trigger the alternate endpoint instead of poisoning the shared cache.
  const retrieve=()=>source.retrieveWithFallback(geo,now,(url,headers)=>get(url,headers,url===source.URL?(options.manual&&!options.interactive?7:2):(options.manual&&!options.interactive?10:3)),options.decodeText);
  const publicJob=(async()=>{
    if(options.background)return source.syncCompact(core,hub,geo,now,(url,headers)=>get(url,headers,2));
    const initial=await source.sync(core,hub,geo,now(),retrieve,options.interactive===true);
    // An existing failed shared-cache attempt may have been made by a different
    // widget. Explicit in-app recovery may retry after the existing 60s minimum,
    // except during a known GitHub rate-limit or access restriction.
    if(options.manual&&initial.status==="missing"&&initial.execution==="cooldown"&&
       !["HTTP 429","HTTP 403"].includes(initial.reason)){
      return source.sync(core,hub,geo,now(),retrieve,true);
    }
    return initial;
  })();
  const results=await Promise.allSettled([jobs,publicJob]);
  const wf=results[0].status==="fulfilled"?results[0].value:WORKFLOWS.map(w=>workflowView(w,{},now()));
  const doc=results[1].status==="fulfilled"?results[1].value:null;
  const pub=publicViews(doc,now()),local=localViews(core,hub,geo,lunar,fm,now());
  return {workflows:wf,publicRows:pub,local,summary:summary(wf,pub,local),publishedAt:doc?.publishedAt||null,
    repositoryState:doc?.status||"missing",repositoryExecution:doc?.execution||"unknown",repositoryReason:doc?.reason||null};
}
module.exports={WORKFLOWS,REPO,WEB,RUNS,normalizeRuns,workflowView,publicViews,localViews,summary,age,collect};
