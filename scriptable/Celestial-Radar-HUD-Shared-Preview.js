// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Celestial Radar HUD — medium Home Screen widget.
// Astronomy Engine 2.1.19 (MIT); d3-celestial catalog (Olaf Frohn).
const MIN=60000,HOUR=60*MIN,RAD=Math.PI/180;
const WHITE="FFFFFF",GRAY="B8BCC5",AMBER="E9C58C";
const now=Date.now(),date=new Date(now);
const fm=FileManager.local(),dir=fm.documentsDirectory();
const w=new ListWidget();w.backgroundStyle="transparent";w.setPadding(8,10,8,10);w.spacing=0;
w.refreshAfterDate=new Date(now+15*MIN);
// Reviewed module must be installed manually; never download or evaluate code.
async function library(){
  const a=importModule("astronomy-engine-2.1.19-reviewed");
  if(typeof a.Equator!=="function"||typeof a.Horizon!=="function"||typeof a.Rotation_EQJ_EQD!=="function")throw Error("Reviewed astronomy library required");
  return a;
}
async function gps(){
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  return geo.observer(core,core.makeHub(createStore(fm)));
}
async function catalog(){
  // Read existing local compact catalog; no provider request or automatic import.
  try{
    const c=JSON.parse(fm.readString(fm.joinPath(dir,"astro-celestial-catalog-v1.json")));
    const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=360&&Math.abs(p[1])<=90;
    if(Array.isArray(c.stars)&&c.stars.length>50&&c.stars.length<=10000&&c.stars.every(p=>point(p)&&Number.isFinite(p[2]))&&
      Array.isArray(c.lines)&&c.lines.length>50&&c.lines.length<=200&&c.lines.every(l=>Array.isArray(l.paths)&&l.paths.every(path=>Array.isArray(path)&&path.every(point))))return c;
  }catch(_){}
  return {stars:[],lines:[]};
}
function text(stack,s,size,color=WHITE,bold=false){
  const t=stack.addText(String(s));t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=0.65;return t;
}
const compass=a=>["N","NE","E","SE","S","SW","W","NW"][Math.round(a/45)%8];
const BODIES=[
  ["Sun","SUN","FFD176"],["Moon","MOON","F2F2F2"],
  ["Mercury","MER","B5BABB"],["Venus","VEN","F6E7B5"],
  ["Mars","MAR","E7836E"],["Jupiter","JUP","E9C58C"],
  ["Saturn","SAT","D7C099"],["Uranus","URA","9ED3D7"],
  ["Neptune","NEP","89ACDF"]
];
function positions(A,loc,catalog){
  const o=new A.Observer(loc.lat,loc.lon,0),t=A.MakeTime(date);
  const rotation=A.Rotation_EQJ_EQD(t);
  const memo=new Map();
  function star(ra,dec){
    const key=ra+","+dec;
    if(memo.has(key))return memo.get(key);
    const a=ra*RAD,b=dec*RAD;
    const v=new A.Vector(Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a),Math.sin(b),t);
    const q=A.EquatorFromVector(A.RotateVector(rotation,v));
    const h=A.Horizon(t,o,q.ra,q.dec,"normal");
    const p={alt:h.altitude,az:h.azimuth};memo.set(key,p);return p;
  }
  const objects=BODIES.map(([name,short,color])=>{
    const h=importModule("WidgetAstronomy").horizontal(A,name,date,loc);
    return {name,short,color,alt:h.alt,az:h.az};
  });
  const stars=catalog.stars.map(([ra,dec,mag])=>({...star(ra,dec),mag}));
  const lines=catalog.lines.map(l=>({id:l.id,paths:l.paths.map(p=>p.map(([ra,dec])=>star(ra,dec)))}));
  return {objects,stars,lines,sunAlt:objects[0].alt};
}
function radar(data){
  const c=new DrawContext();c.size=new Size(140,126);c.opaque=false;c.respectScreenScale=true;
  const cx=70,cy=63,R=52,day=data.sunAlt>-6;
  const color=(hex,a=1)=>new Color(hex,a);
  function project(p){
    if(!Number.isFinite(p.alt)||!Number.isFinite(p.az)||p.alt<0)return null;
    const r=R*(90-Math.min(90,p.alt))/90,a=p.az*RAD;
    // Looking UP at the sky: north top, east left.
    return {x:cx-r*Math.sin(a),y:cy-r*Math.cos(a)};
  }
  function line(a,b,col,width){
    if(!a||!b)return;
    const p=new Path();p.move(new Point(a.x,a.y));p.addLine(new Point(b.x,b.y));
    c.addPath(p);c.setStrokeColor(col);c.setLineWidth(width);c.strokePath();
  }
  function circle(x,y,r,col){c.setFillColor(col);c.fillEllipse(new Rect(x-r,y-r,2*r,2*r));}
  function drawLabel(s,x,y,col,size){
    c.setTextColor(col);c.setFont(Font.mediumSystemFont(size));c.setTextAlignedCenter();
    c.drawTextInRect(s,new Rect(x-15,y-5,30,12));
  }
  c.setFillColor(color("121D2A",0.35));c.fillEllipse(new Rect(cx-R,cy-R,2*R,2*R));
  for(const r of [R,R*2/3,R/3]){
    c.setStrokeColor(color("B3C6D5",r===R?0.65:0.24));c.setLineWidth(r===R?1:0.6);
    c.strokeEllipse(new Rect(cx-r,cy-r,2*r,2*r));
  }
  line({x:cx-R,y:cy},{x:cx+R,y:cy},color("A3B4C2",0.22),0.6);
  line({x:cx,y:cy-R},{x:cx,y:cy+R},color("A3B4C2",0.22),0.6);
  for(const [s,x,y] of [["N",cx,4],["S",cx,122],["E",9,cy],["W",131,cy]])drawLabel(s,x,y,color(GRAY),8);
  for(const l of data.lines)for(const path of l.paths)for(let i=1;i<path.length;i++){
    line(project(path[i-1]),project(path[i]),color("8AA9BE",day?0.27:0.55),0.65);
  }
  for(const s of data.stars){
    const p=project(s);if(!p)continue;
    const r=Math.max(0.65,1.9-s.mag*0.3);
    circle(p.x,p.y,r,color(WHITE,day?0.35:0.87));
  }
  // The right-hand list identifies the objects by color and bearing.
  const occupied=[];
  for(const b of data.objects){
    const p=project(b);if(!p)continue;
    circle(p.x,p.y,b.name==="Sun"||b.name==="Moon"?3.6:2.6,color(b.color));
    if(["Uranus","Neptune"].includes(b.name))continue;
    const offsets=[[0,-8],[0,9],[15,0],[-15,0]];
    for(const [dx,dy] of offsets){
      const x=p.x+dx,y=p.y+dy;
      if(x<19||x>121||y<13||y>112||occupied.some(o=>Math.abs(o.x-x)<24&&Math.abs(o.y-y)<10))continue;
      drawLabel(b.short,x,y,color(b.color),6.5);occupied.push({x,y});break;
    }
  }
  // Label a few high, recognizable constellations without crowding the map.
  const names={UMa:"UMa",UMi:"UMi",Ori:"Ori",Cas:"Cas",Cyg:"Cyg",Tau:"Tau",Gem:"Gem",Leo:"Leo",Sco:"Sco",Cru:"Cru",Peg:"Peg",Lyr:"Lyr",Aql:"Aql",And:"And"};
  let count=0;
  for(const l of data.lines){
    if(!names[l.id]||count>=4)continue;
    const pts=l.paths.flat().filter(p=>p.alt>18).map(project).filter(Boolean);
    if(pts.length<3)continue;
    const x=pts.reduce((a,p)=>a+p.x,0)/pts.length,y=pts.reduce((a,p)=>a+p.y,0)/pts.length;
    if(occupied.some(o=>Math.abs(o.x-x)<24&&Math.abs(o.y-y)<10))continue;
    drawLabel(names[l.id],x,y,color("9FB8CA",0.75),6);
    occupied.push({x,y});count++;
  }
  return c.getImage();
}
function daylight(a){
  return a>=0?"Daylight":a>=-6?"Civil twilight":a>=-12?"Nautical twilight":a>=-18?"Astro twilight":"Dark sky";
}
async function main(){
  text(w,"CELESTIAL RADAR",12,WHITE,true);w.addSpacer(2);
  try{
    const [A,loc,cat]=await Promise.all([library(),gps(),catalog()]);
    if(!loc)throw Error("GPS not available");
    const data=positions(A,loc,cat);
    const row=w.addStack();row.centerAlignContent();
    const im=row.addImage(radar(data));im.imageSize=new Size(140,126);
    row.addSpacer(4);
    const col=row.addStack();col.layoutVertically();col.spacing=0;
    text(col,"ABOVE HORIZON",9,GRAY,true);col.addSpacer(3);
    const objects=data.objects.filter(b=>b.alt>=0).sort((a,b)=>b.alt-a.alt);
    const shown=objects.filter(b=>!["Uranus","Neptune"].includes(b.name));
    for(const b of shown.slice(0,5)){
      const r=col.addStack();r.centerAlignContent();
      text(r,"●",9,b.color);r.addSpacer(4);text(r,b.name,11,WHITE,true);
      r.addSpacer();text(r,Math.round(b.alt)+"° "+compass(b.az),10,GRAY);
      col.addSpacer(3);
    }
    if(!shown.length)text(col,"No Sun, Moon or bright planets",11,GRAY);
    if(shown.length>5)text(col,"+"+(shown.length-5)+" more",9,GRAY);
    col.addSpacer(2);
    text(col,daylight(data.sunAlt),12,AMBER,true);
    text(col,"Sun "+Math.round(data.sunAlt)+"° altitude",10,GRAY);
    const f=w.addStack();
    text(f,cat.stars.length?"Sky projection · Shared GPS":"Local star catalog needed",9,cat.stars.length?GRAY:AMBER);
    f.addSpacer();text(f,date.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),9,GRAY);
  }catch(e){
    w.addSpacer();text(w,"Sky map unavailable",17,AMBER,true);
    text(w,String(e.message||e),11,GRAY);text(w,"Run shared data refresh.",11);w.addSpacer();
  }
}
await main();
Script.setWidget(w);
if(!config.runsInWidget)await w.presentMedium();
Script.complete();
