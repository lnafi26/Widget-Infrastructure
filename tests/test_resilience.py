import io
import json
import tempfile
import unittest
from datetime import datetime,timezone,timedelta
from pathlib import Path
from urllib.error import HTTPError, URLError
from unittest.mock import Mock
from pipelines.common.fetch import FetchClient, FetchError, SafeRedirect, retry_after
from pipelines.lunar import frame_number,frame_url,jpeg_dimensions
from pipelines.personnel import tier_groups,structural_summary,identity_matches
from pipelines.astronomy_preview import build_preview
from tools.diagnose_sources import probe,semantic
import urllib.request


class FakeResponse(io.BytesIO):
    status=200
    headers={"Content-Type":"application/json"}
    def geturl(self): return "https://example.org/item"


class RetrievalTests(unittest.TestCase):
    def client(self, effects):
        self.opener=Mock(side_effect=effects)
        self.sleeps=[]
        self.t=0
        def sleep(sec):
            self.sleeps.append(sec)
            self.t+=sec
        return FetchClient(self.opener,sleep,lambda:self.t)

    def test_retry_and_deduplicate(self):
        client=self.client([URLError("timeout"),FakeResponse(b"{}")])
        url="https://example.org/item"
        self.assertEqual(client.get(url).body,b"{}")
        self.assertEqual(client.get(url).body,b"{}")
        self.assertEqual(self.opener.call_count,2)
        self.assertIn(1,self.sleeps)

    def test_rate_limit_cooldown(self):
        url="https://example.org/item"
        client=self.client([HTTPError(url,429,"limited",{"Retry-After":"120"},None)])
        with self.assertRaises(FetchError) as cm: client.get(url)
        self.assertEqual(cm.exception.category,"throttled")
        with self.assertRaises(FetchError) as cm: client.get("https://example.org/other")
        self.assertEqual(cm.exception.category,"cooldown")
        self.assertEqual(self.opener.call_count,1)

    def test_permanent_failure(self):
        url="https://example.org/item"
        client=self.client([HTTPError(url,404,"not found",{},None)])
        with self.assertRaises(FetchError) as cm: client.get(url)
        self.assertEqual(cm.exception.category,"missing")
        self.assertEqual(self.opener.call_count,1)

    def test_celestrak_no_retry(self):
        url="https://celestrak.org/NORAD/elements/gp.php"
        client=self.client([HTTPError(url,503,"unavailable",{},None)])
        with self.assertRaises(FetchError): client.get(url)
        self.assertGreaterEqual(client.cooldown["celestrak.org"],900)
        self.assertEqual(self.opener.call_count,1)

    def test_size_and_https(self):
        client=self.client([FakeResponse(b"12345")])
        with self.assertRaises(FetchError) as cm: client.get("https://example.org/item",limit=3)
        self.assertEqual(cm.exception.category,"size")
        with self.assertRaises(FetchError): client.get("http://example.org/item")
        self.assertEqual(self.opener.call_count,1)

    def test_retry_after_date(self):
        stamp=datetime(2026,1,1,tzinfo=timezone.utc)
        self.assertEqual(retry_after("Thu, 01 Jan 2026 00:00:05 GMT",stamp),5)
        self.assertIsNone(retry_after("invalid",stamp))

    def test_redirect_blocks_before_follow(self):
        req=urllib.request.Request("https://example.org/item")
        for target in ("http://example.org/other","https://different.example/item"):
            with self.assertRaises(FetchError):
                SafeRedirect().redirect_request(req,None,302,"",{},target)

    def test_nasa_redirect_allowlist(self):
        req=urllib.request.Request("https://svs.gsfc.nasa.gov/vis/example")
        target="https://assets.science.nasa.gov/content/example"
        redirect=SafeRedirect().redirect_request(req,None,302,"",{},target)
        self.assertEqual(redirect.full_url,target)
        with self.assertRaises(FetchError):
            SafeRedirect().redirect_request(req,None,302,"",{},"https://assets.science.nasa.gov.example.com/content")
        
    def test_probe_invalid_payload_not_retried(self):
        client=self.client([FakeResponse(b"not json")])
        result=probe({"name":"test","url":"https://example.org/item","kind":"json"},client)
        self.assertEqual(result["failure_class"],"validation")
        self.assertEqual(self.opener.call_count,1)


