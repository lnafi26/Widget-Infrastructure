// Explicit future Shortcuts input; never runs location lookup or downloads weather.
if(config.runsInWidget||!args.shortcutParameter){
  const w=new ListWidget();w.addText("Reviewed Apple Weather payload required");Script.setWidget(w);
}else{
  try{
    const core=importModule("WidgetDataCore"),apple=importModule("WidgetAppleWeather"),{createStore}=importModule("WidgetDataLocalStore");
    const hub=core.makeHub(createStore(FileManager.local()));
    const result=await apple.ingest(core,hub,args.shortcutParameter);
    Script.setShortcutOutput("Apple Weather "+result.status+" / "+result.execution);
  }catch(_){Script.setShortcutOutput("Apple Weather input rejected; existing data unchanged");}
}
Script.complete();
