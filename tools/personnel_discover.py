"""Discovery-only adapters. Never writes the active catalog or downloads portraits."""
import argparse
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGISTRY = json.loads((ROOT / "personnel/sources.json").read_text())
LIMIT = 8 * 1024 * 1024

def norm(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())

def row(source, agency, key, name, **extra):
    return {"id": key, "source": source, "agency": agency, "name": name,
            "status": "review-required", **extra}

def mcu_candidates(data):
    if not isinstance(data, list):
        raise ValueError("Expected MCUAPI character array")
    result = []
    for item in data:
        if item.get("continuity") != "MCU" or item.get("multiverse_designation") != "Earth-616" or item.get("variant_of") is not None:
            continue
        if type(item.get("id")) is not int or not item.get("name"):
            continue
        result.append(row(REGISTRY["mcu"]["snapshot"], "shield", "mcuapi:"+str(item["id"]),
                          item["name"], alias=item.get("alias"), continuity="MCU", designation="Earth-616"))
    return result

def tv_candidates(data, show_id):
    spec = REGISTRY["tvmaze"]["shows"][str(show_id)]
    if (str(data.get("id")) != str(show_id) or data.get("name") != spec["name"]
        or data.get("type") != spec["type"] or not str(data.get("premiered","")).startswith(str(spec["year"]))
        or (data.get("webChannel") or {}).get("name") != "Prime Video"):
        raise ValueError("Unexpected show identity")
    result = []
    for item in data["_embedded"]["cast"]:
        ch = item.get("character") or {}
        if type(ch.get("id")) is int and ch.get("name"):
            result.append(row("https://www.tvmaze.com/shows/"+str(show_id), spec["agency"],
                              "tvmaze:"+str(show_id)+":"+str(ch["id"]), ch["name"], continuity=spec["name"]))
    return result

def dcu_candidates():
    return [row(x["source"], "argus", "dcu:"+norm(x["name"]), x["name"], continuity="DCU", title=x["title"])
            for x in REGISTRY["dcu"]["candidates"]]

def review_queue(candidates, catalog):
    unique = {}
    for c in candidates:
        if c["id"] in unique and unique[c["id"]] != c:
            raise ValueError("Conflicting source identity")
        unique[c["id"]] = c
    active = {}
    for p in catalog["characters"]:
        for n in [p["name"], p.get("identity"), *p.get("aliases", [])]:
            if norm(n):
                active.setdefault((p["agency"], norm(n)), set()).add(p["id"])
    result = []
    for c in sorted(unique.values(), key=lambda x:x["id"]):
        matches = active.get((c["agency"], norm(c["name"])), set())
        alias_matches = active.get((c["agency"], norm(c.get("alias"))), set()) - matches
        result.append(dict(c, possibleActiveIds=sorted(matches), possibleAliasCollisions=sorted(alias_matches),
                           status="possible-existing" if matches else "review-required"))
    return result

def read_file(path):
    if path.stat().st_size > LIMIT:
        raise ValueError("Input too large")
    return json.loads(path.read_text())

def get(url):
    # Only exact registry endpoints provided by main; do not follow redirects.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    with urllib.request.build_opener(NoRedirect()).open(
        urllib.request.Request(url, headers={"User-Agent":"PersonnelHUDDiscovery/1.0", "Accept":"application/json"}), timeout=15
    ) as response:
        body = response.read(LIMIT+1)
        if len(body)>LIMIT:
            raise ValueError("Response too large")
        return json.loads(body)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--mcu-file",type=pathlib.Path)
    ap.add_argument("--tvmaze-file",action="append",nargs=2,metavar=("SHOW_ID","FILE"),default=[])
    ap.add_argument("--live",action="store_true",help="Fetch pinned MCUAPI snapshot and approved TVmaze shows")
    args=ap.parse_args()
    candidates=dcu_candidates()
    errors=[]
    if args.mcu_file:
        candidates.extend(mcu_candidates(read_file(args.mcu_file)))
    elif args.live:
        try:
            url=REGISTRY["mcu"]["snapshot"].replace("https://github.com/","https://raw.githubusercontent.com/").replace("/blob/","/")
            candidates.extend(mcu_candidates(get(url)))
        except Exception as exc:
            errors.append({"source":"MCUAPI","error":type(exc).__name__})
    supplied=set()
    for key,path in args.tvmaze_file:
        supplied.add(key)
        candidates.extend(tv_candidates(read_file(pathlib.Path(path)),key))
    if args.live:
        for key in REGISTRY["tvmaze"]["shows"]:
            if key in supplied: continue
            try:
                candidates.extend(tv_candidates(get("https://api.tvmaze.com/shows/"+key+"?embed=cast"),key))
            except Exception as exc:
                errors.append({"source":"TVmaze:"+key,"error":type(exc).__name__})
    catalog=json.loads((ROOT/"personnel/catalog.json").read_text())
    print(json.dumps({"discoveryOnly":True,"errors":errors,"candidates":review_queue(candidates,catalog)},indent=2))
    return 1 if errors else 0

if __name__=="__main__":
    raise SystemExit(main())
