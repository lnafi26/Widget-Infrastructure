// Prototype with explicit unknown fields. No unverified portraits or ratings.
const roster=[
["Sentry","Robert Reynolds","Earth-199999","NEW AVENGERS"],
["Captain America","Samuel Wilson","Earth-199999","AVENGERS"],
["Mister Fantastic","Reed Richards","Earth-828","FANTASTIC FOUR"],
["Iron Man","Anthony Stark","Earth-199999","LEGACY AVENGERS"],
["Cyclops","Scott Summers","Earth-10005","X-MEN"],
["Daredevil","Matthew Murdock","Earth-199999","STREET LEVEL"],
["Nick Fury","Nicholas Fury","Earth-199999","INTELLIGENCE"],
["Quake","Daisy Johnson","Earth-199999","INTELLIGENCE"]
];
const fm=FileManager.local(), path=fm.joinPath(fm.documentsDirectory(),"shield-rotation-preview.json");
const slot=Math.floor(Date.now()/10800000);
let state;
try{state=JSON.parse(fm.readString(path));}catch(_){}
if(!state||state.slot!==slot||!Number.isInteger(state.index)||!roster[state.index]){
  state={slot,index:Math.floor(Math.random()*roster.length)};
  fm.writeString(path,JSON.stringify(state));
}
const p=roster[state.index],w=new ListWidget();
w.backgroundColor=new Color("#08141E");w.setPadding(12,12,12,12);
function label(s,v,n,c,b=false){const t=s.addText(v);t.font=b?Font.semiboldSystemFont(n):Font.systemFont(n);t.textColor=new Color(c);t.lineLimit=1;return t;}
label(w,"S.H.I.E.L.D.  /  "+p[3],10,"#86BCD6",true);w.addSpacer(7);
const row=w.addStack();row.centerAlignContent();
const left=row.addStack();left.layoutVertically();left.size=new Size(76,82);left.backgroundColor=new Color("#122735");left.cornerRadius=5;left.addSpacer();const sym=left.addText("◉");sym.font=Font.systemFont(30);sym.textColor=new Color("#86BCD6");sym.centerAlignText();label(left,"UNVERIFIED",8,"#7195A9");left.addSpacer();
row.addSpacer(10);const right=row.addStack();right.layoutVertically();
label(right,p[0],17,"#FFFFFF",true);label(right,p[1],11,"#86BCD6");right.addSpacer(5);
label(right,"LIFE: UNKNOWN",10,"#7195A9");label(right,"OPERATIONS: UNKNOWN",10,"#7195A9");label(right,"TIER: UNCLASSIFIED",10,"#7195A9");
w.addSpacer();label(w,"RESTRICTED ARCHIVE  ·  "+p[2],10,"#86BCD6",true);
w.url="https://marvel.fandom.com/wiki/"+encodeURIComponent(p[1].replace(/ /g,"_")+"_(" +p[2]+")");
w.refreshAfterDate=new Date((slot+1)*10800000);
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();
