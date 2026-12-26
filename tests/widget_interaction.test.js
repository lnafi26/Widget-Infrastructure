const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ui=require("../scriptable/WidgetInteraction"),ops=require("../scriptable/WidgetOperations"),pub=require("../scriptable/WidgetPublicData");
function memory(){const m=new Map();return {documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>m.has(p),createDirectory:p=>m.set(p,true),readString:p=>{if(!m.has(p))throw Error("missing");return m.get(p);},writeString:(p,v)=>m.set(p,v),readImage:()=>null};}
test("HUD face action is explicit, idempotent and isolated by kind and family",()=>{
 const f=memory();assert.equal(ui.read(f,"iss-tracker","small"),"overview");
 assert.equal(ui.accept(f,"iss-tracker","small",{id:"hud.details"}),true);
 assert.equal(ui.accept(f,"iss-tracker","small",{id:"hud.details"}),true);
 assert.equal(ui.read(f,"iss-tracker","small"),"details");
 assert.equal(ui.read(f,"iss-tracker","medium"),"overview");
 assert.equal(ui.read(f,"github-operations","small"),"overview");
 assert.equal(ui.accept(f,"dynamic-weather","accessoryRectangular",{id:"hud.details"}),false);
 assert.equal(ui.accept(f,"iss-tracker","small",{id:"unexpected"}),false);
 assert.equal(ui.accept(f,"iss-tracker","small",{id:"hud.overview"}),true);
 assert.equal(ui.read(f,"iss-tracker","small"),"overview");
});
test("title tap uses native stack appearance without adding a button; old API remains compatible",()=>{
 const calls=[],stack={setAction:(...a)=>calls.push(a),addButton:()=>assert.fail("visible button")};
 assert.equal(ui.attach(stack,"overview"),true);assert.deepEqual(calls,[["Show details",{id:"hud.details"}]]);
 assert.equal(ui.attach(stack,"details"),true);assert.deepEqual(calls[1],["Show overview",{id:"hud.overview"}]);
 assert.equal(ui.attach({},"overview"),false);
});
test("recovery bundle always renders normal HUD even for stale native actions",async()=>{
 const fm=memory(),labels=[],actions=[],paths=[];let completes=0,draws=0;
 class Stack{
  addText(value){labels.push(String(value));return {};}
  addStack(){return new Stack();}
  addDate(){return {applyRelativeStyle(){}};}
  setAction(title,options){actions.push(options.id);}
  addButton(){assert.fail("visible refresh button");}
  addSpacer(){} centerAlignContent(){} layoutHorizontally(){} layoutVertically(){}
 }
 class ListWidget extends Stack{setPadding(){}}
 class Request{
  constructor(url){this.url=url;paths.push(url);this.response={statusCode:200,url};}
  async loadString(){
   const now=Date.now();
   if(this.url===pub.HEALTH_URL)return JSON.stringify({schema:1,publishedAt:now,datasets:{}});
   assert.equal(this.url,ops.RUNS);
   return JSON.stringify({workflow_runs:ops.WORKFLOWS.map((w,i)=>({id:123+i,path:".github/workflows/"+w.id,head_branch:w.branch||"main",status:"completed",conclusion:"success",updated_at:new Date(now-60000).toISOString()}))});
  }
 }
 const nativeArgs={widgetParameter:"github-operations",widgetAction:{id:"hud.details"}};
 const ctx={module:{exports:{}},Date,console,ListWidget,Request,FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:"medium"},args:nativeArgs,
  Color:class{},Size:class{},Font:{systemFont:()=>({}),semiboldSystemFont:()=>({})},Script:{setWidget:()=>draws++,complete:()=>completes++}};
 vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../release/preview/widget-bundle.js"),"utf8"),ctx);
 await ctx.module.exports.run("github-operations",{widgetParameter:"github-operations"});
 assert.equal(draws,1);assert.equal(completes,1);assert.deepEqual(paths.sort(),[ops.RUNS,pub.HEALTH_URL].sort());
 assert.ok(labels.includes("GITHUB OPERATIONS"));assert.deepEqual(actions,[]);
 nativeArgs.widgetAction=null;
 labels.length=0;
 await ctx.module.exports.run("github-operations",{widgetParameter:"github-operations"});
 assert.equal(draws,2);assert.ok(labels.includes("GITHUB OPERATIONS"));assert.deepEqual(actions,[]);
});
test("Operations submits a diagnostic widget even when native actions are present and network fails",async()=>{
 const fm=memory(),labels=[];let renders=0;
 class Stack{
   addText(s){labels.push(String(s));return {};}
   addStack(){return new Stack();}
   addSpacer(){}centerAlignContent(){}layoutHorizontally(){}layoutVertically(){}
   setAction(){assert.fail("native action must remain disabled");}
 }
 class ListWidget extends Stack{setPadding(){}}
 class Request{constructor(url){this.url=url;}async loadString(){throw Error("offline");}}
 const ctx={module:{exports:{}},Date,console,ListWidget,Request,FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:"medium"},args:{widgetAction:{id:"hud.details"}},
 Color:class{},Size:class{},Font:{systemFont:()=>({}),semiboldSystemFont:()=>({})},Script:{setWidget:()=>renders++,complete(){}}};
 vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../release/preview/widget-bundle.js"),"utf8"),ctx);
 await ctx.module.exports.run("github-operations",{});
 assert.equal(renders,1);assert.ok(labels.includes("GITHUB OPERATIONS"));assert.ok(labels.includes("FEED OFFLINE"));
 const run=JSON.parse(fm.readString("/doc/widget-run-github-operations.json"));
 assert.equal(run.phase,"submitted");assert.equal(run.version,"preview-20");
});
