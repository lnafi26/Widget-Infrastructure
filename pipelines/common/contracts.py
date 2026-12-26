"""Runtime checks for snapshot metadata."""
import re
from datetime import datetime
def manifest(value):
    if value.get("schema_version")!=1 or not isinstance(value.get("datasets"),dict):
        raise ValueError("invalid manifest")
    for item in value["datasets"].values():
        if not isinstance(item["path"],str) or not item["path"] or ".." in item["path"].split("/") or item["path"].startswith("/"):
            raise ValueError("invalid path")
        if not re.fullmatch("[a-f0-9]{64}",item["sha256"]):
            raise ValueError("invalid digest")
        for key in ("bytes","max_age_seconds"):
            if type(item[key]) is not int or item[key]<1: raise ValueError("invalid size or age")
        if datetime.fromisoformat(item["last_success"].replace("Z","+00:00")).tzinfo is None:
            raise ValueError("missing timezone")
def aware_stamp(value):
    if not isinstance(value,str) or datetime.fromisoformat(value.replace("Z","+00:00")).tzinfo is None:
        raise ValueError("invalid timestamp")

def health(value):
    if value.get("schema_version")!=1 or not isinstance(value.get("datasets"),dict): raise ValueError("invalid health")
    if "checked_at" in value: aware_stamp(value["checked_at"])
    for item in value["datasets"].values():
        if "source_timestamp" in item: aware_stamp(item["source_timestamp"])
        if "max_age_seconds" in item and (type(item["max_age_seconds"]) is not int or item["max_age_seconds"] <= 0): raise ValueError("invalid freshness max age")
        if item["execution"] not in ("success","failure","running","queued","unknown","cancelled") or item["freshness"] not in ("fresh","stale","missing","invalid"): raise ValueError("invalid status")
