const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../scriptable/WidgetDataCore.js");
const {readViews}=require("../scriptable/WidgetDataReader.js");
const start=Date.UTC(2026,11,25,12),sec=start/1000;
function memory(){const data=new Map();return {read:(k,i)=>data.get(k+":"+i),write:(k,i,v)=>data.set(k+":"+i,structuredClone(v))};}
function forecast(){
 return {timezone:"America/New_York",current:{time:sec,temperature_2m:40,weather_code:1,is_day:1},
 current_units:{temperature_2m:"°F"},daily_units:{temperature_2m_max:"°F",temperature_2m_min:"°F"},
 daily:{time:[sec-43200,sec+43200],temperature_2m_max:[45,46],temperature_2m_min:[30,31],sunrise:[sec-14400,sec+72000],sunset:[sec+3600,sec+90000]},
 minutely_15_units:{precipitation:"mm"},minutely_15:{time:[sec+900,sec+1800],precipitation:[0,0.1]}};
}
test("two concurrent and subsequent compatible consumers share a fetch",async()=>{
 const hub=core.makeHub(memory(),()=>start),p={lat:10.011,lon:20.011},key=core.weatherKey(p);let calls=0;
 const get=async()=>{calls++;return core.normalizeWeather(forecast());};
 const [a,b]=await Promise.all([hub.refresh(key,core.policies.weather,get),hub.refresh(key,core.policies.weather,get)]);
 assert.equal(a.status,"fresh");assert.equal(b.generation,a.generation);
 assert.equal((await hub.refresh(key,core.policies.weather,get)).execution,"cache");assert.equal(calls,1);
});
test("different location scopes do not share forecast",async()=>{
 const hub=core.makeHub(memory(),()=>start);let calls=0;const get=async()=>{calls++;return core.normalizeWeather(forecast());};
 await hub.refresh(core.weatherKey({lat:10,lon:20}),core.policies.weather,get);
 await hub.refresh(core.weatherKey({lat:11,lon:20}),core.policies.weather,get);
 assert.equal(calls,2);
});
test("failed refresh preserves last good, then stale and cooldown",async()=>{
 let now=start;const hub=core.makeHub(memory(),()=>now),key=core.weatherKey({lat:10,lon:20});
 await hub.refresh(key,core.policies.weather,async()=>core.normalizeWeather(forecast()));
 now+=31*60000;
 const result=await hub.refresh(key,core.policies.weather,async()=>{throw Error("offline");});
 assert.equal(result.execution,"failure");assert.equal(result.status,"stale");assert.equal(result.value.current.temperature,40);
 assert.equal((await hub.refresh(key,core.policies.weather,async()=>{throw Error("unexpected");})).execution,"cooldown");
});
test("older source and partial write do not overwrite previous valid generation",async()=>{
 const store=memory();let now=start;const hub=core.makeHub(store,()=>now),key=core.weatherKey({lat:10,lon:20});
 await hub.refresh(key,core.policies.weather,async()=>core.normalizeWeather(forecast()));
 now+=6*60000;
 const result=await hub.refresh(key,core.policies.weather,async()=>{const v=forecast();v.current.time-=60;return core.normalizeWeather(v);});
 assert.equal(result.execution,"failure");assert.equal(result.generation,1);
 store.write(key,0,{version:1,key,generation:2});
 assert.equal(hub.read(key,core.policies.weather).generation,1);
});
test("local observer rejects future and invalid coordinates",async()=>{
 const hub=core.makeHub(memory(),()=>start);
 assert.throws(()=>core.normalizeLocation({lat:91,lon:0}));
 const r=await hub.refresh("observer.v1",core.policies.location,async()=>({sourceAt:start+1,value:{lat:10,lon:20}}));
 assert.equal(r.status,"missing");assert.equal(r.execution,"failure");
});
test("weather tolerates missing precipitation but rejects broken mandatory fields",()=>{
 const f=forecast();delete f.minutely_15;
 assert.equal(core.normalizeWeather(f).value.precipitation,null);
 f.daily.sunrise=[];assert.throws(()=>core.normalizeWeather(f));
});
test("solar events normalized to UTC and missing polar events are not invented",()=>{
 const f=forecast();f.daily.sunrise=[null,null];f.daily.sunset=[null,null];
 assert.equal(core.nextSolar(core.normalizeWeather(f).value,start),null);
 assert.equal(core.nextSolar(core.normalizeWeather(forecast()).value,start).kind,"sunset");
});
test("expired alerts disappear and malformed active response is not a clear status",()=>{
 const raw={features:[{properties:{status:"Actual",event:"Test",expires:new Date(start+1000).toISOString()}}]};
 const v=core.normalizeAlerts(raw,start).value;assert.equal(v.length,1);
 assert.equal(core.activeAlerts(v,start+1000).length,0);
 assert.throws(()=>core.normalizeAlerts({features:[{properties:{status:"Actual",event:"Test"}}]},start));
});
test("read-only projections use same snapshot and never label stale alerts as clear",async()=>{
 let now=start;const hub=core.makeHub(memory(),()=>now),p={lat:10,lon:20};
 await hub.refresh("observer.v1",core.policies.location,async()=>({sourceAt:now,value:p}));
 await hub.refresh(core.weatherKey(p),core.policies.weather,async()=>core.normalizeWeather(forecast()));
 await hub.refresh(core.alertsKey(p),core.policies.alerts,async()=>core.normalizeAlerts({features:[]},now));
 const a=readViews(core,hub,now),b=readViews(core,hub,now);assert.equal(a.weather.generation,b.weather.generation);assert.deepEqual(a.alerts.value,[]);
 now+=16*60000;assert.equal(readViews(core,hub,now).alerts.value,null);
});
test("weather scope includes normalized location and superset fields",()=>{
 assert.equal(core.weatherKey({lat:10.001,lon:20.001}),core.weatherKey({lat:10.002,lon:20.002}));
 assert.notEqual(core.weatherKey({lat:10,lon:20}),core.alertsKey({lat:10,lon:20}));
 assert.match(core.weatherURL({lat:10,lon:20}),/minutely_15=precipitation/);
});
test("all widgets use a shared five-minute wall-clock cadence and avoid immediate redraw loops",()=>{
 const core=require("../scriptable/WidgetDataCore"),base=Date.UTC(2026,11,26,12);
 assert.equal(core.REFRESH_INTERVAL,300000);
 assert.equal(core.nextRefreshAt(base),base+300000);
 assert.equal(core.nextRefreshAt(base+120000),base+300000);
 assert.equal(core.nextRefreshAt(base+285000),base+600000);
 assert.equal(core.policies.location.interval,core.REFRESH_INTERVAL);
 assert.equal(core.policies.weather.interval,core.REFRESH_INTERVAL);
 assert.equal(core.policies.alerts.interval,core.REFRESH_INTERVAL);
});
