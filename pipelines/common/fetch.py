"""Bounded, in-memory source retrieval. No credentials or persistent raw cache."""
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from threading import Lock
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
import urllib.request
import time


class FetchError(Exception):
    def __init__(self, category, message, status=None):
        super().__init__(message)
        self.category, self.status = category, status


def allowed_host(origin, target):
    return target == origin or (origin in ("svs.gsfc.nasa.gov","science.nasa.gov") and target in ("science.nasa.gov","assets.science.nasa.gov"))


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "https" or not allowed_host(urlsplit(req.full_url).hostname,target.hostname) or target.username or target.password:
            raise FetchError("redirect", "unapproved redirect", code)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


@dataclass(frozen=True)
class Response:
    body: bytes
    status: int
    content_type: str
    final_url: str
    fetched_at: str


def retry_after(value, now=None):
    if not value:
        return None
    try:
        return max(0, int(value))
    except ValueError:
        try:
            stamp = parsedate_to_datetime(value)
            return max(0, (stamp - (now or datetime.now(timezone.utc))).total_seconds())
        except (ValueError, TypeError, OverflowError):
            return None


class FetchClient:
    """One client per diagnostic run. Serialize each host and deduplicate exact URLs."""
    def __init__(self, opener=None, sleep=time.sleep, clock=time.monotonic):
        self.opener = opener or urllib.request.build_opener(SafeRedirect()).open
        self.sleep, self.clock = sleep, clock
        self.guard = Lock()
        self.locks, self.cooldown, self.last, self.cache = {}, {}, {}, {}
        self.cache_bytes = 0

    def get(self, url, limit=16*1024*1024, timeout=20):
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise FetchError("configuration", "HTTPS URL without credentials required")
        if limit <= 0 or timeout <= 0:
            raise FetchError("configuration", "invalid request bounds")
        host = parsed.hostname
        with self.guard:
            lock = self.locks.setdefault(host, Lock())
        with lock:
            key = (url, limit)
            if key in self.cache:
                return self.cache[key]
            if self.clock() < self.cooldown.get(host, 0):
                raise FetchError("cooldown", "host temporarily paused")
            orbital = host == "celestrak.org" or host.endswith(".celestrak.org")
            attempts = 1 if orbital else 3
            gap = 1 if host.endswith(".fandom.com") else 0
            for attempt in range(attempts):
                if host in self.last:
                    self.sleep(max(0, gap - (self.clock() - self.last[host])))
                self.last[host] = self.clock()
                delay = 2 ** attempt
                try:
                    req = urllib.request.Request(url, headers={"User-Agent":"Widget-Infrastructure/0.2", "Accept-Encoding":"identity"})
                    with self.opener(req, timeout=timeout) as response:
                        final = urlsplit(response.geturl())
                        if final.scheme != "https" or not allowed_host(host,final.hostname):
                            raise FetchError("redirect", "unapproved redirect")
                        body = response.read(limit+1)
                        if not body or len(body)>limit:
                            raise FetchError("size", "empty or oversized response")
                        result = Response(body, response.status, response.headers.get("Content-Type",""), response.geturl(), datetime.now(timezone.utc).isoformat())
                    with self.guard:
                        if self.cache_bytes + len(body) <= 32*1024*1024:
                            self.cache[key] = result
                            self.cache_bytes += len(body)
                    return result
                except HTTPError as exc:
                    code = exc.code
                    category = "throttled" if code == 429 else "upstream" if code in (500,502,503,504) else "auth" if code in (401,403) else "missing" if code == 404 else "http"
                    advertised = retry_after(exc.headers.get("Retry-After")) if exc.headers else None
                    exc.close()
                    error = FetchError(category, "HTTP "+str(code), code)
                    retryable = category in ("throttled","upstream")
                    if advertised is not None:
                        delay = max(delay, advertised)
                except (URLError, TimeoutError, ConnectionError) as exc:
                    error = FetchError("transport", type(exc).__name__)
                    retryable = True
                if orbital:
                    self.cooldown[host] = self.clock() + max(900, delay)
                if not retryable or attempt+1 == attempts or delay > 10:
                    if retryable:
                        self.cooldown[host] = max(self.cooldown.get(host,0), self.clock()+max(30,delay))
                    raise error
                self.sleep(delay)
            raise AssertionError("unreachable")


def fetch(url, limit=16*1024*1024, timeout=20):
    return FetchClient().get(url,limit,timeout).body
