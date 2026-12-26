// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Multiversal Intelligence HUD — personnel preview 2
const BASE="https://raw.githubusercontent.com/lnafi26/Widget-Infrastructure/personnel-preview/personnel/";
const MIN=60000,HOUR=60*MIN,now=Date.now(),SLOT=3*HOUR;
const fm=FileManager.local(),root=fm.joinPath(fm.documentsDirectory(),"multiversal-personnel-v1");
if(!fm.fileExists(root))fm.createDirectory(root,true);
function path(n){return fm.joinPath(root,n);}
function read(n){try{return JSON.parse(fm.readString(path(n)));}catch(_){return null;}}
function valid(d){
  if(!d||d.schemaVersion!==1||!d.agencies||!Array.isArray(d.characters)||!d.characters.length||d.characters.length>2000)return false;
  return new Set(d.characters.map(p=>p.id)).size===d.characters.length&&d.characters.every(p=>p&&/^[a-z0-9-]+$/.test(p.id)&&typeof p.name==="string"&&typeof p.continuity==="string"&&d.agencies[p.agency]&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].accent)&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].background));
}
async function request(url,kind){
  const r=new Request(url);r.timeoutInterval=config.runsInWidget?3:10;
  const v=kind==="image"?await r.loadImage():await r.loadJSON();
  if(r.response.statusCode!==200)throw Error("HTTP "+r.response.statusCode);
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
async function asset(rel){
  if(typeof rel!=="string"||!/^assets\/[a-z0-9_-]+\.(png|jpg|jpeg)$/i.test(rel))return null;
  // Version asset names if their contents change; never follow an arbitrary remote URL.
  const local=path(rel.replace("/","-"));
  try{if(fm.fileExists(local))return fm.readImage(local);}catch(_){}
  try{const image=await request(BASE+rel,"image");
    const c=new DrawContext();c.size=new Size(192,192);c.opaque=false;c.respectScreenScale=false;
    const s=image.size,k=Math.min(192/s.width,192/s.height);
    c.drawImageInRect(image,new Rect((192-s.width*k)/2,(192-s.height*k)/2,s.width*k,s.height*k));
    const result=c.getImage();try{fm.writeImage(local,result);}catch(_){}
    return result;
  }catch(e){console.log("Asset: "+String(e));return null;}
}
const w=new ListWidget();
w.setPadding(9,11,9,11);w.spacing=0;
w.refreshAfterDate=new Date(Math.min(now+15*MIN,(Math.floor(now/SLOT)+1)*SLOT));
function line(s,t,n,c,b=false,mono=false){const x=s.addText(String(t));x.font=mono?Font.mediumMonospacedSystemFont(n):b?Font.semiboldSystemFont(n):Font.systemFont(n);x.textColor=new Color(c);x.lineLimit=1;x.minimumScaleFactor=0.65;return x;}
function rule(s,c){const x=s.addStack();x.size=new Size(0,1);x.backgroundColor=new Color(c,0.45);}
function field(s,label,value,c){line(s,label,7,c,false,true);line(s,value||"UNVERIFIED",10,"E5EDF3",true);}
if(!data){w.backgroundColor=new Color("08141E");w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",12,"86BCD6",true);line(w,"Open Scriptable to download",12,"FFFFFF");w.addSpacer();}
else{
 const p=data.characters.find(r=>r.id===args.widgetParameter)||data.characters[Math.floor(now/SLOT)%data.characters.length];
 const a=data.agencies[p.agency],c=a.accent,muted="A0B0BD";
 const idx=String(data.characters.indexOf(p)+1).padStart(3,"0");
 const total=String(data.characters.length).padStart(3,"0");
 const gradient=new LinearGradient();gradient.colors=[new Color(a.background),new Color("080D14")];gradient.locations=[0,1];w.backgroundGradient=gradient;
 const [badge,portrait]=await Promise.all([asset(a.badge),asset(p.portrait)]);
 const header=w.addStack();header.centerAlignContent();
 if(badge){const im=header.addImage(badge);im.imageSize=new Size(23,23);header.addSpacer(6);}
 const brand=header.addStack();brand.layoutVertically();line(brand,a.name,13,c,true);line(brand,"INTELLIGENCE DIVISION",7,muted,false,true);
 header.addSpacer();const clearance=header.addStack();clearance.setPadding(3,5,3,5);clearance.borderWidth=0.7;clearance.borderColor=new Color(c,0.65);clearance.cornerRadius=2;line(clearance,"RESTRICTED",8,c,false,true);
 w.addSpacer(4);rule(w,c);w.addSpacer(5);
 const body=w.addStack();body.centerAlignContent();
 const left=body.addStack();left.layoutVertically();left.size=new Size(79,0);left.spacing=2;
 const frame=left.addStack();frame.layoutVertically();frame.size=new Size(79,76);frame.borderWidth=0.7;frame.borderColor=new Color(c,0.65);frame.backgroundColor=new Color(c,0.08);frame.setPadding(3,3,3,3);
 if(portrait){const im=frame.addImage(portrait);im.imageSize=new Size(70,68);im.centerAlignImage();}
 else{
 const dc=new DrawContext();dc.size=new Size(72,68);dc.opaque=false;dc.respectScreenScale=false;
 dc.setStrokeColor(new Color(c,0.16));dc.setLineWidth(0.5);
 for(let i=8;i<72;i+=8){const q=new Path();q.move(new Point(i,0));q.addLine(new Point(i,68));dc.addPath(q);dc.strokePath();}
 for(let i=8;i<68;i+=8){const q=new Path();q.move(new Point(0,i));q.addLine(new Point(72,i));dc.addPath(q);dc.strokePath();}
 dc.setStrokeColor(new Color(c,0.85));dc.setLineWidth(1.3);
 for(const [x,y,sx,sy] of [[3,3,1,1],[69,3,-1,1],[3,65,1,-1],[69,65,-1,-1]]){const q=new Path();q.move(new Point(x+sx*9,y));q.addLine(new Point(x,y));q.addLine(new Point(x,y+sy*9));dc.addPath(q);dc.strokePath();}
 dc.setTextColor(new Color(c));dc.setFont(Font.mediumMonospacedSystemFont(8));dc.setTextAlignedCenter();dc.drawTextInRect("IMAGE",new Rect(0,24,72,12));dc.drawTextInRect("PENDING",new Rect(0,36,72,12));const im=frame.addImage(dc.getImage());im.imageSize=new Size(71,68);im.centerAlignImage();
 }
 line(left,"SUBJECT "+idx,8,c,false,true).centerAlignText();
 body.addSpacer(9);const col=body.addStack();col.layoutVertically();col.spacing=1;
 line(col,"SUBJECT DESIGNATION",7,muted,false,true);line(col,p.name.toUpperCase(),19,"FFFFFF",true);line(col,p.identity||"Identity unverified",10,muted);
 const fields=col.addStack();const reality=fields.addStack();reality.layoutVertically();field(reality,"CONTINUITY",p.continuity,c);fields.addSpacer(7);const tier=fields.addStack();tier.layoutVertically();field(tier,"VS BATTLES TIER",p.power?.tier,c);
 line(col,"AFFILIATION",7,c,false,true);line(col,p.affiliation||"Unverified",10,"E5EDF3");
 w.addSpacer(3);line(w,"CAPABILITIES  /  "+(p.capabilities||"Pending verification"),9,muted);
 w.addSpacer();rule(w,c);w.addSpacer(3);
 const footer=w.addStack();footer.centerAlignContent();line(footer,"ARCHIVE // "+idx+" OF "+total,8,c,false,true);footer.addSpacer();line(footer,"PERSONNEL DATABASE",8,muted,false,true);
 const url=p.sources?.find(s=>s.kind==="official")?.url;if(typeof url==="string"&&url.startsWith("https://"))w.url=url;
}
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();
