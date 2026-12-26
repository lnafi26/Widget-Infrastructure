const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync(require("node:path").resolve(__dirname,"../scriptable/ISS-Tracker-HUD-Shared-Preview.js"),"utf8");
const bundle=fs.readFileSync(require("node:path").resolve(__dirname,"../release/preview/widget-bundle.js"),"utf8");
const now=Date.UTC(2026,11,25,6,30),epoch=Date.UTC(2026,11,25,6);
class FixedDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
function load(extra={}){const ctx={module:{exports:{}},Date:FixedDate,...extra};vm.runInNewContext(bundle+"\nmodule.exports.testLoad=load;",ctx);return ctx.module.exports;}
const b=load(),sat=b.testLoad("satellite-5.0.0-reviewed");
function check(s){s=s.padEnd(68," ").slice(0,68);return s+([...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10);}
const value={l1:check("1 25544U 98067A   26359.25000000  .00000000  00000-0  00000-0 0  999"),
  l2:check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000"),epoch};
async function render(family,realistic,loc=true,stale=false,face="overview"){
  const labels=[],images=[],previews=[],earth=[];let widget;
  class Stack{
    addText(value){const t={value,centerAlignText(){this.centered=true;}};labels.push(t);return t;}
    addImage(image){const t={image};images.push(t);return t;}
    addStack(){return new Stack();}
    addSpacer(){}centerAlignContent(){}layoutVertically(){}layoutHorizontally(){}
  }
  class ListWidget extends Stack{
    constructor(){super();widget=this;}setPadding(...p){this.padding=p;}
    async presentSmall(){previews.push("small");}async presentMedium(){previews.push("medium");}
  }
  class Size{constructor(width,height){Object.assign(this,{width,height});}}
  class Color{constructor(hex,alpha=1){Object.assign(this,{hex,alpha});}}
  class DrawContext{
    drawImageInRect(img){earth.push(img);}setFillColor(){}fillEllipse(){}addPath(){}setStrokeColor(){}setLineWidth(){}strokePath(){}
    getImage(){return {size:this.size};}
  }
  const texture=new Uint8Array(512*256*3).fill(125);
  const modules={"satellite-5.0.0-reviewed":sat,WidgetDataCore:{makeHub:()=>({read:()=>({value,status:stale?"stale":"fresh"})})},
    WidgetGeoData:{cachedISSPass:(fm,core,e,loc,now,compute)=>compute(),keys:{iss:"iss"},policies:{iss:{}},observer:()=>loc?{lat:40.7,lon:-74,at:now}:null},WidgetDataLocalStore:{createStore:()=>({})},
    WidgetInteraction:{attach:()=>true},WidgetEarthTexture:{get:async()=>realistic?texture:null}};
  const env={Date:FixedDate,ListWidget,Size,Color,DrawContext,Rect:class{},Point:class{},Path:class{move(){}addLine(){}},
    Data:{fromBytes:x=>x},Image:{fromData:x=>{assert.deepEqual(Array.from(x.slice(0,8)),[137,80,78,71,13,10,26,10]);return {png:true};}},
    Font:{semiboldSystemFont:size=>({size,bold:true}),systemFont:size=>({size,bold:false})},
    FileManager:{local:()=>({documentsDirectory:()=>"/doc"})},config:{runsInWidget:family!=="preview",widgetFamily:family},args:{widgetParameter:"iss-tracker",face},
    Script:{setWidget:w=>assert.equal(w,widget),complete(){}},importModule:n=>modules[n],console};
  await vm.runInNewContext("(async()=>{"+src+"})()",env);
  return {labels,images,previews,earth,widget};
}
test("V4 ISS small widget preserves globe, imperial telemetry and centered layout",async()=>{
  const r=await render("small",true,false);
  assert.deepEqual(r.widget.padding,[8,8,8,8]);assert.equal(r.labels[0].value,"ISS TRACKER");assert.equal(r.labels[0].textColor.hex,"B8BCC5");
  assert.ok(r.labels[0].centered);assert.ok(r.images.length,JSON.stringify(r.labels));
  assert.equal(r.images[0].imageSize.width,78);assert.equal(r.images[0].imageSize.height,78);
  assert.match(r.labels[1].value,/^\d+ mi altitude$/);assert.match(r.labels[2].value,/^[\d,]+ mph$/);
  assert.equal(r.labels[3].value,"GPS required");assert.equal(r.labels[3].textColor.hex,"E7836E");
  assert.equal(r.earth.length,1);assert.equal(r.labels.length,5);assert.match(r.labels[4].value,/^Drawn /);
});
test("V4 ISS medium layout suppresses stale predictions and keeps NASA attribution",async()=>{
  const r=await render("medium",true,true,true);
  assert.equal(r.images[0].imageSize.width,106);assert.equal(r.images[0].imageSize.height,106);
  assert.ok(r.labels.some(t=>t.value==="ORBIT DATA STALE"));assert.ok(r.labels.some(t=>t.value==="Update data"&&t.textColor.hex==="E7836E"));
  assert.ok(r.labels.some(t=>t.value==="NASA · GPS"));assert.ok(r.labels.some(t=>/mi altitude/.test(t.value)));
  const fresh=await render("small",true,true,false);
  assert.match(fresh.labels[3].value,/^(Next pass · |No pass in 72h|.* left$)/);
  assert.equal(fresh.labels[3].textColor.hex,"E9C58C");
  const p=await render("preview",false,false);
  assert.deepEqual(p.previews,["small"]);assert.ok(p.labels.some(t=>t.value==="Run in app for Earth"));
});
test("Earth texture reuses V4 RGB bytes and never fetches in a widget",async()=>{
  const pixels=new Uint8Array(512*256*3).fill(90);let called=0;
  const module=load({Request:class{constructor(){called++;throw Error("unexpected fetch");}}}).testLoad("WidgetEarthTexture");
  const fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,read:p=>{assert.equal(p,"/doc/astro-blue-marble-512x256-v1.rgb");return {getBytes:()=>pixels};}};
  assert.equal((await module.get(fm,false)).length,pixels.length);
  assert.equal((await module.get(fm,true))[0],90);
  assert.equal(await module.get({...fm,read:()=>{throw Error("missing");}},false),null);
  assert.equal(called,0);
});
test("explicit Earth recovery uses allowed NASA source and stores validated RGB result",async()=>{
  let path,bytes,request;
  const pixels=new Uint8Array(512*256*3).fill(100);
  class Request{constructor(url){request=this;this.response={statusCode:200,url};}async load(){return {toBase64String:()=>"aW1hZ2U="};}}
  class WebView{async loadHTML(html){assert.match(html,/Content-Security-Policy/);assert.match(html,/data:image\/png;base64,aW1hZ2U=/);}async evaluateJavaScript(code,callback){assert.equal(callback,true);assert.match(code,/img\.naturalWidth!==1024/);return "rgb";}}
  const Data={fromBase64String:s=>{assert.equal(s,"rgb");return {getBytes:()=>pixels};}};
  const m=load({Request,WebView,Data,console}).testLoad("WidgetEarthTexture");
  const fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,read(){throw Error("missing");},write(p,d){path=p;bytes=d.getBytes();}};
  assert.equal((await m.get(fm,true)).length,pixels.length);
  assert.equal(path,"/doc/astro-blue-marble-512x256-v1.rgb");assert.equal(bytes[0],100);
  assert.equal(request.onRedirect({url:"https://example.org/earth"}),null);
});

test("ISS supplementary face exposes actual orbital and observer ages without drawing the globe",async()=>{
 const r=await render("small",true,true,false,"details");
 assert.equal(r.labels[0].value,"ISS TELEMETRY");
 assert.equal(r.images.length,0);
 assert.ok(r.labels.some(t=>t.value==="ISS lat"));
 assert.ok(r.labels.some(t=>t.value==="Orbit age"));
 assert.ok(r.labels.some(t=>t.value==="GPS age"));
 assert.ok(r.labels.some(t=>t.value==="Pass"));
 assert.ok(r.labels.some(t=>t.value.startsWith("Drawn ")));
});
