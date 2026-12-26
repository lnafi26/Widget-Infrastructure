// Development preview. Run manually only after review, no personal automation installed.
// Install reviewed companion modules alongside this script before running.
// This preview is the sole intended writer; widgets remain read-only.
if(config.runsInWidget){
  const w=new ListWidget();w.addText("Run data refresh in Scriptable");Script.setWidget(w);Script.complete();
}else{
  const core=importModule("WidgetDataCore");
  const {createStore}=importModule("WidgetDataLocalStore");
  const store=createStore(FileManager.local()),hub=core.makeHub(store);
  async function bounded(p,ms){
    let timer;
    try{return await Promise.race([p,new Promise((_,reject)=>{timer=Timer.schedule(ms,false,()=>reject(Error("timeout")));})]);}
    finally{if(timer)timer.invalidate();}
  }
  async function get(url,headers={}){
    const r=new Request(url);r.timeoutInterval=8;r.headers=headers;
    const d=await bounded(r.loadJSON(),10000);
    if(r.response.statusCode!==200)throw Error("provider unavailable");
    return d;
  }
  const loc=await hub.refresh("observer.v1",core.policies.location,async()=>{
    Location.setAccuracyToKilometer();
    const p=await bounded(Location.current(),5000);
    return {sourceAt:Date.now(),value:core.normalizeLocation({lat:p.latitude,lon:p.longitude})};
  });
  const summary={location:loc.status};
  // Do not request forecasts for an old or unavailable observer.
  if(loc.status==="fresh"){
    const p=loc.value;
    const [weather,alerts]=await Promise.all([
      hub.refresh(core.weatherKey(p),core.policies.weather,async()=>core.normalizeWeather(await get(core.weatherURL(p)))),
      hub.refresh(core.alertsKey(p),core.policies.alerts,async()=>core.normalizeAlerts(await get(core.alertsURL(p),{"User-Agent":"WidgetInfrastructure/0.1 personal device","Accept":"application/geo+json"}),Date.now()))
    ]);
    summary.weather=weather.status+" / "+weather.execution;
    summary.alerts=alerts.status+" / "+alerts.execution;
  }
  // Astronomy/tide retrieval is an explicit opt-in to this preview, not a schedule.
  if(args.shortcutParameter==="geo"||args.shortcutParameter==="all"){ 
    const geo=importModule("WidgetGeoData");
    async function getText(url){const r=new Request(url);r.timeoutInterval=8;const s=await bounded(r.loadString(),10000);if(r.response.statusCode!==200)throw Error("provider unavailable");return s;}
    const lunar=importModule("WidgetLunarImages");
    async function image(url){
      const r=new Request(url);r.timeoutInterval=12;
      const allowed=u=>typeof u==="string"&&/^https:\/\/(svs\.gsfc\.nasa\.gov|assets\.science\.nasa\.gov)\//.test(u);
      r.onRedirect=next=>allowed(next.url)?next:null;
      const img=await bounded(r.loadImage(),15000);
      if(r.response.statusCode!==200||!allowed(r.response.url))throw Error("NASA unavailable");
      return img;
    }
    const [geoReport,lunarStatus]=await Promise.all([
      geo.refreshGeo(core,hub,store,loc,get,getText),
      lunar.createCache(FileManager.local()).refresh(Date.now(),image).catch(()=>"unavailable / cached if valid")
    ]);
    Object.assign(summary,geoReport,{lunar:lunarStatus});
  }
  // No coordinates or alert content in output.
  Script.setShortcutOutput(JSON.stringify(summary));
  if(args.shortcutParameter==null){
    const a=new Alert();a.title="Shared data preview";a.message=JSON.stringify(summary,null,2);a.addAction("OK");await a.presentAlert();
  }
  Script.complete();
}
