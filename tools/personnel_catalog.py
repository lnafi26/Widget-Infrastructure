"""Validate deterministic personnel publication and probe wiki candidates without copying prose."""
import argparse
from datetime import date
import json
import pathlib
import re
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILE = ROOT / "personnel/catalog.json"
HOSTS = {"marvelcinematicuniverse.fandom.com", "dc.fandom.com", "the-boys.fandom.com", "invincible.fandom.com", "vsbattles.fandom.com"}

LORE_HOSTS = {"shield":"marvelcinematicuniverse.fandom.com", "argus":"dc.fandom.com", "fbsa":"the-boys.fandom.com", "gda":"invincible.fandom.com"}

def wiki_url(q):
    return "https://" + q["host"] + "/wiki/" + urllib.parse.quote(q["title"].replace(" ", "_"), safe="()")

def validate(d, root=ROOT):
    assert d["schemaVersion"] == 2
    assert d["profileSchemaVersion"] == 2
    assert d["revision"]
    ids = set()
    def asset(value):
        if value is None:
            return
        assert value["kind"] == "official-media"
        url = value["url"]
        assert url in {"https://cosmicbook.news/wp-content/uploads/2025/05/thunderbolts-sentry-concept-art1.jpg", "https://propstoreauction.com/images/lot/7496/749608_xl.jpg?ts=1759935253", "https://images.thedirect.com/media/photos/ARUGS_DCU.jpg", "https://cdn.ariseworlds.com/46118410-70fb-4ac4-925c-44e880ff736c/media/xi3M3rxeYR.webp"} or url in ["https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Guy_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Mr_Terrific_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://i0.wp.com/pocculture.com/wp-content/uploads/2025/06/SPRMAN_Character_Art_Hawkgirl_Instavert_1638x2048_DOM-min.jpg?resize=819%2C1024&ssl=1","https://www.awn.com/sites/default/files/styles/original/public/image/attached/1061811-invis2fg00105818still1273000-1280.jpg?itok=SpO_6BPL"] or re.fullmatch(r"https://disney\.images\.edge\.bamgrid\.com/ripcut-delivery/v2/variant/disney/[A-F0-9]{64}/compose\?format=webp&width=2560", url) or re.fullmatch(r"https://(assets\.aboutamazon\.com|thewaltdisneycompany\.com)/[A-Za-z0-9_./%-]+\.(jpg|jpeg|png)", url, re.I)
        assert ".." not in url
        assert urllib.parse.urlsplit(value["source"]).scheme == "https"
        assert value["verifiedAt"]
        if "crop" in value:
            x,y,w,h = value["crop"]
            assert 0 <= x and 0 <= y and 0 < w and 0 < h and x+w <= 1 and y+h <= 1
        if "focus" in value:
            assert len(value["focus"]) == 2 and all(isinstance(n, (int,float)) and 0 <= n <= 1 for n in value["focus"])
        if "zoom" in value:
            assert 1 <= value["zoom"] <= 2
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
        assert c["franchise"] in {"shield":{"Marvel (MCU)"},"argus":{"DC (DCU)"},"fbsa":{"The Boys (TV)","Gen V (TV)"},"gda":{"Invincible"}}[c["agency"]]
        assert c["identity"] is None or isinstance(c["identity"],str) and c["identity"].strip()
        for key in ("aliases","affiliations","capabilityList"):
            values=c[key]
            assert isinstance(values,list) and all(isinstance(v,str) and v.strip()==v and v for v in values)
            assert len({v.casefold() for v in values})==len(values)
        assert c["affiliations"] and c["capabilityList"]
        assert c["affiliation"] == "; ".join(c["affiliations"])
        assert c["capabilities"] == "; ".join(c["capabilityList"])
        for evidence, values in (("aliasSources","aliases"),("capabilitySources","capabilityList"),("affiliationSources","affiliations")):
            assert [x["value"] for x in c[evidence]] == c[values]
            assert all(x["source"] in {s["url"] for s in c["sources"]} for x in c[evidence])
        if c.get("identitySource"):
            assert c["identitySource"] in {s["url"] for s in c["sources"]}
        assert c["sources"] and all(urllib.parse.urlsplit(s["url"]).scheme=="https" for s in c["sources"])
        asset(c["portrait"])
        assert c["capabilitySource"] in {s["url"] for s in c["sources"]}
        assert c["affiliationSource"] in {s["url"] for s in c["sources"]}
        assert c["capabilities"] and c["affiliation"]
        assert c["power"]["status"] in ("verified","unverified")
        if c["power"]["status"] == "unverified":
            assert c["power"]["tier"] is None and c["power"]["reason"]
        else:
            power_record = c["power"]
            assert power_record["tier"] and power_record["source"]
            # A dated direct public profile observation is distinct from an API revision.
            if power_record.get("verification") == "live-profile":
                assert power_record.get("revision") is None
                assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", power_record["retrieved"])
                if power_record.get("revisionDate"):
                    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", power_record["revisionDate"])
                assert re.search(r"\d{1,2}-[ABC]", power_record["tier"])
                assert all(isinstance(x.get("tier"), str) and x.get("form") for x in power_record["forms"])
                if power_record["forms"]:
                    assert power_record.get("form")
            else:
                assert type(power_record.get("revision")) is int and power_record["revision"] > 0
        fallback = c["power"].get("fallback")
        if fallback:
            assert c["power"]["status"] == "unverified"
            assert fallback["status"] == "secondary"
            if fallback.get("method") == "comparison-raw":
                assert re.fullmatch(r"https://powerscale\.online/compare\.html\?a=\d+&b=\d+", fallback["source"])
                assert fallback.get("notes")
            else:
                assert re.fullmatch(r"https://powerscale\.online/character\.html\?id=\d+", fallback["source"])
            assert re.fullmatch(r"(?:High |Low )?\d{1,2}-[ABC](?:\+)?(?:, up to (?:at least |possibly )?(?:High |Low )?\d{1,2}-[ABC](?:\+)?)?", fallback["tier"])
            assert all(fallback.get(k) for k in ("form","retrieved","attackPotency","speed","durability"))
        # First appearance is a required normalized, independently sourced title/year pair.
        title, year, season = c["appearanceTitle"], c["appearanceYear"], c["appearanceSeason"]
        assert isinstance(title,str) and title.strip()==title and title and not re.search(r"\(\d{4}\)$",title)
        reviewed = date.fromisoformat(c["appearanceReviewedAt"])
        assert type(year) is int and 1900 <= year <= reviewed.year
        assert season is None or type(season) is int and season >= 1
        assert c["appearance"] == title + (f" S{season}" if season and season>1 else "") + f" ({year})"
        sources = {s["url"]:s["kind"] for s in c["sources"]}
        official_hosts = {"www.disneyplus.com","press.disneyplus.com","movies.disney.com","www.marvel.com","thewaltdisneycompany.com","www.dc.com","www.aboutamazon.com","www.primevideo.com"}
        year_source = c["appearanceYearSource"]
        assert sources.get(year_source) == "official" and urllib.parse.urlsplit(year_source).hostname in official_hosts
        if c["appearanceStatus"] == "official-supported":
            assert sources.get(c["appearanceSource"]) == "official"
            assert urllib.parse.urlsplit(c["appearanceSource"]).hostname in official_hosts
        else:
            assert c["appearanceStatus"] == "secondary-corroborated" and sources.get(c["appearanceSource"]) == "editorial" and c.get("appearanceNote")
        assert all(k in c["power"] for k in ("tier","attackPotency","speed","durability","forms"))
        lore, power = c["wiki"]
        assert lore["role"] == "lore" and lore["host"] == LORE_HOSTS[c["agency"]] and lore["title"]
        assert power["role"] == "power" and power["host"] == "vsbattles.fandom.com" and power["title"]
        assert c["lore"]["source"] == wiki_url(lore)
        assert c["power"]["source"] == wiki_url(power)
        if c["lore"]["status"] == "verified":
            assert type(c["lore"]["revision"]) is int and c["lore"]["revision"] > 0
            assert c["capabilitySource"] == c["affiliationSource"] == c["lore"]["source"]
            assert c["status"] == "wiki-reviewed"
        else:
            assert c["lore"]["status"] == "unverified" and c["lore"]["revision"] is None and c["lore"]["reason"]
            assert c["status"] == "supplementary-official-only"
    return len(ids)

