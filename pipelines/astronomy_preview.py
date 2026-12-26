"""Metadata-only astronomy preview. Reuse diagnostic results; preserve local last-good."""
import argparse
import json
from datetime import datetime,timezone
from pathlib import Path
from pipelines.common.fetch import FetchClient
from pipelines.common.health import freshness
from pipelines.common.publish import stage
from pipelines.common.contracts import manifest,health
from pipelines.common.validate import digest,encode,verify
from tools.diagnose_sources import probe


def source_freshness(details, fetched_at, max_age_seconds, now=None):
    return freshness(details.get("epoch", fetched_at), max_age_seconds, now)


def dataset_key(source):
    kind=source["kind"]
    if kind=="tle": return "iss"
    if kind=="stations": return "tide-stations"
    if kind=="geojson": return "stars" if "stars" in source["name"].lower() else "constellations"
    return None


def load_last_good(root, source, key, old):
    try:
        item=old[key]
        manifest({"schema_version":1,"datasets":{key:item}})
        name=item["path"]
        if Path(name).name!=name:
            return None
        body=(root/name).read_bytes()
        if len(body)!=item["bytes"]:
            return None
        value=verify(body,item["sha256"])
        if value["source"]!=source["url"]:
            return None
        return item,value["validation"]
    except (OSError,ValueError,KeyError,TypeError):
        return None


def build_preview(root, sources, results, now=None):
    root=Path(root)
    now=now or datetime.now(timezone.utc)
    try:
        previous=json.loads((root/"manifest.json").read_text())
        manifest(previous)
        old=previous["datasets"]
    except (OSError,ValueError,KeyError,TypeError):
        old={}
    datasets,states={},{}
    by_url={r["url"]:r for r in results}
    for source in sources:
        key=dataset_key(source)
        if key is None: continue
        max_age=21600 if key=="iss" else 604800
        report=by_url.get(source["url"],{})
        state={"execution":"failure","freshness":"missing"}
        item=None
        try:
            if report.get("status")!="format_pass":
                raise ValueError("probe unsuccessful or absent")
            details=report["details"]
            fetched=report["fetched_at"]
            anchor=details.get("epoch",fetched)
            status=source_freshness(details,fetched,max_age,now)
            if status=="invalid" or freshness(fetched,max_age,now)=="invalid":
                raise ValueError("future timestamp")
            previous=load_last_good(root,source,key,old)
            if previous and "epoch" in details and "epoch" in previous[1]:
                if datetime.fromisoformat(details["epoch"]) < datetime.fromisoformat(previous[1]["epoch"]):
                    raise ValueError("regressing orbital epoch")
            value={"source":source["url"],"validation":details}
            name=key+"-"+digest(encode(value))+".json"
            item=stage(root,name,value,lambda x:None) # Only previously validated probe metadata.
            item.update(last_success=fetched,max_age_seconds=max_age)
            if "epoch" in details: item["source_epoch"]=details["epoch"]
            state["execution"]="success"
        except (OSError,ValueError,KeyError,TypeError):
            previous=load_last_good(root,source,key,old)
            if previous:
                item,details=previous
            state["failure_class"]=report.get("failure_class","validation")
        if item:
            datasets[key]=item
            anchor=details.get("epoch",item["last_success"])
            state.update(freshness=source_freshness(details,item["last_success"],max_age,now),
                         source_timestamp=anchor,max_age_seconds=max_age)
        states[key]=state
    stage(root,"manifest.json",{"schema_version":1,"datasets":datasets},manifest)
    value={"schema_version":1,"checked_at":now.isoformat(),"datasets":states}
    stage(root,"health.json",value,health)
    return value


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--report",type=Path)
    args=parser.parse_args()
    sources=json.loads(Path("config/sources.json").read_text())["sources"]
    if args.report:
        results=json.loads(args.report.read_text())["results"]
    else:
        client=FetchClient()
        results=[probe(s,client) for s in sources if dataset_key(s)]
    print(json.dumps(build_preview("preview-output",sources,results)["datasets"]))


if __name__=="__main__": main()
