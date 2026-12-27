const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const catalog=JSON.parse(fs.readFileSync("personnel/catalog.json","utf8")),bundle=fs.readFileSync("release/personnel/widget-bundle.js","utf8"),manifest=JSON.parse(fs.readFileSync("release/personnel/manifest.json","utf8"));
assert.equal(Buffer.byteLength(bundle),manifest.bundle.bytes);assert.equal(crypto.createHash("sha256").update(bundle).digest("hex"),manifest.bundle.sha256);
const source=fs.readFileSync("scriptable/Multiversal-Intelligence-HUD.js","utf8");
assert.equal(bundle,"module.exports.run=async function(key,params){\nif(key!==\"personnel\")throw Error(\"Unknown entry\");\n"+source.replace("args.widgetParameter","params?.widgetParameter")+"\n};\n");
async function render(id,fail=false,family="large"){
 const strings=[],images=[],network=[],sizes=[],lines=[],store=new Map();
 const blank=()=>({centerAlignText(){}});class Stack{addText(t){strings.push(t);return blank();}addStack(){return new Stack();}addImage(i){images.push(i);return {set imageSize(v){sizes.push(v)},centerAlignImage(){}};}addSpacer(){}setPadding(){}layoutVertically(){}centerAlignContent(){}set size(v){sizes.push(v);}}
 class Widget extends Stack{};class Size{constructor(width,height){Object.assign(this,{width,height})}}
 class Draw{setFillColor(){}fillRect(){}setStrokeColor(){}setLineWidth(){}addPath(){}strokePath(){}drawImageInRect(){}getImage(){return {size:new Size(192,192)}}}
 class Request{constructor(url){this.url=url;network.push(url);this.response={statusCode:200,url};}async loadJSON(){return catalog;}async loadImage(){if(fail)throw Error("offline");return {size:new Size(300,400)}}}
 const fm={documentsDirectory:()=>"/",joinPath:(a,b)=>a+"/"+b,fileExists:p=>store.has(p),createDirectory(){},readString:p=>store.get(p),writeString:(p,s)=>store.set(p,s),writeImage:(p,s)=>store.set(p,s),readImage:p=>store.get(p)};
 const ctx={module:{exports:{}},FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:family},Request,DrawContext:Draw,Size,Rect:class{},Point:class{},Path:class{move(){}addLine(){}},ListWidget:Widget,Color:class{},LinearGradient:class{},Font:new Proxy({},{get:()=>()=>null}),SFSymbol:{named:()=>({image:{size:new Size(10,10)}})},Script:{setWidget(w){assert(w)},complete(){}},console:{log(){}},Date,Set};
 vm.runInNewContext(bundle,ctx);await ctx.module.exports.run("personnel",{widgetParameter:id});
 const p=catalog.characters.find(x=>x.id===id);
 assert(strings.includes(p.name.toUpperCase()));assert(strings.includes("POWER TIER"));assert(strings.includes(p.power.fallback?"Secondary":"Unverified"));assert(strings.some(s=>s.startsWith("Alias(es):")));assert(strings.includes("Capabilities: "+p.capabilities));assert(strings.includes("Affiliation(s): "+p.affiliation));
 assert(!strings.some(s=>/VS Battles|Animation/.test(s)));assert(sizes.some(s=>s.width===(family==="large"?104:76)&&s.height===(family==="large"?112:86)));assert.equal(sizes.filter(s=>s.width===280&&s.height===1).length,family==="large"?3:2);const hasBadge=Boolean(catalog.agencies[p.agency].badge);assert.equal(images.length,(family==="large"?4:3)+(hasBadge&&!fail?1:0));assert(strings.includes('PERSONNEL ARCHIVE · OFFICIAL SOURCES'));assert(network.includes(p.portrait.url));assert.equal(network.length,hasBadge?3:2);if(hasBadge)assert(network.includes(catalog.agencies[p.agency].badge.url));
}
const choose=vm.runInNewContext(source.split("// ROTATION BEGIN")[1].split("// ROTATION END")[0]+"\nchoose");
const groups=[...new Set(catalog.characters.map(p=>p.agency))];
const bags=new Map(groups.map(a=>[a,[]]));
for(let slot=0;slot<160;slot++){
 const p=choose(catalog.characters,slot);
 assert.equal(choose(catalog.characters.slice().reverse(),slot).id,p.id);
 bags.get(p.agency).push(p.id);
 if(slot%groups.length===groups.length-1){
   assert.equal(new Set(Array.from({length:groups.length},(_,i)=>choose(catalog.characters,slot-i).agency)).size,groups.length);
 }
}
for(const [a,ids] of bags){
 const n=catalog.characters.filter(p=>p.agency===a).length;
 for(let i=0;i<ids.length;i+=n)assert.equal(new Set(ids.slice(i,i+n)).size,ids.slice(i,i+n).length);
 if(n>1)for(let i=1;i<ids.length;i++)assert.notEqual(ids[i],ids[i-1]);
}
(async()=>{for(const p of catalog.characters){await render(p.id);await render(p.id,false,"medium");}await render(catalog.characters[0].id,true);console.log("23 render smoke cases passed; rotation, bundle parity and hash passed");})().catch(e=>{console.error(e);process.exitCode=1;});
