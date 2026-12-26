// Public data-only feed. No executable code or private observer data.
const URL="https://raw.githubusercontent.com/lnafi26/Widget-Infrastructure/data/live/public.json",API="https://api.github.com/repos/lnafi26/Widget-Infrastructure/contents/live/public.json?ref=data",H=3600000,LIMIT=2000000;
function stamp(v,now){return Number.isSafeInteger(v)&&v>0&&v<=now;}
function parse(doc,now,geo){
  if(!doc||doc.schema!==1||!stamp(doc.publishedAt,now)||!doc.datasets||typeof doc.datasets!=="object")throw Error("Invalid public snapshot");
  const result={publishedAt:doc.publishedAt};
  const record=k=>{const r=doc.datasets[k];return r&&stamp(r.fetchedAt,doc.publishedAt)&&r.value?r:null;};
  const iss=record("iss");
  if(iss)try{
    const x=geo.normalizeISS(iss.value.l1+"\n"+iss.value.l2,now);
    if(Number.isFinite(iss.value.epoch)&&Math.abs(x.value.epoch-iss.value.epoch)<=1&&x.sourceAt<=iss.fetchedAt&&now-iss.fetchedAt<=48*H){result.iss=x;result.issCheckedAt=iss.fetchedAt;}
  }catch(_){}
  const stations=record("stations");
  if(stations&&now-stations.fetchedAt<=30*24*H)try{result.stations=geo.normalizeStations({stations:stations.value},stations.fetchedAt);}catch(_){}
  const lunar=record("lunar");
  if(lunar){
    const v=lunar.value;
    if(stamp(v.frameAt,lunar.fetchedAt)&&v.frameAt%H===0&&now-v.frameAt<=24*H&&typeof v.jpeg==="string"&&v.jpeg.length<=670000&&/^[A-Za-z0-9+/]+={0,2}$/.test(v.jpeg))
      result.lunar={frameAt:v.frameAt,jpeg:v.jpeg};
  }
  // Operations metadata is separate from usable data; never trust claimed freshness
  // without comparing the actual record's source time on the phone.
  if(doc.health&&typeof doc.health==="object"){
    result.health={};
    for(const key of ["iss","stations","lunar"]){
      const h=doc.health[key];
      if(h&&typeof h==="object")result.health[key]={
        sourceAt:stamp(h.sourceAt,doc.publishedAt)?h.sourceAt:null,
        execution:typeof h.execution==="string"&&/^[a-zA-Z0-9_-]{1,40}$/.test(h.execution)?h.execution:"unknown"
      };
    }
  }
  return result;
}
async function retrieveWithFallback(geo,clock,get,decode=s=>Data.fromBase64String(s).toRawString()){
  function unwrap(raw){
    const doc=raw?.encoding==="base64"&&typeof raw.content==="string"&&raw.content.length<=2700000?JSON.parse(decode(raw.content.replace(/\s/g,""))):raw;
    parse(doc,clock(),geo);return doc;
  }
  try{return unwrap(await get(URL,{"Cache-Control":"no-cache"}));}
  catch(e){if(["HTTP 429","HTTP 403"].includes(String(e?.message)))throw e;return unwrap(await get(API,{"Accept":"application/vnd.github.raw+json","User-Agent":"WidgetInfrastructure/1.4","Cache-Control":"no-cache"}));}
}
async function retrieve(){
  const r=new Request(URL);r.timeoutInterval=4;r.onRedirect=()=>null;
  const s=await r.loadString();
  if(r.response.statusCode!==200||r.response.url!==URL||typeof s!=="string"||s.length>LIMIT)throw Error("Public snapshot unavailable");
  return JSON.parse(s);
}
// An intentionally tiny projection for widgets that never need moon pixels
// or the station catalog. All consumers share the original repository pull.
const compactKey="public.repository.health.v1";
const compactPolicy={interval:0,maxCacheAge:2*H,maxSourceAge:2*H,validate:v=>!!v&&Number.isSafeInteger(v.publishedAt)&&
  (!v.iss||typeof v.iss.value?.l1==="string"&&typeof v.iss.value?.l2==="string"&&Number.isFinite(v.iss.sourceAt))&&
  (!v.lunar||Number.isSafeInteger(v.lunar.frameAt))&&(!v.stations||Number.isSafeInteger(v.stations.sourceAt))};
