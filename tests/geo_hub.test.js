const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const core=require("../scriptable/WidgetDataCore.js"),geo=require("../scriptable/WidgetGeoData.js"),astro=require("../scriptable/WidgetAstronomy.js"),apple=require("../scriptable/WidgetAppleWeather.js");
const now=Date.UTC(2026,11,25,12),H=3600000,D=24*H;
function memory(){const data=new Map();return{read:(k,i)=>data.get(k+":"+i),write:(k,i,v)=>data.set(k+":"+i,structuredClone(v))};}
function check(s){s=s.padEnd(68," ").slice(0,68);return s+([...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10);}
function tle(){return check("1 25544U 98067A   26359.25000000  .00000000  00000-0  00000-0 0  999")+"\n"+check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");}
const station={id:"1234567",name:"Synthetic Station",lat:10,lon:20};
function tideRaw(){return {predictions:Array.from({length:21},(_,i)=>({t:new Date(now-2*D+i*6*H).toISOString().slice(0,16).replace("T"," "),v:i%2?"1":"4",type:i%2?"L":"H"}))};}
test("ISS checksum, catalog identity and epoch validation",()=>{
 const t=geo.normalizeISS(tle(),now);assert.equal(t.value.epoch,now-6*H);
 assert.throws(()=>geo.normalizeISS(tle().replace("25544","25545"),now));
 assert.throws(()=>geo.normalizeISS(tle(),now+4*D));
});
test("ISS attempt gate persists across instances, blocks retries including failed attempt",()=>{
 const store=memory();assert.equal(geo.reserveISS(store,now),true);assert.equal(geo.reserveISS(store,now+H),false);assert.equal(geo.reserveISS(store,now+2*H),true);
});
test("station catalog and nearest location are validated; no remote fallback",()=>{
 const list=geo.normalizeStations({stations:[{id:station.id,name:station.name,lat:"10",lng:"20"}]},now).value;
 assert.deepEqual(geo.nearestStation(list,{lat:10,lon:20}),station);
 assert.equal(geo.nearestStation(list,{lat:40,lon:50}),null);
 assert.throws(()=>geo.normalizeStations({stations:[{id:"123",name:"X",lat:null,lng:20}]},now));
});
test("NOAA tide coverage, station specific key, ordered highs/lows, strict GMT",()=>{
 const v=geo.normalizeTides(tideRaw(),station,now).value;
 assert.equal(v.datum,"MLLW");assert.equal(v.units,"ft");
 assert.ok(geo.covers(v.tides,now,now+D));assert.match(geo.tideURL(station,now),/time_zone=gmt/);
 const bad=tideRaw();bad.predictions[1].t=bad.predictions[0].t;assert.throws(()=>geo.normalizeTides(bad,station,now));
 assert.notEqual(geo.tideKey(station),geo.tideKey({...station,id:"7654321"}));
});
test("shared observer, station selection, and tide snapshot reused by independent reader",async()=>{
 const store=memory(),hub=core.makeHub(store,()=>now),p={lat:10,lon:20};
 await hub.refresh("observer.v1",core.policies.location,async()=>({sourceAt:now,value:p}));
 const loc=hub.read("observer.v1",core.policies.location);let tideCalls=0,issCalls=0;
 const get=async url=>url===geo.urls.stations?{stations:[{id:station.id,name:station.name,lat:10,lng:20}]}:(tideCalls++,tideRaw());
 const text=async()=>{issCalls++;return tle();};
 await geo.refreshGeo(core,hub,store,loc,get,text,()=>now);
 await geo.refreshGeo(core,core.makeHub(store,()=>now),store,loc,get,text,()=>now);
 assert.equal(tideCalls,1);assert.equal(issCalls,1);
 assert.equal(geo.readTide(core,hub,now,now+D).station.id,station.id);
 assert.equal(geo.readTide(core,core.makeHub(store,()=>now+31*60000),now,now+D).error,"Location unavailable");
});
test("astronomy facade handles phase and optional observer without inventing rise/set",()=>{
 const A={Body:{Moon:"Moon"},MoonPhase:()=>90,Illumination:()=>({phase_fraction:0.5}),Observer:class{},MakeTime:x=>x,Equator:()=>({ra:1,dec:1}),Horizon:()=>({altitude:20,azimuth:45}),SearchRiseSet:(b,o,dir)=>dir===1?{date:new Date(now+H)}:null};
 assert.equal(astro.moon(A,new Date(now)).phase,"First Quarter");
 const m=astro.moon(A,new Date(now),{lat:10,lon:20});assert.equal(m.moonrise,now+H);assert.equal(m.moonset,null);assert.equal(m.position.alt,20);
});
function appleInput(){return {version:1,provider:"apple-shortcut",units:"F",location:{lat:10,lon:20},observedAt:new Date(now).toISOString(),timezone:"UTC",temperature:42,condition:"Cloudy",days:[{date:"2026-12-25",high:45,low:30,rise:"2026-12-25T07:00:00Z",set:"2026-12-25T17:00:00Z"},{date:"2026-12-26",high:46,low:31,rise:"2026-12-26T07:01:00Z",set:"2026-12-26T17:01:00Z"}]};}
test("Apple Weather input must be explicitly scoped, fresh and timezone-aware",()=>{
 assert.equal(apple.normalize(core,appleInput(),{lat:10,lon:20},now).value.temperature,42);
 assert.throws(()=>apple.normalize(core,appleInput(),{lat:30,lon:40},now));
 assert.throws(()=>apple.normalize(core,appleInput(),{lat:10,lon:20},now+H));
 const p=appleInput();p.observedAt="2026-12-25T12:00:00";assert.throws(()=>apple.normalize(core,p,{lat:10,lon:20},now));
});
test("fresh Apple snapshot preferred only through separate explicit provider contract",async()=>{
 const hub=core.makeHub(memory(),()=>now),p={lat:10,lon:20};
 await hub.refresh("observer.v1",core.policies.location,async()=>({sourceAt:now,value:p}));
 assert.equal(apple.preferred(core,hub,p).provider,"open-meteo");
 const r=await apple.ingest(core,hub,appleInput(),now);assert.equal(r.status,"fresh");
 assert.equal(apple.preferred(core,hub,p).provider,"apple-shortcut");
});
test("geo consumer previews contain no network, GPS, writes or dynamic code evaluation",()=>{
 for(const name of ["Celestial-Radar-HUD-Shared-Preview.js","ISS-Tracker-HUD-Shared-Preview.js","Tide-Graph-Shared-Preview.js","Lunar-Shared-Data-Preview.js"]){
  const src=fs.readFileSync(path.join(__dirname,"../scriptable",name),"utf8");
  assert.doesNotMatch(src,/\bnew Request\b|Location\.current|new Function\b|\.writeString\(|\bfm\.write\(/,name);
 }
});

test("ISS pass cache reuses predictions only for same orbit and observer before pass ends",()=>{
 const data=new Map(),fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,readString:p=>data.get(p),writeString:(p,v)=>data.set(p,v)};
 const t=Date.UTC(2026,11,26,12),p={lat:40,lon:-74},e={key:"original orbit"};
 let calls=0;
 const compute=(at)=>()=>{calls++;return {start:at+60000,peak:at+120000,end:at+180000,max:40,az:90,startAz:60};};
 const first=geo.cachedISSPass(fm,core,e,p,t,compute(t));
 assert.deepEqual(geo.cachedISSPass(fm,core,e,p,t+60000,compute(t+60000)),first);
 assert.equal(calls,1);
 geo.cachedISSPass(fm,core,e,p,t+180001,compute(t+180001));assert.equal(calls,2);
 geo.cachedISSPass(fm,core,{key:"new orbit"},p,t+180002,compute(t+180002));assert.equal(calls,3);
 geo.cachedISSPass(fm,core,{key:"new orbit"},{lat:41,lon:-74},t+180003,compute(t+180003));assert.equal(calls,4);
});
