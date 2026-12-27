const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const catalog=JSON.parse(fs.readFileSync("personnel/catalog.json","utf8")),bundle=fs.readFileSync("release/personnel/widget-bundle.js","utf8"),manifest=JSON.parse(fs.readFileSync("release/personnel/manifest.json","utf8"));
assert.equal(Buffer.byteLength(bundle),manifest.bundle.bytes);assert.equal(crypto.createHash("sha256").update(bundle).digest("hex"),manifest.bundle.sha256);
const source=fs.readFileSync("scriptable/Multiversal-Intelligence-HUD.js","utf8");
assert.equal(bundle,"module.exports.run=async function(key,params){\nif(key!==\"personnel\")throw Error(\"Unknown entry\");\n"+source.replace("args.widgetParameter","params?.widgetParameter")+"\n};\n");
const sampleTime=Date.UTC(2026,11,26,18);
const HOUR=60*60000;
async function render(id,fail=false,family="large",screenWidth=430,parameter=id,mode="normal",at=sampleTime){
 class FixedDate extends Date{static now(){return at;}}
 const strings=[],images=[],network=[],sizes=[],lines=[],store=new Map();
 let rendered;
 if(mode.startsWith("legacy")){
   const legacy=JSON.parse(JSON.stringify(catalog));legacy.profileSchemaVersion=1;
   for(const p of legacy.characters){p.appearance=p.appearanceTitle;delete p.appearanceTitle;delete p.appearanceYear;delete p.appearanceYearSource;}
   store.set("//multiversal-personnel-v6/catalog.json",JSON.stringify({at:sampleTime,data:legacy}));
   // A prior catalog attempt must not throttle the schema upgrade.
   store.set("//multiversal-personnel-v6/attempt.json",JSON.stringify({at:sampleTime}));
 }
 class Stack{
  constructor(){this.children=[];}
  addText(t){strings.push(t);const n={type:"text",value:t,centerAlignText(){this.centered=true}};this.children.push(n);return n;}
  addStack(){const n=new Stack();this.children.push(n);return n;}
  addImage(i){images.push(i);const n={type:"image",set imageSize(v){sizes.push(v);this.dim=v},centerAlignImage(){this.centered=true}};this.children.push(n);return n;}
  addSpacer(n){this.children.push({type:"spacer",length:n});}
  setPadding(){}layoutVertically(){this.vertical=true;}centerAlignContent(){}topAlignContent(){}
  set size(v){sizes.push(v);this.dim=v;}
 }
 class Widget extends Stack{};class Size{constructor(width,height){Object.assign(this,{width,height})}}
 class Draw{setFillColor(){}fillRect(){}setStrokeColor(){}setLineWidth(){}addPath(){}strokePath(){}drawImageInRect(){}getImage(){return {size:this.size||new Size(192,192)}}}
 class Request{constructor(url){this.url=url;network.push(url);this.response={statusCode:200,url};}async loadJSON(){if(mode==="legacy-offline")throw Error("offline");if(mode==="legacy-malformed"){const bad=JSON.parse(JSON.stringify(catalog));delete bad.characters[0].appearanceYear;return bad;}return catalog;}async loadImage(){if(fail)throw Error("offline");return {size:new Size(300,400)}}}
 const fm={documentsDirectory:()=>"/",joinPath:(a,b)=>a+"/"+b,fileExists:p=>store.has(p),createDirectory(){},readString:p=>store.get(p),writeString:(p,s)=>store.set(p,s),writeImage:(p,s)=>store.set(p,s),readImage:p=>store.get(p)};
 const ctx={module:{exports:{}},FileManager:{local:()=>fm},config:{runsInWidget:true,widgetFamily:family},Device:{screenSize:()=>({width:screenWidth,height:932})},Request,DrawContext:Draw,Size,Rect:class{},Point:class{},Path:class{move(){}addLine(){}},ListWidget:Widget,Color:class{},LinearGradient:class{},Font:new Proxy({},{get:()=>()=>null}),SFSymbol:{named:()=>({image:{size:new Size(10,10)}})},Script:{setWidget(w){assert(w);rendered=w},complete(){}},console:{log(){}},Date:FixedDate,Set};
 vm.runInNewContext(bundle,ctx);await ctx.module.exports.run("personnel",{widgetParameter:parameter});
 assert.equal(Number(rendered.refreshAfterDate),Math.min(at+15*60000,(Math.floor(at/HOUR)+1)*HOUR));
 if(id===null){
   assert(strings.includes("Unknown parameter"));assert(!strings.includes("POWER TIER"));assert.equal(images.length,0);assert.equal(network.length,1);return;
 }
 const p=catalog.characters.find(x=>x.id===id);
 assert(strings.includes(p.name.toUpperCase()));assert(strings.includes("POWER TIER"));assert(strings.includes(p.power.status==="verified"?"Verified":p.power.fallback?"Secondary":"Unverified"));assert(strings.includes(p.franchise));
 const isLarge=family==="large",width=2*Math.floor(Math.max(260,Math.min(340,screenWidth-90))/2),card=Math.floor((width-10)/2),compact=width<300,hasPower=p.power.status==="verified"||!!p.power.fallback;
 if(isLarge){
   const pending=mode==="legacy-offline"||mode==="legacy-malformed";
   assert(strings.includes("First appearance: "+(pending?"Pending verification":p.appearance)));
   if(mode.startsWith("legacy"))assert(network.some(url=>url.endsWith("/catalog.json")));
   assert(strings.includes("Alias(es):")&&strings.includes(p.aliases.length?p.aliases.join(", "):"Not verified"));
   assert(strings.includes("Affiliation(s):")&&strings.includes(p.affiliation));
   assert(strings.includes("Capabilities:")&&strings.includes(p.capabilities.replace(/; /g," · ")));
   const scale=hasPower?(p.power.status==="verified"?p.power:p.power.fallback):null;
   const complex=scale&&(!!scale.form&&!!scale.tierQualifier||(scale.displayTier||scale.tier).length>12);
   const height=complex?(compact?98:104):(compact?88:94);
   // Assert one rail centered by equal flexible spacers in both axes.
   const isFlex=n=>n.type==="spacer"&&n.length===undefined;
   assert.equal(rendered.children.length,3);
   const [upper,shell,lower]=rendered.children;
   assert(isFlex(upper)&&isFlex(lower));
   assert.equal(shell.children.length,3);
   assert(isFlex(shell.children[0])&&isFlex(shell.children[2]));
   const rail=shell.children[1];
   assert(rail.vertical&&rail.dim.width===width);
   const rows=rail.children.filter(n=>n instanceof Stack&&!n.vertical);
   assert(rows.every(n=>n.dim.width===width));
   const [header,name,identity,cards,meta]=rows;
   assert(isFlex(name.children[0])&&isFlex(name.children.at(-1))&&name.children[1].centered);
   assert(isFlex(identity.children[0])&&isFlex(identity.children.at(-1)));
   assert.equal(cards.children[0].dim.width+cards.children[1].length+cards.children[2].dim.width,width);
   assert.equal(cards.children[0].dim.height,cards.children[2].dim.height);
   assert.equal(meta.children[0].dim.width+meta.children[1].length+meta.children[2].dim.width,width);
   const footer=rows.at(-1);
   assert(isFlex(footer.children[0])&&isFlex(footer.children.at(-1))&&footer.children[1].centered);
   if(hasPower){
     const statRows=rows.slice(5,-1);
     assert.equal(statRows.length,3);
     for(const [i,k] of ["attackPotency","speed","durability"].entries()){
       const [label,gap,value]=statRows[i].children;
       assert.equal(label.dim.width+gap.length+value.dim.width,width);
       assert(value.dim.width>width/2);
       assert.equal(value.children[0].value,scale[k]||"Unverified");
       assert.equal(value.children[0].lineLimit,2);
     }
   }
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
const {choose,selectPersonnel}=vm.runInNewContext(source.split("// ROTATION BEGIN")[1].split("// ROTATION END")[0]+"\n({choose,selectPersonnel})");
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
const filters=[
 ["marvel",["Marvel (MCU)"]],["DC",["DC (DCU)"]],[" The Boys ",["The Boys (TV)"]],
 ["gen-v",["Gen V (TV)"]],["invincible",["Invincible"]],
 ["boys universe",["The Boys (TV)","Gen V (TV)"]]
];
for(const [parameter,franchises] of filters){
 const pool=catalog.characters.filter(p=>franchises.includes(p.franchise));
 const ids=[];
 for(let slot=0;slot<pool.length*12;slot++){
   const result=selectPersonnel(catalog.characters,parameter,slot);
   assert(franchises.includes(result.character.franchise));
   assert.equal(result.character.id,selectPersonnel(catalog.characters.slice().reverse(),parameter,slot).character.id);
   ids.push(result.character.id);
 }
 for(let i=0;i<ids.length;i+=pool.length)assert.equal(new Set(ids.slice(i,i+pool.length)).size,pool.length);
 if(pool.length>1)for(let i=1;i<ids.length;i++)assert.notEqual(ids[i],ids[i-1]);
}
for(const p of catalog.characters)assert.equal(selectPersonnel(catalog.characters,p.id.toUpperCase(),123).character.id,p.id);
for(const param of [null,undefined,"","  ","all","random","multiverse"])assert.equal(selectPersonnel(catalog.characters,param,123).character.id,choose(catalog.characters,123).id);
assert.equal(selectPersonnel(catalog.characters,"not-a-franchise",0).error,"Unknown parameter");
assert.equal(selectPersonnel(catalog.characters,"!!!",0).error,"Unknown parameter");
assert.equal(selectPersonnel(catalog.characters.filter(p=>p.franchise!=="DC (DCU)"),"dc",0).error,"No characters in this franchise");
(async()=>{for(const p of catalog.characters){await render(p.id);await render(p.id,false,"medium");await render(p.id,false,"large",375);await render(p.id,false,"large",390);await render(p.id,false,"large",320);}await render(catalog.characters[0].id,true);
for(const [parameter] of filters){
 const id=selectPersonnel(catalog.characters,parameter,Math.floor(sampleTime/HOUR)).character.id;
 await render(id,false,"large",430,parameter);
}
await render(null,false,"large",430,"bad-parameter");
for(const mode of ["legacy-online","legacy-offline","legacy-malformed"])await render("us-agent-mcu",false,"large",430,"us-agent-mcu",mode);
// Simulate actual clock boundaries, not just consecutive abstract rotation slots.
for(const [parameter] of filters){
 const before=sampleTime+HOUR-1000,after=sampleTime+HOUR;
 const a=selectPersonnel(catalog.characters,parameter,Math.floor(before/HOUR)).character.id;
 const b=selectPersonnel(catalog.characters,parameter,Math.floor(after/HOUR)).character.id;
 assert.notEqual(a,b);
 await render(a,false,"large",430,parameter,"normal",before);
 await render(b,false,"large",430,parameter,"normal",after);
}
await render("superman-dcu",false,"large",430,"superman-dcu","normal",sampleTime+HOUR-1000);
await render("superman-dcu",false,"large",430,"superman-dcu","normal",sampleTime+HOUR);
console.log("135 render smoke cases passed; hourly boundaries, refresh requests, pinned IDs, dated appearance migration, franchise confinement, rotation and bundle hash passed");})().catch(e=>{console.error(e);process.exitCode=1;});
