"""Public-only scheduled snapshots. Preserve last good and per-provider attempt clocks."""
import argparse,base64,json,math,os,re
from datetime import datetime,timezone
from pathlib import Path
from .common.fetch import FetchClient,FetchError
from .lunar import frame_url,jpeg_dimensions
H=3600000
ISS="https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"
STATIONS="https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions"
LIMIT=2_000_000
def stamp(v,now): return type(v) is int and 0<v<=now
def tle(raw,now):
    lines=[l for l in raw.decode("ascii").splitlines() if l.startswith(("1 ","2 "))]
    if len(lines)!=2: raise ValueError("TLE lines")
    for prefix,line in zip(("1 25544","2 25544"),lines):
        if not line.startswith(prefix) or len(line)!=69 or not line[-1].isdigit() or sum(int(c) if c.isdigit() else int(c=="-") for c in line[:-1])%10!=int(line[-1]): raise ValueError("TLE identity/checksum")
    field=lines[0][18:32]
    if not re.fullmatch(r"\d{5}\.\d{8}",field): raise ValueError("TLE epoch")
    yy=int(field[:2]);year=1900+yy if yy>=57 else 2000+yy
    start=datetime(year,1,1,tzinfo=timezone.utc)
    day=float(field[2:]);days=(datetime(year+1,1,1,tzinfo=timezone.utc)-start).days
    if not 1<=day<days+1: raise ValueError("TLE day")
    epoch=round(start.timestamp()*1000+(day-1)*24*H)
    if not stamp(epoch,now) or now-epoch>72*H: raise ValueError("TLE age")
    return {"l1":lines[0],"l2":lines[1],"epoch":epoch}
def stations(raw):
    obj=json.loads(raw);rows=obj.get("stations")
    if obj.get("error") or not isinstance(rows,list) or not rows: raise ValueError("station catalog")
    out=[]
    for r in rows:
        try:
            rid=r["id"];name=r["name"]
            if type(rid) not in (int,str) or not re.fullmatch("[A-Za-z0-9]{1,12}",str(rid)) or not isinstance(name,str) or not name: continue
            if type(r["lat"]) not in (int,float,str) or type(r.get("lng",r.get("lon"))) not in (int,float,str): continue
            lat=float(r["lat"]);lon=float(r.get("lng",r.get("lon")))
            if not math.isfinite(lat) or not math.isfinite(lon) or abs(lat)>90 or abs(lon)>180: continue
            out.append(dict(id=str(rid),name=name,lat=lat,lon=lon))
        except (KeyError,TypeError,ValueError): continue
    if not out or len(out)<.9*len(rows) or len(set(r["id"] for r in out))!=len(out): raise ValueError("incomplete stations")
    return out
def lunar(raw,frame):
    if jpeg_dimensions(raw)!=(730,730): raise ValueError("lunar dimensions")
    return {"frameAt":frame,"jpeg":base64.b64encode(raw).decode("ascii")}
def old_value(key,r,now):
    try:
        at=r["fetchedAt"];v=r["value"]
        if not stamp(at,now): return None
        if key=="iss" and tle((v["l1"]+"\n"+v["l2"]).encode("ascii"),at)!=v: return None
        if key=="stations" and stations(json.dumps({"stations":v}).encode())!=v: return None
        if key=="lunar" and (not stamp(v["frameAt"],at) or v["frameAt"]%H or lunar(base64.b64decode(v["jpeg"],validate=True),v["frameAt"])!=v): return None
        return r
    except (ValueError,KeyError,TypeError,AttributeError,OverflowError): return None
def publish(root,client=None,now=None):
    root=Path(root);root.mkdir(parents=True,exist_ok=True)
    now=int(datetime.now(timezone.utc).timestamp()*1000) if now is None else now
    client=client or FetchClient();path=root/"public.json"
    try:
        if path.stat().st_size>LIMIT: raise ValueError("oversized prior")
        old=json.loads(path.read_text())
        if old.get("schema")!=1: old={}
    except (OSError,ValueError,AttributeError): old={}
    prior=old.get("datasets",{});attempts=old.get("attempts",{})
    if not isinstance(prior,dict): prior={}
    if not isinstance(attempts,dict): attempts={}
    frame=now//H*H;datasets={};health={};next_attempt={}
    for key,interval in (("iss",2*H),("stations",7*24*H),("lunar",H)):
        last=attempts.get(key)
        if stamp(last,now): next_attempt[key]=last
        previous=old_value(key,prior.get(key),now)
        if previous: datasets[key]=previous
        # Retry station failures hourly, successful catalogs weekly.
        if key=="stations" and not previous: interval=H
        skip=stamp(last,now) and ((last//H==frame//H and (bool(previous and previous["value"]["frameAt"]==frame) or now-last<10*60000)) if key=="lunar" else now-last<interval)
        status="cooldown" if skip else "success"
        if not skip:
            next_attempt[key]=now
            try:
                if key=="iss":
                    v=tle(client.get(ISS,limit=8192).body,now)
                    if previous and v["epoch"]<previous["value"]["epoch"]: raise ValueError("regressing epoch")
                elif key=="stations": v=stations(client.get(STATIONS,limit=16*1024*1024).body)
                else: v=lunar(client.get(frame_url(datetime.fromtimestamp(frame/1000,timezone.utc)),limit=500_000).body,frame)
                datasets[key]={"fetchedAt":now,"value":v}
            except (FetchError,ValueError,KeyError,TypeError,AttributeError,OverflowError) as exc: status=getattr(exc,"category","validation")
        r=datasets.get(key)
        anchor=None if not r else (r["value"]["epoch"] if key=="iss" else r["value"]["frameAt"] if key=="lunar" else r["fetchedAt"])
        max_age={"iss":6*H,"stations":30*24*H,"lunar":H}[key]
        health[key]={"execution":status,"freshness":"missing" if anchor is None else "fresh" if now-anchor<=max_age else "stale","sourceAt":anchor}
    doc={"schema":1,"publishedAt":now,"attempts":next_attempt,"datasets":datasets,"health":health}
    body=json.dumps(doc,ensure_ascii=False,separators=(",",":"),sort_keys=True).encode()+b"\n"
    if len(body)>LIMIT: raise ValueError("snapshot size")
    tmp=root/".public.tmp";tmp.write_bytes(body);os.replace(tmp,path)
    # Lightweight public projection for Operations/ISS; never duplicate JPEG or catalog.
    compact={"schema":1,"publishedAt":now,"health":health,"datasets":{}}
    for key,r in datasets.items():
        v=r["value"]
        compact["datasets"][key]={"fetchedAt":r["fetchedAt"],"value":v if key=="iss" else ({"frameAt":v["frameAt"]} if key=="lunar" else {})}
    compact_body=json.dumps(compact,separators=(",",":"),sort_keys=True).encode()+b"\n"
    if len(compact_body)>8192: raise ValueError("compact snapshot size")
    tmp=root/".health.tmp";tmp.write_bytes(compact_body);os.replace(tmp,root/"health.json")
    return health
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--output",required=True,type=Path)
    print(json.dumps(publish(p.parse_args().output),sort_keys=True))
