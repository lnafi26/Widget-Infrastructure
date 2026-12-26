"""Manual local-only astronomy preview; no redistribution or remote publication."""
import json
from datetime import datetime,timezone
from pathlib import Path
from pipelines.common.fetch import fetch
from pipelines.common.health import freshness
from pipelines.common.publish import stage
from pipelines.common.contracts import manifest,health
from tools.diagnose_sources import validate,semantic

def source_freshness(details, fetched_at, max_age_seconds, now=None):
    """Use orbital epoch when present, retrieval time otherwise."""
    return freshness(details.get("epoch", fetched_at), max_age_seconds, now)

def main():
    root=Path("preview-output")
    datasets={}
    states={}
    config=json.loads(Path("config/sources.json").read_text())
    for source in config["sources"]:
        if source["kind"] not in ("tle","geojson","stations"): continue
        key={"tle":"iss","stations":"tide-stations"}.get(source["kind"],"stars" if "stars" in source["name"].lower() else "constellations")
        try:
            body=fetch(source["url"])
            details=validate(source["kind"],body)
            details.update(semantic(source,body))
            value={"source":source["url"],"validation":details}
            meta=stage(root,key+".json",value,lambda x:validate(source["kind"],body))
            fetched_at=datetime.now(timezone.utc).isoformat()
            max_age=21600 if key=="iss" else 604800
            meta.update(last_success=fetched_at,max_age_seconds=max_age)
            if "epoch" in details:
                meta["source_epoch"]=details["epoch"]
            datasets[key]=meta
            states[key]={"execution":"success","freshness":source_freshness(details,fetched_at,max_age)}
        except Exception as exc:
            print(key,type(exc).__name__,str(exc)[:200])
            states[key]={"execution":"failure","freshness":"missing"}
    stage(root,"manifest.json",{"schema_version":1,"datasets":datasets},manifest)
    stage(root,"health.json",{"schema_version":1,"datasets":states},health)
    print(json.dumps(states))
if __name__=="__main__": main()
