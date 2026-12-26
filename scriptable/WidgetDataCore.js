// Shared private-device data module. No network, iCloud or global location access here.
const VERSION=1, MIN=60000;
const REFRESH_INTERVAL=5*MIN;
function nextRefreshAt(now=Date.now()){return Math.ceil((now+30000)/REFRESH_INTERVAL)*REFRESH_INTERVAL;}
const finite=Number.isFinite;
function locationKey(p) {
  if(!p||!finite(p.lat)||!finite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180) throw Error("invalid location");
  return Number(p.lat.toFixed(2)).toFixed(2)+","+Number(p.lon.toFixed(2)).toFixed(2);
}
function normalizeLocation(p) {
  const [lat,lon]=locationKey(p).split(",").map(Number);
  return {lat,lon};
}
function weatherKey(p){return "weather.open-meteo.v1."+locationKey(p);}
function alertsKey(p){return "alerts.nws.v1."+locationKey(p);}
function validKey(key){return typeof key==="string"&&/^[a-zA-Z0-9.,_-]{1,120}$/.test(key);}
function locationValid(p){try{locationKey(p);return true;}catch(_){return false;}}
function validRecord(r,key,validate,now) {
  try {
    return r&&r.version===VERSION&&r.key===key&&Number.isSafeInteger(r.generation)&&r.generation>0&&
      finite(r.fetchedAt)&&r.fetchedAt<=now&&finite(r.sourceAt)&&r.sourceAt<=now&&
      r.sourceAt<=r.fetchedAt&&validate(r.value);
  } catch(_){return false;}
}
function makeHub(store,clock=Date.now){
  const pending=new Map(),cooldowns=new Map();
  function select(key,policy){
    if(!validKey(key))throw Error("invalid cache key");
    const now=clock();
    const records=[0,1].map(i=>{try{return store.read(key,i);}catch(_){return null;}})
      .filter(r=>validRecord(r,key,policy.validate,now)).sort((a,b)=>b.generation-a.generation);
    return records[0]||null;
  }
  function snapshot(key,policy,execution="unknown"){
    const r=select(key,policy),now=clock();
    if(!r)return {key,status:"missing",execution,value:null};
    const age=now-r.sourceAt, fetchedAge=now-r.fetchedAt;
    const status=age>policy.maxSourceAge||fetchedAge>policy.maxCacheAge?"stale":"fresh";
    return {key,status,execution,value:r.value,sourceAt:r.sourceAt,fetchedAt:r.fetchedAt,generation:r.generation};
  }
  async function refresh(key,policy,load){
    if(pending.has(key))return pending.get(key);
    const prior=snapshot(key,policy);
    if(!policy.force&&prior.status==="fresh"&&clock()-prior.fetchedAt<policy.interval) return {...prior,execution:"cache"};
    if(clock()<(cooldowns.get(key)||0))return {...prior,execution:"cooldown"};
    const task=(async()=>{
      let token=null,success=false,reason;
      try {
        if(store.claim){
          token=store.claim(key,clock(),policy.retryInterval??policy.interval,policy.force===true,policy.recover===true);
          if(!token)return {...snapshot(key,policy,"cooldown"),reason:store.attemptInfo?.(key)?.reason};
          // Yield briefly so competing widget processes can observe the claim.
          if(typeof Timer!=="undefined")await new Promise(resolve=>Timer.schedule(50,false,resolve));
          if(!store.owns(key,token,clock()))return snapshot(key,policy,"cooldown");
        }
        const incoming=await load(), now=clock();
        if(!incoming||!finite(incoming.sourceAt)||incoming.sourceAt>now||!policy.validate(incoming.value))
          throw Error("invalid dataset");
        if(prior.sourceAt!==undefined&&incoming.sourceAt<prior.sourceAt)throw Error("regressing source time");
        // Fence advisory ownership and recheck source time against the latest generation.
        const previous=select(key,policy);
        if(token&&!store.owns(key,token,now))return snapshot(key,policy,"cooldown");
        if(previous&&incoming.sourceAt<previous.sourceAt)throw Error("regressing source time");
        const record={version:VERSION,key,generation:(previous?.generation||0)+1,
          fetchedAt:now,sourceAt:incoming.sourceAt,value:incoming.value};
        const slot=record.generation%2;
        store.write(key,slot,record);
        const accepted=store.read(key,slot);
        if(!validRecord(accepted,key,policy.validate,now)||accepted.generation!==record.generation)
          throw Error("cache write failed");
        success=true;cooldowns.delete(key);
        return snapshot(key,policy,"success");
      } catch(e) {
        const message=String(e?.message||"");
        reason=/^(?:HTTP [1-5][0-9]{2}|timeout|invalid dataset|regressing source time|cache write failed|invalid JSON|response too large|network unavailable|Invalid public snapshot|refresh budget exhausted|orbit unavailable or provider cooldown)$/.test(message)?message:"refresh failed";
        cooldowns.set(key,clock()+Math.max(60000,policy.retryInterval??policy.interval));
        return {...snapshot(key,policy,"failure"),reason};
      }finally{if(token)try{store.finish(key,token,clock(),success,reason);}catch(_){}}
    })();
    pending.set(key,task);
    try{return await task;}finally{pending.delete(key);}
  }
  return {read:snapshot,refresh,attemptInfo:key=>store.attemptInfo?.(key)};
}
// A saved observer is usable for six hours, but is never relabeled as live GPS.
function usableObserver(r,now){return !!r?.value&&locationValid(r.value)&&finite(r.sourceAt)&&r.sourceAt<=now&&now-r.sourceAt<=6*60*MIN;}
function validTimezone(tz){
  try{if(typeof tz!=="string"||!tz)return false;new Intl.DateTimeFormat("en-US",{timeZone:tz}).format(0);return true;}catch(_){return false;}
}
function unix(v){return Number.isSafeInteger(v)&&v>=0;}
function nullableUnix(v){return v===null||unix(v);}
function validDaily(d){return d&&unix(d.time)&&finite(d.high)&&finite(d.low)&&d.high>=d.low&&nullableUnix(d.sunrise)&&nullableUnix(d.sunset);}
function ordered(a){return a.every((x,i)=>i===0||a[i-1].time<x.time);}
function validWeather(v){
  return v&&validTimezone(v.timezone)&&v.units==="F"&&v.current&&unix(v.current.time)&&finite(v.current.temperature)&&
    Number.isInteger(v.current.code)&&[0,1].includes(v.current.isDay)&&Array.isArray(v.daily)&&v.daily.length>=2&&
    v.daily.every(validDaily)&&ordered(v.daily)&&
    (v.precipitation===null||(Array.isArray(v.precipitation)&&v.precipitation.length>0&&
      v.precipitation.every(x=>unix(x.time)&&(x.mm===null||(finite(x.mm)&&x.mm>=0)))&&ordered(v.precipitation)));
}
function normalizeWeather(raw){
  if(!raw||raw.error)throw Error("weather unavailable");
  const d=raw.daily,c=raw.current,m=raw.minutely_15;
  if(!d||!c||!Array.isArray(d.time)||!["temperature_2m_max","temperature_2m_min","sunrise","sunset"].every(k=>Array.isArray(d[k])&&d[k].length===d.time.length))
    throw Error("invalid daily forecast");
  if(raw.current_units?.temperature_2m!=="°F"||raw.daily_units?.temperature_2m_max!=="°F"||raw.daily_units?.temperature_2m_min!=="°F")
    throw Error("unexpected temperature units");
  let precipitation=null;
  if(m&&raw.minutely_15_units?.precipitation==="mm"&&Array.isArray(m.time)&&Array.isArray(m.precipitation)&&m.time.length===m.precipitation.length&&m.time.length>0){
    const p=m.time.map((time,i)=>({time,mm:m.precipitation[i]}));
    if(p.every(x=>unix(x.time)&&(x.mm===null||(finite(x.mm)&&x.mm>=0)))&&ordered(p))precipitation=p;
  }
  const value={timezone:raw.timezone,units:"F",current:{time:c.time,temperature:c.temperature_2m,code:c.weather_code,isDay:c.is_day},
    daily:d.time.map((time,i)=>({time,high:d.temperature_2m_max[i],low:d.temperature_2m_min[i],sunrise:d.sunrise[i],sunset:d.sunset[i]})),precipitation};
  if(!validWeather(value))throw Error("invalid forecast");
  return {sourceAt:c.time*1000,value};
}
function validAlerts(v){return Array.isArray(v)&&v.every(a=>a&&typeof a.event==="string"&&a.event.length>0&&finite(a.until));}
function normalizeAlerts(raw,now){
  if(!raw||!Array.isArray(raw.features))throw Error("invalid alerts");
  if(raw.features.some(f=>!f?.properties||typeof f.properties.status!=="string"))throw Error("malformed alert feature");
  const candidates=raw.features.map(f=>f.properties).filter(a=>a.status==="Actual");
  const value=candidates.map(a=>{
    const expiry=[a.ends,a.expires].map(x=>typeof x==="string"?Date.parse(x):NaN).filter(finite);
    if(typeof a.event!=="string"||!a.event||!expiry.length)throw Error("invalid active alert");
    const until=Math.min(...expiry),end=typeof a.ends==="string"?Date.parse(a.ends):NaN;
    return {event:a.event,severity:typeof a.severity==="string"?a.severity:null,until,untilKind:finite(end)&&end===until?"Until":"Expires"};
  }).filter(a=>a.until>now);
  return {sourceAt:now,value};
}
function activeAlerts(value,now){return value.filter(a=>a.until>now);}
function nextSolar(value,now){
  const events=value.daily.flatMap(d=>["sunrise","sunset"].filter(k=>unix(d[k])).map(k=>({kind:k,time:d[k]})));
  return events.sort((a,b)=>a.time-b.time).find(e=>e.time*1000>now)||null;
}
const policies={
  location:{interval:REFRESH_INTERVAL,retryInterval:2*MIN,maxSourceAge:30*MIN,maxCacheAge:30*MIN,validate:locationValid},
  weather:{interval:REFRESH_INTERVAL,maxSourceAge:45*MIN,maxCacheAge:30*MIN,validate:validWeather},
  alerts:{interval:REFRESH_INTERVAL,maxSourceAge:15*MIN,maxCacheAge:15*MIN,validate:validAlerts}
};
function weatherURL(p){
  const {lat,lon}=normalizeLocation(p);
  return "https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+
    "&models=best_match&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset"+
    "&minutely_15=precipitation&forecast_days=2&temperature_unit=fahrenheit&precipitation_unit=mm&timezone=auto&timeformat=unixtime";
}
function alertsURL(p){const {lat,lon}=normalizeLocation(p);return "https://api.weather.gov/alerts/active?point="+lat+","+lon;}
module.exports={REFRESH_INTERVAL,nextRefreshAt,makeHub,usableObserver,policies,normalizeLocation,locationKey,weatherKey,alertsKey,normalizeWeather,normalizeAlerts,activeAlerts,nextSolar,weatherURL,alertsURL};
