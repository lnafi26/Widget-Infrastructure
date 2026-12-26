// Private Scriptable filesystem adapter. Never uses iCloud or uploads local data.
// Writer uses two slots; this is not a cross-process lock.
function createStore(fm){
  const dir=fm.joinPath(fm.documentsDirectory(),"WidgetData-v1");
  const path=(key,slot)=>{
    if(!/^[a-zA-Z0-9.,_-]{1,120}$/.test(key)||![0,1].includes(slot))throw Error("invalid dataset path");
    return fm.joinPath(dir,key+"."+slot+".json");
  };
  return {
    read(key,slot){try{return JSON.parse(fm.readString(path(key,slot)));}catch(_){return null;}},
    write(key,slot,value){
      if(!fm.fileExists(dir))fm.createDirectory(dir,true);
      fm.writeString(path(key,slot),JSON.stringify(value));
    }
  };
}
module.exports={createStore};
