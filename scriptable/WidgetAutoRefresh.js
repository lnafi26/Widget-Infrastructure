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
    const ms=remaining(manual?8000:4000),r=new Request(url);
    r.timeoutInterval=ms/1000;r.headers=headers;r.onRedirect=()=>null;
    const s=await bounded(r.loadString(),ms);
    if(r.response.statusCode!==200||typeof s!=="string"||s.length>limit)throw Error("provider unavailable");
    return text?s:JSON.parse(s);
  }
  const getJSON=options.getJSON||get;
  const gps=options.gps||async function(){
    const ms=remaining(manual?5000:2000);
    Location.setAccuracyToKilometer();
    const p=await bounded(Location.current(),ms);
    return core.normalizeLocation({lat:p.latitude,lon:p.longitude});
  };
  const status=x=>x.status+" / "+x.execution;
  const locTask=location?hub.refresh("observer.v1",core.policies.location,async()=>({value:await gps(),sourceAt:clock()})):Promise.resolve(null);
  const publicTask=tide||iss||moon?source.sync(core,hub,geo,clock(),()=>getJSON(source.URL),manual):Promise.resolve(null);
  const weatherTask=async()=>{
    if(!weather)return;
    const loc=await locTask;
    if(loc.status!=="fresh")return;
    const p=loc.value;
    const [w,a]=await Promise.all([
      hub.refresh(core.weatherKey(p),core.policies.weather,async()=>core.normalizeWeather(await getJSON(core.weatherURL(p)))),
      hub.refresh(core.alertsKey(p),core.policies.alerts,async()=>core.normalizeAlerts(await getJSON(core.alertsURL(p),{"User-Agent":"WidgetInfrastructure/0.1 personal device","Accept":"application/geo+json"}),clock()))
    ]);
    report.weather=status(w);report.alerts=status(a);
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
  };
  const issTask=async()=>{
    if(!iss)return;
    const shared=await publicTask;
    report.iss=status(await hub.refresh(geo.keys.iss,geo.policies.iss,async()=>{
      if(!shared?.iss)throw Error("Repository orbit unavailable");
      return shared.iss;
    }));
  };
  const lunarTask=async()=>{
    if(!moon)return;
    const shared=await publicTask,cache=options.lunarCache||lunar.createCache(fm),now=clock();
    const existing=cache.readDisplay(now);
    if(existing?.status==="fresh"){report.lunar="fresh / cache";return;}
    const key="lunar.image.v2",token=store.claim?.(key,now,5*MIN,manual);
    if(store.claim&&!token){report.lunar="cooldown";return;}
    let success=false;
    try{
      if(token&&!store.owns(key,token,clock()))return;
      if(shared?.lunar){
        report.lunar=await source.lunarSync(cache,shared.lunar,now,options.decode);
      }
      // GitHub schedules run after the hour boundary and may be delayed.
      // Recover the current hourly frame directly from NASA if missing or invalid.
      if(cache.readDisplay(clock())?.status!=="fresh"){
        try{
          const ms=remaining(manual?8000:4000);
          report.lunar=await cache.refresh(clock(),url=>(options.fetchMoon||lunar.fetchImage)(url,ms));
          report.lunar+=" / NASA fallback";
        }catch(_){report.lunar=cache.readDisplay(clock())?"stale / cached image":"unavailable / image retrieval failed";}
      }
      success=cache.readDisplay(clock())?.status==="fresh";
    }finally{if(token)store.finish(key,token,clock(),success);}
  };
  const tasks=[["weather",weatherTask()],["tides",tideTask()],["iss",issTask()],["lunar",lunarTask()]];
  const results=await Promise.allSettled(tasks.map(x=>x[1]));
  results.forEach((x,i)=>{if(x.status==="rejected")report[tasks[i][0]]="failure / refresh exception";});
  const [loc,shared]=await Promise.all([locTask,publicTask]);
  if(loc)report.location=status(loc);
  if(shared)report.repository=shared.status+" / "+shared.execution;
  return report;
}
module.exports={run};