const HEALTH_URL="https://raw.githubusercontent.com/lnafi26/Widget-Infrastructure/data/live/health.json";
function parseCompact(doc,now,geo){
  if(!doc||doc.schema!==1||!stamp(doc.publishedAt,now)||!doc.datasets||typeof doc.datasets!=="object")throw Error("Invalid public snapshot");
  const result={publishedAt:doc.publishedAt,health:{},iss:null,issCheckedAt:null,lunar:null,stations:null};
  const record=k=>{const r=doc.datasets[k];return r&&stamp(r.fetchedAt,doc.publishedAt)&&r.value?r:null;};
  for(const key of ["iss","stations","lunar"]){
    const h=doc.health?.[key];
    if(h&&typeof h==="object")result.health[key]={sourceAt:stamp(h.sourceAt,doc.publishedAt)?h.sourceAt:null,
      execution:typeof h.execution==="string"&&/^[a-zA-Z0-9_-]{1,40}$/.test(h.execution)?h.execution:"unknown"};
  }
  const i=record("iss");
  if(i)try{
    const x=geo.normalizeISS(i.value.l1+"\n"+i.value.l2,now);
    if(Math.abs(x.sourceAt-i.value.epoch)<=1&&x.sourceAt<=i.fetchedAt&&now-i.fetchedAt<=48*H){result.iss=x;result.issCheckedAt=i.fetchedAt;}
  }catch(_){}
  const l=record("lunar"),st=record("stations");
  if(l&&stamp(l.value.frameAt,l.fetchedAt)&&l.value.frameAt%H===0)result.lunar={frameAt:l.value.frameAt};
  if(st)result.stations={sourceAt:st.fetchedAt};
  return result;
}
async function syncCompact(core,hub,geo,clock,get){
  const r=await hub.refresh(compactKey,{...compactPolicy,interval:core.REFRESH_INTERVAL,retryInterval:core.REFRESH_INTERVAL},async()=>{
    const raw=await get(HEALTH_URL,{"Cache-Control":"no-cache"});
    if(JSON.stringify(raw).length>8192)throw Error("response too large");
    const value=parseCompact(raw,clock(),geo);
    return {value,sourceAt:value.publishedAt};
  });
  return {...r.value,status:r.status,execution:r.execution,reason:r.reason};
}
function readCompact(hub){
  const r=hub.read(compactKey,compactPolicy);
  return {...r.value,status:r.status,execution:r.execution};
}
async function publishCompact(hub,parsed,geo,now){
  if(!parsed?.publishedAt)return;
  const value={publishedAt:parsed.publishedAt,health:parsed.health||{},
    iss:parsed.iss||null,issCheckedAt:parsed.issCheckedAt||null,
    lunar:parsed.lunar?{frameAt:parsed.lunar.frameAt}:null,
    stations:parsed.stations?{sourceAt:parsed.stations.sourceAt}:null};
  const old=hub.read(compactKey,compactPolicy);
  if(old.value?.publishedAt===value.publishedAt)return;
  await hub.refresh(compactKey,compactPolicy,async()=>({value,sourceAt:value.publishedAt}));
}
async function sync(core,hub,geo,now=Date.now(),get=retrieve,force=false){
  const policy={interval:force?0:core.REFRESH_INTERVAL,force,recover:force,retryInterval:5*60000,maxCacheAge:2*H,maxSourceAge:2*H,
    validate:d=>{try{parse(d,Date.now(),geo);return true;}catch(_){return false;}}};
  const snap=await hub.refresh("public.repository.v1",policy,async()=>{
    const d=await get();parse(d,Date.now(),geo);return {sourceAt:d.publishedAt,value:d};
  });
  try{
    const parsed=parse(snap.value,Math.max(now,Date.now()),geo);
    // Never let projection publishing break other widget consumers.
    try{await publishCompact(hub,parsed,geo,now);}catch(_){}
    return {...parsed,status:snap.status,execution:snap.execution,reason:snap.reason};
  }catch(_){return {status:snap.status,execution:snap.execution,reason:snap.reason};}
}
async function lunarSync(cache,record,now,decode=s=>Image.fromData(Data.fromBase64String(s))){
  if(!record)return "unavailable / cached if valid";
  try{
    const existing=cache.readDisplay(now);
    if(existing&&existing.at>=record.frameAt)return existing.status+" / cache";
    const status=await cache.refresh(record.frameAt,async()=>decode(record.jpeg));
    return record.frameAt===Math.floor(now/H)*H?status:"stale / repository";
  }catch(e){console.log("Repository lunar image: "+String(e));return "unavailable / cached if valid";}
}
module.exports={HEALTH_URL,parseCompact,syncCompact,readCompact,publishCompact,parse,sync,lunarSync,retrieveWithFallback,URL,API};
