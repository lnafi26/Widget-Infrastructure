// Shared compact star catalog; read-only in Home Screen widgets.
function validCatalog(c){
  const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=360&&Math.abs(p[1])<=90;
  return !!c&&Array.isArray(c.stars)&&c.stars.length>50&&c.stars.length<=10000&&c.stars.every(p=>point(p)&&Number.isFinite(p[2]))&&
    Array.isArray(c.lines)&&c.lines.length>50&&c.lines.length<=200&&c.lines.every(l=>typeof l.id==="string"&&l.id.length<=8&&Array.isArray(l.paths)&&l.paths.length<=100&&l.paths.every(path=>Array.isArray(path)&&path.length<=1000&&path.every(point)));
}
async function get(fm,allowRefresh){
  const dir=fm.documentsDirectory();
  const path=fm.joinPath(dir,"astro-celestial-catalog-v1.json");
  try{const c=JSON.parse(fm.readString(path));if(validCatalog(c))return c;}catch(_){}
  if(allowRefresh){
    // Original V4 behavior: explicitly opening the preview can recover the
    // same compact catalog. Only data, not executable code, is retrieved.
    try{
      const base="https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/";
      async function json(name){
        const r=new Request(base+name);r.timeoutInterval=20;r.onRedirect=()=>null;
        const s=await r.loadString();
        if(r.response.statusCode!==200||s.length>5000000)throw Error("Catalog source unavailable");
        return JSON.parse(s);
      }
      const [s,l]=await Promise.all([json("stars.6.json"),json("constellations.lines.json")]);
      const c={stars:s.features.filter(f=>Number.isFinite(f.properties?.mag)&&f.properties.mag<=3.8)
        .map(f=>[...f.geometry.coordinates.slice(0,2),f.properties.mag]).filter(a=>a.length===3&&a.every(Number.isFinite)),
        lines:l.features.filter(f=>f.geometry?.type==="MultiLineString").map(f=>({id:f.id,paths:f.geometry.coordinates}))};
      if(!validCatalog(c))throw Error("Catalog incomplete");
      try{fm.writeString(path,JSON.stringify(c));}catch(e){console.log(String(e));}
      return c;
    }catch(e){console.log("Star catalog: "+String(e));}
  }
  return {stars:[],lines:[]};
}
module.exports={get,validCatalog};
