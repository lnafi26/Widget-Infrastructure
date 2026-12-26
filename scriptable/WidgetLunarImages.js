// Shared device-local NASA lunar image cache. Home Screen widgets read only.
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
function validCached(image){return validImage(image)||image?.size?.width===256&&image.size.height===256;}
function compactImage(image){
  if(typeof DrawContext==="undefined"||typeof Size==="undefined"||typeof Rect==="undefined")return image;
  const c=new DrawContext();c.size=new Size(256,256);c.respectScreenScale=false;c.opaque=true;
  c.drawImageInRect(image,new Rect(0,0,256,256));
  const out=c.getImage();if(!validCached(out))throw Error("NASA resize failed");
  return out;
}
function createCache(fm){
  const root=fm.joinPath(fm.documentsDirectory(),"WidgetLunar-v1"),path=n=>fm.joinPath(root,n);
  function slot(i){
    try{
      const m=JSON.parse(fm.readString(path("frame-"+i+".json")));
      if(!Number.isFinite(m.at)||frame(m.at).at!==m.at||frame(m.at).url!==m.url)return null;
      const image=fm.readImage(path("frame-"+i+".jpg"));
      return validCached(image)?{...m,image,slot:i}:null;
    }catch(_){return null;}
  }
  function records(){return [slot(0),slot(1)].filter(Boolean).sort((a,b)=>b.at-a.at);}
  function read(now){
    const wanted=Math.floor(now/H)*H;
    const x=records().find(r=>r.at<=wanted&&wanted-r.at<=6*H);
    return x?{...x,status:x.at===wanted?"fresh":"stale"}:null;
  }
  // Reuse the original Lunar V5 image without rewriting its files.
  function legacy(){
    try{
      const key=fm.readString(fm.joinPath(fm.documentsDirectory(),"lunar-v3-frame.txt"));
      const match=/^(\d{4})-(\d{4})$/.exec(key.trim());
      if(!match)return null;
      const year=Number(match[1]),n=Number(match[2]);
      const at=Date.UTC(year,0,1)+(n-1)*H;
      const f=frame(at);
      if(f.year!==year||f.n!==n)return null;
      const image=fm.readImage(fm.joinPath(fm.documentsDirectory(),"lunar-v3-small.png"));
      if(!image||image.size?.width!==256||image.size?.height!==256)return null;
      return {...f,image,legacy:true};
    }catch(_){return null;}
  }
  function readDisplay(now){
    const wanted=Math.floor(now/H)*H;
    const x=[...records(),legacy()].filter(r=>r&&r.at<=wanted&&wanted-r.at<=24*H)
      .sort((a,b)=>b.at-a.at)[0];
    return x?{...x,status:x.at===wanted?"fresh":"stale"}:null;
  }
  // Diagnostics only need published cache metadata, not decoded image pixels.
  // The lunar widget itself still validates/decodes the actual image.
  function displayMetadata(now){
    const wanted=Math.floor(now/H)*H,frames=[];
    for(const i of [0,1])try{
      const m=JSON.parse(fm.readString(path("frame-"+i+".json")));
      if(frame(m.at).at===m.at&&frame(m.at).url===m.url&&fm.fileExists(path("frame-"+i+".jpg")))frames.push(m.at);
    }catch(_){}
    try{
      const k=/^(\d{4})-(\d{4})$/.exec(fm.readString(fm.joinPath(fm.documentsDirectory(),"lunar-v3-frame.txt")).trim());
      if(k&&fm.fileExists(fm.joinPath(fm.documentsDirectory(),"lunar-v3-small.png"))){
        const at=Date.UTC(+k[1],0,1)+(+k[2]-1)*H;
        if(frame(at).year===+k[1]&&frame(at).n===+k[2])frames.push(at);
      }
    }catch(_){}
    const at=frames.filter(t=>t<=wanted&&wanted-t<=24*H).sort((a,b)=>b-a)[0];
    return at===undefined?null:{at,status:at===wanted?"fresh":"stale"};
  }
  async function refresh(now,getImage){
    const f=frame(now),old=read(now);
    if(old?.status==="fresh")return "fresh / cache";
    const image=await getImage(f.url);
    if(!validImage(image))throw Error("Invalid NASA image dimensions");
    if(!fm.fileExists(root))fm.createDirectory(root,true);
    const latest=records().find(r=>r.at<=f.at);
    const i=latest?1-latest.slot:0;
    // Invalidate target metadata before replacing image, so interrupted writes
    // cannot attach an old timestamp to new image bytes.
    fm.writeString(path("frame-"+i+".json"),"{}");
    fm.writeImage(path("frame-"+i+".jpg"),compactImage(image));
    if(!validCached(fm.readImage(path("frame-"+i+".jpg"))))throw Error("Image write failed");
    fm.writeString(path("frame-"+i+".json"),JSON.stringify(f));
    if(slot(i)?.at!==f.at)throw Error("Image publish failed");
    return "fresh / network";
  }
  return {read,readDisplay,displayMetadata,refresh};
}
// Shared image fetch used by Refresh all and the explicit in-app lunar preview.
async function fetchImage(url,timeout=12000){
  const allowed=u=>typeof u==="string"&&/^https:\/\/(svs\.gsfc\.nasa\.gov|assets\.science\.nasa\.gov)\//.test(u);
  if(!allowed(url))throw Error("Unapproved NASA URL");
  const r=new Request(url);r.timeoutInterval=timeout/1000;
  r.onRedirect=next=>allowed(next.url)?next:null;
  let timer,image;
  try{
    const load=r.loadImage();
    image=typeof Timer==="undefined"?await load:await Promise.race([load,new Promise((_,reject)=>{
      timer=Timer.schedule(timeout,false,()=>reject(Error("NASA timeout")));
    })]);
  }finally{if(timer)timer.invalidate();}
  if(r.response?.statusCode!==200)throw Error("HTTP "+(r.response?.statusCode||0));
  if(r.response.url&&!allowed(r.response.url))throw Error("NASA redirect rejected");
  if(!validImage(image))throw Error("NASA image dimensions invalid");
  return image;
}
module.exports={frame,validImage,createCache,fetchImage};
