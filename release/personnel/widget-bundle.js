module.exports.run=async function(key,params){
if(key!=="personnel")throw Error("Unknown entry");
// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Multiversal Intelligence HUD — personnel preview 3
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
const w=new ListWidget();w.setPadding(10,12,10,12);w.spacing=0;
w.refreshAfterDate=new Date(Math.min(now+15*MIN,(Math.floor(now/SLOT)+1)*SLOT));
function line(s,t,n,c,b=false,mono=false){const x=s.addText(String(t));x.font=mono?Font.mediumMonospacedSystemFont(n):b?Font.semiboldSystemFont(n):Font.systemFont(n);x.textColor=new Color(c);x.lineLimit=1;x.minimumScaleFactor=0.65;return x;}
function rule(s,c){const x=s.addStack();x.size=new Size(0,1);x.backgroundColor=new Color(c,0.45);}
function field(s,label,value,c){const x=s.addStack();x.layoutVertically();x.spacing=1;line(x,label,10,c,false,true);line(x,value,12,"E5EDF3",true);return x;}
function frame(image,c){
 const d=new DrawContext();d.size=new Size(156,168);d.opaque=false;d.respectScreenScale=false;
 d.setFillColor(new Color("101D28"));d.fillRect(new Rect(0,0,156,168));
 d.setStrokeColor(new Color(c,0.15));d.setLineWidth(1);
 for(let i=12;i<156;i+=16){const p=new Path();p.move(new Point(i,0));p.addLine(new Point(i,168));d.addPath(p);d.strokePath();}
 for(let i=12;i<168;i+=16){const p=new Path();p.move(new Point(0,i));p.addLine(new Point(156,i));d.addPath(p);d.strokePath();}
 if(image){const s=image.size,k=Math.min(144/s.width,156/s.height);d.drawImageInRect(image,new Rect((156-s.width*k)/2,(168-s.height*k)/2,s.width*k,s.height*k));}
 else{const sym=SFSymbol.named("person.crop.circle").image;d.drawImageInRect(sym,new Rect(45,45,66,66));}
 d.setStrokeColor(new Color(c,0.85));d.setLineWidth(2);
 for(const [x,y,dx,dy] of [[3,3,1,1],[153,3,-1,1],[3,165,1,-1],[153,165,-1,-1]]){const p=new Path();p.move(new Point(x+dx*16,y));p.addLine(new Point(x,y));p.addLine(new Point(x,y+dy*16));d.addPath(p);d.strokePath();}
 return d.getImage();
}
if(!data){w.backgroundColor=new Color("08141E");w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",12,"86BCD6",true,true);line(w,"Open Scriptable to download",12,"FFFFFF");w.addSpacer();}
else{
 const p=data.characters.find(r=>r.id===params.widgetParameter)||data.characters[Math.floor(now/SLOT)%data.characters.length];
 const a=data.agencies[p.agency],c=a.accent,muted="A2B2C0";
 const g=new LinearGradient();g.colors=[new Color(a.background),new Color("080D14")];g.locations=[0,1];w.backgroundGradient=g;
 const [badge,portrait]=await Promise.all([asset(a.badge),asset(p.portrait)]);
 const header=w.addStack();header.centerAlignContent();
 if(badge){const im=header.addImage(badge);im.imageSize=new Size(22,22);header.addSpacer(5);}
 const h=header.addStack();h.layoutVertically();line(h,a.name,15,c,true);line(h,"INTELLIGENCE DIVISION",10,muted,false,true);
 header.addSpacer();line(header,"RESTRICTED",10,c,true,true);
 w.addSpacer(3);rule(w,c);w.addSpacer(3);
 const row=w.addStack();row.centerAlignContent();
 const left=row.addStack();left.layoutVertically();left.spacing=2;
 const im=left.addImage(frame(portrait,c));im.imageSize=new Size(82,88);
 line(left,portrait?"SUBJECT IMAGE":"IMAGE PENDING",9,c,false,true).centerAlignText();
 row.addSpacer(9);
 const col=row.addStack();col.layoutVertically();col.spacing=2;
 line(col,p.name.toUpperCase(),21,"FFFFFF",true);
 line(col,p.identity||"Identity unverified",12,muted);
 const fields=col.addStack();fields.centerAlignContent();
 field(fields,"CONTINUITY",p.continuity,c);fields.addSpacer(8);field(fields,"POWER TIER",p.power?.tier||"Unverified",c);
 line(col,"Affiliation: "+(p.affiliation||"Unverified"),11,muted);
 w.addSpacer(2);
 line(w,"Capabilities: "+(p.capabilities||"Pending verification"),11,"D4DFE8");
 w.addSpacer(2);rule(w,c);w.addSpacer(2);
 const footer=w.addStack();footer.centerAlignContent();
 line(footer,"PERSONNEL ARCHIVE",10,muted,false,true);footer.addSpacer();
 const num=String(data.characters.indexOf(p)+1).padStart(3,"0");
 line(footer,num+" / "+String(data.characters.length).padStart(3,"0"),10,c,true,true);
 const url=p.sources?.find(s=>s.kind==="official")?.url;if(typeof url==="string"&&url.startsWith("https://"))w.url=url;
}
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();

};
