const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const core=require("../scriptable/WidgetDataCore"),{createStore}=require("../scriptable/WidgetDataLocalStore"),geo=require("../scriptable/WidgetGeoData"),pub=require("../scriptable/WidgetPublicData");
const H=3600000,MIN=60000;
function fm(){
  const files=new Map();
  return {documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>files.has(p),createDirectory:p=>files.set(p,true),readString:p=>{if(!files.has(p))throw Error("missing");return files.get(p);},writeString:(p,v)=>files.set(p,v)};
}
function bundle(){
  const ctx={module:{exports:{}},Date,console};
  vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../release/preview/widget-bundle.js"),"utf8")+"\nmodule.exports.testLoad=load;",ctx);
  return ctx.module.exports.testLoad("WidgetAutoRefresh");
}
test("different hub instances suppress concurrent fetches and persist retry after failure",async()=>{
  const f=fm(),a=createStore(f),b=createStore(f);let now=Date.now(),calls=0,release;
  const policy=core.policies.location,clock=()=>now;
  const first=core.makeHub(a,clock).refresh("observer.v1",policy,()=>{calls++;return new Promise(r=>release=r);});
  const second=await core.makeHub(b,clock).refresh("observer.v1",policy,async()=>{calls++;throw Error("duplicate");});
  assert.equal(second.execution,"cooldown");assert.equal(calls,1);
  release({value:{lat:40,lon:-74},sourceAt:now});
  assert.equal((await first).execution,"success");
  now+=11*MIN;
  assert.equal((await core.makeHub(b,clock).refresh("observer.v1",policy,async()=>{calls++;throw Error("offline");})).execution,"failure");
  assert.equal((await core.makeHub(a,clock).refresh("observer.v1",policy,async()=>{calls++;})).execution,"cooldown");
  assert.equal(calls,2);
});
test("auto refresh uses targeted requests, shared location and no repository snapshot",async()=>{
  const service=bundle(),f=fm(),now=Date.now(),calls=[];
  const opts={fm:f,clock:()=>now,gps:async()=>{calls.push("GPS");return {lat:40,lon:-74};},
    getJSON:async url=>{calls.push(url);if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};throw Error("offline");},
    lunarCache:{readDisplay:()=>null}};
  await service.run("celestial-radar",opts);
  await service.run("dynamic-weather",opts);
  await service.run("iss-tracker",opts);
  await service.run("lunar",opts);
  assert.equal(calls.filter(x=>x==="GPS").length,1);
  assert.equal(calls.filter(x=>x===pub.URL).length,0);
  assert.equal(calls.filter(x=>x.startsWith("https://api.open-meteo.com")).length,1);
  assert.equal(calls.filter(x=>x.startsWith("https://api.weather.gov")).length,1);
  assert.equal(calls.filter(x=>x===geo.urls.iss).length,1);
  assert.equal(calls.length,4);
});
test("public ISS accepts rounded real-world epoch and usable older elements",()=>{
  function check(s){s=s.padEnd(68," ").slice(0,68);return s+([...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10);}
  const now=Date.UTC(2026,11,25,12),l1=check("1 25544U 98067A   26358.81234567  .00000000  00000-0  00000-0 0  999"),l2=check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");
  const epoch=Math.round(Date.UTC(2026,0,1)+(358.81234567-1)*24*H);
  const data={schema:1,publishedAt:now,datasets:{iss:{fetchedAt:now-8*H,value:{l1,l2,epoch}}}};
  assert.equal(pub.parse(data,now,geo).iss.value.epoch,epoch);
  assert.equal(pub.parse(data,now+49*H,geo).iss,undefined);
});
test("missing shared station catalog recovers original local catalog and usable tides",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),calls=[];
 f.modificationDate=()=>new Date(now-MIN);
 const station={id:"123",name:"Test Station",lat:10,lng:20};
 f.writeString("/doc/tide-stations.json",JSON.stringify([station]));
 const raw={predictions:Array.from({length:21},(_,i)=>({t:new Date(now-2*24*H+i*6*H).toISOString().slice(0,16).replace("T"," "),v:i%2?"1":"4",type:i%2?"L":"H"}))};
 const opts={fm:f,clock:()=>now,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{calls.push(url);if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};if(url.includes("product=predictions"))return raw;throw Error("unexpected");}};
 const result=await service.run("tide",opts);
 assert.match(result.stations,/fresh.*recovery/);assert.match(result.tides,/fresh/);
 assert.equal(calls.length,1);
 assert.equal(geo.readTide(core,core.makeHub(createStore(f),()=>now),now,now+H,f,now).station.id,"123");
});
test("manual tide recovery bypasses earlier missing-public cooldown using separate catalog key",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),calls=[];
 await core.makeHub(createStore(f),()=>now).refresh(geo.keys.stations,geo.policies.stations,async()=>{throw Error("missing");});
 const opts={fm:f,clock:()=>now,manual:true,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{
  calls.push(url);
  if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};
  if(url===geo.urls.stations)return {stations:[{id:"123",name:"Station",lat:10,lng:20}]};
  return {predictions:Array.from({length:21},(_,i)=>({t:new Date(now-2*24*H+i*6*H).toISOString().slice(0,16).replace("T"," "),v:i%2?"1":"4",type:i%2?"L":"H"}))};
 }};
 const r=await service.run("tide",opts);assert.match(r.stations,/fresh.*recovery/);assert.match(r.tides,/fresh/);assert.equal(calls.length,2);
});
test("direct NASA frame is fetched and then reused",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),hour=Math.floor(now/H)*H;let current=null,fetches=0;
 const cache={readDisplay:()=>current&&{...current,status:current.at===hour?"fresh":"stale"},refresh:async(at,load)=>{await load("https://assets.science.nasa.gov/test");current={at:Math.floor(at/H)*H};return "fresh / network";}};
 const opts={fm:f,clock:()=>now,lunarCache:cache,decode:()=>({}),fetchMoon:async()=>{fetches++;return {};},getJSON:async()=>({schema:1,publishedAt:now,datasets:{lunar:{fetchedAt:now,value:{frameAt:hour-H,jpeg:"YWJj"}}}})};
 const result=await service.run("lunar",opts);assert.match(result.lunar,/NASA/);assert.equal(current.at,hour);
 await service.run("lunar",opts);assert.equal(fetches,1);
});
test("manual refresh can recheck after successful attempt while failed cooldown remains enforced",async()=>{
 const f=fm(),store=createStore(f),now=Date.now();const k="test";
 const a=store.claim(k,now,5*MIN);store.finish(k,a,now,true);
 assert.equal(store.claim(k,now+1000,5*MIN,true),null);
 const b=store.claim(k,now+MIN,5*MIN,true);assert.ok(b);store.finish(k,b,now+MIN,false);
 assert.equal(store.claim(k,now+2*MIN,5*MIN,true),null);
});
test("app tide refresh publishes compact selected-station view; widget uses it without network or catalog",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),calls=[];
 const opts={fm:f,clock:()=>now,manual:true,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{
  calls.push(url);
  if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};
  if(url===geo.urls.stations)return {stations:[{id:"123",name:"Station",lat:10,lng:20}]};
  return {predictions:Array.from({length:21},(_,i)=>({t:new Date(now-2*24*H+i*6*H).toISOString().slice(0,16).replace("T"," "),v:i%2?"1":"4",type:i%2?"L":"H"}))};
 }};
 const first=await service.run("tide",opts);assert.match(first.tideDisplay,/fresh/);
 calls.length=0;
 const original=f.readString;f.readString=p=>{if(p.includes("prediction-stations"))throw Error("catalog inaccessible in widget");return original(p);};
 const r=await service.run("tide",{...opts,manual:false});
 assert.equal(r.tides,"fresh / compact cache");assert.equal(calls.length,0);
 assert.equal(geo.readTide(core,core.makeHub(createStore(f),()=>now),now,now+H,f,now).station.id,"123");
});
test("explicit ISS refresh contacts only the orbital provider",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),urls=[];
 const opts={fm:f,clock:()=>now,manual:true,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{
  urls.push(url);if(url===pub.URL)throw Error("HTTP 404");
  if(url===pub.API)return {schema:1,publishedAt:now,datasets:{}};
  throw Error("unexpected");
 }};
 const r=await service.run("iss-tracker",opts);assert.deepEqual(urls,[geo.urls.iss]);assert.match(r.iss,/failure/);assert.equal(r.repository,undefined);
});
test("lunar cooldown is scoped to the frame and retains the actual failure reason",async()=>{
 const service=bundle(),f=fm();let now=Date.now(),attempts=0;
 const hour=Math.floor(now/H)*H;now=hour+2*MIN;
 const opts={fm:f,clock:()=>now,lunarCache:{readDisplay:()=>null,refresh:async(at,load)=>load("https://assets.science.nasa.gov/test")},fetchMoon:async()=>{attempts++;throw Error("HTTP 503");},getJSON:async()=>({schema:1,publishedAt:now,datasets:{}})};
 let r=await service.run("lunar",opts);assert.match(r.lunar,/HTTP 503/);
 r=await service.run("lunar",opts);assert.match(r.lunar,/cooldown.*HTTP 503/);
 now=hour+H+MIN;r=await service.run("lunar",opts);assert.equal(attempts,2);
});
test("manual recovery respects HTTP 429 and preserves earlier diagnostic",()=>{
 const f=fm(),s=createStore(f),now=Date.now();
 const a=s.claim("repo",now,5*MIN);s.finish("repo",a,now,false,"HTTP 429");
 assert.equal(s.claim("repo",now+MIN,5*MIN,true,true),null);
 assert.equal(s.attemptInfo("repo").reason,"HTTP 429");
 const b=s.claim("moon",now,5*MIN);s.finish("moon",b,now,false,"HTTP 503");
 assert.ok(s.claim("moon",now+MIN,5*MIN,true,true));
});

