// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Multiversal Intelligence HUD — personnel preview 1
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
function line(s,t,n,c,b=false){const x=s.addText(String(t));x.font=b?Font.semiboldSystemFont(n):Font.systemFont(n);x.textColor=new Color(c);x.lineLimit=1;x.minimumScaleFactor=0.68;return x;}
if(!data){w.backgroundColor=new Color("08141E");w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",12,"86BCD6",true);line(w,"Open Scriptable to download",12,"FFFFFF");w.addSpacer();}
else{
  const p=data.characters.find(r=>r.id===args.widgetParameter)||data.characters[Math.floor(now/SLOT)%data.characters.length];
  const a=data.agencies[p.agency],color=a.accent;
  w.backgroundColor=new Color(a.background);
  const [badge,portrait]=await Promise.all([asset(a.badge),asset(p.portrait)]);
  const header=w.addStack();header.centerAlignContent();
  if(badge){const im=header.addImage(badge);im.imageSize=new Size(20,20);header.addSpacer(5);}
  line(header,a.name,12,color,true);header.addSpacer();line(header,"PERSONNEL DOSSIER",9,"B8BCC5",true);
  w.addSpacer(5);
  const row=w.addStack();row.centerAlignContent();
  const left=row.addStack();left.layoutVertically();left.size=new Size(76,78);left.cornerRadius=6;left.backgroundColor=new Color("23323B");
  left.addSpacer();
  if(portrait){const x=left.addImage(portrait);x.imageSize=new Size(76,76);x.centerAlignImage();}
  else {const x=left.addImage(SFSymbol.named("person.crop.circle").image);x.imageSize=new Size(30,30);x.tintColor=new Color(color);x.centerAlignImage();line(left,"NO PORTRAIT",8,"B8BCC5").centerAlignText();}
  left.addSpacer();row.addSpacer(10);
  const col=row.addStack();col.layoutVertically();col.spacing=2;
  line(col,p.name,18,"FFFFFF",true);
  line(col,p.identity||"Identity unverified",11,"B8BCC5");
  line(col,p.continuity,10,color);
  line(col,p.affiliation||"Affiliation unverified",10,"B8BCC5");
  line(col,p.power?.tier?"Tier "+p.power.tier:"Tier unverified · VS Battles",10,color,true);
  w.addSpacer(4);
  line(w,p.capabilities||"Capabilities pending verification",10,"B8BCC5");
  const url=p.sources?.find(s=>s.kind==="official")?.url;
  if(typeof url==="string"&&url.startsWith("https://"))w.url=url;
}
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();
