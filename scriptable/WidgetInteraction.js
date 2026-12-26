// Private, explicit two-face state for native Scriptable stack actions.
// No remote state, code loading, or coordinates. Same widget kind and size
// intentionally share the selected face because Scriptable exposes no instance ID.
const KINDS=["iss-tracker","github-operations"];
const FAMILIES=["small","medium","large","extraLarge","extraLargePortrait"];
function supported(name,family){return KINDS.includes(name)&&FAMILIES.includes(family);}
function path(fm,name,family){
  if(!supported(name,family))throw Error("Unsupported HUD face");
  return fm.joinPath(fm.documentsDirectory(),"widget-face-"+name+"-"+family+".json");
}
function read(fm,name,family){
  if(!supported(name,family))return "overview";
  try{return JSON.parse(fm.readString(path(fm,name,family))).face==="details"?"details":"overview";}
  catch(_){return "overview";}
}
function accept(fm,name,family,action){
  if(!supported(name,family)||!["hud.details","hud.overview"].includes(action?.id))return false;
  const face=action.id==="hud.details"?"details":"overview";
  try{fm.writeString(path(fm,name,family),JSON.stringify({face}));
  return read(fm,name,family)===face;}catch(_){return false;}
}
function attach(stack,face){
  if(typeof stack?.setAction!=="function")return false;
  const target=face==="details"?"overview":"details";
  try{stack.setAction("Show "+target,{id:"hud."+target});return true;}
  catch(_){return false;}
}
module.exports={supported,read,accept,attach};
