// Strict input adapter for a future reviewed Apple Shortcuts payload.
// Existing Shortcut payload lacks verified location/date metadata; do not silently import it.
const finite=Number.isFinite,MIN=60000;
function key(core,p){return "weather.apple-shortcut.v1."+core.locationKey(p);}
function dateKey(ms,zone){
  const f=new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms));
  const parts=Object.fromEntries(f.map(x=>[x.type,x.value]));return parts.year+"-"+parts.month+"-"+parts.day;
}
function time(s){if(typeof s!=="string"||!/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(s))throw Error("timestamp with offset required");const ms=Date.parse(s);if(!finite(ms))throw Error("invalid timestamp");return ms;}
function valid(v){
  try{return v&&v.provider==="apple-shortcut"&&typeof v.timezone==="string"&&typeof v.condition==="string"&&v.condition.length>0&&v.condition.length<=100&&finite(v.temperature)&&Array.isArray(v.days)&&v.days.length===2&&
    v.days.every((d,i)=>d&&typeof d.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&finite(d.high)&&finite(d.low)&&d.high>=d.low&&[d.rise,d.set].every(x=>x===null||finite(x)&&dateKey(x,v.timezone)===d.date)&&(!i||v.days[i-1].date<d.date));
  }catch(_){return false;}
}
const policy={interval:0,maxSourceAge:45*MIN,maxCacheAge:30*MIN,validate:valid};
function normalize(core,input,observer,now){
  const p=typeof input==="string"?JSON.parse(input):input;
  if(p?.version!==1||p.provider!=="apple-shortcut"||p.units!=="F"||!observer||core.locationKey(p.location)!==core.locationKey(observer))throw Error("incompatible Apple forecast location/schema");
  const sourceAt=time(p.observedAt);
  if(sourceAt>now||now-sourceAt>30*MIN)throw Error("expired Apple forecast");
  const value={provider:p.provider,timezone:p.timezone,condition:p.condition,temperature:p.temperature,
    days:Array.isArray(p.days)?p.days.map(d=>({date:d.date,high:d.high,low:d.low,rise:d.rise===null?null:time(d.rise),set:d.set===null?null:time(d.set)})):[]};
  if(!valid(value)||value.days[0].date!==dateKey(sourceAt,value.timezone))throw Error("invalid Apple forecast");
  const first=new Date(value.days[0].date+"T00:00:00Z"),tomorrow=new Date(first.getTime()+86400000).toISOString().slice(0,10);
  if(value.days[1].date!==tomorrow)throw Error("forecast day coverage");
  return {sourceAt,value};
}
async function ingest(core,hub,input,now=Date.now()){
  const observer=hub.read("observer.v1",core.policies.location);
  if(observer.status!=="fresh")throw Error("observer unavailable");
  const snapshot=normalize(core,input,observer.value,now);
  return hub.refresh(key(core,observer.value),policy,async()=>snapshot);
}
function preferred(core,hub,observer){
  const apple=hub.read(key(core,observer),policy);
  // Separate provider contract; no inferred WMO code or minutely rainfall.
  if(apple.status==="fresh")return {provider:"apple-shortcut",snapshot:apple};
  return {provider:"open-meteo",snapshot:hub.read(core.weatherKey(observer),core.policies.weather)};
}
module.exports={key,policy,normalize,ingest,preferred};
