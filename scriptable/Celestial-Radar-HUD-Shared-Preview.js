// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: star;
// Celestial Radar HUD V4 — Adaptive Clarity (original small and medium layouts).
// Astronomy Engine 2.1.19 (MIT); d3-celestial catalog (Olaf Frohn).
const MIN=60000,HOUR=60*MIN,RAD=Math.PI/180;
const WHITE="FFFFFF",GRAY="B8BCC5",AMBER="E9C58C",WARN="E7836E",BLUE="9AC6E5",DARK="080F19";
const now=Date.now(),date=new Date(now);
const fm=FileManager.local(),dir=fm.documentsDirectory();
const SMALL=config.runsInWidget?config.widgetFamily==="small":args.widgetParameter!=="medium";
const STYLE={nightMagnitude:2.5,twilightMagnitude:1.0,maxNightStars:65,maxTwilightStars:18,maxConstellationLabels:2,radarOpacity:0.94,smallRadarWidth:116,smallRadarHeight:100};
const w=new ListWidget();w.backgroundStyle="transparent";w.setPadding(8,8,8,8);w.spacing=0;
w.refreshAfterDate=new Date((typeof args!=="undefined"&&args.refreshAt)||now+5*MIN);
// Reviewed module must be installed manually; never download or evaluate code.
async function library(){
  const a=importModule("astronomy-engine-2.1.19-reviewed");
  if(typeof a.Equator!=="function"||typeof a.Horizon!=="function"||typeof a.Rotation_EQJ_EQD!=="function")throw Error("Reviewed astronomy library required");
  return a;
}
async function gps(){
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  return geo.observer(core,core.makeHub(createStore(fm)),Date.now());
}
async function catalog(){return importModule("WidgetCelestialCatalog").get(fm,!config.runsInWidget);}
function text(stack,s,size,color=WHITE,bold=false){
  const t=stack.addText(String(s));t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=0.75;return t;
}
function centered(s,size,color=WHITE,bold=false){const t=text(w,s,size,color,bold);t.centerAlignText();return t;}
const compass=a=>["N","NE","E","SE","S","SW","W","NW"][Math.round(a/45)%8];
const BODIES=[
  ["Sun","SUN","FFD176"],["Moon","MOON","F2F2F2"],
  ["Mercury","MER","C5CACC"],["Venus","VEN","F6E7B5"],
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
function isBrightPlanet(b){return !["Sun","Moon","Uranus","Neptune"].includes(b.name);}
function daylight(a){return a>=0?"Daylight":a>=-6?"Civil twilight":a>=-12?"Nautical twilight":a>=-18?"Astro twilight":"Dark sky";}
function displayMode(a){return a>=0?"day":a>=-12?"twilight":"night";}
// V4 adaptive clarity radar, as supplied by the user.
function radar(data){
  const c=new DrawContext(),W=174,H=150,cx=87,cy=75,R=61;
  c.size=new Size(W,H);c.opaque=false;c.respectScreenScale=true;
  const mode=displayMode(data.sunAlt),color=(hex,a=1)=>new Color(hex,a);
  function project(p){
    if(!Number.isFinite(p.alt)||!Number.isFinite(p.az)||p.alt<0)return null;
    const r=R*(90-Math.min(90,p.alt))/90,a=p.az*RAD;
    return {x:cx-r*Math.sin(a),y:cy-r*Math.cos(a)};
  }
  function line(a,b,col,width){
    if(!a||!b)return;
    const p=new Path();p.move(new Point(a.x,a.y));p.addLine(new Point(b.x,b.y));
    c.addPath(p);c.setStrokeColor(col);c.setLineWidth(width);c.strokePath();
  }
  function circle(x,y,r,col){c.setFillColor(col);c.fillEllipse(new Rect(x-r,y-r,2*r,2*r));}
  function drawLabel(s,x,y,col,size,bold=true){
    c.setTextColor(col);c.setFont(bold?Font.semiboldSystemFont(size):Font.systemFont(size));
    c.setTextAlignedCenter();c.drawTextInRect(s,new Rect(x-25,y-7,50,15));
  }
  circle(cx,cy,R+1,color(DARK,STYLE.radarOpacity));
  for(const r of [R,R/2]){
    c.setStrokeColor(color(GRAY,r===R?0.85:0.30));c.setLineWidth(r===R?1.4:0.8);
    c.strokeEllipse(new Rect(cx-r,cy-r,2*r,2*r));
  }
  line({x:cx-R,y:cy},{x:cx+R,y:cy},color(GRAY,0.19),0.7);
  line({x:cx,y:cy-R},{x:cx,y:cy+R},color(GRAY,0.19),0.7);
  circle(cx,cy,1.5,color(GRAY,0.65));
  for(const [s,x,y] of [["N",cx,7],["S",cx,H-7],["E",12,cy],["W",W-12,cy]])drawLabel(s,x,y,color(WHITE),12,true);
  const preferred=["UMa","UMi","Ori","Cas","Cyg","Tau","Gem","Leo","Sco","Cru","Peg","Lyr","Aql","And","Boo","CMa","Aur","Per","Sgr"];
  const prominent=data.lines.filter(l=>preferred.includes(l.id)).map(l=>{
    const points=l.paths.flat().filter(p=>p.alt>8);
    const average=points.length?points.reduce((s,p)=>s+p.alt,0)/points.length:0;
    return {...l,score:points.length+average/15};
  }).filter(l=>l.score>0).sort((a,b)=>b.score-a.score).slice(0,mode==="night"?6:3);
  if(mode!=="day"){
    for(const l of prominent)for(const path of l.paths)for(let i=1;i<path.length;i++)
      line(project(path[i-1]),project(path[i]),color(BLUE,mode==="night"?0.75:0.30),mode==="night"?1.25:0.85);
    const magnitude=mode==="night"?STYLE.nightMagnitude:STYLE.twilightMagnitude;
    const limit=mode==="night"?STYLE.maxNightStars:STYLE.maxTwilightStars;
    const stars=data.stars.filter(s=>s.alt>=0&&s.mag<=magnitude).sort((a,b)=>a.mag-b.mag).slice(0,limit);
    for(const s of stars){
      const p=project(s);if(!p)continue;
      const r=Math.min(2.6,Math.max(0.95,2.2-s.mag*0.42));
      if(s.mag<0.5)circle(p.x,p.y,r+1.4,color(WHITE,0.12));
      circle(p.x,p.y,r,color(WHITE,mode==="night"?0.95:0.60));
    }
  }
  const occupied=[];
  function overlaps(a,b){return Math.abs(a.x-b.x)<(a.w+b.w)/2+2&&Math.abs(a.y-b.y)<(a.h+b.h)/2+2;}
  function placeLabel(s,p,col,size,offsets,markerRadius=0){
    const width=Math.max(20,s.length*size*0.65+6),height=size+5;
    for(const [dx,dy] of offsets){
      const x=p.x+dx,y=p.y+dy,box={x,y,w:width,h:height};
      if(x-width/2<20||x+width/2>W-20||y-height/2<15||y+height/2>H-15)continue;
      if(occupied.some(o=>overlaps(box,o)))continue;
      if(Math.hypot(dx,dy)<markerRadius+3)continue;
      c.setFillColor(color(DARK,0.96));c.fillRect(new Rect(x-width/2,y-height/2,width,height));
      drawLabel(s,x,y,col,size,true);occupied.push(box);return true;
    }
    return false;
  }
  const visible=data.objects.filter(b=>b.alt>=0).filter(b=>!["Uranus","Neptune"].includes(b.name));
  const markers=visible.map(b=>({...b,point:project(b),radius:b.name==="Sun"||b.name==="Moon"?4.5:3.4})).filter(b=>b.point);
  for(const b of markers)occupied.push({x:b.point.x,y:b.point.y,w:b.radius*2,h:b.radius*2});
  for(const b of markers){
    const p=b.point;
    circle(p.x,p.y,b.radius+2.5,color(b.color,0.17));circle(p.x,p.y,b.radius,color(b.color));
  }
  for(const b of markers)placeLabel(b.short,b.point,color(b.color),10.5,
    [[0,-14],[0,14],[25,0],[-25,0],[19,-14],[-19,-14],[19,14],[-19,14]],b.radius);
  if(mode==="night"){
    let count=0;
    for(const l of prominent){
      if(count>=STYLE.maxConstellationLabels)break;
      const pts=l.paths.flat().filter(p=>p.alt>18).map(project).filter(Boolean);
      if(pts.length<3)continue;
      const p={x:pts.reduce((s,p)=>s+p.x,0)/pts.length,y:pts.reduce((s,p)=>s+p.y,0)/pts.length};
      if(placeLabel(l.id,p,color(BLUE,0.95),9.5,[[0,-10],[0,10],[18,0],[-18,0]]))count++;
    }
  }
  return c.getImage();
}
function planetSummary(planets){
  if(!planets.length)return "No bright planets";
  if(planets.length<=2)return planets.map(p=>p.name).join(" · ");
  return planets[0].name+" · "+planets[1].name+" +"+(planets.length-2);
}
async function main(){
  w.addSpacer();
  centered("CELESTIAL RADAR",11,GRAY,true);
  w.addSpacer(2);
  try{
    const [A,loc,cat]=await Promise.all([library(),gps(),catalog()]);
    if(!loc)throw Error("GPS not available");
    const data=positions(A,loc,cat);
    const objects=data.objects.filter(b=>b.alt>=0).sort((a,b)=>b.alt-a.alt);
    const planets=objects.filter(isBrightPlanet);
    const shown=objects.filter(b=>!["Uranus","Neptune"].includes(b.name));
    const mode=displayMode(data.sunAlt);
    if(SMALL){
      const row=w.addStack();row.addSpacer();
      const im=row.addImage(radar(data));im.imageSize=new Size(STYLE.smallRadarWidth,STYLE.smallRadarHeight);row.addSpacer();
      w.addSpacer(2);
      centered(planetSummary(planets),13,WHITE,true);
      centered(planets.length+" planet"+(planets.length===1?"":"s")+" above horizon",10,GRAY);
      centered(daylight(data.sunAlt)+(loc.saved?" · Saved GPS":""),11,AMBER,true);
      if(!cat.stars.length&&mode!=="day")centered("Run in app to load stars",8,WARN);
      w.addSpacer();return;
    }
    const row=w.addStack();row.centerAlignContent();
    const im=row.addImage(radar(data));im.imageSize=new Size(132,114);
    row.addSpacer(6);
    const col=row.addStack();col.layoutVertically();col.spacing=0;
    text(col,"ABOVE HORIZON",10,GRAY,true);col.addSpacer(2);
    for(const b of shown.slice(0,5)){
      const r=col.addStack();r.centerAlignContent();
      text(r,"●",10,b.color);r.addSpacer(4);text(r,b.name,12,WHITE,true);r.addSpacer();
      text(r,Math.round(b.alt)+"° "+compass(b.az),11,GRAY);col.addSpacer(1);
    }
    if(!shown.length)text(col,"No bright objects above horizon",10,GRAY);
    if(shown.length>5)text(col,"+"+(shown.length-5)+" more",9,GRAY);
    col.addSpacer(2);
    text(col,daylight(data.sunAlt),11,AMBER,true);
    text(col,"Sun "+Math.round(data.sunAlt)+"° altitude",10,GRAY);
    const f=w.addStack();
    text(f,!cat.stars.length&&mode!=="day"?"Run in app to load stars":"Sky projection · "+(loc.saved?"Saved GPS":"GPS"),9,!cat.stars.length&&mode!=="day"?WARN:GRAY);
    f.addSpacer();text(f,date.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),9,GRAY);
    w.addSpacer();
  }catch(e){
    w.addSpacer();centered("Sky map unavailable",13,WARN,true);
    centered(String(e.message||e),10,GRAY);
    centered("Run in Scriptable",11,AMBER,true);w.addSpacer();
  }
}
await main();
Script.setWidget(w);
if(!config.runsInWidget){if(SMALL)await w.presentSmall();else await w.presentMedium();}
Script.complete();
