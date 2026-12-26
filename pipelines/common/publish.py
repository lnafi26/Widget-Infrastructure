"""Local atomic snapshot staging; no remote writes."""
import os
import pathlib
import tempfile
from .validate import encode,digest

def stage(root,name,value,validator):
    if not name or pathlib.Path(name).name!=name or not name.endswith(".json"):
        raise ValueError("invalid snapshot filename")
    validator(value)
    body=encode(value)
    root=pathlib.Path(root)
    root.mkdir(parents=True,exist_ok=True)
    fd,tmp=tempfile.mkstemp(dir=root)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(body)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,root/name)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    return {"path":name,"sha256":digest(body),"bytes":len(body)}
