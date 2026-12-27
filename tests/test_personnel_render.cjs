const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const catalog=JSON.parse(fs.readFileSync("personnel/catalog.json","utf8")),bundle=fs.readFileSync("release/personnel/widget-bundle.js","utf8"),manifest=JSON.parse(fs.readFileSync("release/personnel/manifest.json","utf8"));
assert.equal(Buffer.byteLength(bundle),manifest.bundle.bytes);assert.equal(crypto.createHash("sha256").update(bundle).digest("hex"),manifest.bundle.sha256);
const source=fs.readFileSync("scriptable/Multiversal-Intelligence-HUD.js","utf8");
assert.equal(bundle,"module.exports.run=async function(key,params){\nif(key!==\"personnel\")throw Error(\"Unknown entry\");\n"+source.replace("args.widgetParameter","params?.widgetParameter")+"\n};\n");
async function render(id,fail=false){
 const strings=[],images=[],network=[],sizes=[],lines=[],store=new Map();
 const blank=()=>({centerAlignText(){}});class Stack{addText(t){strings.push(t);return blank();}addStack(){return new Stack();}addImage(i){images.push(i);return {set imageSize(v){sizes.push(v)},centerAlignImage(){}};}addSpacer(){}setPadding(){}layoutVertically(){}centerAlignContent(){}set size(v){sizes.push(v);}}
 class Widget extends Stack{};class Size{constructor(width,height){Object.assign(this,{width,height})}}
 class Draw{setFillColor(){}fillRect(){}setStrokeColor(){}setLineWidth(){}addPath(){}strokePath(){}drawImageInRect(){}getImage(){return {size:new Size(192,192)}}}
 class Request{constructor(url){this.url=url;network.push(url);this.response={statusCode:200,url};}async loadJSON(){return catalog;}async loadImage(){if(fail)throw Error("offline");return {size:new Size(300,400)}}}
 const fm={documentsDirectory:()=>"/",joinPath:(a,b)=>a+"/"+b,fileExists:p=>store.has(p),createDirectory(){},readString:p=>store.get(p),writeString:(p,s)=>store.set(p,s),writeImage:(p,s)=>store.set(p,s),readImage:p=>store.get(p)};
 const ctx={module:{exports:{}},FileManager:{local:()=>fm},config:{runsInWidget:true},Request,DrawContext:Draw,Size,Rect:class{},Point:class{},Path:class{move(){}addLine(){}},ListWidget:Widget,Color:class{},LinearGradient:class{},Font:new Proxy({},{get:()=>()=>null}),SFSymbol:{named:()=>({image:{size:new Size(10,10)}})},Script:{setWidget(w){assert(w)},complete(){}},console:{log(){}},Date,Set};
 vm.runInNewContext(bundle,ctx);await ctx.module.exports.run("personnel",{widgetParameter:id});
 const p=catalog.characters.find(x=>x.id===id);
 assert(strings.includes(p.name.toUpperCase()));assert(strings.includes("POWER TIER"));assert(strings.includes("Unverified"));assert(strings.some(s=>s.startsWith("Alias(es):")));assert(strings.includes("Capabilities: "+p.capabilities));assert(strings.includes("Affiliation(s): "+p.affiliation));
 assert(!strings.some(s=>/VS Battles|Animation/.test(s)));assert(sizes.some(s=>s.width===76&&s.height===86));assert.equal(sizes.filter(s=>s.width===280&&s.height===1).length,2);const hasBadge=Boolean(catalog.agencies[p.agency].badge);assert.equal(images.length,3+(hasBadge&&!fail?1:0));assert(strings.includes('PERSONNEL ARCHIVE · LORE PENDING'));assert(network.includes(p.portrait.url));assert.equal(network.length,hasBadge?3:2);if(hasBadge)assert(network.includes(catalog.agencies[p.agency].badge.url));
}
(async()=>{for(const p of catalog.characters)await render(p.id);await render(catalog.characters[0].id,true);console.log("5 render smoke cases passed; bundle parity and hash passed");})().catch(e=>{console.error(e);process.exitCode=1;});
