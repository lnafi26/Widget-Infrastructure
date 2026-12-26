// Development copy of the user's Tactical Weather HUD; read-only shared snapshot.
let model;
try{
  const core=importModule("WidgetDataCore");
  const {createStore}=importModule("WidgetDataLocalStore");
  const {readViews}=importModule("WidgetDataReader");
  const {present}=importModule("WeatherHUDPresenter");
  const hub=core.makeHub(createStore(FileManager.local()));
  model=present(readViews(core,hub),Date.now(),true);
}catch(_){model={location:"missing",weather:"missing",refreshAt:Date.now()+300000};}
const widget=new ListWidget();
widget.setPadding(0,0,0,0);
widget.spacing=2;
widget.addAccessoryWidgetBackground=false;
widget.refreshAfterDate=new Date(model.refreshAt);
function line(s,size,bold=false){
  const t=widget.addText(s);t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.lineLimit=1;t.minimumScaleFactor=0.65;
}
try{
  if(!model.main){
    line("WEATHER HUD",14,true);
    line("Run shared data refresh",12);
    line(model.location==="fresh"?"Weather unavailable":"Location unavailable",11);
  }else{
    line(model.main,15,true);
    line(model.hl||"H/L unavailable",13);
    line(model.solar||"Next sun event unavailable",model.solar?12:11);
    if(model.weather==="stale")line("* Cached weather",9);
    if(model.location==="saved")line("* Saved GPS",9);
  }
}catch(_){line("WEATHER HUD",14,true);line("Run shared data refresh",11);}
Script.setWidget(widget);
if(!config.runsInWidget)await widget.presentAccessoryRectangular();
Script.complete();