test("expired GPS does not block fresh weather for a labeled saved observer; a new fix changes scope",async()=>{
 const service=bundle(),f=fm(),store=createStore(f);let now=Date.now(),p={lat:10,lon:20},calls=[];
 const clock=()=>now;
 await core.makeHub(store,clock).refresh("observer.v1",core.policies.location,async()=>({value:p,sourceAt:now-2*H}));
 const weather=()=>({timezone:"UTC",current:{time:Math.floor(now/1000),temperature_2m:41,weather_code:1,is_day:1},current_units:{temperature_2m:"°F"},daily_units:{temperature_2m_max:"°F",temperature_2m_min:"°F"},daily:{time:[Math.floor(now/1000)-3600,Math.floor(now/1000)+82800],temperature_2m_max:[45,46],temperature_2m_min:[30,31],sunrise:[null,null],sunset:[null,null]}});
 const getJSON=async url=>{calls.push(url);return url.includes("open-meteo")?weather():{features:[]};};
 const r=await service.run("dynamic-weather",{fm:f,clock,gps:async()=>{throw Error("GPS");},getJSON});
 assert.match(r.weather,/fresh.*saved GPS/);assert.equal(calls.length,2);
 const hub=core.makeHub(store,clock);
 assert.equal(hub.read(core.weatherKey(p),core.policies.weather).status,"fresh");
 assert.equal(geo.observer(core,hub,now).saved,true);
 now+=2*MIN;
 const newP={lat:30,lon:40};
 const next=await service.run("dynamic-weather",{fm:f,clock,manual:true,gps:async()=>newP,getJSON});
 assert.match(next.weather,/fresh/);assert.equal(hub.read(core.weatherKey(newP),core.policies.weather).status,"fresh");
 assert.equal(geo.observer(core,hub,now).saved,false);
});
test("ISS recovers from an unavailable publication with bounded direct provider requests",async()=>{
 const service=bundle(),f=fm(),store=createStore(f);let now=Date.now(),direct=0;
 const date=new Date(now-H),year=date.getUTCFullYear(),day=(date-Date.UTC(year,0,1))/86400000+1;
 const check=s=>{s=s.padEnd(68," ").slice(0,68);return s+[...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10;};
 const l1=check("1 25544U 98067A   "+String(year%100).padStart(2,"0")+day.toFixed(8).padStart(12,"0")+"  .00000000  00000-0  00000-0 0  999");
 const l2=check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");
 const opts={fm:f,clock:()=>now,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{if(url===geo.urls.iss){direct++;return l1+"\n"+l2;}throw Error("HTTP 503");}};
 const r=await service.run("iss-tracker",opts);assert.match(r.iss,/fresh/);assert.equal(direct,1);
 now+=20*MIN;await service.run("iss-tracker",opts);assert.equal(direct,1);
 assert.equal(core.makeHub(store,()=>now).read(geo.keys.iss,geo.policies.iss).status,"fresh");
});
test("normal widget refresh uses direct ISS and manual retry does not bypass throttling",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),urls=[];
 const opts={fm:f,clock:()=>now,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{urls.push(url);if(url===pub.URL)throw Error("HTTP 503");if(url===pub.API)return {schema:1,publishedAt:now,datasets:{}};throw Error("HTTP 429");}};
 const r=await service.run("iss-tracker",opts);assert.match(r.iss,/failure/);await service.run("iss-tracker",{...opts,manual:true});assert.deepEqual(urls,[geo.urls.iss]);
});