def review_response(q, obj):
    """Describe exact-title MediaWiki response. No prose or auto-promotion."""
    from pipelines.personnel import identity_matches, structural_summary, field_values, tier_candidates
    if q["host"] not in HOSTS:
        raise ValueError("Unapproved wiki")
    pages = obj["query"]["pages"]
    if len(pages) != 1:
        return {"status":"identity-unverified"}
    page = pages[0]
    if page.get("missing") or not identity_matches(page["title"],q["title"]):
        return {"status":"identity-unverified","actual_title":page.get("title")}
    rev = page["revisions"][0]
    raw = rev["slots"]["main"].get("content") or rev["slots"]["main"].get("*")
    if not isinstance(raw,str) or not raw or type(rev["revid"]) is not int or rev["revid"] <= 0:
        raise ValueError("Missing revision or page content")
    report = {"status":"review-required","revision":rev["revid"],"source":wiki_url(q),
              "portrait_metadata":bool(page.get("thumbnail"))}
    if q["role"]=="power":
        report["tier_structure"]=structural_summary(raw)
        report["tier_candidates"]=tier_candidates(raw)
    else:
        report["field_presence"]={name:bool(field_values(raw,name)) for name in
            ("Real Name","Name","Alias","Aliases","Affiliation","Affiliations","Powers","Abilities")}
        report["powers_heading"]=bool(re.search(r"(?im)^={2,5}\s*(Powers(?: and Abilities)?|Abilities)\s*={2,5}",raw))
    return report

