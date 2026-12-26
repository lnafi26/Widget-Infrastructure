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
  assert.deepEqual(Object.keys(m.entries).sort(),["celestial-radar","dynamic-weather","github-operations","iss-tracker","lunar","refresh","tide"]);
});
test("original alert label and on-device forecast link are preserved",()=>{
  const b=loadBundle(),core=b.testLoad("WidgetDataCore"),p=b.testLoad("WeatherHUDPresenter"),now=Date.UTC(2027,0,1,12);
  const a=core.normalizeAlerts({features:[{properties:{status:"Actual",event:"Winter Storm Warning",severity:"Severe",expires:new Date(now+3600000).toISOString(),ends:null}}]},now);
  const weather={status:"fresh",sourceAt:now,fetchedAt:now,value:{timezone:"America/New_York",current:{temperature:30,code:71,isDay:1},daily:[],precipitation:null}};
  const result=p.present({location:"fresh",observer:{lat:40.7,lon:-74},weather,alerts:{status:"fresh",value:a.value}},now);
  assert.equal(result.alert.label,"Expires 8:00a");assert.equal(result.alert.url,"https://forecast.weather.gov/MapClick.php?lat=40.7&lon=-74");
});
test("V5 phase label boundaries and countdown share the same classification",()=>{
  const b=loadBundle(),A=b.testLoad("astronomy-engine-2.1.19-reviewed"),astro=b.testLoad("WidgetAstronomy");
  assert.equal(astro.phaseName(7),"New Moon");
  assert.equal(astro.phaseName(85),"Waxing Crescent");
  assert.equal(astro.phaseName(87),"First Quarter");
  assert.equal(astro.phaseName(95),"Waxing Gibbous");
  const date=new Date("2027-01-01T00:00:00Z"),n=astro.nextPhaseLabel(A,date);
  assert.equal(n.name,"New Moon");
  assert.ok(n.at>date.getTime()&&n.at<date.getTime()+10*86400000);
  assert.equal(astro.phaseName(A.MoonPhase(new Date(n.at))),n.name);
  assert.notEqual(astro.phaseName(A.MoonPhase(new Date(n.at-60000))),n.name);
});
test("lunar widget restores V5 small layout, typography, countdown and symbol fallback",async()=>{
  const labels=[],images=[],spacers=[];let w,previewed=false,completed=false,legacyKey=null;
  class ListWidget{
    constructor(){w=this;}
    setPadding(...p){this.padding=p;}
    addSpacer(n){spacers.push(n);}
    addText(value){const t={value,centerAlignText(){this.centered=true;}};labels.push(t);return t;}
    addImage(value){const i={value,centerAlignImage(){this.centered=true;}};images.push(i);return i;}
    async presentSmall(){previewed=true;}
  }
  class Color{constructor(hex){this.hex=hex;}static white(){return new Color("FFFFFF");}}
  class Size{constructor(width,height){Object.assign(this,{width,height});}}
  const realistic={size:{width:256,height:256}};
  const fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,readString(p){if(legacyKey&&p.endsWith("lunar-v3-frame.txt"))return legacyKey;throw Error("empty cache");},readImage:p=>p.endsWith("lunar-v3-small.png")?realistic:null};
  const b=loadBundle({ListWidget,Color,Size,Font:{semiboldSystemFont:size=>({size,bold:true}),systemFont:size=>({size,bold:false})},SFSymbol:{named:name=>({image:name})},FileManager:{local:()=>fm},config:{runsInWidget:false},Script:{setWidget:x=>assert.equal(x,w),complete:()=>completed=true},console});
  await b.run("lunar",{});
  assert.equal(w.spacing,0);assert.deepEqual(w.padding,[8,8,8,8]);
  assert.equal(labels[0].value,"LUNAR PHASE");assert.equal(labels[0].font.size,11);
  assert.equal(labels[1].font.size,13);assert.equal(labels[1].textColor.hex,"FFFFFF");
  assert.match(labels[2].value,/^\d+\.\d% illuminated$/);
  assert.match(labels[3].value,/ · ~/);assert.equal(labels[3].textColor.hex,"E9C58C");
  assert.ok(labels.every(x=>x.centered&&x.minimumScaleFactor===0.65));
  assert.equal(images[0].imageSize.width,78);assert.equal(images[0].imageSize.height,78);assert.ok(images[0].centered);
  assert.deepEqual(spacers,[undefined,2,2,undefined]);
  assert.equal(labels[4].value,"NASA image unavailable");
  assert.ok(previewed&&completed);
  const date=new Date("2026-12-25T18:00:00Z"),frame=b.testLoad("WidgetLunarImages").frame(date.getTime());
  legacyKey=frame.year+"-"+String(frame.n).padStart(4,"0");
  class FixedDate extends Date{constructor(...args){super(...(args.length?args:[date.getTime()]));}}
  const realBundle=loadBundle({Date:FixedDate,ListWidget,Color,Size,Font:{semiboldSystemFont:size=>({size,bold:true}),systemFont:size=>({size,bold:false})},SFSymbol:{named:name=>({image:name})},FileManager:{local:()=>fm},config:{runsInWidget:true},Script:{setWidget:x=>assert.equal(x,w),complete:()=>completed=true},console});
  labels.length=images.length=spacers.length=0;
  await realBundle.run("lunar",{});
  assert.equal(images[0].value,realistic);
  assert.equal(images[0].cornerRadius,39);
  assert.equal(labels.length,4);
});
test("lunar display recovers original V5 realistic image, with bounded stale fallback",()=>{
  const l=loadBundle().testLoad("WidgetLunarImages"),t=Date.UTC(2026,11,25,18),f=l.frame(t),H=3600000;
  const original={size:{width:256,height:256}},data=new Map([
    ["/doc/lunar-v3-frame.txt",f.year+"-"+String(f.n).padStart(4,"0")],
    ["/doc/lunar-v3-small.png",original]
  ]);
  const fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,readString:p=>{if(!data.has(p))throw Error("missing");return data.get(p);},readImage:p=>data.get(p)};
  const cache=l.createCache(fm);
  assert.equal(cache.readDisplay(t).image,original);
  assert.equal(cache.readDisplay(t).status,"fresh");
  assert.equal(cache.readDisplay(t+7*H).status,"stale");
  assert.equal(cache.readDisplay(t+25*H),null);
  assert.equal(cache.readDisplay(t-H),null);
  data.set("/doc/lunar-v3-frame.txt","2026-9999");
  assert.equal(cache.readDisplay(t),null);
});
test("shared NASA image fetch checks dimensions, response and redirect hosts",async()=>{
  let req;
  class Request{
    constructor(url){this.url=url;req=this;this.response={statusCode:200,url};}
    async loadImage(){return {size:{width:730,height:730}};}
  }
  const l=loadBundle({Request}).testLoad("WidgetLunarImages"),url=l.frame(Date.UTC(2026,11,25)).url;
  assert.equal((await l.fetchImage(url)).size.width,730);
  assert.equal(req.onRedirect({url:"https://evil.example/a"}),null);
  assert.equal(req.onRedirect({url:"https://assets.science.nasa.gov/a"}).url,"https://assets.science.nasa.gov/a");
  await assert.rejects(l.fetchImage("https://evil.example/a"));
});
