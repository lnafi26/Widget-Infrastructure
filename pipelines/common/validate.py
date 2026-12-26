"""Deterministic JSON serialization and integrity."""
import hashlib
import json

def encode(value):
    return (json.dumps(value,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(",",":"))+"\n").encode("utf-8")

def digest(body):
    return hashlib.sha256(body).hexdigest()

def verify(body, expected):
    if digest(body)!=expected:
        raise ValueError("checksum mismatch")
    return json.loads(body)
