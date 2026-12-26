const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const bundle=fs.readFileSync(require("node:path").resolve(__dirname,"../release/preview/widget-bundle.js"),"utf8");
function loadBundle(extra={}){
  const ctx={module:{exports:{}},Date,...extra};
  vm.runInNewContext(bundle+"\nmodule.exports.testLoad=load;",ctx);
  return ctx.module.exports;
}
test("actual bundled Astronomy Engine and lunar age match NASA 2027 boundary",()=>{
  const b=loadBundle(),A=b.testLoad("astronomy-engine-2.1.19-reviewed"),astro=b.testLoad("WidgetAstronomy");
  const date=new Date("2027-01-01T00:00:00Z"),m=astro.moon(A,date,{lat:40.7,lon:-74});
  assert.equal(m.phase,"Waning Crescent");assert.ok(Math.abs(m.illumination-.3782)<.002);
  const age=(date-A.SearchMoonPhase(0,date,-35).date)/86400000;assert.ok(Math.abs(age-22.964)<.02);
  assert.ok(m.moonrise>date.getTime());assert.ok(m.moonset>date.getTime());
});
test("actual bundled SGP4 matches Vallado reference epoch position",()=>{
  const s=loadBundle().testLoad("satellite-5.0.0-reviewed");
  const r=s.twoline2satrec("1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753","2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667");
  const p=s.sgp4(r,0);assert.equal(r.error,0);
  for(const [k,v] of Object.entries({x:7022.46529266,y:-1400.08296755,z:0.03995155}))assert.ok(Math.abs(p.position[k]-v)<.001);
});
test("NASA frame URL parity across UTC rollover and unsupported year",()=>{
  const l=loadBundle().testLoad("WidgetLunarImages");
  const first=Date.UTC(2027,0,1),last=Date.UTC(2027,11,31,23);
  assert.ok(l.frame(first-1).url.endsWith("moon.8760.jpg"));
  assert.ok(l.frame(first).url.endsWith("730x730_1x1_30p.jpg/_jcr_content/items/moon.0001.jpg"));
  assert.ok(l.frame(last).url.endsWith("moon.8760.jpg"));
  assert.throws(()=>l.frame(Date.UTC(2028,0,1)));
});
test("shared lunar cache reuses frame, preserves previous image and bounds stale fallback",async()=>{
  const data=new Map(),fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>data.has(p),createDirectory:p=>data.set(p,true),readString:p=>{if(!data.has(p))throw Error("missing");return data.get(p)},writeString:(p,v)=>data.set(p,v),readImage:p=>data.get(p),writeImage:(p,v)=>data.set(p,v)};
  const l=loadBundle().testLoad("WidgetLunarImages"),c=l.createCache(fm),t=Date.UTC(2027,0,1),H=3600000;let calls=0;
  const img=async()=>{calls++;return {size:{width:730,height:730}}};
  assert.equal(await c.refresh(t,img),"fresh / network");assert.equal(await c.refresh(t+1,img),"fresh / cache");assert.equal(calls,1);
  await assert.rejects(c.refresh(t+H,async()=>({size:{width:1,height:1}})));
  assert.equal(c.read(t+H).status,"stale");assert.equal(c.read(t+7*H),null);
  const orig=fm.writeImage;fm.writeImage=()=>{throw Error("interruption")};
  await assert.rejects(c.refresh(t+H,img));fm.writeImage=orig;
  assert.equal(c.read(t+H).at,t);
  assert.equal(await c.refresh(t+H,img),"fresh / network");assert.equal(c.read(t+H).at,t+H);
});
test("repository lineup removes tactical while preserving astronomy render entries",()=>{
  const m=JSON.parse(fs.readFileSync(require("node:path").resolve(__dirname,"../release/preview/manifest.json"),"utf8"));
  assert.deepEqual(Object.keys(m.entries).sort(),["celestial-radar","dynamic-weather","iss-tracker","lunar","refresh","tide"]);
});
test("original alert label and on-device forecast link are preserved",()=>{
  const b=loadBundle(),core=b.testLoad("WidgetDataCore"),p=b.testLoad("WeatherHUDPresenter"),now=Date.UTC(2027,0,1,12);
  const a=core.normalizeAlerts({features:[{properties:{status:"Actual",event:"Winter Storm Warning",severity:"Severe",expires:new Date(now+3600000).toISOString(),ends:null}}]},now);
  const weather={status:"fresh",sourceAt:now,fetchedAt:now,value:{timezone:"America/New_York",current:{temperature:30,code:71,isDay:1},daily:[],precipitation:null}};
  const result=p.present({location:"fresh",observer:{lat:40.7,lon:-74},weather,alerts:{status:"fresh",value:a.value}},now);
  assert.equal(result.alert.label,"Expires 8:00a");assert.equal(result.alert.url,"https://forecast.weather.gov/MapClick.php?lat=40.7&lon=-74");
});
