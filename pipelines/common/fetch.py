"""Bounded HTTPS fetch with no implicit retries."""
import urllib.request

def fetch(url, limit=16*1024*1024, timeout=20):
    if not url.startswith("https://"):
        raise ValueError("HTTPS required")
    req=urllib.request.Request(url,headers={"User-Agent":"Widget-Infrastructure/0.1","Accept-Encoding":"identity"})
    with urllib.request.urlopen(req,timeout=timeout) as response:
        if not response.geturl().startswith("https://"):
            raise ValueError("insecure redirect")
        body=response.read(limit+1)
    if not body or len(body)>limit:
        raise ValueError("invalid response size")
    return body
