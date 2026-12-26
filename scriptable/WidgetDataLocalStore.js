// Private Scriptable filesystem adapter. Never uses iCloud or uploads local data.
// Two-slot snapshots and advisory per-key leases; not an atomic OS lock.
function createStore(fm){
  const dir=fm.joinPath(fm.documentsDirectory(),"WidgetData-v1");
  const path=(key,slot)=>{
    if(!/^[a-zA-Z0-9.,_-]{1,120}$/.test(key)||![0,1].includes(slot))throw Error("invalid dataset path");
    return fm.joinPath(dir,key+"."+slot+".json");
  };
  const attempt=key=>{
    if(!/^[a-zA-Z0-9.,_-]{1,120}$/.test(key))throw Error("invalid dataset path");
    return fm.joinPath(dir,key+".attempt.json");
  };
  function readAttempt(key){try{return JSON.parse(fm.readString(attempt(key)));}catch(_){return null;}}
  function saveAttempt(key,value){
    if(!fm.fileExists(dir))fm.createDirectory(dir,true);
    fm.writeString(attempt(key),JSON.stringify(value));
  }
  return {
    claim(key,now,interval,force=false){
      const prev=readAttempt(key);
      if(prev&&(prev.until>now||(prev.retryAt>now&&!(force&&prev.success===true&&now-prev.at>=60000))))return null;
      const token=String(now)+"-"+Math.random().toString(36).slice(2);
      saveAttempt(key,{token,at:now,until:now+30000,retryAt:now+Math.max(60000,interval)});
      return readAttempt(key)?.token===token?token:null;
    },
    owns(key,token,now){const a=readAttempt(key);return a?.token===token&&a.until>=now;},
    finish(key,token,now,success){
      const a=readAttempt(key);
      if(a?.token===token)saveAttempt(key,{...a,until:now,success,retryAt:success?Math.min(a.retryAt,now+60000):a.retryAt});
    },
    read(key,slot){try{return JSON.parse(fm.readString(path(key,slot)));}catch(_){return null;}},
    write(key,slot,value){
      if(!fm.fileExists(dir))fm.createDirectory(dir,true);
      fm.writeString(path(key,slot),JSON.stringify(value));
    }
  };
}
module.exports={createStore};
