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
