const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ops=require("../scriptable/WidgetOperations"),core=require("../scriptable/WidgetDataCore"),geo=require("../scriptable/WidgetGeoData"),source=require("../scriptable/WidgetPublicData"),{createStore}=require("../scriptable/WidgetDataLocalStore");
const H=3600000,MIN=60000;
function memory(){
 const m=new Map();return {documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>m.has(p),createDirectory:p=>m.set(p,true),readString:p=>{if(!m.has(p))throw Error("missing");return m.get(p)},writeString:(p,v)=>m.set(p,v),readImage:()=>null};
}
function run(w,now,state="success"){return {id:123,updated_at:new Date(now-MIN).toISOString(),head_branch:w.branch||"main",status:state==="running"?"in_progress":"completed",conclusion:state==="running"?null:state};}
test("workflow states distinguish branch, queued, failure, stale cached success and overdue schedule",()=>{
 const now=Date.now(),w=ops.WORKFLOWS[0],mk=(state,at=now)=>({value:ops.normalizeRuns({workflow_runs:[run(w,at,state)]},w,now),fetchedAt:now,execution:"success"});
 assert.equal(ops.workflowView(w,mk("success"),now).status,"PASS");
 assert.equal(ops.workflowView(w,mk("running"),now).status,"RUNNING");
 assert.equal(ops.workflowView(w,mk("timed_out"),now).status,"FAIL");
 assert.equal(ops.workflowView(w,mk("success",now-3*H),now).status,"OVERDUE");
 assert.equal(ops.workflowView(w,{...mk("success"),execution:"failure",reason:"HTTP 429"},now).status,"CACHED");
 assert.equal(ops.workflowView(w,{...mk("failure"),execution:"failure",reason:"HTTP 429"},now).status,"LAST FAIL");
 assert.throws(()=>ops.normalizeRuns({workflow_runs:[{...run(w,now),head_branch:"main"}]},w,now));
});
test("public data health recomputes age and treats scheduled cooldown as normal",()=>{
 const now=Date.now(),doc={publishedAt:now,health:{
  lunar:{sourceAt:now-10*MIN,execution:"cooldown"},iss:{sourceAt:now-8*H,execution:"success"},stations:{sourceAt:null,execution:"cooldown"}
 },lunar:{frameAt:now-10*MIN},iss:{sourceAt:now-8*H}};
 assert.deepEqual(ops.publicViews(doc,now).map(x=>x.status),["FRESH","STALE","MISSING"]);
 assert.equal(ops.publicViews(doc,now+3*H)[0].status,"STALE");
 assert.equal(ops.publicViews({...doc,lunar:null},now)[0].status,"INVALID");
 assert.equal(ops.publicViews({...doc,execution:"failure"},now)[0].status,"CACHED");
 assert.ok(ops.publicViews(null,now).every(x=>x.tone==="gray"));
});
test("operations shares repository cache, never requests GPS/weather and rate limits failing workflow",async()=>{
 const f=memory(),store=createStore(f);let now=Date.now(),calls=[];
 const clock=()=>now,hub=core.makeHub(store,clock);
 const lunar={createCache:()=>({readDisplay:()=>null})};
 const get=async url=>{
   calls.push(url);
   if(url===source.URL)return {schema:1,publishedAt:now,datasets:{},health:{stations:{sourceAt:null,execution:"cooldown"}}};
   const w=ops.WORKFLOWS.find(x=>url.includes("/"+x.id+"/"));
   assert.ok(w,"unexpected upstream request");
   if(w.id==="ci.yml")throw Error("HTTP 429");
   return {workflow_runs:[run(w,now)]};
 };
 const a=await ops.collect(core,hub,geo,source,lunar,f,{clock,getJSON:get});
 assert.equal(calls.length,4);assert.equal(a.workflows[0].status,"PASS");assert.equal(a.workflows[1].status,"NO DATA");assert.equal(a.publicRows[2].status,"MISSING");
 calls=[];
 const b=await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.equal(calls.length,0);assert.equal(b.workflows[1].reason,"HTTP 429");
 now+=16*MIN;
 await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.ok(!calls.some(x=>x.includes("/ci.yml/")));
 assert.equal(calls.length,3);
});
test("actual bundle renders medium operations HUD without user location or provider requests",async()=>{
 const paths=[],labels=[],stacks=[],fm=memory(),now=Date.now();
 class Stack{
  addText(value){labels.push(String(value));return {};}
  addStack(){const s=new Stack();stacks.push(s);return s;}
  addSpacer(){} centerAlignContent(){} layoutHorizontally(){} layoutVertically(){}
 }
 class ListWidget extends Stack{setPadding(){}}
 class Request{
  constructor(url){this.url=url;paths.push(url);this.response={statusCode:200,url};}
  async loadString(){
   if(this.url===source.URL)return JSON.stringify({schema:1,publishedAt:now,datasets:{},health:{stations:{sourceAt:null,execution:"cooldown"}}});
   const w=ops.WORKFLOWS.find(x=>this.url.includes("/"+x.id+"/"));assert.ok(w);
   return JSON.stringify({workflow_runs:[run(w,now)]});
  }
 }
 let rendered=false;
 const ctx={module:{exports:{}},Date,console,ListWidget,Request,FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:"medium"},
  Color:class{},Size:class{},Font:{systemFont:()=>({}),semiboldSystemFont:()=>({})},Script:{setWidget:()=>rendered=true,complete(){}}};
 vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../release/preview/widget-bundle.js"),"utf8"),ctx);
 await ctx.module.exports.run("github-operations",{});
 assert.ok(rendered);assert.ok(labels.includes("GITHUB OPERATIONS"));assert.ok(labels.includes("preview-12"));assert.ok(labels.includes("MISSING"));assert.equal(paths.length,4);
});
