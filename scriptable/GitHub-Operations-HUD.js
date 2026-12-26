// Read-only public GitHub Actions monitor. No token or location.
const repo = "lnafi26/Widget-Infrastructure";
const cache = FileManager.local();
const path = cache.joinPath(cache.documentsDirectory(),"widget-operations-v1.json");
let data, offline=false;
try {
  const req=new Request("https://api.github.com/repos/"+repo+"/actions/runs?per_page=50");
  req.headers={"Accept":"application/vnd.github+json"};
  req.timeoutInterval=12;
  const result=await req.loadJSON();
  if (!Array.isArray(result.workflow_runs)) throw Error("Invalid response");
  const seen=new Set();
  const runs=result.workflow_runs.filter(r=>{if(seen.has(r.name))return false;seen.add(r.name);return true;}).map(r=>({name:r.name,status:r.status,conclusion:r.conclusion,updated_at:r.updated_at,html_url:r.html_url}));
  data={runs,checked_at:new Date().toISOString()};
  cache.writeString(path,JSON.stringify(data));
} catch(e) {
  offline=true;
  try {data=JSON.parse(cache.readString(path));} catch(_) {data={runs:[]};}
}
const w=new ListWidget();
w.backgroundColor=new Color("#0D1117");
w.setPadding(12,12,12,12);
w.url="https://github.com/"+repo+"/actions";
function text(stack,value,size,color,bold=false){
  const t=stack.addText(String(value));t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;return t;
}
text(w,"GITHUB OPERATIONS",11,"#8B949E",true);
w.addSpacer(5);
const bad=data.runs.filter(r=>r.conclusion==="failure").length;
const active=data.runs.filter(r=>r.status!=="completed").length;
const summary=!data.runs.length?"NO DATA":bad?bad+" FAILED":active?active+" ACTIVE":"WORKFLOWS";
text(w,summary,17,bad?"#F85149":active?"#D29922":"#3FB950",true);
w.addSpacer(5);
for(const r of data.runs.slice(0,config.widgetFamily==="small"?2:5)){
  const row=w.addStack();row.centerAlignContent();
  const status=r.status==="completed"?(r.conclusion||"unknown"):r.status;
  const color=status==="success"?"#3FB950":status==="failure"?"#F85149":"#D29922";
  text(row,r.name.replace("Initial repository checks","CI").replace("Source diagnostics","Diagnostics"),11,"#C9D1D9");
  row.addSpacer();text(row,status.toUpperCase(),10,color,true);
  w.addSpacer(3);
}
w.addSpacer();
const age=data.checked_at?Math.max(0,Math.floor((Date.now()-Date.parse(data.checked_at))/60000)):null;
text(w,(offline?"CACHED · ":"CHECKED · ")+(age===null?"unknown":age+"m ago"),9,"#8B949E");
w.refreshAfterDate=new Date(Date.now()+15*60000);
Script.setWidget(w);
if(!config.runsInWidget)await w.presentMedium();
Script.complete();
