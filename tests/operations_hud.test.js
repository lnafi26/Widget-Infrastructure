const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ops=require("../scriptable/WidgetOperations"),core=require("../scriptable/WidgetDataCore"),geo=require("../scriptable/WidgetGeoData"),source=require("../scriptable/WidgetPublicData"),{createStore}=require("../scriptable/WidgetDataLocalStore");
const H=3600000,MIN=60000;
function memory(){
 const m=new Map();return {documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>m.has(p),createDirectory:p=>m.set(p,true),readString:p=>{if(!m.has(p))throw Error("missing");return m.get(p)},writeString:(p,v)=>m.set(p,v),readImage:()=>null};
}
function run(w,now,state="success"){return {id:123,updated_at:new Date(now-MIN).toISOString(),head_branch:w.branch||"main",path:".github/workflows/"+w.id,status:state==="running"?"in_progress":"completed",conclusion:state==="running"?null:state};}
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
test("operations shares repository cache, uses one five-minute API check, and respects rate limits",async()=>{
 const f=memory(),store=createStore(f);let now=Date.now(),calls=[],throttle=false;
 const clock=()=>now,hub=core.makeHub(store,clock);
 const lunar={createCache:()=>({readDisplay:()=>null})};
 const get=async url=>{
   calls.push(url);
   if(url===source.URL)return {schema:1,publishedAt:now,datasets:{},health:{stations:{sourceAt:null,execution:"cooldown"}}};
   assert.equal(url,ops.RUNS);
   if(throttle)throw Error("HTTP 429");
   return {workflow_runs:ops.WORKFLOWS.map(w=>run(w,now))};
 };
 const a=await ops.collect(core,hub,geo,source,lunar,f,{clock,getJSON:get});
 assert.equal(calls.length,2);assert.ok(a.workflows.every(w=>w.status==="PASS"));assert.equal(a.publicRows[2].status,"MISSING");
 calls=[];
 await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.equal(calls.length,0);
 now+=6*MIN;throttle=true;
 const b=await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.deepEqual(calls,[ops.RUNS,source.URL]);assert.ok(b.workflows.every(w=>w.status==="CACHED"&&w.reason==="HTTP 429"));
 calls=[];now+=6*MIN;
 await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get,manual:true});
 assert.ok(!calls.includes(ops.RUNS));
});
test("older per-workflow throttling is not bypassed during upgrade",async()=>{
 const f=memory(),store=createStore(f),now=Date.now(),calls=[];
 const token=store.claim("operations.workflow.v1.ci.yml",now-2*MIN,5*MIN);
 store.finish("operations.workflow.v1.ci.yml",token,now-2*MIN,false,"HTTP 403");
 const result=await ops.collect(core,core.makeHub(store,()=>now),geo,source,{createCache:()=>({readDisplay:()=>null})},f,{
  clock:()=>now,getJSON:async url=>{calls.push(url);assert.equal(url,source.URL);return {schema:1,publishedAt:now,datasets:{}};}
 });
 assert.deepEqual(calls,[source.URL]);assert.ok(result.workflows.every(w=>w.reason==="HTTP 403"));
});
test("actual bundle renders medium operations HUD without user location or provider requests",async()=>{
 const paths=[],labels=[],stacks=[],dates=[],fm=memory(),now=Date.now();
 class Stack{
  addText(value){labels.push(String(value));return {};}
  addDate(date){dates.push(date.getTime());return {applyRelativeStyle(){}};}
  addStack(){const s=new Stack();stacks.push(s);return s;}
  addSpacer(){} centerAlignContent(){} layoutHorizontally(){} layoutVertically(){}
 }
 class ListWidget extends Stack{setPadding(){}}
 class Request{
  constructor(url){this.url=url;paths.push(url);this.response={statusCode:200,url};}
  async loadString(){
   if(this.url===source.URL)return JSON.stringify({schema:1,publishedAt:now,datasets:{},health:{stations:{sourceAt:null,execution:"cooldown"}}});
   assert.equal(this.url,ops.RUNS);
   return JSON.stringify({workflow_runs:ops.WORKFLOWS.map(w=>run(w,now))});
  }
 }
 await source.publishCompact(core.makeHub(createStore(fm)),{publishedAt:now,health:{stations:{sourceAt:null,execution:"cooldown"}}},geo,now);
 let rendered=false;
 const ctx={module:{exports:{}},Date,console,ListWidget,Request,FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:"medium"},
  Color:class{},Size:class{},Font:{systemFont:()=>({}),semiboldSystemFont:()=>({})},Script:{setWidget:()=>rendered=true,complete(){}}};
 vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../release/preview/widget-bundle.js"),"utf8"),ctx);
 await ctx.module.exports.run("github-operations",{});
 assert.ok(rendered);assert.ok(labels.includes("GITHUB OPERATIONS"));assert.ok(labels.includes("preview-20"));assert.ok(labels.includes("MISSING"));assert.deepEqual(paths,[ops.RUNS]);assert.deepEqual(dates,[]);assert.ok(labels.some(x=>x.startsWith("Drawn ")));
});
test("public feed recovery works automatically through API when raw host fails",async()=>{
 const f=memory(),now=Date.now(),calls=[];
 const clock=()=>now,hub=core.makeHub(createStore(f),clock);
 const doc={schema:1,publishedAt:now,datasets:{},health:{stations:{sourceAt:null,execution:"cooldown"}}};
 const lunar={createCache:()=>({readDisplay:()=>null})};
 const get=async url=>{
   calls.push(url);
   if(url===source.URL)throw Error("HTTP 404");
   if(url===source.API)return {encoding:"base64",content:Buffer.from(JSON.stringify(doc)).toString("base64")};
   assert.equal(url,ops.RUNS);
   return {workflow_runs:ops.WORKFLOWS.map(w=>run(w,now))};
 };
 const result=await ops.collect(core,hub,geo,source,lunar,f,{clock,getJSON:get,decodeText:s=>Buffer.from(s,"base64").toString("utf8")});
 assert.ok(calls.includes(source.API));assert.equal(result.repositoryState,"fresh");
 assert.equal(result.publicRows[2].status,"MISSING");
 assert.ok(!result.publicRows.some(x=>x.status==="FEED OFFLINE"));
});
test("unreadable repository is distinguished from genuine missing source records",()=>{
 assert.ok(ops.publicViews({status:"missing",execution:"failure",reason:"HTTP 404"},Date.now()).every(x=>x.status==="FEED OFFLINE"));
});
