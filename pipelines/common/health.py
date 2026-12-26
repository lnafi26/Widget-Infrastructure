"""Separate data freshness from execution status."""
from datetime import datetime,timezone

def freshness(last_success,max_age_seconds,now=None):
    if not last_success:
        return "missing"
    now=now or datetime.now(timezone.utc)
    stamp=datetime.fromisoformat(last_success.replace("Z","+00:00"))
    if stamp.tzinfo is None or max_age_seconds<=0:
        raise ValueError("invalid freshness input")
    age=(now-stamp).total_seconds()
    return "invalid" if age<0 else "stale" if age>max_age_seconds else "fresh"
