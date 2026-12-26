// Development copy of the user's Dynamic Weather HUD; no GPS/network calls or writes.
// Requires reviewed WidgetDataCore, WidgetDataLocalStore, WidgetDataReader, WeatherHUDPresenter.
const inWidget=config.runsInWidget;
let model;
try{
  const core=importModule("WidgetDataCore");
  const {createStore}=importModule("WidgetDataLocalStore");
  const {readViews}=importModule("WidgetDataReader");
  const {present}=importModule("WeatherHUDPresenter");
  const hub=core.makeHub(createStore(FileManager.local()));
  model=present(readViews(core,hub),Date.now(),false,typeof args!=="undefined"?args.refreshAt:undefined);
}catch(_){model={location:"missing",weather:"missing",alertStatus:"unavailable",refreshAt:Date.now()+300000};}
function graph(values) {
  const ctx = new DrawContext();
  ctx.size = new Size(54,14);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  ctx.setFillColor(Color.white());
  for (let i=0;i<8;i++) {
    const v = Math.max(0,values[i]);
    const h = v<0.05 ? 1 : Math.max(2,Math.min(14,Math.sqrt(v/2.5)*14));
    ctx.fillRect(new Rect(i*7,14-h,5,h));
  }
  return ctx.getImage();
}

function render(){
  const w=new ListWidget();
  w.setPadding(0,0,0,0);
  w.spacing=1;
  w.addAccessoryWidgetBackground=false;
  w.refreshAfterDate=new Date(Math.min((typeof args!=="undefined"&&args.refreshAt)||model.refreshAt,model.refreshAt));
  function line(s,size=12,bold=false,stack=w){
    const t=stack.addText(s);t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
    t.lineLimit=1;t.minimumScaleFactor=0.65;return t;
  }
  if(!model.main){
    line("WEATHER HUD",14,true);
    if(model.alert)line("⚠ "+model.alert.event,11,true);
    else line("Run shared data refresh",11);
    line(model.location==="fresh"?"Weather unavailable":"Location unavailable",10);
    return w;
  }
  line(model.main,14,true);
  const hl=model.hl||"H/L unavailable",sun=model.solar||"Sun time unavailable";
  if(model.alert){
    line("⚠ "+model.alert.event+(model.location==="saved"?" · Saved GPS":""),12,true);
    line(model.alert.label||"See weather alerts",10);
    line(hl+" · "+sun,10);
    // Match original: open local NWS forecast only on tap; never send coordinates to GitHub.
    w.url=model.alert.url||"https://www.weather.gov/";
  }else{
    line(hl,12);
    if(model.rain){
      const row=w.addStack();row.centerAlignContent();
      const image=row.addImage(graph(model.rain.values));image.imageSize=new Size(54,14);
      row.addSpacer(4);line(model.rain.label,10,false,row);
    }
    line(sun,11);
    const note=[model.weather==="stale"?"* Cached weather":null,model.location==="saved"?"* Saved GPS":null,model.alertStatus==="unavailable"?"Alerts unavailable":null].filter(Boolean).join(" · ");
    if(note)line(note,9);
  }
  return w;
}
let widget;
try{widget=render();}
catch(_){widget=new ListWidget();widget.addText("Weather HUD · refresh");widget.refreshAfterDate=new Date((typeof args!=="undefined"&&args.refreshAt)||Date.now()+300000);}
Script.setWidget(widget);
if(!inWidget)await widget.presentAccessoryRectangular();
Script.complete();
