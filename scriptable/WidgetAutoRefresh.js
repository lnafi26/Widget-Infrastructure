// Shared coordinator called before rendering. Network requests stay data-only.
const H=3600000,D=24*H,MIN=60000;
async function run(name,options={}){
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData");
  const source=importModule("WidgetPublicData"),lunar=importModule("WidgetLunarImages");
  const {createStore}=importModule("WidgetDataLocalStore");
  const fm=options.fm||FileManager.local(),store=options.store||createStore(fm);
  const clock=options.clock||Date.now,hub=core.makeHub(store,clock);
  const all=name==="all",weather=all||name==="dynamic-weather",tide=all||name==="tide";
  const iss=all||name==="iss-tracker",moon=all||name==="lunar";
  const location=weather||tide||iss||name==="celestial-radar";
  if(!location&&!moon)return {};
  const manual=options.manual===true,report={},deadline=clock()+(options.budget||8000);
  async function bounded(p,ms){
    let timer;
    try{return await Promise.race([p,new Promise((_,reject)=>{
      timer=Timer.schedule(ms,false,()=>reject(Error("timeout")));
    })]);}finally{if(timer)timer.invalidate();}
  }
  function remaining(cap){
    const ms=Math.min(cap,deadline-clock());
    if(ms<250)throw Error("refresh budget exhausted");
    return ms;
  }
  async function get(url,headers={},text=false,limit=2000000){
    const ms=remaining(url===source.URL||url===source.API?(manual?7000:1500):(manual?10000:3000)),r=new Request(url);
    r.timeoutInterval=ms/1000;r.headers=headers;r.onRedirect=()=>null;
    let s;
    try{s=await bounded(r.loadString(),ms);}catch(e){if(String(e?.message)==="timeout")throw e;throw Error("network unavailable");}
    if(r.response?.statusCode!==200)throw Error("HTTP "+(r.response?.statusCode||0));
    if(typeof s!=="string"||s.length>limit)throw Error("response too large");
    if(text)return s;
    try{return JSON.parse(s);}catch(_){throw Error("invalid JSON");}
  }
  const getJSON=options.getJSON||get;
  const gps=options.gps||async function(){
    const ms=remaining(manual?10000:3500);
    Location.setAccuracyToKilometer();
    const p=await bounded(Location.current(),ms);
    return core.normalizeLocation({lat:p.latitude,lon:p.longitude});
  };
  if(options.lightISS&&name==="iss-tracker"){
    // Never read the large repository document before an ISS redraw.
    // Shared snapshot producers publish the compact orbit projection.
    const now=clock(),prior=hub.read(geo.keys.iss,geo.policies.iss);
    options.mark?.("iss location/orbit");
    const locationWork=hub.refresh("observer.v1",core.policies.location,async()=>({value:await gps(),sourceAt:clock()}));
    const orbitWork=(async()=>{
      const shared=await source.syncCompact(core,hub,geo,clock,(url,headers)=>getJSON(url,headers,false,8192));
      if(prior.status==="fresh"&&now-prior.fetchedAt<geo.policies.iss.interval&&(!shared.iss||shared.iss.sourceAt<=prior.sourceAt))return prior;
      const candidate=shared.iss;
      // Re-validate the compact TLE and preserve a newer local orbit.
      if(candidate&&shared.status==="fresh"&&now-(shared.issCheckedAt||0)<3*H){
        try{
          const normalized=geo.normalizeISS(candidate.value.l1+"\n"+candidate.value.l2,now);
          if(!prior.value||normalized.sourceAt>=prior.sourceAt)
            return hub.refresh(geo.keys.iss,{...geo.policies.iss,interval:0},async()=>normalized);
        }catch(_){}
      }
      if(prior.status==="fresh"&&now-prior.fetchedAt<2*H)return prior;
      return hub.refresh(geo.keys.iss,geo.policies.iss,async()=>{
        if(!geo.reserveISS(store,clock()))throw Error("orbit unavailable or provider cooldown");
        return geo.normalizeISS(await getJSON(geo.urls.iss,{},true,8192),clock());
      });
    })();
    const [loc,orbit]=await Promise.allSettled([locationWork,orbitWork]);
    return {location:loc.status,iss:orbit.status};
  }
  const status=x=>x.status+" / "+x.execution+(x.reason?" / "+x.reason:"");
  // A small validated tide view is sufficient to render and interpolate the
  // current graph. Do not download or parse the national catalog on this fast path.
  const now=clock();
  if(moon&&!all&&!manual){const image=(options.lunarCache||lunar.createCache(fm)).readDisplay(now);if(image?.status==="fresh")return {lunar:"fresh / cache"};}
  const compact=tide&&!manual&&!all?geo.readTideView(core,hub,now-D,now+2*D,now):null;
  if(compact&&now-compact.sourceAt<D&&now-compact.observedAt<core.REFRESH_INTERVAL){
    return {tides:"fresh / compact cache",location:"fresh / cache"};
  }
  const manualPolicy=p=>manual?{...p,force:true,recover:true}:p;
  const locate=()=>hub.refresh("observer.v1",manualPolicy(core.policies.location),async()=>({value:await gps(),sourceAt:clock()}));
  if(compact){
    const loc=await locate(),view=geo.readTideView(core,hub,now-D,now+2*D,clock());
    if(view){
      if(loc.status==="fresh"){
        const p=await hub.refresh(geo.tideKey(view.station),{...geo.policies.tides,retryInterval:5*MIN},async()=>geo.normalizeTides(await getJSON(geo.tideURL(view.station,clock())),view.station,clock()));
        await geo.saveTideView(core,hub,loc,p);
        return {tides:status(p),location:status(loc)};
      }
      // Current prediction coverage remains valid for the explicitly saved location.
      return {tides:"fresh / compact cache",location:"saved location"};
    }
  }
  const locTask=location?locate():Promise.resolve(null);
  const orbit=iss&&!all&&!manual?hub.read(geo.keys.iss,geo.policies.iss):null;
  const orbitDue=!orbit||orbit.status!=="fresh"||now-orbit.fetchedAt>=geo.policies.iss.interval;
  const publicTask=tide||moon||(iss&&orbitDue)?source.sync(core,hub,geo,clock(),async()=>{
    return source.retrieveWithFallback(geo,clock,getJSON);
  },manual):Promise.resolve(null);
  const weatherTask=async()=>{
    if(!weather)return;
    const loc=await locTask;
    if(!core.usableObserver(loc,clock())){report.weather="unavailable / location";report.alerts="unavailable / location";return;}
    const p=loc.value;
    const [w,a]=await Promise.all([
      hub.refresh(core.weatherKey(p),manualPolicy(core.policies.weather),async()=>core.normalizeWeather(await getJSON(core.weatherURL(p)))),
      hub.refresh(core.alertsKey(p),manualPolicy(core.policies.alerts),async()=>core.normalizeAlerts(await getJSON(core.alertsURL(p),{"User-Agent":"WidgetInfrastructure/0.1 personal device","Accept":"application/geo+json"}),clock()))
    ]);
    report.weather=status(w)+(loc.status==="fresh"?"":" / saved GPS");report.alerts=status(a)+(loc.status==="fresh"?"":" / saved GPS");
  };
  const tideTask=async()=>{
    if(!tide)return;
    const [loc,shared]=await Promise.all([locTask,publicTask]);
    let stations=hub.read(geo.keys.stations,geo.policies.stations);
    // Do not set a failure cooldown merely because the published catalog is absent.
    // Recovery has its own key: an earlier repository failure cannot block it.
    if(shared?.stations){
      stations=await hub.refresh(geo.keys.stations,{...geo.policies.stations,retryInterval:15*MIN},async()=>shared.stations);
    }
    let recovery=hub.read(geo.keys.stationsRecovery,geo.policies.stations);
    const legacy=stations.status!=="fresh"&&recovery.status!=="fresh"?geo.legacyStations(fm,clock()):null;
    if(stations.status!=="fresh"&&recovery.status!=="fresh"&&(legacy||manual)){
      recovery=await hub.refresh(geo.keys.stationsRecovery,{...geo.policies.stations,retryInterval:15*MIN},async()=>{
        if(legacy)return legacy;
        // Full NOAA catalog can be large: recover only in app, not a memory-limited widget.
        return geo.normalizeStations(await getJSON(geo.urls.stations,{},false,16*1024*1024),clock());
      });
    }
    const usable=stations.status==="fresh"?stations.value:recovery.status==="fresh"?recovery.value:legacy?.value;
    report.stations=stations.status==="fresh"?status(stations):recovery.status==="fresh"?status(recovery)+" / recovery":legacy?"legacy catalog / recovery pending":status(recovery);
    const station=loc.status==="fresh"&&usable?geo.nearestStation(usable,loc.value):null;
    if(!station){report.tides="unavailable / "+(loc.status!=="fresh"?"location":"station catalog");return;}
    const key=geo.tideKey(station),now=clock(),prior=hub.read(key,geo.policies.tides);
    const policy={...geo.policies.tides,retryInterval:5*MIN,interval:!manual&&prior.value&&geo.covers(prior.value.tides,now-D,now+2*D)?D:0,force:manual};
    const prediction=await hub.refresh(key,policy,async()=>{
      if(!manual&&!prior.value){const old=geo.legacyTides(fm,station,clock());if(old)return old;}
      try{return geo.normalizeTides(await getJSON(geo.tideURL(station,clock())),station,clock());}
      catch(e){const old=geo.legacyTides(fm,station,clock());if(!prior.value&&old)return old;throw e;}
    });
    report.tides=status(prediction);
    const view=await geo.saveTideView(core,hub,loc,prediction);
    if(view)report.tideDisplay=status(view);
  };
  const issTask=async()=>{
    if(!iss)return;
    if(!orbitDue){report.iss="fresh / cache";return;}
    const shared=await publicTask;
    const prior=hub.read(geo.keys.iss,geo.policies.iss);
    // A newer local orbit is valid even if GitHub publishes an older epoch.
    // Do not treat a non-regression guard or routine provider cooldown as failure.
    if(prior.status==="fresh"&&shared?.iss&&shared.iss.sourceAt<prior.sourceAt&&shared.status==="fresh"&&clock()-(shared.issCheckedAt||0)<3*H){
      report.iss="fresh / cache / newer local orbit";return;
    }
    let origin="repository";
    report.iss=status(await hub.refresh(geo.keys.iss,manualPolicy(geo.policies.iss),async()=>{
      // Prefer repository elements, but recover directly if the publisher is unavailable.
      // Keep actual epoch and throttle all direct attempts to once per two hours.
      if(shared?.iss&&shared.status==="fresh"&&clock()-(shared.issCheckedAt||0)<3*H&&(!prior.value||shared.iss.sourceAt>=prior.sourceAt))return shared.iss;
      if(geo.reserveISS(store,clock())){
        try{
          const direct=geo.normalizeISS(await getJSON(geo.urls.iss,{},true,8192),clock());
          if(prior.value&&direct.sourceAt<prior.sourceAt)throw Error("regressing source time");
          origin="CelesTrak";return direct;
        }catch(e){if(!shared?.iss||prior.value&&shared.iss.sourceAt<prior.sourceAt)throw e;}
      }
      if(shared?.iss&&(!prior.value||shared.iss.sourceAt>=prior.sourceAt))return shared.iss;
      throw Error("orbit unavailable or provider cooldown");
    }));
    if(report.iss.includes(" / success"))report.iss+=" / "+origin;
  };
  const lunarTask=async()=>{
    if(!moon)return;
    const shared=await publicTask,cache=options.lunarCache||lunar.createCache(fm),now=clock();
    const existing=cache.readDisplay(now);
    if(existing?.status==="fresh"){report.lunar="fresh / cache";return;}
    const key="lunar.image.v3."+Math.floor(now/H),token=store.claim?.(key,now,3*MIN,manual,true);
    if(store.claim&&!token){const a=store.attemptInfo?.(key);report.lunar="cooldown"+(a?.reason?" / "+a.reason:"");return;}
    let success=false,reason;
    try{
      if(token&&!store.owns(key,token,clock()))return;
      if(shared?.lunar&&shared.lunar.frameAt===Math.floor(now/H)*H){
        report.lunar=await source.lunarSync(cache,shared.lunar,now,options.decode);
      }
      // GitHub schedules run after the hour boundary and may be delayed.
      // Recover the current hourly frame directly from NASA if missing or invalid.
      if(cache.readDisplay(clock())?.status!=="fresh"){
        try{
          const ms=remaining(manual?10000:3000);
          report.lunar=await cache.refresh(clock(),url=>(options.fetchMoon||lunar.fetchImage)(url,ms));
          report.lunar+=" / NASA fallback";
        }catch(e){
          const msg=String(e?.message||"");
          reason=/^(?:HTTP [1-5][0-9]{2}|NASA timeout|NASA image dimensions invalid|Invalid NASA image dimensions|NASA redirect rejected|NASA resize failed|Image write failed|Image publish failed|refresh budget exhausted)$/.test(msg)?msg:"NASA network or decode failed";
          report.lunar=(cache.readDisplay(clock())?"stale / cached image":"unavailable")+" / "+reason;
        }
      }
      if(!cache.readDisplay(clock())&&shared?.lunar){
        await source.lunarSync(cache,shared.lunar,now,options.decode);
        if(cache.readDisplay(clock()))report.lunar="stale / repository recovery";
      }
      success=cache.readDisplay(clock())?.status==="fresh";
    }finally{if(token)store.finish(key,token,clock(),success,reason);}
  };
  const operationsTask=async()=>{
    if(!all||!manual)return;
    const ops=importModule("WidgetOperations");
    const d=await ops.collect(core,hub,geo,source,lunar,fm,{clock,manual:true,getJSON:(url,headers)=>getJSON(url,headers)});
    report.operations=d.workflows.map(w=>w.label+": "+w.status+(w.reason?" ("+w.reason+")":"")).join(" / ");
  };
  const tasks=[["weather",weatherTask()],["tides",tideTask()],["iss",issTask()],["lunar",lunarTask()],["operations",operationsTask()]];
  const results=await Promise.allSettled(tasks.map(x=>x[1]));
  results.forEach((x,i)=>{if(x.status==="rejected")report[tasks[i][0]]="failure / refresh exception";});
  const [loc,shared]=await Promise.all([locTask,publicTask]);
  if(loc)report.location=status(loc);
  if(shared)report.repository=status(shared);
  return report;
}
module.exports={run};
