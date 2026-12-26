// Public source adapters; personal station selection and observer stay local.
const H=3600000,D=24*H,finite=Number.isFinite;
const keys={iss:"iss.tle.25544.v1",stations:"noaa.prediction-stations.v1",stationsRecovery:"noaa.prediction-stations.recovery.v1",tideView:"noaa.selected-tide-view.v1",issAttempt:"iss-attempt.v1"};
const urls={iss:"https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE",stations:"https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions"};
function checksum(line){return line.length===69&&/^\d$/.test(line[68])&&Array.from(line.slice(0,68)).reduce((s,x)=>s+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10===Number(line[68]);}
function tleEpoch(l1){
  if(!/^\d{5}\.\d{8}$/.test(l1.slice(18,32)))throw Error("invalid TLE epoch");
  const y=Number(l1.slice(18,20));const year=y>=57?1900+y:2000+y,day=Number(l1.slice(20,32));
  const start=Date.UTC(year,0,1),days=(Date.UTC(year+1,0,1)-start)/D;
  if(day<1||day>=days+1)throw Error("invalid TLE epoch");
  return Math.round(start+(day-1)*D);
}
function validISS(v){
  try{return !!v&&typeof v.l1==="string"&&typeof v.l2==="string"&&v.l1.startsWith("1 25544")&&v.l2.startsWith("2 25544")&&checksum(v.l1)&&checksum(v.l2)&&finite(v.epoch)&&Math.abs(v.epoch-tleEpoch(v.l1))<=1;}
  catch(_){return false;}
}
function normalizeISS(raw,now){
  if(typeof raw!=="string")throw Error("invalid TLE");
  const lines=raw.split(/\r?\n/).filter(x=>/^[12] /.test(x));
  if(lines.length!==2)throw Error("invalid TLE");
  const value={l1:lines[0],l2:lines[1],epoch:tleEpoch(lines[0])};
  if(!validISS(value)||value.epoch>now||now-value.epoch>72*H)throw Error("invalid/stale TLE");
  return {sourceAt:value.epoch,value};
}
function validStation(s){return !!s&&typeof s.id==="string"&&/^[A-Za-z0-9]{1,12}$/.test(s.id)&&typeof s.name==="string"&&s.name.length>0&&finite(s.lat)&&finite(s.lon)&&Math.abs(s.lat)<=90&&Math.abs(s.lon)<=180;}
function validStations(v){return Array.isArray(v)&&v.length>0&&v.every(validStation)&&new Set(v.map(s=>s.id)).size===v.length;}
function number(v){return typeof v==="number"||typeof v==="string"&&v.trim()!==""?Number(v):NaN;}
function normalizeStations(raw,now){
  if(!raw||raw.error||!Array.isArray(raw.stations))throw Error("station catalog unavailable");
  const value=raw.stations.map(s=>({id:typeof s.id==="string"||typeof s.id==="number"?String(s.id):"",name:s.name,lat:number(s.lat),lon:number(s.lng??s.lon)})).filter(validStation);
  if(!validStations(value)||value.length<raw.stations.length*0.90)throw Error("station catalog incomplete");
  return {sourceAt:now,value};
}
// Migrate the original compact catalog using its actual file modification time.
function legacyStations(fm,now){
  try{
    const path=fm.joinPath(fm.documentsDirectory(),"tide-stations.json");
    const at=fm.modificationDate(path)?.getTime();
    if(!finite(at)||at>now||now-at>30*D)return null;
    const rows=JSON.parse(fm.readString(path));
    return normalizeStations({stations:rows},at);
  }catch(_){return null;}
}
function legacyTides(fm,station,now){
  try{
    const old=JSON.parse(fm.readString(fm.joinPath(fm.documentsDirectory(),"tide-hud-v2.json")));
    const at=old.fetched;
    const value={station,datum:"MLLW",units:"ft",tides:old.tides};
    if(old.station?.id!==station.id||!finite(at)||at>now||now-at>7*D||!validTides(value)||!covers(value.tides,now-D,now+2*D))return null;
    return {sourceAt:at,value};
  }catch(_){return null;}
}
function distanceMiles(a,b){
  const r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;
  const x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;
  return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));
}
function nearestStation(stations,p){
  if(!validStations(stations)||!p||!finite(p.lat)||!finite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)return null;
  let best=null,min=100;
  for(const s of stations){const d=distanceMiles(p,s);if(d<min){best=s;min=d;}}
  return best;
}
function tideKey(station){if(!validStation(station))throw Error("invalid station");return "noaa.hilo.mllw.ft.v1."+station.id;}
function dateUTC(ms){return new Date(ms).toISOString().slice(0,10).replace(/-/g,"");}
function tideURL(station,now){
  tideKey(station);
  return "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=WidgetInfrastructure&begin_date="+dateUTC(now-2*D)+"&end_date="+dateUTC(now+14*D)+"&datum=MLLW&station="+encodeURIComponent(station.id)+"&time_zone=gmt&units=english&interval=hilo&format=json";
}
function validTides(v){
  return !!v&&validStation(v.station)&&v.datum==="MLLW"&&v.units==="ft"&&Array.isArray(v.tides)&&v.tides.length>=4&&v.tides.every((x,i)=>!!x&&finite(x.time)&&finite(x.height)&&["H","L"].includes(x.type)&&(!i||v.tides[i-1].time<x.time))&&new Set(v.tides.map(x=>x.type)).size===2;
}
function covers(tides,start,end){return Array.isArray(tides)&&tides.length>1&&tides[0].time<=start&&tides[tides.length-1].time>=end;}
function parseUTC(s){
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s))return NaN;
  const t=Date.parse(s.replace(" ","T")+"Z");
  return finite(t)&&new Date(t).toISOString().slice(0,16).replace("T"," ")===s?t:NaN;
}
function normalizeTides(raw,station,now){
  if(!raw||raw.error||!Array.isArray(raw.predictions))throw Error("predictions unavailable");
  const value={station,datum:"MLLW",units:"ft",tides:raw.predictions.map(p=>({time:parseUTC(p.t),height:number(p.v),type:p.type}))};
  if(!validTides(value)||!covers(value.tides,now-D,now+2*D))throw Error("incomplete predictions");
  return {sourceAt:now,value};
}
const policies={
  iss:{interval:2*H,retryInterval:2*H,maxSourceAge:48*H,maxCacheAge:48*H,validate:validISS},
  stations:{interval:7*D,maxSourceAge:30*D,maxCacheAge:30*D,validate:validStations},
  tideView:{interval:0,maxSourceAge:7*D,maxCacheAge:7*D,validate:v=>!!v&&validTides(v.forecast)&&finite(v.observer?.lat)&&finite(v.observer?.lon)&&Math.abs(v.observer.lat)<=90&&Math.abs(v.observer.lon)<=180&&finite(v.observedAt)&&finite(v.forecastAt)},
  tides:{interval:D,maxSourceAge:7*D,maxCacheAge:7*D,validate:validTides}
};
function reserveISS(store,now){
  // Persist before contacting provider, even if the request later fails.
  // Single writer only: not a cross-process lock. Two slots retain last valid attempt.
  const records=[0,1].map(i=>store.read(keys.issAttempt,i)).filter(x=>x&&finite(x.at));
  if(records.some(x=>x.at>now||now-x.at<2*H))return false;
  const last=records.sort((a,b)=>b.at-a.at)[0],slot=last?.slot===0?1:0;
  store.write(keys.issAttempt,slot,{at:now,slot});
  return store.read(keys.issAttempt,slot)?.at===now;
}
async function refreshGeo(core,hub,store,loc,getJSON,getText,clock=Date.now,publicData=null){
  const report={};
  const iss=await hub.refresh(keys.iss,policies.iss,async()=>{
    if(publicData!==null){if(!publicData.iss)throw Error("Repository orbit unavailable");return publicData.iss;}
    if(!reserveISS(store,clock()))throw Error("GP request interval");
    return normalizeISS(await getText(urls.iss),clock());
  });
  report.iss=iss.status+" / "+iss.execution;
  if(loc.status!=="fresh")return report;
  const stations=await hub.refresh(keys.stations,policies.stations,async()=>{if(publicData!==null){if(!publicData.stations)throw Error("Repository stations unavailable");return publicData.stations;}return normalizeStations(await getJSON(urls.stations),clock());});
  report.stations=stations.status+" / "+stations.execution;
  const station=stations.status==="fresh"?nearestStation(stations.value,loc.value):null;
  if(!station){report.tides="unavailable";return report;}
  const key=tideKey(station),now=clock(),existing=hub.read(key,policies.tides);
  // Keep one daily policy, but a changed scope or inadequate time coverage must not look fresh.
  if(existing.status==="fresh"&&covers(existing.value.tides,now-D,now+2*D)){
    report.tides="fresh / cache";return report;
  }
  const tide=await hub.refresh(key,{...policies.tides,interval:0},async()=>normalizeTides(await getJSON(tideURL(station,clock())),station,clock()));
  report.tides=tide.status+" / "+tide.execution;
  return report;
}
function observer(core,hub,now=null){
  const r=hub.read("observer.v1",core.policies.location);
  return r.status==="fresh"||(now!==null&&core.usableObserver(r,now))?{...r.value,at:r.sourceAt,saved:r.status!=="fresh"}:null;
}
function readTideView(core,hub,start,end,now=Date.now()){
  const r=hub.read(keys.tideView,policies.tideView);
  if(r.status!=="fresh"||!r.value||now-r.value.forecastAt>7*D||r.value.forecastAt>now||!covers(r.value.forecast.tides,start,end))return null;
  const loc=hub.read("observer.v1",core.policies.location),p=r.value.observer;
  // Refuse a different newly known location; allow a brief explicitly labeled saved location.
  if(loc.value&&core.locationKey(loc.value)!==core.locationKey(p))return null;
  const observedAt=loc.value?Math.max(loc.sourceAt,r.value.observedAt):r.value.observedAt;
  if(now-observedAt>6*H||observedAt>now)return null;
  return {station:r.value.forecast.station,tides:r.value.forecast.tides,location:{gps:loc.status==="fresh"},sourceAt:r.value.forecastAt,observedAt};
}
async function saveTideView(core,hub,loc,prediction){
  if(loc.status!=="fresh"||prediction.status!=="fresh"||!prediction.value)return null;
  const value={observer:loc.value,observedAt:loc.sourceAt,forecastAt:prediction.sourceAt,forecast:prediction.value};
  // Station changes must not be blocked by the source timestamp of a different station.
  return hub.refresh(keys.tideView,policies.tideView,async()=>({sourceAt:Math.max(prediction.sourceAt,loc.sourceAt),value}));
}
function readTide(core,hub,start,end,fm=null,now=Date.now()){
  const compact=readTideView(core,hub,start,end,now);if(compact)return compact;
  const p=observer(core,hub);
  if(!p)return {error:"Location unavailable"};
  const s=hub.read(keys.stations,policies.stations),recovery=hub.read(keys.stationsRecovery,policies.stations);
  const stations=s.status==="fresh"?s.value:recovery.status==="fresh"?recovery.value:fm?legacyStations(fm,now)?.value:null,station=stations?nearestStation(stations,p):null;
  if(!station)return {error:"No nearby NOAA station"};
  const r=hub.read(tideKey(station),policies.tides);
  if(r.status!=="fresh"||r.value?.station.id!==station.id||!covers(r.value.tides,start,end)){
    const old=fm?legacyTides(fm,station,now):null;
    if(old&&covers(old.value.tides,start,end))return {station,tides:old.value.tides,location:{gps:true},error:"Legacy predictions"};
    return {error:"Predictions unavailable"};
  }
  return {station,tides:r.value.tides,location:{gps:true}};
}
// Reuse the heavy 72-hour prediction for up to two hours. Current position
// and countdown are still calculated on every redraw. Never reuse after a
// changed TLE, changed observer or completed pass (including clock rollback).
function cachedISSPass(fm,core,e,loc,now,compute){
  const scope=core.locationKey(loc),path=fm.joinPath(fm.documentsDirectory(),"widget-iss-pass-v1.json");
  const valid=p=>p===null||p&&["start","peak","end","max","az","startAz"].every(k=>finite(p[k]))&&
    p.start<=p.peak&&p.peak<=p.end&&p.end>now&&p.end-p.start>=20000&&
    p.end<=now+72*H&&p.max>=10&&p.max<=90&&p.az>=0&&p.az<360&&p.startAz>=0&&p.startAz<360;
  try{
    const c=JSON.parse(fm.readString(path));
    if(c.key===e.key&&c.scope===scope&&finite(c.at)&&c.at<=now&&now-c.at<2*H&&valid(c.pass))return c.pass;
  }catch(_){}
  const pass=compute();
  if(valid(pass))try{fm.writeString(path,JSON.stringify({key:e.key,scope,at:now,pass}));}catch(_){}
  return pass;
}
function passProgress(fm){
  const path=fm.joinPath(fm.documentsDirectory(),"widget-iss-pass-progress-v1.json");
  return {
    read(){try{return JSON.parse(fm.readString(path));}catch(_){return null;}},
    save(v){try{fm.writeString(path,JSON.stringify(v));}catch(_){}},
    clear(){try{if(fm.fileExists(path))fm.remove(path);}catch(_){}}
  };
}
module.exports={passProgress,cachedISSPass,keys,urls,policies,normalizeISS,normalizeStations,legacyStations,legacyTides,nearestStation,tideKey,tideURL,normalizeTides,covers,reserveISS,refreshGeo,observer,readTideView,saveTideView,readTide};
