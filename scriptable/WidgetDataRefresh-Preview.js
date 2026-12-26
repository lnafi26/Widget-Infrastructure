// Optional manual diagnostics; no Shortcut is needed for normal widget updates.
if(config.runsInWidget){
  const w=new ListWidget();w.addText("Run data refresh in Scriptable");Script.setWidget(w);Script.complete();
}else{
  const service=importModule("WidgetAutoRefresh");
  const summary=await service.run(args.shortcutParameter==="all"?"all":"dynamic-weather",{manual:true,budget:28000});
  Script.setShortcutOutput(JSON.stringify(summary));
  if(args.shortcutParameter==null||config.runsInApp){
    const a=new Alert();a.title="Shared data preview";a.message=JSON.stringify(summary,null,2);a.addAction("OK");await a.presentAlert();
  }
  Script.complete();
}
