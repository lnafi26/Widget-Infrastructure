module.exports.run=async function(key,params){
if(key!=="personnel")throw Error("Unknown entry");
// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Multiversal Intelligence HUD — personnel main 9
const BASE="https://raw.githubusercontent.com/lnafi26/Widget-Infrastructure/main/personnel/";
// Character rotation is independent of the catalog freshness and retry policies.
const MIN=60000,HOUR=60*MIN,now=Date.now(),ROTATION_MINUTES=60,SLOT=ROTATION_MINUTES*MIN;
const fm=FileManager.local(),root=fm.joinPath(fm.documentsDirectory(),"multiversal-personnel-v6");
if(!fm.fileExists(root))fm.createDirectory(root,true);
function path(n){return fm.joinPath(root,n);}
function read(n){try{return JSON.parse(fm.readString(path(n)));}catch(_){return null;}}
function formatAppearance(p){
  const title=p.appearanceTitle,year=p.appearanceYear,season=p.appearanceSeason;
  if(typeof title!=="string"||!title.trim()||!Number.isInteger(year)||year<1900||year>2100||!p.appearanceSource||!p.appearanceYearSource)return null;
  if(season!==null&&(!Number.isInteger(season)||season<1))return null;
  return title+(season>1?" S"+season:"")+" ("+year+")";
}
function valid(d){
  if(!d||d.schemaVersion!==2||!d.agencies||!Array.isArray(d.characters)||!d.characters.length||d.characters.length>2000)return false;
  return new Set(d.characters.map(p=>p.id)).size===d.characters.length&&d.characters.every(p=>p&&/^[a-z0-9-]+$/.test(p.id)&&typeof p.name==="string"&&typeof p.continuity==="string"&&d.agencies[p.agency]&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].accent)&&/^[0-9a-f]{6}$/i.test(d.agencies[p.agency].background)&&(d.profileSchemaVersion!==2||(formatAppearance(p)!==null&&formatAppearance(p)===p.appearance)));
}
async function request(url,kind){
  const r=new Request(url);r.timeoutInterval=config.runsInWidget?3:10;r.onRedirect=()=>null;
  const v=kind==="image"?await r.loadImage():await r.loadJSON();
  if(r.response.statusCode!==200||r.response.url!==url)throw Error("HTTP "+r.response.statusCode);
  return v;
}
let cache=read("catalog.json"),data=valid(cache?.data)?cache.data:null;
const attempt=read("attempt-profile-v2.json")?.at||0;
if(!data||data.profileSchemaVersion!==2||now-(cache?.at||0)>=24*HOUR){
  if(!config.runsInWidget||now-attempt>=30*MIN){
    try{
      fm.writeString(path("attempt-profile-v2.json"),JSON.stringify({at:now}));
      const next=await request(BASE+"catalog.json","json");
      if(!valid(next)||next.profileSchemaVersion!==2)throw Error("Invalid or legacy catalog");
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
  if(["https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Guy_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Mr_Terrific_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Hawkgirl_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://www.awn.com/sites/default/files/styles/original/public/image/attached/1061811-invis2fg00105818still1273000-1280.jpg?itok=SpO_6BPL"].includes(a.url))return a.url;
  if(/^https:\/\/disney\.images\.edge\.bamgrid\.com\/ripcut-delivery\/v2\/variant\/disney\/[A-F0-9]{64}\/compose\?format=webp&width=2560$/.test(a.url))return a.url;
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
        const cw=s.width*w,ch=s.height*h,k=288/Math.max(cw,ch);
        const crop=new DrawContext();crop.size=new Size(Math.max(1,Math.round(cw*k)),Math.max(1,Math.round(ch*k)));crop.opaque=false;crop.respectScreenScale=false;
        crop.drawImageInRect(image,new Rect(-x*s.width*k,-y*s.height*k,s.width*k,s.height*k));image=crop.getImage();
      }
    }
    const c=new DrawContext();c.size=new Size(288,288);c.opaque=false;c.respectScreenScale=false;
    const s=image.size;if(!s.width||!s.height)return null;
    const isPortrait=id.startsWith("portrait-"),focus=Array.isArray(a.focus)?a.focus:[0.5,0.5];
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    const zoom=Number.isFinite(a.zoom)?clamp(a.zoom,1,2):1;
    const k=(isPortrait?Math.max(288/s.width,288/s.height)*zoom:Math.min(288/s.width,288/s.height));
    const width=s.width*k,height=s.height*k;
    const x=isPortrait?clamp(144-width*clamp(focus[0],0,1),288-width,0):(288-width)/2;
    const y=isPortrait?clamp(144-height*clamp(focus[1],0,1),288-height,0):(288-height)/2;
    c.drawImageInRect(image,new Rect(x,y,width,height));
    const result=c.getImage();
    try{fm.writeImage(local,result);fm.writeString(path(meta),JSON.stringify({key:JSON.stringify([url,a.crop,a.focus,a.zoom])}));}catch(_){}
    return result;
  }catch(e){console.log("Asset: "+String(e));return null;}
}
// ROTATION BEGIN
function shuffled(items,seed){
 let h=2166136261;
 for(const ch of seed){h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;}
 const a=items.slice();
 for(let i=a.length-1;i>0;i--){h^=h<<13;h^=h>>>17;h^=h<<5;const j=(h>>>0)%(i+1);[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function choose(chars,slot){
 const groups=[...new Set(chars.map(p=>p.agency))].sort();
 const order=shuffled(groups,"personnel-agencies-v1"),agency=order[slot%order.length];
 const members=chars.filter(p=>p.agency===agency).sort((a,b)=>a.id.localeCompare(b.id));
 const cycle=Math.floor(slot/order.length),round=Math.floor(cycle/members.length),index=cycle%members.length;
 const seed=agency+":",bag=shuffled(members,seed+(members.length===2?0:round));
 if(members.length>2&&round>0){
   const previous=shuffled(members,seed+(round-1));
   if(bag[0].id===previous[previous.length-1].id)[bag[0],bag[1]]=[bag[1],bag[0]];
 }
 return bag[index];
}
// Filter on the normalized catalog franchise, not the agency header (FBSA is shared).
function selectPersonnel(chars,parameter,slot){
  const raw=String(parameter??"").trim().toLowerCase();
  const exact=chars.find(p=>p.id===raw);
  if(exact)return {character:exact};
  const key=raw.replace(/[^a-z0-9]/g,"");
  if(!raw||["all","random","multiverse"].includes(key))return chars.length?{character:choose(chars,slot)}:{error:"No available characters"};
  const filters=new Map([
    ["marvel",["Marvel (MCU)"]],["mcu",["Marvel (MCU)"]],["marvelmcu",["Marvel (MCU)"]],
    ["dc",["DC (DCU)"]],["dcu",["DC (DCU)"]],["dcdcu",["DC (DCU)"]],
    ["boys",["The Boys (TV)"]],["theboys",["The Boys (TV)"]],["theboystv",["The Boys (TV)"]],
    ["genv",["Gen V (TV)"]],["genvtv",["Gen V (TV)"]],
    ["invincible",["Invincible"]],
    ["boysuniverse",["The Boys (TV)","Gen V (TV)"]],["theboysuniverse",["The Boys (TV)","Gen V (TV)"]]
  ]);
  const franchises=filters.get(key);
  if(!franchises)return {error:"Unknown parameter"};
  const pool=chars.filter(p=>franchises.includes(p.franchise));
  if(!pool.length)return {error:"No characters in this franchise"};
  return {character:choose(pool,slot)};
}
// ROTATION END
const large=!config.runsInWidget||config.widgetFamily==="large";
// Wide panels use conservative point widths derived from the phone's short side.
let screenWidth=430;
try{const dims=Device.screenSize();screenWidth=Math.min(dims.width,dims.height);}catch(_){}
const contentWidth=2*Math.floor(Math.max(260,Math.min(340,screenWidth-90))/2);
const cardWidth=Math.floor((contentWidth-10)/2);
const w=new ListWidget();w.setPadding(8,11,8,11);w.spacing=0;
w.refreshAfterDate=new Date(Math.min(now+15*MIN,(Math.floor(now/SLOT)+1)*SLOT));
function line(s,t,n,c,b=false,mono=false,maxLines=1){const x=s.addText(String(t));x.font=mono?Font.mediumMonospacedSystemFont(n):b?Font.semiboldSystemFont(n):Font.systemFont(n);x.textColor=new Color(c);x.lineLimit=maxLines;x.minimumScaleFactor=0.82;return x;}
function rule(s,c){
  // Empty zero-width stacks collapse on native widgets. A real raster has intrinsic width.
  const width=large?contentWidth:280,d=new DrawContext();d.size=new Size(width*2,4);d.opaque=false;d.respectScreenScale=false;
  d.setFillColor(new Color(c,0.56));d.fillRect(new Rect(0,0,width*2,4));
  const im=s.addImage(d.getImage());im.imageSize=new Size(width,2);im.centerAlignImage();
}
function frame(image,c,width=76,height=86){
 const W=width*2,H=height*2,pad=8;
 const d=new DrawContext();d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=false;
 d.setFillColor(new Color("101D28"));d.fillRect(new Rect(0,0,W,H));
 d.setStrokeColor(new Color(c,0.15));d.setLineWidth(1);
 for(let i=12;i<W;i+=16){const p=new Path();p.move(new Point(i,0));p.addLine(new Point(i,H));d.addPath(p);d.strokePath();}
 for(let i=12;i<H;i+=16){const p=new Path();p.move(new Point(0,i));p.addLine(new Point(W,i));d.addPath(p);d.strokePath();}
 if(image){
   const iw=W-pad*2,ih=H-pad*2,s=image.size,k=Math.max(iw/s.width,ih/s.height);
   const crop=new DrawContext();crop.size=new Size(iw,ih);crop.opaque=false;crop.respectScreenScale=false;
   crop.drawImageInRect(image,new Rect((iw-s.width*k)/2,(ih-s.height*k)/2,s.width*k,s.height*k));
   d.drawImageInRect(crop.getImage(),new Rect(pad,pad,iw,ih));
 }else{const sym=SFSymbol.named("person.crop.rectangle").image;const sz=Math.min(W,H)*0.45;d.drawImageInRect(sym,new Rect((W-sz)/2,(H-sz)/2,sz,sz));}
 d.setStrokeColor(new Color(c,0.85));d.setLineWidth(2);
 for(const [x,y,dx,dy] of [[3,3,1,1],[W-3,3,-1,1],[3,H-3,1,-1],[W-3,H-3,-1,-1]]){const p=new Path();p.move(new Point(x+dx*16,y));p.addLine(new Point(x,y));p.addLine(new Point(x,y+dy*16));d.addPath(p);d.strokePath();}
 return d.getImage();
}
const selection=data?selectPersonnel(data.characters,params?.widgetParameter,Math.floor(now/SLOT)):null;
if(!data){w.backgroundColor=new Color("08141E");w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",12,"86BCD6",true,true);line(w,"Open Scriptable to download",12,"FFFFFF");w.addSpacer();}
else if(selection.error){
 w.backgroundColor=new Color("08141E");
 w.addSpacer();line(w,"INTELLIGENCE ARCHIVE",14,"86BCD6",true,true).centerAlignText();
 w.addSpacer(5);line(w,selection.error,13,"FFFFFF",true).centerAlignText();
 w.addSpacer(4);line(w,"Use a franchise or character ID",11,"A2B2C0").centerAlignText();
 line(w,"marvel · dc · the boys · gen v",11,"A2B2C0").centerAlignText();
 line(w,"invincible · boys universe · all",11,"A2B2C0").centerAlignText();w.addSpacer();
}else{
 const p=selection.character;
 const a=data.agencies[p.agency],c=a.accent,muted="A2B2C0";
 const g=new LinearGradient();g.colors=[new Color(a.background),new Color("080D14")];g.locations=[0,1];w.backgroundGradient=g;
 const [badge,portrait]=await Promise.all([asset(a.badge,"badge-"+p.agency),asset(p.portrait,"portrait-"+p.id)]);
 // A single centered rail controls EVERY large-widget section, including the header.
 // Width zero in the other axis lets native WidgetStack determine its natural height.
 let body=w;
 if(large){
   w.addSpacer();
   const shell=w.addStack();shell.centerAlignContent();shell.spacing=0;shell.addSpacer();
   body=shell.addStack();body.layoutVertically();body.size=new Size(contentWidth,0);body.spacing=0;
   shell.addSpacer();
 }
 function fullRow(parent){const row=parent.addStack();row.size=new Size(contentWidth,0);row.spacing=0;row.centerAlignContent();return row;}
 const header=large?fullRow(body):w.addStack();header.centerAlignContent();
 if(badge){const im=header.addImage(badge);im.imageSize=new Size(22,22);header.addSpacer(5);}
 const h=header.addStack();h.layoutVertically();line(h,a.name,18,c,true);
 header.addSpacer();line(header,"RESTRICTED",12,c,true,true);
 body.addSpacer(3);rule(body,c);body.addSpacer(3);
 const power=p.power||{},fallback=power.fallback;
 const verified=power.status==="verified"&&typeof power.tier==="string"&&power.tier.trim()&&!/^(unknown|unverified|pending)$/i.test(power.tier.trim());
 const secondary=!verified&&fallback?.status==="secondary"&&typeof fallback.tier==="string"&&(/^https:\/\/powerscale\.online\/character\.html\?id=\d+$/.test(fallback.source)||(fallback.method==="comparison-raw"&&/^https:\/\/powerscale\.online\/compare\.html\?a=\d+&b=\d+$/.test(fallback.source)))&&fallback.form;
 const rating=verified?power.tier:secondary?fallback.tier:null,scale=verified?power:secondary?fallback:null;
 const continuity=p.franchise||p.continuity.replace(" • Animation","").replace(" • Television"," • TV");
 const aliases=p.aliases?.length?p.aliases.join(", "):"Not verified";
 const affiliation=p.affiliationSource&&(p.affiliations?.length||p.affiliation)?(p.affiliations?.join("; ")||p.affiliation):"Pending verification";
 const capabilities=p.capabilitySource&&(p.capabilityList?.length||p.capabilities)?(p.capabilityList?.join("; ")||p.capabilities):"Pending verification";
 function tierBox(row,size,height=86){
   const tier=row.addStack();tier.layoutVertically();tier.centerAlignContent();tier.spacing=0;tier.size=new Size(size,height);tier.setPadding(5,3,5,3);tier.cornerRadius=5;tier.borderWidth=1;tier.borderColor=new Color(c,0.65);tier.backgroundColor=new Color("101D28");
   function centered(t,n,color,b=false,m=1){const r=tier.addStack();r.addSpacer();line(r,t,n,color,b,false,m).centerAlignText();r.addSpacer();}
   centered("POWER TIER",large?12:10,c,true);tier.addSpacer();
   if(rating){
     const shown=scale.displayTier||rating.replace(", up to ","\nup to ");
     centered(shown,large?(shown.length>12?16:32):15,"FFFFFF",true,2);
     if(scale.form)centered(scale.form,large?10:9,muted,false,1);
     if(scale.tierQualifier)centered(scale.tierQualifier,large?10:8,muted,false,1);
     centered(secondary?"Secondary":"Verified",large?10:8,muted);
   }
   else{centered("—",large?36:29,"E5EDF3",true);centered("Unverified",large?13:10,muted);}
   tier.addSpacer();
 }
 if(large){
   const compact=contentWidth<300;
   // Center identity as a unit; a missing or duplicate identity does not leave a gap.
   const nameRow=fullRow(body);nameRow.addSpacer();
   line(nameRow,p.name.toUpperCase(),compact?22:25,"FFFFFF",true,false,1).centerAlignText();
   nameRow.addSpacer();
   const idrow=fullRow(body);idrow.addSpacer();
   line(idrow,continuity,compact?12:14,c,true);
   if(p.identity&&p.identity!==p.name){
     line(idrow," · ",12,muted);line(idrow,p.identity,compact?12:14,muted);
   }
   idrow.addSpacer();
   body.addSpacer(4);
   const complex=scale&&(!!scale.form&&!!scale.tierQualifier||(scale.displayTier||rating).length>12);
   const height=complex?(compact?98:104):(compact?88:94);
   const row=fullRow(body);
   const im=row.addImage(frame(portrait,c,cardWidth,height));im.imageSize=new Size(cardWidth,height);
   row.addSpacer(10);tierBox(row,cardWidth,height);
   body.addSpacer(4);rule(body,c);body.addSpacer(4);
   function profileField(parent,title,value,width,size=14,lines=2){
     const box=parent.addStack();box.layoutVertically();if(width)box.size=new Size(width,0);box.spacing=1;
     line(box,title,11,c,true);line(box,value,size,"E5EDF3",false,false,lines);
   }
   const meta=fullRow(body);meta.topAlignContent();
   profileField(meta,"Alias(es):",aliases,cardWidth,compact?13:14);meta.addSpacer(10);
   profileField(meta,"Affiliation(s):",affiliation,cardWidth,compact?13:14);
   body.addSpacer(4);
   profileField(body,"Capabilities:",capabilities.replace(/; /g," · "),contentWidth,compact?13:14,2);
   // Keep the release year attached to its title; never present a bare legacy title as a dated debut.
   const first=formatAppearance(p);
   body.addSpacer(2);line(body,"First appearance: "+(first||"Pending verification"),11,muted,false,false,2);
   if(scale){
     body.addSpacer(4);rule(body,c);body.addSpacer(3);
     // Full-width stat rows have a common value origin, not three narrow columns.
     // Keep the exact sourced value, with up to two lines and extra room for long qualifiers.
     const labelWidth=compact?79:88,valueWidth=contentWidth-labelWidth-6;
     function stat(title,value){
       const r=fullRow(body);r.topAlignContent();
       const label=r.addStack();label.layoutVertically();label.size=new Size(labelWidth,0);
       line(label,title,compact?10:11,c,true);
       r.addSpacer(6);
       const detail=r.addStack();detail.layoutVertically();detail.size=new Size(valueWidth,0);
       const txt=line(detail,value||"Unverified",compact?11:12,"E5EDF3",false,false,2);txt.minimumScaleFactor=0.85;
     }
     stat("Attack potency",scale.attackPotency);
     body.addSpacer(1);stat("Speed",scale.speed);
     body.addSpacer(1);stat("Durability",scale.durability);
   }
   body.addSpacer(4);
 }else{
   const row=w.addStack();row.centerAlignContent();
   const im=row.addImage(frame(portrait,c));im.imageSize=new Size(76,86);
   row.addSpacer(7);
   const col=row.addStack();col.layoutVertically();col.spacing=2;
   line(col,p.name.toUpperCase(),22,"FFFFFF",true);
   line(col,p.identity||"Identity unverified",15,muted);
   line(col,continuity,12,"E5EDF3",true);
   line(col,"Alias(es): "+aliases,12,muted);
   row.addSpacer();tierBox(row,76);
   w.addSpacer(3);
   line(w,"Affiliation(s): "+affiliation,11,"D4DFE8");
   line(w,"Capabilities: "+capabilities,11,"D4DFE8");
   w.addSpacer(2);rule(w,c);w.addSpacer(2);
 }
 const footer=large?fullRow(body):w.addStack();footer.centerAlignContent();
 if(large)footer.addSpacer();
 line(footer,p.lore?.status==="verified"?"PERSONNEL ARCHIVE":"PERSONNEL ARCHIVE · SOURCE REVIEW",9,muted,false,true).centerAlignText();footer.addSpacer();if(large)w.addSpacer();
 const url=p.lore?.status==="verified"?p.lore.source:p.sources?.find(s=>s.kind==="official")?.url;if(typeof url==="string"&&url.startsWith("https://"))w.url=url;
}
Script.setWidget(w);if(!config.runsInWidget)await w.presentLarge();Script.complete();

};
