"""Bounded, read-only source probes. No response bodies are published."""
import argparse
import concurrent.futures
import datetime as dt
import json
import pathlib
import time
import urllib.request
import urllib.parse
import math
import re
import struct
from pipelines.common.fetch import FetchClient, FetchError
from pipelines.lunar import frame_url, jpeg_dimensions
from pipelines.personnel import ROSTER, field_values, identity_matches, structural_summary

ROOT = pathlib.Path(__file__).resolve().parents[1]
LIMIT = 16 * 1024 * 1024

def validate(kind, body):
    if kind == "jpeg":
        width,height = jpeg_dimensions(body)
        assert (width,height)==(730,730), "unexpected lunar frame dimensions"
        return {"width":width,"height":height}
    elif kind == "png":
        assert body.startswith(b"\x89PNG\r\n\x1a\n") and body.endswith(b"IEND\xaeB\x60\x82"), "invalid PNG markers"
    elif kind == "tle":
        lines = body.decode("ascii").splitlines()
        a, b = [line for line in lines if line.startswith(("1 ", "2 "))]
        for line in (a,b):
            assert len(line) == 69 and line[2:7] == "25544", "invalid ISS TLE"
            assert sum(int(c) if c.isdigit() else int(c == "-") for c in line[:68]) % 10 == int(line[68]), "TLE checksum"
        year = 2000 + int(a[18:20])
        epoch = dt.datetime(year,1,1,tzinfo=dt.timezone.utc) + dt.timedelta(days=float(a[20:32])-1)
        age = (dt.datetime.now(dt.timezone.utc)-epoch).total_seconds()/3600
        assert -24 <= age <= 72, "TLE epoch outside freshness window"
        return {"epoch":epoch.isoformat(),"age_hours":round(age,2)}
    elif kind in ("json","geojson","stations"):
        obj = json.loads(body)
        assert isinstance(obj,(dict,list)) and obj, "empty JSON"
        if isinstance(obj,dict):
            assert not obj.get("error") and not obj.get("errors"), "API error"
        if kind == "geojson":
            assert obj.get("type") == "FeatureCollection" and obj.get("features"), "missing features"
            return {"records":len(obj["features"])}
        if kind == "stations":
            assert obj.get("stations"), "missing stations"
            return {"records":len(obj["stations"])}
        return {"top_level_keys":list(obj)[:20] if isinstance(obj,dict) else [],"records":len(obj) if isinstance(obj,list) else None}
    elif kind == "js":
        text = body.decode("utf-8")
        assert len(text)>1000 and not text.lstrip().startswith("<"), "not plausible JavaScript"
    elif kind == "html":
        assert b"<html" in body.lower() or b"<!doctype html" in body.lower(), "not HTML"
    else:
        raise ValueError("unknown source type")
    return {}

def semantic(source, body):
    kind = source["kind"]
    if kind == "png":
        width,height = struct.unpack(">II",body[16:24])
        assert (width,height)==(1024,512), "unexpected Earth texture dimensions"
        return {"width":width,"height":height}
    if kind == "geojson":
        obj=json.loads(body)
        def point(p):
            return len(p)>=2 and all(isinstance(x,(int,float)) and math.isfinite(x) for x in p[:2]) and -180<=p[0]<=180 and -90<=p[1]<=90
        for f in obj["features"]:
            g=f["geometry"]
            if "stars" in source["name"].lower():
                assert g["type"]=="Point" and point(g["coordinates"]), "invalid star coordinates"
                assert math.isfinite(float(f["properties"]["mag"])), "invalid magnitude"
            else:
                assert g["type"]=="MultiLineString" and all(len(line)>=2 and all(point(p) for p in line) for line in g["coordinates"]), "invalid constellation geometry"
        return {"validated_features":len(obj["features"])}
    if kind == "predictions":
        rows=json.loads(body)["predictions"]
        assert len(rows)>=4, "insufficient predictions"
        times=[dt.datetime.fromisoformat(x["t"]) for x in rows]
        assert times==sorted(set(times)), "unordered or duplicate predictions"
        assert all(x["type"] in ("H","L") and math.isfinite(float(x["v"])) for x in rows), "invalid tide records"
        assert {x["type"] for x in rows}=={"H","L"}, "missing high or low tides"
        return {"records":len(rows),"first":rows[0]["t"],"last":rows[-1]["t"]}
    if kind == "wiki":
        obj=json.loads(body)
        assert not obj.get("error"), "wiki API error"
        pages=obj["query"]["pages"]
        page=next(iter(pages.values()))
        assert "missing" not in page and "invalid" not in page, "page not found"
        if source.get("expected_title") and not identity_matches(page["title"], source["expected_title"]):
            raise ValueError("unexpected canonical identity")
        rev=page["revisions"][0]
        raw=rev.get("slots",{}).get("main",{}).get("*") or rev.get("*")
        assert isinstance(raw,str) and len(raw)>200, "missing revision text"
        fields={}
        if "vsbattles" in source["name"]:
            # Wiki links and bold markup can wrap the label itself.
            for line in raw.splitlines():
                plain=re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]",r"\2",line)
                plain=re.sub(r"\x27{2,}","",plain.replace("[[","").replace("]]",""))
                match=re.match(r"(?i)^\s*[*| ]*Tier\s*[:=]\s*(.+)",plain)
                if match:
                    fields["tier_label_detected"]=True
                    break
        for label in ("Tier","Real Name","Reality","Status","Powers and Abilities","Attack Potency","Speed","Durability"):
            m=re.search(r"(?im)^\s*(?:[|*]+\s*)?"+r"\x27*"+re.escape(label)+r"(?:\x27*\s*[:=]|\s*[:=]\x27*)\s*(.+)",raw)
            fields[label]=bool(m) or (label=="Tier" and fields.get("tier_label_detected",False))
        if "vsbattles" in source["name"]:
            fields["Tier"] = bool(field_values(raw,"Tier")) or fields["Tier"]
            fields["tier_structure"] = structural_summary(raw)
        return {"title":page["title"],"revision":rev.get("revid"),"revision_bytes":len(raw.encode()),"fields":fields,"portrait_metadata":bool(page.get("thumbnail"))}
    if kind == "edith_rows":
        obj=json.loads(body)
        rows=obj["rows"]
        assert rows and isinstance(rows[0]["row"],dict), "no dataset records"
        return {"sample_rows":len(rows),"columns":list(rows[0]["row"])}
    return {}

