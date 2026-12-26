const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const core=require("../scriptable/WidgetDataCore.js");
const reader=require("../scriptable/WidgetDataReader.js");
const presenter=require("../scriptable/WeatherHUDPresenter.js");
const start=Date.UTC(2026,11,25,15),s=start/1000;
const location={lat:12,lon:34};
function fixture(){
  return {timezone:"America/New_York",current:{time:s,temperature_2m:40,weather_code:1,is_day:1},
    current_units:{temperature_2m:"°F"},daily_units:{temperature_2m_max:"°F",temperature_2m_min:"°F"},
    daily:{time:[Date.UTC(2026,11,25,5)/1000,Date.UTC(2026,11,26,5)/1000],temperature_2m_max:[45,46],temperature_2m_min:[30,31],sunrise:[s-7200,s+79200],sunset:[s+21600,s+108000]},
    minutely_15_units:{precipitation:"mm"},minutely_15:{time:Array.from({length:10},(_,i)=>s+900*(i+1)),precipitation:[0,0.1,0.2,0,0,0,0,0,0,0]}};
}
function memory(){const data=new Map();return {read:(k,i)=>data.get(k+":"+i),write:(k,i,v)=>data.set(k+":"+i,structuredClone(v))};}
async function setup(){
  let now=start, calls=0;
  const store=memory(),hub=core.makeHub(store,()=>now);
  await hub.refresh("observer.v1",core.policies.location,async()=>({sourceAt:start,value:location}));
  await hub.refresh(core.weatherKey(location),core.policies.weather,async()=>{calls++;return core.normalizeWeather(fixture());});
  await hub.refresh(core.alertsKey(location),core.policies.alerts,async()=>core.normalizeAlerts({features:[]},now));
  return {store,hub,clock:()=>now,setNow:n=>{now=n;},calls:()=>calls};
}
test("two independent consumers render from the same forecast generation without fetching",async()=>{
  const a=await setup(), b=core.makeHub(a.store,a.clock), c=core.makeHub(a.store,a.clock);
  const dyn=reader.readViews(core,b,start),tac=reader.readViews(core,c,start);
  assert.equal(dyn.weather.generation,tac.weather.generation);
  assert.equal(a.calls(),1);
  const dm=presenter.present(dyn,start),tm=presenter.present(tac,start,true);
  assert.equal(dm.main,"40°F · Mostly sunny");assert.equal(tm.main,dm.main);
  assert.equal(dm.hl,"H 45° · L 30°");assert.equal(tm.hl,"H 45°  L 30°");
  assert.equal(dm.solar,"Sunset · 4:00p");assert.equal(dm.alertStatus,"available");
  assert.equal(dm.rain.label,"Precip ~15m");
});
test("missing or expired observer never shows weather for an old location",async()=>{
 const a=await setup();a.setNow(start+6*3600000+60000);
 const m=presenter.present(reader.readViews(core,a.hub,a.clock()),a.clock());
 assert.equal(m.location,"stale");assert.equal(m.main,null);
});
test("stale weather marked and predictions suppressed; aged values eventually hidden",async()=>{
 const a=await setup();const view=reader.readViews(core,a.hub,start);
 view.weather.status="stale";
 const m=presenter.present(view,start+60000);
 assert.match(m.main,/\*$/);assert.equal(m.rain,null);assert.equal(m.solar,null);
 assert.equal(presenter.present(view,start+91*60000).main,null);
});
test("stale alerts unavailable, expired alerts not displayed, current warning ranked",async()=>{
 const a=await setup(), view=reader.readViews(core,a.hub,start);
 view.alerts={status:"fresh",value:[{event:"Old Warning",severity:"Extreme",until:start},
 {event:"Watch",severity:"Moderate",until:start+3600000},{event:"Warning",severity:"Severe",until:start+3600000}]};
 assert.equal(presenter.present(view,start).alert.event,"Warning");
 view.alerts.status="stale";const m=presenter.present(view,start);assert.equal(m.alert,null);assert.equal(m.alertStatus,"unavailable");
 assert.throws(()=>core.normalizeAlerts({features:[{}]},start));
});
test("DST offset changes are determined per event and date",()=>{
 const before=Date.UTC(2027,2,14,6,30)/1000,after=Date.UTC(2027,2,14,7,30)/1000;
 assert.equal(presenter.clock(before,"America/New_York"),"1:30a");
 assert.equal(presenter.clock(after,"America/New_York"),"3:30a");
 assert.equal(presenter.dateKey(Date.UTC(2027,2,14,3)/1000,"America/New_York"),"2027-03-13");
});
test("missing or discontinuous precipitation never fabricates chart",()=>{
 const v=core.normalizeWeather(fixture()).value;
 v.precipitation[4].time+=60;assert.equal(presenter.rainInfo(v,s),null);
 v.precipitation=null;assert.equal(presenter.rainInfo(v,s),null);
});
test("missing or incompatible provider snapshot displays no invented values",async()=>{
 const a=await setup(),v=fixture();v.current_units.temperature_2m="°C";
 assert.throws(()=>core.normalizeWeather(v));
 const m=presenter.present({location:"fresh",weather:{status:"missing",value:null},alerts:null},start);
 assert.equal(m.main,null);assert.equal(m.alertStatus,"unavailable");
});
test("both preview scripts render in mocked Scriptable without GPS, requests or writes",async()=>{
 const a=await setup();
 for(const filename of ["Dynamic-Weather-HUD-Shared-Preview.js","Tactical-Weather-HUD-Shared-Preview.js"]){
   let result,complete=false;
   class FakeStack{
     constructor(){this.lines=[];}
     addText(s){this.lines.push(s);return {};}
     addStack(){return this;}
     addImage(){return {};}
     addSpacer(){}
     centerAlignContent(){}
     setPadding(){}
   }
   class FixedDate extends Date{static now(){return start;}}
   const sandbox={Date:FixedDate,ListWidget:FakeStack,Font:{semiboldSystemFont:()=>null,systemFont:()=>null},
     config:{runsInWidget:true},FileManager:{local:()=>({})},Script:{setWidget:w=>{result=w;},complete:()=>{complete=true;}},
     Request:function(){throw Error("unexpected network");},Location:{current(){throw Error("unexpected GPS");}},
     DrawContext:class{setFillColor(){}fillRect(){}getImage(){return null;}},Size:class{},Rect:class{},Color:{white:()=>null},
     importModule:name=>({WidgetDataCore:{...core,makeHub:()=>core.makeHub(a.store,a.clock)},WidgetDataLocalStore:{createStore:()=>a.store},
       WidgetDataReader:{readViews:(co,hub)=>reader.readViews(co,hub,start)},WeatherHUDPresenter:{present:(v,n,t)=>presenter.present(v,n??start,t)}}[name])};
   const source=fs.readFileSync(path.join(__dirname,"../scriptable",filename),"utf8");
   await vm.runInNewContext("(async()=>{"+source+"\n})()",sandbox);
   assert.equal(complete,true);assert.equal(result.lines[0],"40°F · Mostly sunny");
   assert.ok(result.lines.includes("Sunset · 4:00p"));
   assert.equal(a.calls(),1);
 }
});

test("saved GPS keeps weather visible and explicitly marked within six hours",async()=>{
 const a=await setup();a.setNow(start+31*60000);
 const view=reader.readViews(core,a.hub,a.clock()),m=presenter.present(view,a.clock());
 assert.equal(m.location,"saved");assert.match(m.main,/\*$/);
});
