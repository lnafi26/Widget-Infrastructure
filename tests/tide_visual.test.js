const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
test("tide graph retains screenshot hierarchy and color roles",async()=>{
  const events=[],now=new Date(2027,0,1,12,0).getTime(),H=3600000;
  class FixedDate extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
  class Color{constructor(hex,alpha=1){this.hex=hex;this.alpha=alpha;}}
  class Row{addSpacer(){}addText(value){const t={value,centerAlignText(){}};events.push(t);return t;}}
  class Widget{setPadding(){}addSpacer(){}addStack(){return new Row();}addImage(){events.push({value:"graph"});return {centerAlignImage(){}};}}
  class DrawContext{addPath(){}setStrokeColor(){}setLineWidth(){}strokePath(){}setFillColor(){}fillPath(){}fillEllipse(){}getImage(){return {};}}
  class Path{move(){}addLine(){}closeSubpath(){}}
  const tides=Array.from({length:8},(_,i)=>({time:now+(i-3)*6*H,type:i%2?"H":"L",height:i%2?6:0}));
  const modules={WidgetDataCore:{makeHub(){return {}; }},WidgetGeoData:{readTide(){return {station:{name:"Fixture Station"},tides,location:{gps:true}};}},WidgetDataLocalStore:{createStore(){return {};}}};
  const src=fs.readFileSync(path.resolve(__dirname,"../scriptable/Tide-Graph-Shared-Preview.js"),"utf8");
  const ctx={Date:FixedDate,Color,ListWidget:Widget,DrawContext,Path,Point:class{},Rect:class{},Size:class{},Font:{semiboldSystemFont:s=>({size:s,bold:true}),systemFont:s=>({size:s,bold:false})},config:{runsInWidget:true},FileManager:{local(){return {}; }},Script:{setWidget(){},complete(){}},importModule:n=>modules[n]};
  await vm.runInNewContext("(async()=>{"+src+"\n})()",ctx);
  assert.deepEqual(events.map(x=>x.value.split(" · ")[0]).slice(0,4),["TIDE CYCLE","graph","Est. 6.0 ft","Fixture Station"]);
  assert.equal(events[0].textColor.hex,"B8BCC5");
  assert.equal(events[2].textColor.hex,"FFFFFF");
  assert.equal(events[3].textColor.hex,"B8BCC5");
  for(const x of events.slice(4,6)){assert.equal(x.textColor.hex,"E9C58C");assert.equal(x.font.bold,true);}
  assert.ok(events[4].value.startsWith("↑ High"));assert.ok(events[5].value.startsWith("↓ Low"));
});
