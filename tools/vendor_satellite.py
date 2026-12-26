"""Package the pinned satellite.js 5.0.0 ESM source into local module factories.
Only the exact import/export forms in this reviewed snapshot are accepted.
"""
import json
import re
from pathlib import PurePosixPath
import posixpath

def satellite_module(sources):
    def resolve(path, spec):
        if not spec.startswith('.'):
            raise ValueError("External import")
        name=posixpath.normpath(posixpath.join(posixpath.dirname(path),spec))
        if not name.endswith('.js'): name+='.js'
        if name not in sources: raise ValueError("Unknown module: "+name)
        return json.dumps(name)
    def transform(path,text):
        names=[]
        def imp(m):
            clause=m[1].strip()
            target=resolve(path,m[2])
            if clause.startswith('{'):
                return "const "+re.sub(r'\bas\b',':',clause)+" = req("+target+");"
            if clause.startswith('* as '):
                return "const "+clause[5:]+" = req("+target+");"
            if re.fullmatch(r'\w+',clause):
                return "const "+clause+" = req("+target+").default;"
            raise ValueError("Unsupported import "+clause)
        def reexport(m):
            for entry in m[1].split(','):
                if not entry.strip():continue
                match=re.fullmatch(r'\s*(\w+)\s+as\s+(\w+)\s*',entry)
                if not match:raise ValueError("Unsupported reexport")
                names.append((match[2],"req("+resolve(path,m[2])+")."+match[1]))
            return ""
        def default(m):
            names.append(("default",m[1]));return "function "+m[1]
        def named(m):
            names.append((m[2],m[2]));return m[1]+" "+m[2]
        def exportlist(m):
            cleaned=re.sub(r'//[^\n]*','',m[1])
            for item in cleaned.split(','):
                item=item.strip()
                if not item:continue
                if not re.fullmatch(r'\w+',item):raise ValueError("Unsupported export "+item)
                names.append((item,item))
            return ""
        text=re.sub(r'^import\s+([\s\S]+?)\s+from\s+[\'"]([^\'"]+)[\'"];',imp,text,flags=re.M)
        text=re.sub(r'^export\s*\{([^}]+)\}\s*from\s*[\'"]([^\'"]+)[\'"];',reexport,text,flags=re.M)
        text=re.sub(r'^export default function (\w+)',default,text,flags=re.M)
        text=re.sub(r'^export (function|const) (\w+)',named,text,flags=re.M)
        text=re.sub(r'^export\s*\{([\s\S]*?)\};',exportlist,text,flags=re.M)
        if re.search(r'^\s*(import|export)\s',text,re.M):raise ValueError("Unprocessed import/export in "+path)
        return text+"\n"+ "\n".join("exports["+json.dumps(n)+"] = "+v+";" for n,v in names)
    out=["const satFactories=Object.create(null),satCache=Object.create(null);"]
    for path,text in sorted(sources.items()):
        out.append("satFactories["+json.dumps(path)+"] = function(exports,req){\n"+transform(path,text)+"\n};")
    out.append("""function satRequire(name){
  if(Object.prototype.hasOwnProperty.call(satCache,name))return satCache[name];
  if(!Object.prototype.hasOwnProperty.call(satFactories,name))throw Error("Unknown satellite module");
  const e={};satCache[name]=e;satFactories[name](e,satRequire);return e;
}
module.exports=satRequire("src/index.js");""")
    return "\n".join(out)
