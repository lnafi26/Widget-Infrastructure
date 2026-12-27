"""Validate deterministic personnel publication and probe wiki candidates without copying prose."""
import argparse
import json
import pathlib
import re
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILE = ROOT / "personnel/catalog.json"
HOSTS = {"marvel.fandom.com", "dc.fandom.com", "the-boys.fandom.com", "invincible.fandom.com", "vsbattles.fandom.com"}

def validate(d, root=ROOT):
    assert d["schemaVersion"] == 2
    assert d["revision"]
    ids = set()
    def asset(value):
        if value is None:
            return
        assert value["kind"] == "official-media"
        url = value["url"]
        assert re.fullmatch(r"https://(assets\.aboutamazon\.com|thewaltdisneycompany\.com)/[A-Za-z0-9_./%-]+\.(jpg|jpeg|png)", url, re.I)
        assert ".." not in url
        assert urllib.parse.urlsplit(value["source"]).scheme == "https"
        assert value["verifiedAt"]
    assert d["agencies"] and d["characters"]
    for a in d["agencies"].values():
        assert a["name"]
        for color in ("accent", "background"):
            assert re.fullmatch("[0-9a-fA-F]{6}", a[color])
        asset(a["badge"])
    for c in d["characters"]:
        assert re.fullmatch("[a-z0-9-]+", c["id"]) and c["id"] not in ids
        ids.add(c["id"])
        assert c["agency"] in d["agencies"] and c["name"] and c["continuity"]
        assert c["sources"] and all(urllib.parse.urlsplit(s["url"]).scheme=="https" for s in c["sources"])
        asset(c["portrait"])
        assert c["capabilitySource"] in {s["url"] for s in c["sources"]}
        assert c["affiliationSource"] in {s["url"] for s in c["sources"]}
        assert c["capabilities"] and c["affiliation"]
        assert c["power"]["status"] in ("verified","unverified")
        if c["power"]["status"] == "unverified":
            assert c["power"]["tier"] is None and c["power"]["reason"]
        else:
            assert c["power"]["tier"] and c["power"]["source"] and c["power"].get("revision")
        assert all(k in c["power"] for k in ("tier","attackPotency","speed","durability","forms"))
        for q in c["wiki"]:
            assert q["host"] in HOSTS and q["title"]
    return len(ids)

def probe(q, client):
    from pipelines.personnel import identity_matches, structural_summary
    query = urllib.parse.urlencode(dict(action="query",format="json",formatversion=2,redirects=1,prop="revisions|pageimages",rvprop="ids|content",rvslots="main",titles=q["title"]))
    try:
        result = client.get("https://"+q["host"]+"/api.php?"+query,limit=4*1024*1024)
        obj = json.loads(result.body)
        page = obj["query"]["pages"][0]
        if page.get("missing") or not identity_matches(page["title"],q["title"]):
            return {"status":"identity-unverified","actual_title":page.get("title")}
        rev = page["revisions"][0]
        raw = rev["slots"]["main"].get("content") or rev["slots"]["main"].get("*")
        assert isinstance(raw,str) and raw
        report = {"status":"exact-title","revision":rev["revid"],"portrait_metadata":bool(page.get("thumbnail"))}
        if q["host"]=="vsbattles.fandom.com":
            report["tier_structure"]=structural_summary(raw)
        return report
    except Exception as e:
        return {"status":"unavailable","reason":type(e).__name__}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--probe",action="store_true")
    args=ap.parse_args()
    d=json.loads(FILE.read_text())
    print("Validated",validate(d),"records")
    if args.probe:
        from pipelines.common.fetch import FetchClient
        client=FetchClient()
        for c in d["characters"]:
            for q in c["wiki"]:
                print(json.dumps({"id":c["id"],"candidate":q,**probe(q,client)}))

if __name__=="__main__":
    main()
