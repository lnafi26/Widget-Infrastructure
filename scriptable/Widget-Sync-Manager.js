// Manual review-only staging prototype. Never executes downloaded code.
const repo="lnafi26/Widget-Infrastructure";
const fm=FileManager.local();
const dir=fm.joinPath(fm.documentsDirectory(),"Widget-Infrastructure-Staging");
if(!fm.fileExists(dir))fm.createDirectory(dir,true);
const alert=new Alert();
alert.title="Widget Sync Manager";
alert.message="Review releases or stage a development preview. No installed scripts are overwritten.";
alert.addAction("Open approved releases");
alert.addAction("Stage Operations HUD preview");
alert.addCancelAction("Cancel");
const choice=await alert.presentSheet();
if(choice===0) Safari.open("https://github.com/"+repo+"/releases");
if(choice===1){
  const confirm=new Alert();
  confirm.title="Unreleased development preview";
  confirm.message="Stage a copy from main for inspection only. This is not a verified release.";
  confirm.addAction("Stage");confirm.addCancelAction("Cancel");
  if(await confirm.presentAlert()===0){
    const req=new Request("https://raw.githubusercontent.com/"+repo+"/main/scriptable/GitHub-Operations-HUD.js");
    req.timeoutInterval=15;
    const source=await req.loadString();
    if(!source||source.length>100000||source.trim().startsWith("<"))throw Error("Invalid preview");
    const path=fm.joinPath(dir,"GitHub-Operations-HUD-"+Date.now()+".txt");
    fm.writeString(path,source);
    await QuickLook.present(path);
  }
}
Script.complete();