def probe(source, client=None):
    result = {**source,"status":"failed"}
    start = time.monotonic()
    phase = "retrieval"
    try:
        response = (client or FetchClient()).get(source["url"],limit=LIMIT)
        body=response.body
        result.update(http_status=response.status,content_type=response.content_type, final_url=response.final_url,fetched_at=response.fetched_at,bytes=len(body))
        phase = "validation"
        result["details"] = validate(source["kind"],body) if source["kind"] not in ("predictions","wiki","edith_rows") else {}
        result["details"].update(semantic(source,body))
        result["status"] = "format_pass"
    except FetchError as exc:
        result.update(error=str(exc),failure_class=exc.category)
        if exc.status is not None:
            result["http_status"]=exc.status
    except Exception as exc:
        # Never log exception data that might contain raw source content.
        result.update(error=type(exc).__name__,failure_class=phase)
    result["elapsed_seconds"] = round(time.monotonic()-start,2)
    return result

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--nasa-only",action="store_true")
    args=parser.parse_args()
    sources = json.loads((ROOT/"config/sources.json").read_text())["sources"]
    now=dt.datetime.now(dt.timezone.utc)
    dates = (now, now+dt.timedelta(hours=24),
             dt.datetime(2027,1,1,tzinfo=dt.timezone.utc),
             dt.datetime(2027,12,31,23,tzinfo=dt.timezone.utc))
    for date in dates:
        try:
            url=frame_url(date)
        except ValueError:
            continue
        sources.append(dict(group="lunar",name="NASA hourly "+date.isoformat(),kind="jpeg",url=url))
    query=dict(product="predictions",application="WidgetInfrastructure",begin_date=now.strftime("%Y%m%d"),end_date=(now+dt.timedelta(days=2)).strftime("%Y%m%d"),datum="MLLW",station="8518750",time_zone="gmt",units="english",interval="hilo",format="json")
    sources.append(dict(group="tide",name="NOAA Battery reference predictions",kind="predictions",url="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?"+urllib.parse.urlencode(query)))
    for title, pair in ROSTER.items():
        for host, expected in zip(("marvel","vsbattles"),pair):
            query=dict(action="query",format="json",redirects=1,prop="revisions|pageimages",rvprop="ids|content",rvslots="main",titles=expected)
            sources.append(dict(group="shield",name=host+" candidate "+title,kind="wiki",expected_title=expected,url="https://"+host+".fandom.com/api.php?"+urllib.parse.urlencode(query)))
    sources.append(dict(group="shield",name="EDITH sample rows candidate",kind="edith_rows",url="https://datasets-server.huggingface.co/first-rows?dataset=Tomionkkas%2Fedith-marvel-corpus&config=default&split=train"))
    if args.nasa_only:
        sources=[s for s in sources if s["name"].startswith("NASA ")]
    client=FetchClient()
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda source: probe(source,client),sources))
    report = {"checked_at":dt.datetime.now(dt.timezone.utc).isoformat(),"results":results}
    out = ROOT/"diagnostic-report.json"
    out.write_text(json.dumps(report,indent=2)+"\n")
    for item in results:
        print(item["status"],item["name"],item.get("error",""),json.dumps(item.get("details",{})))
    print("Format checks:",sum(x["status"]=="format_pass" for x in results),"/",len(results))
    # Full diagnostics report source failures as findings; focused NASA migration gate fails closed.
    if args.nasa_only and any(x["status"]!="format_pass" for x in results):
        raise SystemExit(1)

if __name__ == "__main__":
    main()
