// Device-local NASA lunar image cache. Only shared refresh writes; widgets read.
const H=3600000;
function frame(when){
  if(!Number.isFinite(when))throw Error("Invalid lunar time");
  const at=Math.floor(when/H)*H,d=new Date(at),year=d.getUTCFullYear();
  const n=Math.floor((at-Date.UTC(year,0,1))/H)+1;
  const file="moon."+String(n).padStart(4,"0")+".jpg";
  let url;
  if(year===2026)url="https://svs.gsfc.nasa.gov/vis/a000000/a005500/a005587/frames/730x730_1x1_30p/"+file;
  if(year===2027)url="https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a005600/a005691/frames/730x730_1x1_30p.jpg/_jcr_content/items/"+file;
  if(!url)throw Error("NASA lunar year not registered");
  return {at,year,n,url};
}
function validImage(image){return image&&image.size&&image.size.width===730&&image.size.height===730;}
function createCache(fm){
  const root=fm.joinPath(fm.documentsDirectory(),"WidgetLunar-v1"),path=n=>fm.joinPath(root,n);
  function slot(i){
    try{
      const m=JSON.parse(fm.readString(path("frame-"+i+".json")));
      if(!Number.isFinite(m.at)||frame(m.at).at!==m.at||frame(m.at).url!==m.url)return null;
      const image=fm.readImage(path("frame-"+i+".jpg"));
      return validImage(image)?{...m,image,slot:i}:null;
    }catch(_){return null;}
  }
  function records(){return [slot(0),slot(1)].filter(Boolean).sort((a,b)=>b.at-a.at);}
  function read(now){
    const wanted=Math.floor(now/H)*H;
    const x=records().find(r=>r.at<=wanted&&wanted-r.at<=6*H);
    return x?{...x,status:x.at===wanted?"fresh":"stale"}:null;
  }
  async function refresh(now,getImage){
    const f=frame(now),old=read(now);
    if(old?.status==="fresh")return "fresh / cache";
    const image=await getImage(f.url);
    if(!validImage(image))throw Error("Invalid NASA image dimensions");
    if(!fm.fileExists(root))fm.createDirectory(root,true);
    const i=old?1-old.slot:0;
    // Invalidate target metadata before replacing image, so interrupted writes
    // cannot attach an old timestamp to new image bytes.
    fm.writeString(path("frame-"+i+".json"),"{}");
    fm.writeImage(path("frame-"+i+".jpg"),image);
    if(!validImage(fm.readImage(path("frame-"+i+".jpg"))))throw Error("Image write failed");
    fm.writeString(path("frame-"+i+".json"),JSON.stringify(f));
    if(slot(i)?.at!==f.at)throw Error("Image publish failed");
    return "fresh / network";
  }
  return {read,refresh};
}
module.exports={frame,validImage,createCache};
