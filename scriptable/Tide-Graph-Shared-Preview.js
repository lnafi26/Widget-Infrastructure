// User Tide Graph V2 layout; shared NOAA snapshot, no GPS, network or writes.
const now=new Date(),t=now.getTime(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1).getTime();
const inWidget=config.runsInWidget;
let c={error:"Run shared data refresh"},issue="";
function covers(tides,until){return Array.isArray(tides)&&tides.length>=2&&tides[0].time<=start&&tides[tides.length-1].time>=until;}
try{
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  const fm=FileManager.local();
  c=geo.readTide(core,core.makeHub(createStore(fm)),start,end,fm,t);
}catch(_){}
const w=new ListWidget();
  w.backgroundColor=new Color("000000",0);
  w.backgroundStyle="transparent";
  w.setPadding(7,7,7,7);
  w.spacing=1;
  w.refreshAfterDate=new Date((typeof args!=="undefined"&&args.refreshAt)||Date.now()+5*60000);

  function label(value,size,color="FFFFFF",bold=false) {
    const row=w.addStack();
    row.addSpacer();
    const text=row.addText(value);
    text.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
    text.textColor=new Color(color);
    text.lineLimit=1;
    text.minimumScaleFactor=0.65;
    text.centerAlignText();
    row.addSpacer();
  }
  function heightAt(ms,tides) {
    for (let i=0;i<tides.length-1;i++) {
      const a=tides[i],b=tides[i+1];
      if (ms>=a.time&&ms<=b.time&&b.time>a.time) {
        const q=(ms-a.time)/(b.time-a.time);
        return a.height+(b.height-a.height)*(1-Math.cos(Math.PI*q))/2;
      }
    }
    return null;
  }
  function timeLabel(event) {
    if (!event) return "—";
    const d=new Date(event.time);
    const time=d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    return (d.toDateString()===now.toDateString()?"":"Tmrw ")+time+" · "+event.height.toFixed(1)+" ft";
  }
  function graph(tides,current) {
    const W=132,H=50,P=5;
    const ctx=new DrawContext();
    ctx.size=new Size(W,H);
    ctx.opaque=false;
    ctx.respectScreenScale=true;
    const samples=[];
    for(let i=0;i<=96;i++) {
      const ms=start+(end-start)*i/96;
      const h=heightAt(ms,tides);
      if (h===null) throw Error("Incomplete graph");
      samples.push({ms,h});
    }
    const hi=Math.max(1,current,...samples.map(p=>p.h));
    const lo=Math.min(0,current,...samples.map(p=>p.h));
    const x=ms=>P+(ms-start)/(end-start)*(W-2*P);
    const y=h=>P+(hi-h)/(hi-lo)*(H-2*P);
    function line(a,b,c,d,color,width) {
      const p=new Path();
      p.move(new Point(a,b)); p.addLine(new Point(c,d));
      ctx.addPath(p);ctx.setStrokeColor(color);ctx.setLineWidth(width);ctx.strokePath();
    }
    for(let i=0;i<3;i++) {
      const level=P+(H-2*P)*i/2;
      line(P,level,W-P,level,new Color("FFFFFF",0.16),0.6);
    }
    const area=new Path();
    area.move(new Point(x(samples[0].ms),H-P));
    for (const p of samples) area.addLine(new Point(x(p.ms),y(p.h)));
    area.addLine(new Point(x(samples[samples.length-1].ms),H-P));
    area.closeSubpath();
    ctx.addPath(area);ctx.setFillColor(new Color("91C8E4",0.09));ctx.fillPath();
    const curve=new Path();
    samples.forEach((p,i)=>{
      const point=new Point(x(p.ms),y(p.h));
      if(i===0)curve.move(point);else curve.addLine(point);
    });
    ctx.addPath(curve);ctx.setStrokeColor(new Color("91C8E4"));ctx.setLineWidth(1.7);ctx.strokePath();
    const cx=x(t),cy=y(current);
    line(cx,cy,cx,H-P,new Color("E9C58C",0.55),0.8);
    ctx.setFillColor(new Color("E9C58C",0.18));ctx.fillEllipse(new Rect(cx-5,cy-5,10,10));
    ctx.setFillColor(new Color("FFE0A0"));ctx.fillEllipse(new Rect(cx-2.5,cy-2.5,5,5));
    return ctx.getImage();
  }

  w.addSpacer();
  label("TIDE CYCLE",12,"B8BCC5",true);
  if (c.station && covers(c.tides,end)) {
    const tides=c.tides,current=heightAt(t,tides);
    const before=heightAt(t-10*60000,tides),after=heightAt(t+10*60000,tides);
    const delta=before!==null&&after!==null?after-before:0;
    const direction=delta>0.02?"Rising":delta < -0.02?"Falling":"Steady";
    if(current!==null) {
      try {
        const im=w.addImage(graph(tides,current));
        im.imageSize=new Size(132,50);im.centerAlignImage();
      } catch(e) { console.log("Graph: "+e); label("Graph unavailable",10,"C9C9C9"); }
      label("Est. "+current.toFixed(1)+" ft · "+direction,14,"FFFFFF",true);
      label(c.station.name+(c.location?.gps?"":" · fallback"),10,"B8BCC5");
      label("↑ High "+timeLabel(tides.find(p=>p.type==="H"&&p.time>t)),11,"E9C58C",true);
      label("↓ Low "+timeLabel(tides.find(p=>p.type==="L"&&p.time>t)),11,"E9C58C",true);
      if(c.error) label("Last saved station",8,"C9C9C9");
    } else label("Run shared data refresh",10);
  } else {
    label(c.error||issue||"No cached predictions",10,"C9C9C9");
    label("Run shared data refresh",10);
  }
  w.addSpacer();
  Script.setWidget(w);
  if(!inWidget) await w.presentSmall();
  Script.complete();
