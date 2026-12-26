const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ops=require("../scriptable/WidgetOperations"),core=require("../scriptable/WidgetDataCore"),geo=require("../scriptable/WidgetGeoData"),source=require("../scriptable/WidgetPublicData"),{createStore}=require("../scriptable/WidgetDataLocalStore");
const H=3600000,MIN=60000;
function memory(){
 const m=new Map();return {documentsDirectory:()=>"/doc",joinPath:(a,b)=>a+"/"+b,fileExists:p=>m.has(p),createDirectory:p=>m.set(p,true),readString:p=>{if(!m.has(p))throw Error("missing");return m.get(p)},writeString:(p,v)=>m.set(p,v),readImage:()=>null};
}
function run(w,now,state="success"){return {id:123,updated_at:new Date(now-MIN).toISOString(),head_branch:w.branch||"main",path:".github/workflows/"+w.id,status:state==="running"?"in_progress":"completed",conclusion:state==="running"?null:state};}
test("workflow states distinguish branch, queued, failure, stale cached success and overdue schedule",()=>{
 const now=Date.now(),w={...ops.WORKFLOWS[0],branch:"production",maxAge:2*H},mk=(state,at=now)=>({value:ops.normalizeRuns({workflow_runs:[run(w,at,state)]},w,now),fetchedAt:now,execution:"success"});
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
test("operations shares workflow cache, never reads repository data feed, uses one five-minute API check, and respects rate limits",async()=>{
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
 assert.equal(calls.length,1);assert.ok(a.workflows.every(w=>w.status==="PASS"));assert.equal(a.localSources[2].status,"NO DATA");
 calls=[];
 await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.equal(calls.length,0);
 now+=6*MIN;throttle=true;
 const b=await ops.collect(core,core.makeHub(store,clock),geo,source,lunar,f,{clock,getJSON:get});
 assert.deepEqual(calls,[ops.RUNS]);assert.ok(b.workflows.every(w=>w.status==="CACHED"&&w.reason==="HTTP 429"));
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
 assert.deepEqual(calls,[]);assert.ok(result.workflows.every(w=>w.reason==="HTTP 403"));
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
 assert.ok(rendered);assert.ok(labels.includes("GITHUB OPERATIONS"));assert.ok(labels.includes("preview-21"));assert.ok(labels.includes("NO DATA"));assert.deepEqual(paths,[ops.RUNS]);assert.deepEqual(dates,[]);assert.ok(labels.some(x=>x.startsWith("Drawn ")));
});
test("local source health uses current lunar frame and orbital epoch independent of GitHub",async()=>{
 const f=memory(),now=Date.now(),clock=()=>now,hub=core.makeHub(createStore(f),clock);
 const date=new Date(now-8*H),day=(date-Date.UTC(date.getUTCFullYear(),0,1))/86400000+1;
 const check=s=>{s=s.padEnd(68," ").slice(0,68);return s+[...s].reduce((a,x)=>a+(/\d/.test(x)?Number(x):x==="-"?1:0),0)%10;};
 const l1=check("1 25544U 98067A   "+String(date.getUTCFullYear()%100).padStart(2,"0")+day.toFixed(8).padStart(12,"0")+"  .00000000  00000-0  00000-0 0  999");
 const l2=check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000");
 await hub.refresh(geo.keys.iss,geo.policies.iss,async()=>geo.normalizeISS(l1+"\n"+l2,now));
 await hub.refresh(geo.keys.stationsRecovery,geo.policies.stations,async()=>geo.normalizeStations({stations:[{id:"123",name:"Station",lat:10,lng:20}]},now));
 const lunar={createCache:()=>({displayMetadata:()=>({status:"fresh",at:Math.floor(now/H)*H})})};
 const calls=[];
 const result=await ops.collect(core,hub,geo,null,lunar,f,{clock,getJSON:async url=>{calls.push(url);throw Error("HTTP 503");}});
 assert.deepEqual(calls,[ops.RUNS]);
 assert.deepEqual(result.localSources.map(x=>x.status),["FRESH","USABLE","FRESH"]);
 assert.equal(result.localSources[1].checkedAt,now);
 assert.ok(now-result.localSources[1].sourceAt>7*H);
 assert.deepEqual(ops.WORKFLOWS.map(x=>x.id),["ci.yml","diagnostics.yml"]);
});
test("unreadable repository is distinguished from genuine missing source records",()=>{
 assert.ok(ops.publicViews({status:"missing",execution:"failure",reason:"HTTP 404"},Date.now()).every(x=>x.status==="FEED OFFLINE"));
});
