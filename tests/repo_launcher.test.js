const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto"),path=require("node:path");
const root=path.resolve(__dirname,".."),launcher=fs.readFileSync(path.join(root,"scriptable/Widget-Repo-Launcher.js"),"utf8");
const scope={module:{exports:{}}};
vm.runInNewContext(launcher.split("// END TESTABLE CORE")[0]+"\nmodule.exports={utf8,sha256,tokenParts,parseManifest,verifyBundle,allowEntry,createReleaseStore};",scope);
const {utf8,sha256,tokenParts,parseManifest,verifyBundle,allowEntry,createReleaseStore}=scope.module.exports;
const digest=s=>crypto.createHash("sha256").update(s).digest("hex");
const manifest=fs.readFileSync(path.join(root,"release/preview/manifest.json"),"utf8"),bundle=fs.readFileSync(path.join(root,"release/preview/widget-bundle.js"),"utf8");
const token="a".repeat(40)+":"+digest(manifest);
function fakeFM(){
  const data=new Map();return {data,documentsDirectory:()=>"/docs",joinPath:(a,b)=>a+"/"+b,fileExists:p=>data.has(p),createDirectory:p=>data.set(p,""),readString(p){if(!data.has(p))throw Error("missing");return data.get(p)},writeString(p,v){data.set(p,v)}};
}
function second(){
  const body=bundle+"\n// version two\n",m=JSON.parse(manifest);m.version="preview-2";m.bundle.bytes=Buffer.byteLength(body);m.bundle.sha256=digest(body);
  const text=JSON.stringify(m),key="b".repeat(40)+":"+digest(text);return {body,text,key};
}
test("UTF-8 SHA-256 matches native implementation including long and Unicode text",()=>{
  for(const s of ["","abc","é 🌕","a".repeat(65536),bundle])assert.equal(sha256(utf8(s)),digest(s));
});
test("pin, exact digest, restricted paths, and byte length",()=>{
  assert.throws(()=>tokenParts("main:"+digest(manifest)));
  assert.throws(()=>parseManifest(token,manifest+" "));
  const m=parseManifest(token,manifest);
  assert.equal(verifyBundle(m,bundle),true);assert.throws(()=>verifyBundle(m,bundle+" "));
  const bad=JSON.parse(manifest);bad.bundle.path="../../other.js";
  const txt=JSON.stringify(bad);
  assert.throws(()=>parseManifest("c".repeat(40)+":"+digest(txt),txt));
  assert.equal(allowEntry(m,"dynamic-weather","widget"),true);
  assert.equal(allowEntry(m,"refresh","widget"),false);
  assert.equal(allowEntry(m,"constructor","widget"),false);
});
test("install checks all content before writes; corrupt source leaves last good",()=>{
  const fm=fakeFM(),s=createReleaseStore(fm);
  assert.throws(()=>s.activate(token,manifest,bundle+"bad"));assert.equal(fm.data.size,0);
  const a=s.activate(token,manifest,bundle);assert.equal(a.seq,1);
  const b=second();assert.throws(()=>s.activate(b.key,b.text,b.body+"bad"));assert.equal(s.records()[0].token,token);
  assert.equal(s.activate(token,manifest,bundle).seq,1);
});
test("verified rollback and fallback on corrupted active slot or bundle",()=>{
  const fm=fakeFM(),s=createReleaseStore(fm),b=second();
  s.activate(token,manifest,bundle);const next=s.activate(b.key,b.text,b.body);
  assert.equal(s.records()[0].token,b.key);
  assert.equal(s.rollback().token,token);
  assert.equal(s.records()[0].seq,3);
  assert.equal(s.rollback().token,b.key);
  fm.data.set(next.file,"corrupt");
  assert.equal(s.records()[0].token,token);
  fm.data.set(s.records()[0].file,"corrupt");
  assert.equal(s.records().length,0);
});
test("partial pointer write preserves older generation",()=>{
  const fm=fakeFM(),s=createReleaseStore(fm),b=second();
  s.activate(token,manifest,bundle);
  const write=fm.writeString.bind(fm);
  fm.writeString=(p,v)=>{if(p.endsWith("active-1.json")){write(p,"{");throw Error("interrupted")}write(p,v)};
  assert.throws(()=>s.activate(b.key,b.text,b.body));assert.equal(s.records()[0].token,token);
});
test("bundle imports without side effects and refuses unknown entry",async()=>{
  const ctx={module:{exports:{}},Request:function(){throw Error("network")},Location:{current(){throw Error("GPS")}}};
  vm.runInNewContext(bundle,ctx);
  await assert.rejects(ctx.module.exports.run("unknown",{}),/Unknown widget entry/);
});
test("weather pilot renders offline using bundled modules without global importModule",async()=>{
  const rendered=[];let widget=null;
  class W{setPadding(){} addText(s){rendered.push(s);return {}}}
  const ctx={module:{exports:{}},config:{runsInWidget:true},ListWidget:W,Font:{semiboldSystemFont(){},systemFont(){}},FileManager:{local:()=>fakeFM()},Script:{setWidget(w){widget=w},complete(){}},Request:function(){throw Error("network")},Location:{current(){throw Error("GPS")}}};
  vm.runInNewContext(bundle,ctx);
  await ctx.module.exports.run("dynamic-weather",{widgetParameter:"dynamic-weather"});
  assert.ok(widget);assert.ok(rendered.includes("WEATHER HUD"));
  await ctx.module.exports.run("tactical-weather",{widgetParameter:"tactical-weather"});
  assert.ok(widget);assert.ok(rendered.some(s=>/HUD/i.test(s)));
});
