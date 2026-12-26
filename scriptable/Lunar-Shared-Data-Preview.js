// New repo-driven lunar preview; original personal lunar source was not supplied.
// Current phase is locally calculated; image is a separate timestamped NASA cache.
const w=new ListWidget();w.setPadding(8,8,8,8);w.spacing=2;
w.backgroundColor=new Color("000000",0);
function label(stack,s,size,bold=false){const t=stack.addText(s);t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);t.lineLimit=1;t.minimumScaleFactor=0.6;return t;}
const date=new Date(),now=date.getTime(),fm=FileManager.local();
label(w,"LUNAR CYCLE",12,true);
try{
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  const hub=core.makeHub(createStore(fm)),observer=geo.observer(core,hub);
  const A=importModule("astronomy-engine-2.1.19-reviewed"),astro=importModule("WidgetAstronomy"),m=astro.moon(A,date,observer);
  const previous=A.SearchMoonPhase(0,date,-35)?.date?.getTime();
  const age=Number.isFinite(previous)&&previous<=now?(now-previous)/86400000:null;
  const image=importModule("WidgetLunarImages").createCache(fm).read(now);
  const row=w.addStack();row.centerAlignContent();
  if(image){const im=row.addImage(image.image);im.imageSize=new Size(90,90);}
  else {const icons={"New Moon":"🌑","Waxing Crescent":"🌒","First Quarter":"🌓","Waxing Gibbous":"🌔","Full Moon":"🌕","Waning Gibbous":"🌖","Last Quarter":"🌗","Waning Crescent":"🌘"};label(row,icons[m.phase],48);}
  row.addSpacer(6);const col=row.addStack();col.layoutVertically();
  label(col,m.phase,16,true);label(col,Math.round(m.illumination*100)+"% illuminated",12);
  if(age!==null)label(col,age.toFixed(1)+"d since new moon",10);
  if(observer){
    const fmt=t=>t?new Date(t).toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit"}):"Unavailable";
    label(col,"Rise · "+fmt(m.moonrise),10);label(col,"Set · "+fmt(m.moonset),10);
  }else label(col,"Observer unavailable",10);
  label(w,image?"NASA · "+new Date(image.at).toISOString().slice(5,16).replace("T"," ")+" UTC"+(image.status==="stale"?" · cached":""):"Calculated phase · No NASA image",9);
}catch(e){label(w,"Lunar data unavailable",13,true);label(w,"Run shared refresh",10);}
w.refreshAfterDate=new Date(now+15*60000);Script.setWidget(w);
if(!config.runsInWidget)await w.presentMedium();Script.complete();
