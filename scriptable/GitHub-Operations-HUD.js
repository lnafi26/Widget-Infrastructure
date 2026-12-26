// Original GitHub Operations HUD — compact first-party status view.
const core=importModule("WidgetDataCore"),geo=importModule("WidgetGeoData");
const source=importModule("WidgetPublicData"),lunar=importModule("WidgetLunarImages");
const ops=importModule("WidgetOperations"),{createStore}=importModule("WidgetDataLocalStore");
const fm=FileManager.local(),hub=core.makeHub(createStore(fm)),now=Date.now();
const palette={green:"3FB950",amber:"D29922",red:"F85149",gray:"8B949E",white:"E6EDF3",muted:"8B949E"};
let d;
try{d=await ops.collect(core,hub,geo,source,lunar,fm,{manual:!config.runsInWidget});}
catch(_){d={summary:{label:"NO HEALTH DATA",tone:"gray"},workflows:[],publicRows:[],local:[],repositoryState:"missing"};}
const w=new ListWidget();
w.backgroundColor=new Color("0D1117");w.setPadding(10,11,10,11);w.spacing=0;
w.url=ops.WEB;w.refreshAfterDate=new Date(Date.now()+5*60000);
function text(stack,value,size,color="white",bold=false){
  const t=stack.addText(String(value));t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(palette[color]||palette.white);t.lineLimit=1;t.minimumScaleFactor=.65;return t;
}
function row(parent,x,isWorkflow=false){
  const r=parent.addStack();r.centerAlignContent();
  text(r,x.label,10,"white");r.addSpacer(3);text(r,x.status,9,x.tone,true);
  if(isWorkflow)r.url=x.url;parent.addSpacer(2);
}
const small=config.runsInWidget&&config.widgetFamily==="small";
const face=args.face==="details"?"details":"overview",ui=importModule("WidgetInteraction");
const head=w.addStack();text(head,face==="details"?"OPERATIONS DETAIL":"GITHUB OPERATIONS",10,"muted",true);head.addSpacer();
ui.attach(head,face);
if(!small)text(head,"Drawn "+new Date(now).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),9,"muted",true);
if(face==="details"){
  w.addSpacer(4);
  function info(parent,label,value,tone="muted"){
    const r=parent.addStack();text(r,label,10,"white");r.addSpacer(3);text(r,value,9,tone,true);parent.addSpacer(2);
  }
  const grid=w.addStack();grid.layoutHorizontally();
  const left=grid.addStack();left.layoutVertically();
  if(!small)text(left,"WORKFLOW AGE / CHECK",9,"muted",true);
  for(const x of d.workflows){
    info(left,x.label,x.status,x.tone);
    text(left,ops.age(x.runAt,now)+" ago · check "+ops.age(x.checkedAt,now),8,"muted");
  }
  if(!small){
    grid.addSpacer(8);
    const right=grid.addStack();right.layoutVertically();
    text(right,"SOURCE AGE",9,"muted",true);
    for(const x of d.publicRows){
      info(right,x.label,ops.age(x.sourceAt,now),x.tone);
    }
    const reason=d.repositoryReason||d.repositoryState;
    text(right,"Feed · "+reason,9,d.repositoryState==="fresh"?"muted":"amber");
  }
  w.addSpacer(3);
  const device=w.addStack();
  if(small){const n=d.local.filter(x=>x.tone==="green").length;text(device,"Device "+n+"/"+d.local.length+" fresh",9,n===d.local.length&&n>0?"green":"amber",true);}
  else{text(device,"DEVICE",8,"muted",true);device.addSpacer(3);
    for(const x of d.local){text(device,x.label,8,x.tone,true);device.addSpacer(3);}}
}else{
w.addSpacer(3);text(w,d.summary.label,small?12:15,d.summary.tone,true);
w.addSpacer(5);
if(small){
  for(const x of d.workflows)row(w,x,true);
  const n=d.publicRows.filter(x=>x.tone==="green").length;
  text(w,"Public "+n+"/"+d.publicRows.length+" fresh",10,n===3?"green":"amber",true);
}else{
  const grid=w.addStack();grid.layoutHorizontally();
  const a=grid.addStack();a.layoutVertically();a.size=new Size(137,0);
  text(a,"WORKFLOWS",9,"muted",true);a.addSpacer(3);
  for(const x of d.workflows)row(a,x,true);
  grid.addSpacer(9);
  const b=grid.addStack();b.layoutVertically();
  text(b,"PUBLIC DATA",9,"muted",true);b.addSpacer(3);
  for(const x of d.publicRows)row(b,x);
}
w.addSpacer(3);
const local=w.addStack();local.centerAlignContent();
if(small){
  const n=d.local.filter(x=>x.tone==="green").length;
  text(local,"Device "+n+"/"+d.local.length+" fresh",9,n===d.local.length&&n>0?"green":"amber",true);
}else{
  text(local,"DEVICE",8,"muted",true);local.addSpacer(3);
  for(const x of d.local){text(local,x.label,8,x.tone,true);local.addSpacer(4);}
}
}
w.addSpacer();
const footer=w.addStack();text(footer,args.releaseVersion||"Preview",9,"muted");footer.addSpacer();
if(d.publishedAt&&typeof footer.addDate==="function"){
  text(footer,"Feed ",9,d.repositoryState==="fresh"?"muted":"amber");
  const age=footer.addDate(new Date(d.publishedAt));age.applyRelativeStyle();
  age.font=Font.systemFont(9);age.textColor=new Color(palette[d.repositoryState==="fresh"?"muted":"amber"]);age.lineLimit=1;age.minimumScaleFactor=.65;
}else text(footer,d.publishedAt?"Feed "+ops.age(d.publishedAt,Date.now()):"Feed "+(d.repositoryReason||d.repositoryExecution||"unavailable"),9,d.repositoryState==="fresh"?"muted":"amber");
if(small)text(w,"Drawn "+new Date(now).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),8,"muted");

Script.setWidget(w);
if(!config.runsInWidget){
  await w.presentMedium();
  // In-app report contains ages and branches but no location or tokens.
  const detail=new Alert();detail.title="Operations details";
  const lines=["Widget drawn: "+new Date(now).toLocaleTimeString("en-US"),"Feed published: "+(d.publishedAt?new Date(d.publishedAt).toLocaleString("en-US"):"unavailable"),"",...d.workflows.map(x=>x.label+": "+x.status+" · "+x.branch+" · "+ops.age(x.runAt,Date.now())+" ago"+(x.reason?" · "+x.reason:""))];
  lines.push("",...d.publicRows.map(x=>x.label+": "+x.status+" · "+ops.age(x.sourceAt,Date.now())+" · "+x.execution));
  lines.push("",...d.local.map(x=>x.label+": "+x.status),"","Repository: "+d.repositoryState+" / "+(d.repositoryExecution||"unknown")+(d.repositoryReason?" / "+d.repositoryReason:""));
  detail.message=lines.join("\n");detail.addAction("OK");await detail.presentAlert();
}
Script.complete();
