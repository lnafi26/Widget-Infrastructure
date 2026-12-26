// Install once manually, after reviewing. NEVER downloads code during widget rendering.
// Repository-driven preview channel; update only with an explicitly approved commit+digest.
const REPO="lnafi26/Widget-Infrastructure";
const MAX_BUNDLE=512*1024, MAX_MANIFEST=8192;
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
function utf8(s){
  if(typeof s!=="string")throw Error("Expected text");
  const b=[];
  for(const c of s){
    const n=c.codePointAt(0);
    if(n>=0xd800&&n<=0xdfff)throw Error("Invalid Unicode");
    if(n<128)b.push(n);
    else if(n<2048)b.push(192|(n>>6),128|(n&63));
    else if(n<65536)b.push(224|(n>>12),128|((n>>6)&63),128|(n&63));
    else b.push(240|(n>>18),128|((n>>12)&63),128|((n>>6)&63),128|(n&63));
  }
  return b;
}
function sha256(bytes){
  const b=bytes.slice(), bits=bytes.length*8;
  b.push(128);while(b.length%64!==56)b.push(0);
  const hi=Math.floor(bits/0x100000000),lo=bits>>>0;
  for(const n of [hi,lo])for(let i=3;i>=0;i--)b.push((n>>>(i*8))&255);
  const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],r=(x,n)=>(x>>>n)|(x<<(32-n));
  const w=new Uint32Array(64);
  for(let p=0;p<b.length;p+=64){
    for(let i=0;i<16;i++)w[i]=(b[p+4*i]<<24)|(b[p+4*i+1]<<16)|(b[p+4*i+2]<<8)|b[p+4*i+3];
    for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(r(x,7)^r(x,18)^(x>>>3))+w[i-7]+(r(y,17)^r(y,19)^(y>>>10)))>>>0;}
    let [a,c,d,e,f,g,h,j]=H;
    for(let i=0;i<64;i++){
      const t1=(j+(r(f,6)^r(f,11)^r(f,25))+((f&g)^(~f&h))+K[i]+w[i])>>>0;
      const t2=((r(a,2)^r(a,13)^r(a,22))+((a&c)^(a&d)^(c&d)))>>>0;
      j=h;h=g;g=f;f=(e+t1)>>>0;e=d;d=c;c=a;a=(t1+t2)>>>0;
    }
    [a,c,d,e,f,g,h,j].forEach((n,i)=>H[i]=(H[i]+n)>>>0);
  }
  return H.map(n=>n.toString(16).padStart(8,"0")).join("");
}
function tokenParts(token){
  const m=/^([0-9a-f]{40}):([0-9a-f]{64})$/.exec(typeof token==="string"?token.trim():"");
  if(!m)throw Error("Expected commit:manifest SHA-256");
  return {commit:m[1],digest:m[2]};
}
function parseManifest(token,text){
  const p=tokenParts(token);
  if(typeof text!=="string"||text.length>MAX_MANIFEST)throw Error("Invalid manifest size");
  const b=utf8(text);
  if(b.length>MAX_MANIFEST||sha256(b)!==p.digest)throw Error("Manifest digest mismatch");
  const m=JSON.parse(text);
  if(!m||m.schema!==1||m.channel!=="preview"||typeof m.version!=="string"||!/^[a-z0-9.-]{1,40}$/.test(m.version))throw Error("Unsupported release");
  const f=m.bundle;
  if(!f||f.path!=="release/preview/widget-bundle.js"||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>MAX_BUNDLE||typeof f.sha256!=="string"||!/^[0-9a-f]{64}$/.test(f.sha256))throw Error("Invalid bundle metadata");
  if(!m.entries||Array.isArray(m.entries)||typeof m.entries!=="object")throw Error("Invalid entry registry");
  const keys=Object.keys(m.entries);
  if(keys.length<1||keys.length>32||keys.some(k=>!/^[a-z][a-z0-9-]{0,39}$/.test(k)||!["widget","refresh"].includes(m.entries[k])))throw Error("Invalid entries");
  return m;
}
function verifyBundle(m,text){
  if(typeof text!=="string"||text.length>MAX_BUNDLE)throw Error("Invalid bundle size");
  const b=utf8(text);
  if(b.length!==m.bundle.bytes||sha256(b)!==m.bundle.sha256)throw Error("Bundle verification failed");
  return true;
}
function allowEntry(m,key,mode){return typeof key==="string"&&Object.prototype.hasOwnProperty.call(m.entries,key)&&m.entries[key]===mode;}
function createReleaseStore(fm){
  const root=fm.joinPath(fm.documentsDirectory(),"WidgetRelease-v1");
  const path=n=>fm.joinPath(root,n);
  function filename(token,m){return tokenParts(token).commit+"-"+m.bundle.sha256+".js";}
  function readSlot(slot){
    try{
      const raw=fm.readString(path("active-"+slot+".json"));
      if(raw.length>MAX_MANIFEST*2)throw Error("Invalid record");
      const rec=JSON.parse(raw);
      if(!Number.isSafeInteger(rec.seq)||rec.seq<1)throw Error("Invalid sequence");
      const m=parseManifest(rec.token,rec.manifest),file=path(filename(rec.token,m));
      verifyBundle(m,fm.readString(file));
      return {...rec,m,file,slot};
    }catch(_){return null;}
  }
  function records(){return [readSlot(0),readSlot(1)].filter(Boolean).sort((a,b)=>b.seq-a.seq);}
  function activate(token,manifest,source){
    const m=parseManifest(token,manifest);verifyBundle(m,source);
    const before=records(),latest=before[0];
    if(latest&&latest.token===token.trim())return latest;
    const seq=(latest?.seq||0)+1;if(!Number.isSafeInteger(seq))throw Error("Invalid generation");
    if(!fm.fileExists(root))fm.createDirectory(root,true);
    const file=path(filename(token,m));
    let already=false;
    try{already=verifyBundle(m,fm.readString(file));}catch(_){}
    if(!already)fm.writeString(file,source);
    verifyBundle(m,fm.readString(file));
    // Publish only after the immutable versioned bundle verifies. Keep the other slot.
    const slot=latest?1-latest.slot:0,rec={seq,token:token.trim(),manifest};
    fm.writeString(path("active-"+slot+".json"),JSON.stringify(rec));
    const active=readSlot(slot);
    if(!active||active.seq!==seq||active.token!==rec.token)throw Error("Activation failed");
    return active;
  }
  function rollback(){
    const [active,previous]=records();
    if(!active||!previous||active.token===previous.token)throw Error("No verified previous release");
    return activate(previous.token,previous.manifest,fm.readString(previous.file));
  }
  return {records,activate,rollback};
}
// END TESTABLE CORE
const store=createReleaseStore(FileManager.local());
async function message(title,body){
  const a=new Alert();a.title=title;a.message=body;a.addAction("OK");await a.presentAlert();
}
async function getPinned(commit,path,max){
  const url="https://raw.githubusercontent.com/"+REPO+"/"+commit+"/"+path;
  const r=new Request(url);r.timeoutInterval=15;r.onRedirect=()=>null;
  const text=await r.loadString();
  if(r.response.statusCode!==200||r.response.url!==url||typeof text!=="string"||text.length>max||utf8(text).length>max)throw Error("Repository download failed");
  return text;
}
async function install(){
  const a=new Alert();a.title="Install reviewed preview";a.message="Paste the exact commit:manifest SHA-256 token supplied for a reviewed release. No floating branch or automatic updates.";
  a.addTextField("Release token","");a.addAction("Verify");a.addCancelAction("Cancel");
  if(await a.presentAlert()!==0)return;
  const token=a.textFieldValue(0).trim(),p=tokenParts(token);
  const manifest=await getPinned(p.commit,"release/preview/manifest.json",MAX_MANIFEST),m=parseManifest(token,manifest);
  const source=await getPinned(p.commit,m.bundle.path,MAX_BUNDLE);verifyBundle(m,source);
  const confirm=new Alert();confirm.title="Activate verified preview?";
  confirm.message=m.version+"\n"+p.commit+"\n"+Object.keys(m.entries).join(", ")+"\n\nOnly activate code you reviewed. Hashes check integrity, not author identity. Existing widgets stay untouched.";
  confirm.addAction("Activate");confirm.addCancelAction("Cancel");
  if(await confirm.presentAlert()!==0)return;
  store.activate(token,manifest,source);
  await message("Installed",m.version+" is verified locally. Run Refresh weather or Refresh all, then add a Scriptable widget using this launcher.");
}
async function run(key,mode,shortcut=null){
  const active=store.records()[0];
  if(!active)throw Error("No verified preview installed");
  if(!allowEntry(active.m,key,mode))throw Error("Unknown or disallowed widget parameter");
  // Absolute local path; no eval, no remote execution and no unverified file.
  const bundle=importModule(active.file);
  if(!bundle||typeof bundle.run!=="function")throw Error("Invalid local bundle");
  await bundle.run(key,{widgetParameter:key,shortcutParameter:shortcut});
}
async function main(){
  if(config.runsInWidget){await run(args.widgetParameter,"widget");return;}
  const shortcut=args.shortcutParameter;
  if(shortcut==="refresh"||shortcut==="refresh:all"){await run("refresh","refresh",shortcut==="refresh:all"?"all":"weather");return;}
  const a=new Alert();a.title="Widget Repository Launcher";
  const versions=store.records();a.message=versions[0]?"Active: "+versions[0].m.version+" ("+tokenParts(versions[0].token).commit.slice(0,8)+")":"No preview installed";
  ["Install / update","Rollback","Refresh weather","Refresh all (weather, ISS, tide)","Preview a widget"].forEach(x=>a.addAction(x));a.addCancelAction("Cancel");
  const choice=await a.presentSheet();
  if(choice===0)await install();
  if(choice===1){const p=store.rollback();await message("Rolled back",p.m.version+" ("+tokenParts(p.token).commit.slice(0,8)+")");}
  if(choice===2){await run("refresh","refresh");return;}
  if(choice===3){await run("refresh","refresh","all");return;}
  if(choice===4&&versions[0]){
    const keys=Object.keys(versions[0].m.entries).filter(k=>allowEntry(versions[0].m,k,"widget"));
    const b=new Alert();b.title="Preview";keys.forEach(k=>b.addAction(k));b.addCancelAction("Cancel");
    const selected=await b.presentSheet();if(selected>=0){await run(keys[selected],"widget");return;}
  }
  Script.complete();
}
try{await main();}catch(e){
  if(config.runsInWidget){const w=new ListWidget();w.addText("Widget preview unavailable");w.addText("Open launcher in Scriptable");w.refreshAfterDate=new Date(Date.now()+15*60000);Script.setWidget(w);}
  else await message("Widget launcher",String(e.message||e).slice(0,180));
  Script.complete();
}
