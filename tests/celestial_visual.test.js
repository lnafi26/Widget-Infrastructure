const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync(require("node:path").resolve(__dirname,"../scriptable/Celestial-Radar-HUD-Shared-Preview.js"),"utf8");
const bundle=fs.readFileSync(require("node:path").resolve(__dirname,"../release/preview/widget-bundle.js"),"utf8");
const ctx={module:{exports:{}},Date};vm.runInNewContext(bundle+"\nmodule.exports.testLoad=load;",ctx);
const A=ctx.module.exports.testLoad("astronomy-engine-2.1.19-reviewed");
const astro=ctx.module.exports.testLoad("WidgetAstronomy");
function render(family,sunAlt){
  const labels=[],images=[],draws=[],previews=[];let widget;
  class Stack{
    addText(value){const t={value,centerAlignText(){this.centered=true;}};labels.push(t);return t;}
    addImage(image){const t={image};images.push(t);return t;}
    addStack(){return new Stack();}
    addSpacer(){}
    centerAlignContent(){}
    layoutVertically(){}
  }
  class ListWidget extends Stack{
    constructor(){super();widget=this;}
    setPadding(...padding){this.padding=padding;}
    async presentSmall(){previews.push("small");}
    async presentMedium(){previews.push("medium");}
  }
  class Size{constructor(width,height){Object.assign(this,{width,height});}}
  class Rect{constructor(x,y,w,h){Object.assign(this,{x,y,w,h});}}
  class Color{constructor(hex,alpha=1){Object.assign(this,{hex,alpha});}}
  class Path{move(){}addLine(){}}
  class DrawContext{
    constructor(){this.ops=[];draws.push(this);}
    setFillColor(c){this.fill=c;}
    fillEllipse(){this.ops.push(["ellipse",this.fill]);}
    fillRect(){}
    setStrokeColor(){}
    setLineWidth(){}
    strokeEllipse(){}
    strokePath(){}
    addPath(){}
    setTextColor(){}
    setFont(){}
    setTextAlignedCenter(){}
    drawTextInRect(s){this.ops.push(["text",s]);}
    getImage(){return {size:this.size};}
  }
  const fm={documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,readString:()=>JSON.stringify({stars:Array.from({length:80},(_,i)=>[i,10,0.8]),lines:Array.from({length:60},(_,i)=>({id:"UMa",paths:[[[0,10],[20,20],[30,25]]]}))})};
  const modules={"astronomy-engine-2.1.19-reviewed":A,WidgetAstronomy:{horizontal:(A,name,date,p)=>name==="Sun"?{alt:sunAlt,az:90}:astro.horizontal(A,name,date,p)},WidgetCelestialCatalog:ctx.module.exports.testLoad("WidgetCelestialCatalog"),WidgetDataCore:{makeHub:()=>({})},WidgetGeoData:{observer:()=>({lat:40.7,lon:-74,at:Date.now()})},WidgetDataLocalStore:{createStore:()=>({})}};
  const sandbox={Date,ListWidget,Size,Rect,Color,Path,Point:class{},DrawContext,Font:{semiboldSystemFont:size=>({size,bold:true}),systemFont:size=>({size,bold:false})},FileManager:{local:()=>fm},config:{runsInWidget:family!=="preview",widgetFamily:family},args:{widgetParameter:"celestial-radar"},Script:{setWidget:w=>assert.equal(w,widget),complete(){}},importModule:n=>modules[n],console};
  return vm.runInNewContext("(async()=>{"+src+"})()",sandbox).then(()=>({labels,images,draws,previews,widget}));
}
test("V4 small radar retains centered title, 116x100 art and compact planet summary",async()=>{
  const r=await render("small",-20);
  assert.deepEqual(r.widget.padding,[8,8,8,8]);assert.equal(r.labels[0].value,"CELESTIAL RADAR");
  assert.equal(r.labels[0].font.size,11);assert.equal(r.labels[0].textColor.hex,"B8BCC5");
  assert.ok(r.labels[0].centered);assert.ok(r.images.length,JSON.stringify(r.labels));assert.equal(r.images[0].imageSize.width,116);assert.equal(r.images[0].imageSize.height,100);
  assert.equal(r.draws[0].size.width,174);assert.equal(r.draws[0].size.height,150);
  assert.match(r.labels[2].value,/planet[s]? above horizon/);assert.equal(r.labels[3].value,"Dark sky");assert.equal(r.labels[3].textColor.hex,"E9C58C");
});
test("V4 medium and in-app small preview keep original dimensions and daylight modes",async()=>{
  const medium=await render("medium",25),small=await render("preview",-5);
  assert.equal(medium.images[0].imageSize.width,132);assert.equal(medium.images[0].imageSize.height,114);
  assert.ok(medium.labels.some(t=>t.value==="ABOVE HORIZON"));
  assert.ok(medium.labels.some(t=>t.value==="Daylight"));
  assert.ok(!medium.draws[0].ops.some(o=>o[0]==="ellipse"&&o[1]?.hex==="FFFFFF"&&[0.95,0.60].includes(o[1]?.alpha)));
  assert.equal(small.previews[0],"small");assert.ok(small.labels.some(t=>t.value==="Civil twilight"));
});
