const test=require("node:test"),assert=require("node:assert/strict"),source=require("../scriptable/WidgetPublicData"),geo=require("../scriptable/WidgetGeoData"),core=require("../scriptable/WidgetDataCore");
const now=Date.UTC(2026,11,25,12),H=3600000;
function check(s){s=s.padEnd(68," ").slice(0,68);return s+([...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10);}
const l1=check("1 25544U 98067A   26359.45000000  .00000000  00000-0  00000-0 0  999"),l2=check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");
const value=geo.normalizeISS(l1+"\n"+l2,now).value;
const snap={schema:1,publishedAt:now,datasets:{iss:{fetchedAt:now,value},stations:{fetchedAt:now,value:[{id:"123",name:"Station",lat:40,lon:-74}]},lunar:{fetchedAt:now,value:{frameAt:now,jpeg:"YWJj"}}}};
test("public snapshot isolates invalid datasets and rejects future publication",()=>{
  const p=source.parse(snap,now,geo);assert.equal(p.iss.value.l1,l1);assert.equal(p.stations.value[0].id,"123");assert.equal(p.lunar.frameAt,now);
  const bad=structuredClone(snap);bad.datasets.iss.value.l1="not a TLE";assert.equal(source.parse(bad,now,geo).iss,undefined);assert.ok(source.parse(bad,now,geo).stations);
  assert.throws(()=>source.parse({...snap,publishedAt:now+1},now,geo));
});
test("repo-backed refresh does not call CelesTrak or NOAA catalog",async()=>{
  const map=new Map(),store={read:(k,i)=>map.get(k+":"+i),write:(k,i,v)=>map.set(k+":"+i,v)},hub=core.makeHub(store,()=>now);
  let calls=[];const shared=source.parse(snap,now,geo);
  const r=await geo.refreshGeo(core,hub,store,{status:"fresh",value:{lat:40,lon:-74}},async url=>{calls.push(url);throw Error("test");},async url=>{calls.push(url);throw Error("unexpected ISS");},()=>now,shared);
  assert.equal(r.iss,"fresh / success");assert.equal(r.stations,"fresh / success");assert.equal(calls.length,1);assert.match(calls[0],/product=predictions/);
});
test("lunar sync retains a newer validated cache",async()=>{
  const rec={frameAt:now,jpeg:"YWJj"};let calls=0;
  assert.equal(await source.lunarSync({readDisplay:()=>({at:now+H,status:"fresh"}),refresh:async()=>{calls++;}},rec,now+H),"fresh / cache");assert.equal(calls,0);
  const empty={readDisplay:()=>null,refresh:async(at,load)=>{assert.equal(at,now);assert.equal(await load(),"decoded");return "fresh / network";}};
  assert.equal(await source.lunarSync(empty,rec,now,()=>"decoded"),"fresh / network");
});
test("shared compact projection excludes station list and lunar JPEG",async()=>{
 const map=new Map(),store={read:(k,i)=>map.get(k+":"+i),write:(k,i,v)=>map.set(k+":"+i,v)},hub=core.makeHub(store,()=>now);
 await source.publishCompact(hub,source.parse(snap,now,geo),geo,now);
 const x=source.readCompact(hub);
 assert.equal(x.iss.value.l1,l1);assert.equal(x.lunar.frameAt,now);assert.equal(x.lunar.jpeg,undefined);
 assert.equal(x.stations.sourceAt,now);assert.equal(x.stations.value,undefined);
 assert.ok(JSON.stringify(x).length<3000);
});
test("compact network feed caches once per five minutes and preserves last good on regression",async()=>{
 const map=new Map(),store={read:(k,i)=>map.get(k+":"+i),write:(k,i,v)=>map.set(k+":"+i,v)};
 let at=now,requests=0,publication=now;
 const clock=()=>at,hub=core.makeHub(store,clock);
 const get=async url=>{assert.equal(url,source.HEALTH_URL);requests++;return {schema:1,publishedAt:publication,datasets:{iss:{fetchedAt:publication,value},lunar:{fetchedAt:publication,value:{frameAt:now}},stations:{fetchedAt:publication,value:{}}},health:{}};};
 const a=await source.syncCompact(core,hub,geo,clock,get);assert.equal(a.status,"fresh");assert.equal(a.iss.value.l1,l1);assert.equal(a.stations.sourceAt,now);
 at+=240000;await source.syncCompact(core,hub,geo,clock,get);assert.equal(requests,1);
 at+=60000;publication=at;const b=await source.syncCompact(core,hub,geo,clock,get);assert.equal(requests,2);assert.equal(b.publishedAt,publication);
 at+=300000;publication=now;const c=await source.syncCompact(core,hub,geo,clock,get);assert.equal(c.execution,"failure");assert.equal(c.publishedAt,b.publishedAt);
});
