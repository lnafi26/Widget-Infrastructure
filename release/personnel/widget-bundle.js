module.exports.run=async function(key,params){
if(key!=="personnel")throw Error("Unknown entry");
// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Multiversal Intelligence HUD — personnel main 2
const BASE="https://raw.githubusercontent.com/lnafi26/Widget-Infrastructure/main/personnel/";
const MIN=60000,HOUR=60*MIN,now=Date.now(),SLOT=3*HOUR;
const fm=FileManager.local(),root=fm.joinPath(fm.documentsDirectory(),"multiversal-personnel-v3");
if(!fm.fileExists(root))fm.createDirectory(root,true);
function path(n){return fm.joinPath(root,n);}
function read(n){try{return JSON.parse(fm.readString(path(n)));}catch(_){return null;}}
function valid(d){
  if(!d||d.schemaVersion!==2||!d.agencies||!Array.isArray(d.characters)||!d.characters.length||d.characters.length>2000)return false;
  return new Set(d.characters.map(p=>p.id)).size===d.characters.length&&d.characters.every(p=>p&&/^[a-z0-9-]+$/.test(p.id)&&typeof p.name==="string"&&typeof p.continuity==="string"&&d.agencies[p.agency]&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].accent)&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].background));
}
async function request(url,kind){
  const r=new Request(url);r.timeoutInterval=config.runsInWidget?3:10;r.onRedirect=()=>null;
  const v=kind==="image"?await r.loadImage():await r.loadJSON();
  if(r.response.statusCode!==200||r.response.url!==url)throw Error("HTTP "+r.response.statusCode);
  return v;
}
let cache=read("catalog.json"),data=valid(cache?.data)?cache.data:null;
const attempt=read("attempt.json")?.at||0;
if(!data||now-(cache?.at||0)>=24*HOUR){
  if(!config.runsInWidget||now-attempt>=30*MIN){
    try{
      fm.writeString(path("attempt.json"),JSON.stringify({at:now}));
      const next=await request(BASE+"catalog.json","json");
      if(!valid(next))throw Error("Invalid catalog");
      // Preserve existing cache on a failed network request; two slots protect old data.
      const previous=read("catalog.json");
      if(valid(previous?.data))fm.writeString(path("backup.json"),JSON.stringify(previous));
      fm.writeString(path("catalog.json"),JSON.stringify({at:now,data:next}));
      data=next;
    }catch(e){console.log("Personnel sync: "+String(e));}
  }
}
if(!data){const b=read("backup.json");if(valid(b?.data))data=b.data;}
function mediaURL(a){
  if(!a||a.kind!=="official-media"||typeof a.url!=="string")return null;
  if(["https://cosmicbook.news/wp-content/uploads/2025/05/thunderbolts-sentry-concept-art1.jpg","https://propstoreauction.com/images/lot/7496/749608_xl.jpg?ts=1759935253","https://images.thedirect.com/media/photos/ARUGS_DCU.jpg","https://cdn.ariseworlds.com/46118410-70fb-4ac4-925c-44e880ff736c/media/xi3M3rxeYR.webp"].includes(a.url))return a.url;
  return /^https:\/\/(assets\.aboutamazon\.com|thewaltdisneycompany\.com)\/[A-Za-z0-9_./%-]+\.(jpg|jpeg|png)$/i.test(a.url)&&!a.url.includes("..")?a.url:null;
}
async function asset(a,id){
  const url=mediaURL(a);if(!url)return null;
  const local=path(id+".png"),meta=id+".json";
  try{if(read(meta)?.key===JSON.stringify([url,a.crop,a.focus,a.zoom])&&fm.fileExists(local))return fm.readImage(local);}catch(_){}
  const attemptKey=id+"-attempt.json",last=read(attemptKey);
  if(config.runsInWidget&&last?.url===url&&now-last.at<30*MIN)return null;
  try{
    fm.writeString(path(attemptKey),JSON.stringify({url,at:now}));
    let image=await request(url,"image");
    if(Array.isArray(a.crop)&&a.crop.length===4&&a.crop.every(Number.isFinite)){
      const [x,y,w,h]=a.crop,s=image.size;
      if(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1){
        const cw=s.width*w,ch=s.height*h,k=192/Math.max(cw,ch);
        const crop=new DrawContext();crop.size=new Size(Math.max(1,Math.round(cw*k)),Math.max(1,Math.round(ch*k)));crop.opaque=false;crop.respectScreenScale=false;
        crop.drawImageInRect(image,new Rect(-x*s.width*k,-y*s.height*k,s.width*k,s.height*k));image=crop.getImage();
      }
    }
    const c=new DrawContext();c.size=new Size(192,192);c.opaque=false;c.respectScreenScale=false;
    const s=image.size;if(!s.width||!s.height)return null;
    const isPortrait=id.startsWith("portrait-"),focus=Array.isArray(a.focus)?a.focus:[0.5,0.5];
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    const zoom=Number.isFinite(a.zoom)?clamp(a.zoom,1,2):1;
    const k=(isPortrait?Math.max(192/s.width,192/s.height)*zoom:Math.min(192/s.width,192/s.height));
    const width=s.width*k,height=s.height*k;
    const x=isPortrait?clamp(96-width*clamp(focus[0],0,1),192-width,0):(192-width)/2;
    const y=isPortrait?clamp(96-height*clamp(focus[1],0,1),192-height,0):(192-height)/2;
    c.drawImageInRect(image,new Rect(x,y,width,height));
    const result=c.getImage();
    try{fm.writeImage(local,result);fm.writeString(path(meta),JSON.stringify({key:JSON.stringify([url,a.crop,a.focus,a.zoom])}));}catch(_){}
    return result;
  }catch(e){console.log("Asset: "+String(e));return null;}
}
const w=new ListWidget();w.setPadding(8,11,8,11);w.spacing=0;
w.refreshAfterDate=new Date(Math.min(now+15*MIN,(Math.floor(now/SLOT)+1)*SLOT));
function line(s,t,n,c,b=false,mono=false){const x=s.addText(String(t));x.font=mono?Font.mediumMonospacedSystemFont(n):b?Font.semiboldSystemFont(n):Font.systemFont(n);x.textColor=new Color(c);x.lineLimit=1;x.minimumScaleFactor=0.82;return x;}
function rule(s,c){
  // Empty zero-width stacks collapse on native widgets. A real raster has intrinsic width.
  const width=280,d=new DrawContext();d.size=new Size(width,2);d.opaque=false;d.respectScreenScale=false;
  d.setFillColor(new Color(c,0.56));d.fillRect(new Rect(0,0,width,2));
  const im=s.addImage(d.getImage());im.imageSize=new Size(width,1);im.centerAlignImage();
}
function field(s,label,value,c){const x=s.addStack();x.layoutVertically();x.spacing=1;line(x,label,10,c,false,true);line(x,value,12,"E5EDF3",true);return x;}
function frame(image,c){
 const d=new DrawContext();d.size=new Size(156,168);d.opaque=false;d.respectScreenScale=false;
 d.setFillColor(new Color("101D28"));d.fillRect(new Rect(0,0,156,168));
 d.setStrokeColor(new Color(c,0.15));d.setLineWidth(1);
 for(let i=12;i<156;i+=16){const p=new Path();p.move(new Point(i,0));p.addLine(new Point(i,168));d.addPath(p);d.strokePath();}
 for(let i=12;i<168;i+=16){const p=new Path();p.move(new Point(0,i));p.addLine(new Point(156,i));d.addPath(p);d.strokePath();}
 if(image){const s=image.size,k=Math.min(144/s.width,156/s.height);d.drawImageInRect(image,new Rect((156-s.width*k)/2,(168-s.height*k)/2,s.width*k,s.height*k));}
 else{const sym=SFSymbol.named("person.crop.rectangle").image;d.drawImageInRect(sym,new Rect(45,45,66,66));}
 d.setStrokeColor(new Color(c,0.85));d.setLineWidth(2);
 for(const [x,y,dx,dy] of [[3,3,1,1],[153,3,-1,1],[3,165,1,-1],[153,165,-1,-1]]){const p=new Path();p.move(new Point(x+dx*16,y));p.addLine(new Point(x,y));p.addLine(new Point(x,y+dy*16));d.addPath(p);d.strokePath();}
 return d.getImage();
}
if(!data){w.backgroundColor=new Color("08141E");w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",12,"86BCD6",true,true);line(w,"Open Scriptable to download",12,"FFFFFF");w.addSpacer();}
else{
 const p=data.characters.find(r=>r.id===params?.widgetParameter)||data.characters[Math.floor(now/SLOT)%data.characters.length];
 const a=data.agencies[p.agency],c=a.accent,muted="A2B2C0";
 const g=new LinearGradient();g.colors=[new Color(a.background),new Color("080D14")];g.locations=[0,1];w.backgroundGradient=g;
 const [badge,portrait]=await Promise.all([asset(a.badge,"badge-"+p.agency),asset(p.portrait,"portrait-"+p.id)]);
 const header=w.addStack();header.centerAlignContent();
 if(badge){const im=header.addImage(badge);im.imageSize=new Size(22,22);header.addSpacer(5);}
 const h=header.addStack();h.layoutVertically();line(h,a.name,18,c,true);
 header.addSpacer();line(header,"RESTRICTED",12,c,true,true);
 w.addSpacer(3);rule(w,c);w.addSpacer(3);
 const row=w.addStack();row.centerAlignContent();
 const im=row.addImage(frame(portrait,c));im.imageSize=new Size(76,86);
 row.addSpacer(7);
 const col=row.addStack();col.layoutVertically();col.spacing=2;
 line(col,p.name.toUpperCase(),22,"FFFFFF",true);
 line(col,p.identity||"Identity unverified",15,muted);
 line(col,p.continuity.replace(" • Animation","").replace(" • Television"," • TV"),12,"E5EDF3",true);
 line(col,"Alias(es): "+(p.aliases?.length?p.aliases.join(", "):"Not verified"),12,muted);
 
 row.addSpacer();
 const tier=row.addStack();tier.layoutVertically();tier.centerAlignContent();tier.size=new Size(76,86);tier.setPadding(5,3,5,3);tier.cornerRadius=4;tier.borderWidth=1;tier.borderColor=new Color(c,0.65);tier.backgroundColor=new Color("101D28");
 function centered(t,n,color,b=false){const r=tier.addStack();r.addSpacer();line(r,t,n,color,b).centerAlignText();r.addSpacer();}
 centered("POWER TIER",10,c,true);
 tier.addSpacer();
 const rating=p.power?.status==="verified"&&typeof p.power?.tier==="string"&&p.power.tier.trim()&&!/^(unknown|unverified|pending)$/i.test(p.power.tier.trim())?p.power.tier.trim():null;
 if(rating){const t=line(tier,rating,rating.length<=5?27:13,"FFFFFF",true,true);t.lineLimit=3;t.centerAlignText();}
 else{centered("—",29,"E5EDF3",true);centered("Unverified",10,muted);}
 tier.addSpacer();
 w.addSpacer(3);
 line(w,"Affiliation(s): "+(p.affiliationSource&&p.affiliation?p.affiliation:"Pending verification"),11,"D4DFE8");
 line(w,"Capabilities: "+(p.capabilitySource&&p.capabilities?p.capabilities:"Pending verification"),11,"D4DFE8");
 w.addSpacer(2);rule(w,c);w.addSpacer(2);
 const footer=w.addStack();footer.centerAlignContent();
 line(footer,p.lore?.status==="verified"?"PERSONNEL ARCHIVE":"PERSONNEL ARCHIVE · LORE PENDING",10,muted,false,true);footer.addSpacer();

 const url=p.lore?.status==="verified"?p.lore.source:p.sources?.find(s=>s.kind==="official")?.url;if(typeof url==="string"&&url.startsWith("https://"))w.url=url;
}
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();

};
