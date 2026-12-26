// New textual data preview only, not a replacement for the user's lunar widget/imagery.
const w=new ListWidget();w.setPadding(10,10,10,10);
function label(s,size,bold=false){const t=w.addText(s);t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);t.lineLimit=1;}
label("LUNAR CYCLE",12,true);
try{
  const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData"),{createStore}=importModule("WidgetDataLocalStore");
  const hub=core.makeHub(createStore(FileManager.local())),observer=geo.observer(core,hub);
  const A=importModule("astronomy-engine-2.1.19-reviewed"),astro=importModule("WidgetAstronomy"),m=astro.moon(A,new Date(),observer);
  label(m.phase,18,true);label(Math.round(m.illumination*100)+"% illuminated",13);
  if(observer){
    const fmt=t=>t?new Date(t).toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit"}):"Unavailable";
    label("Moonrise · "+fmt(m.moonrise),10);label("Moonset · "+fmt(m.moonset),10);
  }else label("Observer unavailable",11);
  label("Local calculation · No imagery",9);
}catch(_){label("Reviewed astronomy module required",11);}
w.refreshAfterDate=new Date(Date.now()+15*60000);Script.setWidget(w);
if(!config.runsInWidget)await w.presentMedium();Script.complete();