def probe(q, client):
    if q["host"] not in HOSTS:
        raise ValueError("Unapproved wiki")
    query = urllib.parse.urlencode(dict(action="query",format="json",formatversion=2,prop="revisions|pageimages",rvprop="ids|content",rvslots="main",titles=q["title"]))
    try:
        result = client.get("https://"+q["host"]+"/api.php?"+query,limit=4*1024*1024)
        return review_response(q,json.loads(result.body))
    except Exception as e:
        return {"status":"unavailable","reason":getattr(e,"category",type(e).__name__),"http":getattr(e,"status",None)}

def coverage(d):
    """Read-only report; reviewed values are counted separately from unresolved fields."""
    records=d["characters"]
    return {
        "revision":d["revision"],"records":len(records),
        "appearance": {
            "dated":sum(bool(c.get("appearanceYear")) for c in records),
            "official_supported":sum(c["appearanceStatus"]=="official-supported" for c in records),
            "secondary_corroborated":sum(c["appearanceStatus"]=="secondary-corroborated" for c in records)
        },
        "power": {
            "direct":sum(c["power"]["status"]=="verified" for c in records),
            "secondary":sum(bool(c["power"].get("fallback")) for c in records),
            "pending":[c["id"] for c in records if c["power"]["status"]!="verified" and not c["power"].get("fallback")],
            "missing_stats":{k:[c["id"] for c in records if not (c["power"].get("fallback") or c["power"]).get(k)] for k in ("attackPotency","speed","durability")}
        },
        "missing": {
            "identity":[c["id"] for c in records if not c.get("identity")],
            "aliases":[c["id"] for c in records if not c["aliases"]],
            "portrait":[c["id"] for c in records if not c.get("portrait")],
            "badge":[id for id,a in d["agencies"].items() if not a.get("badge")]
        }
    }

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--probe",action="store_true")
    ap.add_argument("--audit",action="store_true",help="Report field coverage after validation; no network or writes")
    ap.add_argument("--review-file",type=pathlib.Path,help="Locally saved MediaWiki API JSON; never modifies catalog")
    ap.add_argument("--character",choices=[c["id"] for c in json.loads(FILE.read_text())["characters"]])
    ap.add_argument("--role",choices=["lore","power"])
    args=ap.parse_args()
    d=json.loads(FILE.read_text())
    print("Validated",validate(d),"records")
    if args.audit:
        print(json.dumps(coverage(d),indent=2))
    if args.review_file:
        if not args.character or not args.role: ap.error("--review-file requires --character and --role")
        if args.review_file.stat().st_size > 4*1024*1024: ap.error("Review file too large")
        p=next(c for c in d["characters"] if c["id"]==args.character)
        q=next(q for q in p["wiki"] if q["role"]==args.role)
        print(json.dumps({"id":p["id"],"candidate":q,**review_response(q,json.loads(args.review_file.read_text()))}))
    elif args.probe:
        from pipelines.common.fetch import FetchClient
        client=FetchClient()
        for c in d["characters"]:
            if args.character and c["id"] != args.character: continue
            for q in c["wiki"]:
                if args.role and q["role"] != args.role: continue
                print(json.dumps({"id":c["id"],"candidate":q,**probe(q,client)}))

if __name__=="__main__":
    main()
