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
test("auto refresh uses targeted requests, shared location and one repository snapshot",async()=>{
  const service=bundle(),f=fm(),now=Date.now(),calls=[];
  const opts={fm:f,clock:()=>now,gps:async()=>{calls.push("GPS");return {lat:40,lon:-74};},
    getJSON:async url=>{calls.push(url);if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};throw Error("offline");},
    lunarCache:{readDisplay:()=>null}};
  await service.run("celestial-radar",opts);
  await service.run("dynamic-weather",opts);
  await service.run("iss-tracker",opts);
  await service.run("lunar",opts);
  assert.equal(calls.filter(x=>x==="GPS").length,1);
  assert.equal(calls.filter(x=>x===pub.URL).length,1);
  assert.equal(calls.filter(x=>x.startsWith("https://api.open-meteo.com")).length,1);
  assert.equal(calls.filter(x=>x.startsWith("https://api.weather.gov")).length,1);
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
test("missing repo station catalog recovers original local catalog and usable tides",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),calls=[];
 f.modificationDate=()=>new Date(now-MIN);
 const station={id:"123",name:"Test Station",lat:10,lng:20};
 f.writeString("/doc/tide-stations.json",JSON.stringify([station]));
 const raw={predictions:Array.from({length:21},(_,i)=>({t:new Date(now-2*24*H+i*6*H).toISOString().slice(0,16).replace("T"," "),v:i%2?"1":"4",type:i%2?"L":"H"}))};
 const opts={fm:f,clock:()=>now,gps:async()=>({lat:10,lon:20}),getJSON:async url=>{calls.push(url);if(url===pub.URL)return {schema:1,publishedAt:now,datasets:{}};if(url.includes("product=predictions"))return raw;throw Error("unexpected");}};
 const result=await service.run("tide",opts);
 assert.match(result.stations,/fresh.*recovery/);assert.match(result.tides,/fresh/);
 assert.equal(calls.length,2);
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
 const r=await service.run("tide",opts);assert.match(r.stations,/fresh.*recovery/);assert.match(r.tides,/fresh/);assert.equal(calls.length,3);
});
test("stale repository lunar frame is replaced by current direct NASA frame, then reused",async()=>{
 const service=bundle(),f=fm(),now=Date.now(),hour=Math.floor(now/H)*H;let current=null,fetches=0;
 const cache={readDisplay:()=>current&&{...current,status:current.at===hour?"fresh":"stale"},refresh:async(at,load)=>{await load("https://assets.science.nasa.gov/test");current={at:Math.floor(at/H)*H};return "fresh / network";}};
 const opts={fm:f,clock:()=>now,lunarCache:cache,decode:()=>({}),fetchMoon:async()=>{fetches++;return {};},getJSON:async()=>({schema:1,publishedAt:now,datasets:{lunar:{fetchedAt:now,value:{frameAt:hour-H,jpeg:"YWJj"}}}})};
 const result=await service.run("lunar",opts);assert.match(result.lunar,/NASA fallback/);assert.equal(current.at,hour);
 await service.run("lunar",opts);assert.equal(fetches,1);
});
test("manual refresh can recheck after successful attempt while failed cooldown remains enforced",async()=>{
 const f=fm(),store=createStore(f),now=Date.now();const k="test";
 const a=store.claim(k,now,5*MIN);store.finish(k,a,now,true);
 assert.equal(store.claim(k,now+1000,5*MIN,true),null);
 const b=store.claim(k,now+MIN,5*MIN,true);assert.ok(b);store.finish(k,b,now+MIN,false);
 assert.equal(store.claim(k,now+2*MIN,5*MIN,true),null);
});
