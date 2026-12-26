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
  const report={},deadline=clock()+(options.budget||8000);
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
  async function get(url,headers={},text=false){
    const ms=remaining(4000),r=new Request(url);
    r.timeoutInterval=ms/1000;r.headers=headers;r.onRedirect=()=>null;
    const s=await bounded(r.loadString(),ms);
    if(r.response.statusCode!==200||typeof s!=="string"||s.length>2000000)throw Error("provider unavailable");
    return text?s:JSON.parse(s);
  }
  const getJSON=options.getJSON||get;
  const gps=options.gps||async function(){
    const ms=remaining(2000);
    Location.setAccuracyToKilometer();
    const p=await bounded(Location.current(),ms);
    return core.normalizeLocation({lat:p.latitude,lon:p.longitude});
  };
  const status=x=>x.status+" / "+x.execution;
  const locTask=location?hub.refresh("observer.v1",core.policies.location,async()=>({value:await gps(),sourceAt:clock()})):Promise.resolve(null);
  const publicTask=tide||iss||moon?source.sync(core,hub,geo,clock(),()=>getJSON(source.URL)):Promise.resolve(null);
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
    const stations=await hub.refresh(geo.keys.stations,{...geo.policies.stations,retryInterval:15*MIN},async()=>{
      if(!shared?.stations)throw Error("Repository stations unavailable");
      return shared.stations;
    });
    report.stations=status(stations);
    const station=loc.status==="fresh"&&stations.status==="fresh"?geo.nearestStation(stations.value,loc.value):null;
    if(!station){report.tides="unavailable";return;}
    const key=geo.tideKey(station),now=clock(),prior=hub.read(key,geo.policies.tides);
    const policy={...geo.policies.tides,retryInterval:5*MIN,interval:prior.value&&geo.covers(prior.value.tides,now-D,now+2*D)?D:0};
    report.tides=status(await hub.refresh(key,policy,async()=>geo.normalizeTides(await getJSON(geo.tideURL(station,clock())),station,clock())));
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
    if(!shared?.lunar){report.lunar="unavailable / cached if valid";return;}
    // Image cache is separate from JSON records; share its advisory lease too.
    const key="lunar.image.v1",token=store.claim?.(key,now,5*MIN);
    if(store.claim&&!token){report.lunar="cooldown";return;}
    let success=false;
    try{
      if(token&&!store.owns(key,token,clock()))return;
      report.lunar=await source.lunarSync(cache,shared.lunar,now,options.decode);
      success=!report.lunar.startsWith("unavailable");
    }finally{if(token)store.finish(key,token,clock(),success);}
  };
  await Promise.allSettled([weatherTask(),tideTask(),issTask(),lunarTask()]);
  const [loc,shared]=await Promise.all([locTask,publicTask]);
  if(loc)report.location=status(loc);
  if(shared)report.repository=shared.status;
  return report;
}
module.exports={run};