test("newer local ISS elements do not regress or cause repeated false failures",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),store=createStore(f),calls=[];
 function tle(at){
   const date=new Date(at),year=date.getUTCFullYear(),day=(at-Date.UTC(year,0,1))/86400000+1;
   const check=s=>{s=s.padEnd(68," ").slice(0,68);return s+[...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10;};
   return geo.normalizeISS(check("1 25544U 98067A   "+String(year%100).padStart(2,"0")+day.toFixed(8).padStart(12,"0")+"  .00000000  00000-0  00000-0 0  999")+"\n"+check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000"),now);
 }
 const newest=tle(now-H),older=tle(now-4*H);
 const hub=core.makeHub(store,()=>now);await hub.refresh(geo.keys.iss,geo.policies.iss,async()=>newest);
 const r=await service.run("iss-tracker",{fm:f,clock:()=>now,manual:true,gps:async()=>({lat:10,lon:20}),
   getJSON:async url=>{calls.push(url);if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{iss:{fetchedAt:now,value:older.value}}};throw Error("unexpected request");}});
 assert.equal(r.iss,"fresh / cache");assert.deepEqual(calls,[]);
 assert.equal(hub.read(geo.keys.iss,geo.policies.iss).sourceAt,newest.sourceAt);
 const later=now+3*H;
 const rejected=await service.run("iss-tracker",{fm:f,clock:()=>later,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{calls.push(url);return older.value.l1+"\n"+older.value.l2;}});
 assert.match(rejected.iss,/fresh.*failure.*regressing source time/);
 assert.deepEqual(calls,[geo.urls.iss]);assert.equal(core.makeHub(store,()=>later).read(geo.keys.iss,geo.policies.iss).sourceAt,newest.sourceAt);
});