class AstronomyTests(unittest.TestCase):
    def test_lunar_rollover_and_leap(self):
        last=datetime(2026,12,31,23,tzinfo=timezone.utc)
        self.assertTrue(frame_url(last).endswith("moon.8760.jpg"))
        self.assertTrue(frame_url(last+timedelta(hours=1)).endswith("a005691/frames/730x730_1x1_30p.jpg/_jcr_content/items/moon.0001.jpg"))
        self.assertEqual(frame_number(datetime(2028,12,31,23,tzinfo=timezone.utc)),8784)
        prefix="https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a005600/a005691/frames/730x730_1x1_30p.jpg/_jcr_content/items/"
        first=datetime(2027,1,1,tzinfo=timezone.utc)
        self.assertEqual(frame_url(first),prefix+"moon.0001.jpg")
        self.assertEqual(frame_url(datetime(2027,12,31,23,tzinfo=timezone.utc)),prefix+"moon.8760.jpg")
        self.assertEqual(frame_url(first.astimezone(timezone(timedelta(hours=-5)))),prefix+"moon.0001.jpg")
        self.assertEqual(frame_url(first+timedelta(hours=1,minutes=59)),prefix+"moon.0002.jpg")
        with self.assertRaises(ValueError): frame_url(datetime(2028,1,1,tzinfo=timezone.utc))
        with self.assertRaises(ValueError): frame_url(datetime(2027,1,1))

    def test_jpeg_header(self):
        # Synthetic SOF header; intentionally not a decodable photo.
        image=bytes.fromhex("ffd8 ffc0 000b 08 02da 02da 01 01 11 00 ffd9")
        self.assertEqual(jpeg_dimensions(image),(730,730))
        with self.assertRaises(ValueError): jpeg_dimensions(b"\xff\xd8\xff\xd9")

    def test_failed_refresh_keeps_verified_snapshot(self):
        source={"kind":"tle","name":"ISS","url":"https://example.org/item"}
        now=datetime(2026,1,1,12,tzinfo=timezone.utc)
        report={"url":source["url"],"status":"format_pass","fetched_at":now.isoformat(),"details":{"epoch":(now-timedelta(hours=1)).isoformat()}}
        with tempfile.TemporaryDirectory() as root:
            first=build_preview(root,[source],[report],now)
            self.assertEqual(first["datasets"]["iss"]["freshness"],"fresh")
            later=build_preview(root,[source],[],now+timedelta(hours=8))
            self.assertEqual(later["datasets"]["iss"]["execution"],"failure")
            self.assertEqual(later["datasets"]["iss"]["freshness"],"stale")
            meta=json.loads((Path(root)/"manifest.json").read_text())["datasets"]["iss"]
            (Path(root)/meta["path"]).write_text("corrupt")
            missing=build_preview(root,[source],[],now+timedelta(hours=9))
            self.assertEqual(missing["datasets"]["iss"]["freshness"],"missing")

    def test_epoch_regression_does_not_replace(self):
        source={"kind":"tle","name":"ISS","url":"https://example.org/item"}
        now=datetime(2026,1,1,12,tzinfo=timezone.utc)
        report={"url":source["url"],"status":"format_pass","fetched_at":now.isoformat(),"details":{"epoch":now.isoformat()}}
        with tempfile.TemporaryDirectory() as root:
            build_preview(root,[source],[report],now)
            report["details"]["epoch"]=(now-timedelta(hours=1)).isoformat()
            result=build_preview(root,[source],[report],now)
            self.assertEqual(result["datasets"]["iss"]["execution"],"failure")
            self.assertEqual(result["datasets"]["iss"]["source_timestamp"],now.isoformat())


class PersonnelTests(unittest.TestCase):
    def test_matching_keys_preserve_conditions(self):
        raw="'''[[Scale|Tier]]:''' {{Example|A}} with gadget | possibly {{Example-B}}\n'''Key:''' [[Version|First]] | Second"
        parsed=tier_groups(raw)
        self.assertEqual(parsed["state"],"candidate_aligned")
        self.assertEqual(parsed["pairs"][0],("[[Version|First]]","{{Example|A}} with gadget"))
        self.assertNotIn("Example",json.dumps(structural_summary(raw)))

    def test_ambiguous_no_guess(self):
        self.assertEqual(tier_groups("'''Tier:''' A | B\n'''Key:''' First")["pairs"],[])
        self.assertEqual(tier_groups("'''Tier:''' {{broken")["state"],"ambiguous")
        self.assertEqual(tier_groups("'''Tier:''' A")["state"],"single_unkeyed")
        self.assertFalse(identity_matches("Other (Earth-2)","Other (Earth-1)"))

    def test_mismatch_rejected(self):
        body=json.dumps({"query":{"pages":{"1":{"title":"Wrong","revisions":[{"revid":1,"*":"x"*300}]}}}}).encode()
        with self.assertRaises(ValueError): semantic({"name":"marvel test","kind":"wiki","expected_title":"Right"},body)
