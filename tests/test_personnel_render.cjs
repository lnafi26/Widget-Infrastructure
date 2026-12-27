const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const catalog=JSON.parse(fs.readFileSync("personnel/catalog.json","utf8")),bundle=fs.readFileSync("release/personnel/widget-bundle.js","utf8"),manifest=JSON.parse(fs.readFileSync("release/personnel/manifest.json","utf8"));
assert.equal(Buffer.byteLength(bundle),manifest.bundle.bytes);assert.equal(crypto.createHash("sha256").update(bundle).digest("hex"),manifest.bundle.sha256);
const source=fs.readFileSync("scriptable/Multiversal-Intelligence-HUD.js","utf8");
assert.equal(bundle,"module.exports.run=async function(key,params){\nif(key!==\"personnel\")throw Error(\"Unknown entry\");\n"+source.replace("args.widgetParameter","params?.widgetParameter")+"\n};\n");
async function render(id,fail=false,family="large",screenWidth=430){
 const strings=[],images=[],network=[],sizes=[],lines=[],store=new Map();
 const blank=()=>({centerAlignText(){}});class Stack{addText(t){strings.push(t);return blank();}addStack(){return new Stack();}addImage(i){images.push(i);return {set imageSize(v){sizes.push(v)},centerAlignImage(){}};}addSpacer(){}setPadding(){}layoutVertically(){}centerAlignContent(){}topAlignContent(){}set size(v){sizes.push(v);}}
 class Widget extends Stack{};class Size{constructor(width,height){Object.assign(this,{width,height})}}
 class Draw{setFillColor(){}fillRect(){}setStrokeColor(){}setLineWidth(){}addPath(){}strokePath(){}drawImageInRect(){}getImage(){return {size:this.size||new Size(192,192)}}}
 class Request{constructor(url){this.url=url;network.push(url);this.response={statusCode:200,url};}async loadJSON(){return catalog;}async loadImage(){if(fail)throw Error("offline");return {size:new Size(300,400)}}}
 const fm={documentsDirectory:()=>"/",joinPath:(a,b)=>a+"/"+b,fileExists:p=>store.has(p),createDirectory(){},readString:p=>store.get(p),writeString:(p,s)=>store.set(p,s),writeImage:(p,s)=>store.set(p,s),readImage:p=>store.get(p)};
 const ctx={module:{exports:{}},FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:family},Device:{screenSize:()=>({width:screenWidth,height:932})},Request,DrawContext:Draw,Size,Rect:class{},Point:class{},Path:class{move(){}addLine(){}},ListWidget:Widget,Color:class{},LinearGradient:class{},Font:new Proxy({},{get:()=>()=>null}),SFSymbol:{named:()=>({image:{size:new Size(10,10)}})},Script:{setWidget(w){assert(w)},complete(){}},console:{log(){}},Date,Set};
 vm.runInNewContext(bundle,ctx);await ctx.module.exports.run("personnel",{widgetParameter:id});
 const p=catalog.characters.find(x=>x.id===id);
 assert(strings.includes(p.name.toUpperCase()));assert(strings.includes("POWER TIER"));assert(strings.includes(p.power.status==="verified"?"Verified":p.power.fallback?"Secondary":"Unverified"));assert(strings.includes(p.franchise));
 const isLarge=family==="large",width=Math.max(260,Math.min(340,screenWidth-90)),card=Math.floor((width-10)/2),compact=width<300,hasPower=p.power.status==="verified"||!!p.power.fallback;
 if(isLarge){
   assert(strings.includes("Alias(es):")&&strings.includes(p.aliases.length?p.aliases.join(", "):"Not verified"));
   assert(strings.includes("Affiliation(s):")&&strings.includes(p.affiliation));
   assert(strings.includes("Capabilities:")&&strings.includes(p.capabilities.replace(/; /g," · ")));
   const height=hasPower?(compact?100:112):(compact?126:148);
   assert.equal(sizes.filter(s=>s.width===card&&s.height===height).length,2);
   assert.equal(sizes.filter(s=>s.width===width&&s.height===2).length,hasPower?3:2);
   if(hasPower){const scale=p.power.status==="verified"?p.power:p.power.fallback;for(const k of ["attackPotency","speed","durability"])assert(strings.includes(scale[k]||"Unverified"));assert(strings.includes(scale.displayTier||scale.tier.replace(", up to ","\nup to ")));if(scale.form)assert(strings.includes(scale.form));if(scale.tierQualifier)assert(strings.includes(scale.tierQualifier));}
   assert(!strings.includes("Power assessment pending"));
 }else{
   assert(strings.includes("Alias(es): "+(p.aliases.length?p.aliases.join(", "):"Not verified")));
   assert(strings.includes("Capabilities: "+p.capabilities));assert(strings.includes("Affiliation(s): "+p.affiliation));
   assert(sizes.some(s=>s.width===76&&s.height===86));assert.equal(sizes.filter(s=>s.width===280&&s.height===2).length,2);
 }
 assert(!strings.some(s=>/VS Battles|Animation/.test(s)));
 const hasBadge=Boolean(catalog.agencies[p.agency].badge);assert.equal(images.length,(isLarge&&hasPower?4:3)+(hasBadge&&!fail?1:0));assert(strings.includes('PERSONNEL ARCHIVE · SOURCE REVIEW'));assert(network.includes(p.portrait.url));assert.equal(network.length,hasBadge?3:2);if(hasBadge)assert(network.includes(catalog.agencies[p.agency].badge.url));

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
(async()=>{for(const p of catalog.characters){await render(p.id);await render(p.id,false,"medium");await render(p.id,false,"large",375);}await render(catalog.characters[0].id,true);console.log("67 render smoke cases passed; rotation, bundle parity and hash passed");})().catch(e=>{console.error(e);process.exitCode=1;});
