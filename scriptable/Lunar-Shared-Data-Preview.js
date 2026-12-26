// Lunar Phase V5 — original small-widget presentation, shared astronomy and NASA image cache.
const WHITE="FFFFFF",GRAY="B8BCC5",AMBER="E9C58C",WARN="E7836E";
const widget=new ListWidget();
widget.backgroundColor=new Color("000000",0);
widget.setPadding(8,8,8,8);
widget.spacing=0;
const now=new Date(),MINUTE=60000;
function label(value,size,color,bold=false){
  const text=widget.addText(String(value));
  text.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  text.textColor=new Color(color);
  text.centerAlignText();
  text.lineLimit=1;
  text.minimumScaleFactor=0.65;
}
function remaining(at){
  const minutes=Math.max(0,Math.ceil((at-now.getTime())/MINUTE));
  const d=Math.floor(minutes/1440),h=Math.floor(minutes%1440/60),m=minutes%60;
  return d>0?d+"d "+h+"h":h>0?h+"h "+m+"m":m+"m";
}
const symbols={
  "New Moon":"moonphase.new.moon","Waxing Crescent":"moonphase.waxing.crescent",
  "First Quarter":"moonphase.first.quarter","Waxing Gibbous":"moonphase.waxing.gibbous",
  "Full Moon":"moonphase.full.moon","Waning Gibbous":"moonphase.waning.gibbous",
  "Last Quarter":"moonphase.last.quarter","Waning Crescent":"moonphase.waning.crescent"
};
let phase=null,next=null,image=null;
try{
  const A=importModule("astronomy-engine-2.1.19-reviewed");
  const astro=importModule("WidgetAstronomy");
  phase=astro.moon(A,now);
  next=astro.nextPhaseLabel(A,now);
}catch(e){console.log(String(e));}
try{
  const lunar=importModule("WidgetLunarImages"),cache=lunar.createCache(FileManager.local());
  image=cache.readDisplay(now.getTime());
  // Opening the preview explicitly may populate the common cache.
  // Home Screen extension never does network I/O.
  if(!config.runsInWidget&&image?.status!=="fresh"){
    try{
      await cache.refresh(now.getTime(),lunar.fetchImage);
      image=cache.readDisplay(now.getTime())||image;
    }catch(e){console.log("NASA lunar refresh: "+String(e));}
  }
}catch(e){console.log(String(e));}
widget.addSpacer();
label("LUNAR PHASE",11,GRAY,true);
widget.addSpacer(2);
let moon;
if(image){
  moon=widget.addImage(image.image);
  moon.cornerRadius=39;
}else{
  let symbol;
  try{symbol=SFSymbol.named(symbols[phase?.phase]||"moon.fill");}catch(e){}
  if(!symbol)symbol=SFSymbol.named("moon.fill");
  moon=widget.addImage(symbol.image);
  moon.tintColor=Color.white();
}
moon.imageSize=new Size(78,78);
moon.centerAlignImage();
widget.addSpacer(2);
label(phase?.phase||"Lunar data unavailable",13,WHITE,true);
label(phase?(phase.illumination*100).toFixed(1)+"% illuminated":"Illumination unavailable",10,GRAY);
label(next?next.name+" · ~"+remaining(next.at):"Next phase unavailable",11,next?AMBER:WARN,true);
if(image?.status==="stale")label("Cached image",8,WARN);
if(!image)label("NASA image unavailable",8,WARN);
widget.addSpacer();
widget.refreshAfterDate=new Date(now.getTime()+30*MINUTE);
Script.setWidget(widget);
if(!config.runsInWidget)await widget.presentSmall();
Script.complete();
