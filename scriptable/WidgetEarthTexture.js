// Shared NASA Blue Marble texture. Original V4 cache format; local recovery only.
const TW=512,TH=256,TEX="astro-blue-marble-512x256-v1.rgb";
const NASA=[
  "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-1024.png",
  "https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-1024.png"
];
const allowed=url=>typeof url==="string"&&/^https:\/\/(svs\.gsfc\.nasa\.gov|assets\.science\.nasa\.gov)\//.test(url);
function read(fm){
  try{const a=new Uint8Array(fm.read(fm.joinPath(fm.documentsDirectory(),TEX)).getBytes());if(a.length===TW*TH*3)return a;}catch(_){}
  return null;
}
async function decode(data){
  const input=data.toBase64String();
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(input)||input.length>12000000)throw Error("Invalid texture data");
  // Static local page; no remote scripts. Native PNG decode, then exact 2x2 average.
  const web=new WebView();
  await web.loadHTML('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:"><canvas id="c"></canvas><img id="img" src="data:image/png;base64,'+input+'">');
  const task=web.evaluateJavaScript(`(async()=>{
    try{
      const img=document.getElementById("img");await img.decode();
      if(img.naturalWidth!==1024||img.naturalHeight!==512)throw Error("Unexpected texture dimensions");
      const c=document.getElementById("c");c.width=1024;c.height=512;
      const ctx=c.getContext("2d");ctx.drawImage(img,0,0);
      const src=ctx.getImageData(0,0,1024,512).data,rgb=new Uint8Array(512*256*3);
      for(let y=0;y<256;y++)for(let x=0;x<512;x++){
        const i=4*(2*y*1024+2*x),j=3*(512*y+x);
        for(let k=0;k<3;k++)rgb[j+k]=Math.round((src[i+k]+src[i+4+k]+src[i+4096+k]+src[i+4100+k])/4);
      }
      let out="";for(let i=0;i<rgb.length;i+=8192)out+=String.fromCharCode(...rgb.subarray(i,i+8192));
      completion(btoa(out));
    }catch(e){completion(null);}
  })()`,true);
  let timer,output;
  try{output=typeof Timer==="undefined"?await task:await Promise.race([task,new Promise((_,reject)=>{timer=Timer.schedule(15000,false,()=>reject(Error("Earth texture decode timed out")));})]);}
  finally{if(timer)timer.invalidate();}
  if(typeof output!=="string")throw Error("Earth texture decode failed");
  const decoded=Data.fromBase64String(output);
  const pixels=new Uint8Array(decoded.getBytes());
  if(pixels.length!==TW*TH*3)throw Error("Earth texture size invalid");
  return {decoded,pixels};
}
async function get(fm,allowRecovery){
  const existing=read(fm);if(existing||!allowRecovery)return existing;
  for(const url of NASA){
    try{
      const r=new Request(url);r.timeoutInterval=20;r.onRedirect=next=>allowed(next.url)?next:null;
      const data=await r.load();
      if(r.response.statusCode!==200||!allowed(r.response.url))throw Error("NASA HTTP "+r.response.statusCode);
      const {decoded,pixels}=await decode(data);
      try{fm.write(fm.joinPath(fm.documentsDirectory(),TEX),decoded);}catch(e){console.log("Earth cache: "+String(e));}
      return pixels;
    }catch(e){console.log("Earth texture: "+String(e));}
  }
  return null;
}
module.exports={get,read};