test("manual recovery reclaims expired interrupted attempt without bypassing an active lease",()=>{
 const f=fm(),store=createStore(f),now=Date.now();
 const a=store.claim("gps",now,10*MIN);assert.ok(a);
 assert.equal(store.claim("gps",now+1000,10*MIN,true,true),null);
 assert.ok(store.claim("gps",now+MIN,10*MIN,true,true));
});
test("light ISS widget uses local orbit and never opens full snapshot or moon image",async()=>{
 const service=bundle(),f=fm(),store=createStore(f),now=Date.now(),calls=[];
 const date=new Date(now-H),day=(date-Date.UTC(date.getUTCFullYear(),0,1))/86400000+1;
 const check=s=>{s=s.padEnd(68," ").slice(0,68);return s+[...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10;};
 const l1=check("1 25544U 98067A   "+String(date.getUTCFullYear()%100).padStart(2,"0")+day.toFixed(8).padStart(12,"0")+"  .00000000  00000-0  00000-0 0  999");
 const l2=check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");
 const hub=core.makeHub(store,()=>now);
 await hub.refresh(geo.keys.iss,geo.policies.iss,async()=>geo.normalizeISS(l1+"\n"+l2,now));
 const savedRead=f.readString;
 f.readString=p=>{assert.ok(!p.includes("public.repository.v1."),"must not load full public cache");return savedRead(p);};
 await service.run("iss-tracker",{fm:f,clock:()=>now,lightISS:true,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{calls.push(url);throw Error("unexpected");}});
 assert.equal(calls.length,0);
 assert.equal(hub.read(geo.keys.iss,geo.policies.iss).status,"fresh");
 assert.equal(hub.read("observer.v1",core.policies.location).status,"fresh");
});
