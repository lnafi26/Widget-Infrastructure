"""Bounded, read-only source probes. No response bodies are published."""
import concurrent.futures
import datetime as dt
import json
import pathlib
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
LIMIT = 16 * 1024 * 1024

def validate(kind, body):
    if kind == "jpeg":
        assert body.startswith(b"\xff\xd8") and body.endswith(b"\xff\xd9"), "invalid JPEG markers"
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

def probe(source):
    result = {**source,"status":"failed"}
    start = time.monotonic()
    try:
        req = urllib.request.Request(source["url"],headers={"User-Agent":"Widget-Infrastructure/0.1 source diagnostics","Accept-Encoding":"identity"})
        with urllib.request.urlopen(req,timeout=20) as response:
            result.update(http_status=response.status,content_type=response.headers.get("Content-Type"),final_url=response.geturl())
            body = response.read(LIMIT+1)
        if len(body)>LIMIT:
            raise ValueError("response exceeds byte limit")
        result["bytes"] = len(body)
        result["details"] = validate(source["kind"],body)
        result["status"] = "format_pass"
    except Exception as exc:
        result["error"] = str(exc)[:300]
        if hasattr(exc,"code"):
            result["http_status"] = exc.code
    result["elapsed_seconds"] = round(time.monotonic()-start,2)
    return result

def main():
    sources = json.loads((ROOT/"config/sources.json").read_text())["sources"]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(probe,sources))
    report = {"checked_at":dt.datetime.now(dt.timezone.utc).isoformat(),"results":results}
    out = ROOT/"diagnostic-report.json"
    out.write_text(json.dumps(report,indent=2)+"\n")
    for item in results:
        print(item["status"],item["name"],item.get("error",""))
    print("Format checks:",sum(x["status"]=="format_pass" for x in results),"/",len(results))
    # Source failures are findings, not runner failures.

if __name__ == "__main__":
    main()
