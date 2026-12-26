// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: satellite;
// ISS Tracker HUD V4 — Astronomy HUD (original adaptive layout).
// Free CelesTrak GP data + satellite.js 5.0.0 (MIT).
const MIN=60000, HOUR=60*MIN, RAD=Math.PI/180;
const fm=FileManager.local(), dir=fm.documentsDirectory();
const now=Date.now();
const AMBER="E9C58C", WHITE="FFFFFF", GRAY="B8BCC5", WARN="E7836E";
const SMALL=config.runsInWidget?config.widgetFamily==="small":args.widgetParameter!=="medium";
const w=new ListWidget();
w.backgroundStyle="transparent";
w.setPadding(8,8,8,8);
w.spacing=0;
w.refreshAfterDate=new Date((typeof args!=="undefined"&&args.refreshAt)||now+5*MIN);
async function library(){
  const a=importModule("satellite-5.0.0-reviewed");
  if(typeof a.propagate!=="function"||typeof a.twoline2satrec!=="function")throw Error("Reviewed orbital library required");
  return a;
}
async function gps(){
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  return geo.observer(core,core.makeHub(createStore(fm)),Date.now());
}
async function elements(sat){
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  const r=core.makeHub(createStore(fm)).read(geo.keys.iss,geo.policies.iss);
  if(!r.value||now-r.value.epoch>48*HOUR)throw Error("Shared orbit unavailable");
  const rec=sat.twoline2satrec(r.value.l1,r.value.l2);
  const epoch=(rec.jdsatepoch-2440587.5)*86400000;
  if(rec.error||!Number.isFinite(epoch)||Math.abs(epoch-r.value.epoch)>2000)throw Error("Invalid orbital elements");
  return {rec,epoch,key:r.value.l1+" "+r.value.l2,status:r.status};
}
function text(stack,s,size,color=WHITE,bold=false){
  const t=stack.addText(String(s));t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=0.65;return t;
}
function clock(t){return new Date(t).toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit"});}
function countdown(ms){
  const m=Math.max(0,Math.ceil(ms/MIN)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);
  return d?d+"d "+h+"h":h?h+"h "+m%60+"m":m+"m";
}
const compass=a=>["N","NE","E","SE","S","SW","W","NW"][Math.round(a/45)%8];
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=a=>Math.hypot(a.x,a.y,a.z);
// Approximate apparent solar direction in equatorial-of-date coordinates.
// TEME/equatorial differences are negligible for this screening estimate.
function sun(t){
  const d=t/86400000+2440587.5-2451545;
  const g=(357.529+0.98560028*d)*RAD;
  const l=(280.459+0.98564736*d+1.915*Math.sin(g)+0.020*Math.sin(2*g))*RAD;
  const e=(23.439-0.00000036*d)*RAD;
  return {x:Math.cos(l),y:Math.cos(e)*Math.sin(l),z:Math.sin(e)*Math.sin(l)};
}
function orbital(sat,rec,t){
  const date=new Date(t),pv=sat.propagate(rec,date);
  if(!pv||!pv.position||!pv.velocity||!Number.isFinite(pv.position.x))return null;
  const gmst=sat.gstime(date),geo=sat.eciToGeodetic(pv.position,gmst);
  if(!Number.isFinite(geo.height))return null;
  return {p:pv.position,gmst,lat:geo.latitude/RAD,lon:geo.longitude/RAD,
    height:geo.height,speed:norm(pv.velocity)*3600};
}
function viewing(sat,rec,loc,t){
  const p=orbital(sat,rec,t);
  if(!p)return null;
  const observer={latitude:loc.lat*RAD,longitude:loc.lon*RAD,height:0};
  const look=sat.ecfToLookAngles(observer,sat.eciToEcf(p.p,p.gmst));
  const el=look.elevation/RAD,az=(look.azimuth/RAD+360)%360;
  if(el<10)return {visible:false,el,az};
  const s=sun(t),se=sat.eciToEcf(s,p.gmst);
  const normal={x:Math.cos(observer.latitude)*Math.cos(observer.longitude),
    y:Math.cos(observer.latitude)*Math.sin(observer.longitude),z:Math.sin(observer.latitude)};
  const sunAlt=Math.asin(Math.max(-1,Math.min(1,dot(se,normal))))/RAD;
  const along=dot(p.p,s);
  // Cylindrical Earth-shadow approximation.
  const lit=along>=0||Math.sqrt(Math.max(0,dot(p.p,p.p)-along*along))>6378.137;
  return {visible:lit&&sunAlt<=-6,el,az};
}
function findPass(sat,rec,loc,from,key){
  const step=30000,started=Date.now();
  const progress=importModule("WidgetGeoData").passProgress?.(fm);
  const scope=loc.lat+","+loc.lon;
  let origin=from,cursor=from,prev=from-step,p=null;
  // Resume a bounded scan on the next redraw instead of repeating the same work.
  try{
    const c=progress?.read();
    if(c.key===key&&c.scope===scope&&Number.isFinite(c.origin)&&c.origin<=from&&from-c.origin<2*HOUR&&
       Number.isFinite(c.cursor)&&c.cursor>=c.origin&&c.cursor<=c.origin+72*HOUR&&
       (!c.pass||["start","peak","max","az","startAz"].every(k=>Number.isFinite(c.pass[k])))){
      origin=c.origin;cursor=c.cursor;prev=cursor-step;p=c.pass;
    }
  }catch(_){}
  const end=origin+72*HOUR;
  const clear=()=>progress?.clear();

  const look=t=>viewing(sat,rec,loc,t);
  function boundary(a,b,target){
    while(b-a>1000){const m=(a+b)/2;if(!!look(m)?.visible===target)b=m;else a=m;}
    return b;
  }
  for(let t=cursor;t<=end;t+=step){
    if(config.runsInWidget&&Date.now()-started>650){
      progress?.save({key,scope,origin,cursor:t,pass:p});
      throw Error("Pass calculation pending");
    }
    const v=look(t);
    if(v?.visible){
      if(!p){
        const start=t===origin?t:boundary(prev,t,true);
        p={start,peak:t,max:v.el,az:v.az,startAz:look(start)?.az??v.az};
      }
      if(v.el>p.max){p.max=v.el;p.peak=t;p.az=v.az;}
    }else if(p){
      p.end=boundary(prev,t,false);
      // Refine the highest visible elevation near the sampled maximum.
      for(let s=Math.max(p.start,p.peak-step);s<=Math.min(p.end,p.peak+step);s+=5000){
        const q=look(s);if(q?.visible&&q.el>p.max){p.max=q.el;p.az=q.az;}
      }
      if(p.end-p.start>=20000&&p.end>from){clear();return p;}
      p=null;
    }
    prev=t;
  }
  clear();return null;
}
function nextPass(sat,e,loc){
  const geo=importModule("WidgetGeoData"),core=importModule("WidgetDataCore");
  return geo.cachedISSPass(fm,core,e,loc,now,()=>findPass(sat,e.rec,loc,now,e.key));
}
// Reuse original NASA Blue Marble cache; explicit app preview may recover it.
const TW=512,TH=256,GL=config.runsInWidget?160:256;
function dataBytes(b){
  if(typeof Data.fromBase64String!=="function")return Data.fromBytes(Array.from(b));
  const abc="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out="";
  for(let i=0;i<b.length;i+=3){
    const n=(b[i]<<16)|((b[i+1]||0)<<8)|(b[i+2]||0);
    out+=abc[(n>>>18)&63]+abc[(n>>>12)&63]+(i+1<b.length?abc[(n>>>6)&63]:"=")+(i+2<b.length?abc[n&63]:"=");
  }
  return Data.fromBase64String(out);
}
async function texture(){return importModule("WidgetEarthTexture").get(fm,!config.runsInWidget);}
// A small, lossless RGBA PNG encoder (stored DEFLATE blocks), so normal
// widget refreshes do not need a browser/WebView or a PNG decoder library.
function pngRGBA(rgba,width,height){
  const raw=new Uint8Array((width*4+1)*height);
  for(let y=0;y<height;y++)raw.set(rgba.subarray(y*width*4,(y+1)*width*4),y*(width*4+1)+1);
  const u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
  const z=new Uint8Array(2+raw.length+5*Math.ceil(raw.length/65535)+4);
  let k=0,a=1,b=0;z[k++]=0x78;z[k++]=0x01;
  for(let i=0;i<raw.length;){
    const len=Math.min(65535,raw.length-i);
    z[k++]=i+len===raw.length?1:0;
    z[k++]=len&255;z[k++]=len>>>8;z[k++]=(~len)&255;z[k++]=((~len)>>>8)&255;
    z.set(raw.subarray(i,i+len),k);k+=len;i+=len;
  }
  for(const v of raw){a=(a+v)%65521;b=(b+a)%65521;}
  z.set(u32((b<<16)|a),k);
  const table=new Uint32Array(256);
  for(let i=0;i<256;i++){
    let v=i;for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xEDB88320:0);table[i]=v;
  }
  function chunk(type,bytes){
    const o=new Uint8Array(bytes.length+12);
    o.set(u32(bytes.length),0);o.set(Array.from(type,s=>s.charCodeAt(0)),4);o.set(bytes,8);
    let crc=0xFFFFFFFF;
    for(let i=4;i<o.length-4;i++)crc=table[(crc^o[i])&255]^(crc>>>8);
    o.set(u32(crc^0xFFFFFFFF),o.length-4);return o;
  }
  const parts=[
    Uint8Array.from([137,80,78,71,13,10,26,10]),
    chunk("IHDR",Uint8Array.from([...u32(width),...u32(height),8,6,0,0,0])),
    chunk("IDAT",z),chunk("IEND",new Uint8Array(0))
  ];
  const out=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));
  let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;
}
const GX=64,GY=62,GR=56;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function camera(pos){
  const lat=pos.lat*RAD*0.55,lon=(pos.lon+18)*RAD;
  const sl=Math.sin(lat),cl=Math.cos(lat),so=Math.sin(lon),co=Math.cos(lon);
  return {
    east:{x:-so,y:co,z:0},
    north:{x:-sl*co,y:-sl*so,z:cl},
    front:{x:cl*co,y:cl*so,z:sl}
  };
}
function vector(lon,lat){
  const a=lat*RAD,b=lon*RAD;
  return {x:Math.cos(a)*Math.cos(b),y:Math.cos(a)*Math.sin(b),z:Math.sin(a)};
}
function project(cam,lon,lat){
  const n=vector(lon,lat);
  return {x:GX+GR*dot(n,cam.east),y:GY-GR*dot(n,cam.north),z:dot(n,cam.front)};
}
function unproject(cam,x,y,z){
  return {x:x*cam.east.x+y*cam.north.x+z*cam.front.x,
    y:x*cam.east.y+y*cam.north.y+z*cam.front.y,
    z:x*cam.east.z+y*cam.north.z+z*cam.front.z};
}
function earthPixels(tex,cam,s){
  const out=new Uint8Array(GL*GL*4),scale=GL/128;
  const cx=GX*scale,cy=GY*scale,r=GR*scale;
  for(let y=0;y<GL;y++)for(let x=0;x<GL;x++){
    const u=(x+0.5-cx)/r,v=(cy-y-0.5)/r,d=u*u+v*v;
    const alpha=clamp((1-Math.sqrt(d))*r+0.5,0,1);
    if(alpha<=0)continue;
    const edge=d>1?1/Math.sqrt(d):1;
    const z=Math.sqrt(Math.max(0,1-d));
    const n=unproject(cam,u*edge,v*edge,z);
    const latitude=Math.asin(clamp(n.z,-1,1));
    const longitude=Math.atan2(n.y,n.x);
    const tx=(longitude/(2*Math.PI)+0.5)*TW-0.5;
    const ty=clamp((0.5-latitude/Math.PI)*TH-0.5,0,TH-1);
    const x0=Math.floor(tx),x1=(x0+1+TW)%TW,xx=(x0+TW)%TW;
    const y0=Math.floor(ty),y1=Math.min(TH-1,y0+1);
    const fx=tx-x0,fy=ty-y0;
    const i00=3*(y0*TW+xx),i10=3*(y0*TW+x1),
          i01=3*(y1*TW+xx),i11=3*(y1*TW+x1);
    const mu=dot(n,s); // cos(solar zenith angle), zero at the terminator
    const daylight=Math.max(0,mu),light=0.13+0.87*Math.sqrt(daylight);
    const rim=Math.pow(1-z,4)*(0.15+0.85*clamp((mu+0.05)/0.35,0,1));
    const j=4*(y*GL+x),fallback=[24,62,94],glow=[13,27,48];
    for(let c=0;c<3;c++){
      const albedo=tex?
        (tex[i00+c]*(1-fx)+tex[i10+c]*fx)*(1-fy)+
        (tex[i01+c]*(1-fx)+tex[i11+c]*fx)*fy:fallback[c];
      out[j+c]=clamp(Math.round(albedo*light+glow[c]*rim+(1-daylight)*(c+1)),0,255);
    }
    out[j+3]=Math.round(255*alpha);
  }
  return out;
}
function globe(sat,rec,pos,tex){
  const c=new DrawContext();c.size=new Size(128,128);c.opaque=false;c.respectScreenScale=false;
  const cam=camera(pos),s=sat.eciToEcf(sun(now),pos.gmst);
  let realistic=!!tex;
  try{
    const rgba=earthPixels(tex,cam,s);
    const earth=Image.fromData(dataBytes(pngRGBA(rgba,GL,GL)));
    if(!earth)throw Error("Earth image conversion failed");
    c.drawImageInRect(earth,new Rect(0,0,128,128));
  }catch(e){
    console.log(String(e));realistic=false;
    c.setFillColor(new Color("183347",0.75));
    c.fillEllipse(new Rect(GX-GR,GY-GR,2*GR,2*GR));
  }
  function line(a,b,color,width){
    if(a.z<0||b.z<0)return;
    const p=new Path();p.move(new Point(a.x,a.y));p.addLine(new Point(b.x,b.y));
    c.addPath(p);c.setStrokeColor(color);c.setLineWidth(width);c.strokePath();
  }
  // Actual projected ISS ground track: white past, amber future.
  let prev=null;
  for(let m=-45;m<=45;m++){
    const q=orbital(sat,rec,now+m*MIN);
    if(!q){prev=null;continue;}
    const p=project(cam,q.lon,q.lat);
    if(prev)line(prev,p,new Color(m<=0?WHITE:AMBER,m<=0?0.5:0.95),m<=0?0.9:1.3);
    prev=p;
  }
  const p=project(cam,pos.lon,pos.lat);
  c.setFillColor(new Color(AMBER,0.28));c.fillEllipse(new Rect(p.x-6,p.y-6,12,12));
  c.setFillColor(new Color(AMBER));c.fillEllipse(new Rect(p.x-3,p.y-3,6,6));
  return {image:c.getImage(),realistic};
}
async function main(){
  w.addSpacer();
  const face=args.face==="details"?"details":"overview";
  const head=w.addStack();head.addSpacer();
  text(head,face==="details"?"ISS TELEMETRY":"ISS TRACKER",11,GRAY,true).centerAlignText();
  head.addSpacer();
  w.addSpacer(2);
  try{
    args.mark?.("iss loading texture/orbit");
    const [sat,loc,tex]=await Promise.all([library(),gps(),face==="details"?Promise.resolve(null):texture()]);
    const e=await elements(sat),p=orbital(sat,e.rec,now);
    if(!p)throw Error("Position unavailable");
    // Provider health can warn at 6h; original V4 permits estimates up to 48h.
    const age=Math.max(0,(now-e.epoch)/HOUR),old=e.status!=="fresh"||age>48;
    args.mark?.("iss pass calculation");
    let pass=null,pending=false;
    if(loc&&!old)try{pass=nextPass(sat,e,loc);}catch(err){pending=true;console.log("ISS pass: "+String(err));}
    const status=old?"Orbit data stale":!loc?"GPS required":pass?pass.start<=now?countdown(pass.end-now)+" left":"Next pass · "+countdown(pass.start-now):pending?"Pass calculation pending":"No pass in 72h";
    if(face==="details"){
      const info=(parent,label,value,color=WHITE)=>{
        const line=parent.addStack();line.centerAlignContent();
        text(line,label,10,GRAY);line.addSpacer(3);text(line,value,11,color,true);
      };
      const row=w.addStack();row.layoutHorizontally();
      const left=row.addStack();left.layoutVertically();
      info(left,"Altitude",Math.round(p.height*0.621371)+" mi");
      info(left,"Speed",Math.round(p.speed*0.621371).toLocaleString("en-US")+" mph");
      info(left,"ISS lat",p.lat.toFixed(1)+"°");
      info(left,"ISS lon",p.lon.toFixed(1)+"°");
      info(left,"Orbit age",Math.floor(age)+"h",old||age>6?WARN:AMBER);
      const right=SMALL?left:row.addStack();
      if(!SMALL)right.layoutVertically();
      if(!SMALL)info(right,"Observer",loc?(loc.saved?"Saved GPS":"GPS"):"Unavailable",loc&&!loc.saved?WHITE:WARN);
      if(loc)info(right,"GPS age",Math.max(0,Math.floor((now-loc.at)/MIN))+"m",loc.saved?WARN:GRAY);
      info(right,"Pass",pass?clock(pass.start):old?"Orbit stale":loc?(pending?"Calculating":"None in 72h"):"GPS required",AMBER);
      if(pass)info(right,"Peak",Math.round(pass.max)+"° "+compass(pass.az),WHITE);
      w.addSpacer(2);
      text(w,"Drawn "+new Date(now).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),8,GRAY).centerAlignText();
      w.addSpacer();return;
    }
    args.mark?.("iss globe rendering");
    const graphic=globe(sat,e.rec,p,tex);
    if(SMALL){
      const row=w.addStack();row.addSpacer();
      const im=row.addImage(graphic.image);im.imageSize=new Size(78,78);row.addSpacer();
      w.addSpacer(2);
      text(w,Math.round(p.height*0.621371)+" mi altitude",13,WHITE,true).centerAlignText();
      text(w,Math.round(p.speed*0.621371).toLocaleString("en-US")+" mph",10,GRAY).centerAlignText();
      text(w,status+(loc?.saved?" · Saved GPS":""),11,old||!loc?WARN:AMBER,true).centerAlignText();
      if(!graphic.realistic)text(w,"Run in app for Earth",8,WARN).centerAlignText();
      else text(w,"Drawn "+new Date(now).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),8,GRAY).centerAlignText();
      w.addSpacer();return;
    }
    const row=w.addStack();row.centerAlignContent();
    const im=row.addImage(graphic.image);im.imageSize=new Size(106,106);row.addSpacer(6);
    const col=row.addStack();col.layoutVertically();col.spacing=0;
    text(col,old?"ORBIT DATA STALE":!loc?"GPS REQUIRED":pass&&pass.start<=now?"VISIBLE PASS NOW":"NEXT VISIBLE PASS",10,GRAY,true);
    text(col,old?"Update data":!loc?"Run in app":pass?pass.start<=now?countdown(pass.end-now)+" left":countdown(pass.start-now):pending?"Calculating pass":"None in 72h",11,old||!loc?WARN:AMBER,true);
    if(pass){
      text(col,clock(pass.start)+" · "+Math.round(pass.max)+"° "+compass(pass.az),10);
      text(col,(pass.end-pass.start<MIN?"<1":Math.round((pass.end-pass.start)/MIN))+" min visible window",10,GRAY);
    }else{
      text(col,!loc?"Allow Location in Scriptable":old?"Awaiting fresh elements":pending?"Open preview for pass":"Clear sky assumed",10,GRAY);
    }
    col.addSpacer(4);
    text(col,Math.round(p.height*0.621371)+" mi altitude",13,WHITE,true);
    text(col,Math.round(p.speed*0.621371).toLocaleString("en-US")+" mph",10,GRAY);
    text(col,p.lat.toFixed(1)+"° "+(p.lon>=0?"+":"")+p.lon.toFixed(1)+"°",10,GRAY);
    const footer=w.addStack();footer.centerAlignContent();
    text(footer,graphic.realistic?"NASA · "+(loc?(loc.saved?"Saved GPS "+Math.floor((now-loc.at)/MIN)+"m":"GPS"):"No GPS"):"Run in app for Earth image",9,graphic.realistic?GRAY:WARN);
    footer.addSpacer();
    text(footer,"Orbit "+Math.round(age)+"h old · Drawn "+new Date(now).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),9,old||age>6?WARN:GRAY);
    w.addSpacer();
  }catch(e){
    w.addSpacer();
    text(w,"ISS data unavailable",13,WARN,true).centerAlignText();
    text(w,String(e.message||e),10,GRAY).centerAlignText();
    text(w,"Run in Scriptable",11,AMBER,true).centerAlignText();w.addSpacer();
  }
}
await main();
Script.setWidget(w);
if(typeof args.mark==="function")args.mark("submitted");
if(!config.runsInWidget){if(SMALL)await w.presentSmall();else await w.presentMedium();}
Script.complete();
